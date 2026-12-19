"use client";

import React, { useCallback, useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { dashboardStyles } from "@/assets/dummyStyles";
import { useAuth } from "@/context/AuthContext";
import { useCurrency } from "@/context/CurrencyContext";
import { useToast } from "@/context/ToastContext";
import KpiCard from "@/components/KpiCard";
import StatusBadge from "@/components/StatusBadge";
import { EyeIcon, FileTextIcon, Pencil, Trash2 } from "lucide-react";

const API_BASE_URL = "http://localhost:4000";

/* normalize client object */
function normalizeClient(raw) {
  if (!raw) return { name: "", email: "", address: "", phone: "" };
  if (typeof raw === "string")
    return { name: raw, email: "", address: "", phone: "" };
  if (typeof raw === "object") {
    return {
      name: raw.name ?? raw.company ?? raw.client ?? "",
      email: raw.email ?? raw.emailAddress ?? "",
      address: raw.address ?? "",
      phone: raw.phone ?? raw.contact ?? "",
    };
  }
  return { name: "", email: "", address: "", phone: "" };
}

function capitalize(s) {
  if (!s) return s;
  return String(s).charAt(0).toUpperCase() + String(s).slice(1);
}

function formatDate(dateInput) {
  if (!dateInput) return "—";
  const d = dateInput instanceof Date ? dateInput : new Date(String(dateInput));
  if (Number.isNaN(d.getTime())) return "—";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function formatDateTime(dateInput) {
  if (!dateInput) return "—";
  const d = dateInput instanceof Date ? dateInput : new Date(String(dateInput));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const Dashboard = () => {
  const { currency: activeCurrency, convertAmount, formatCurrency } =
    useCurrency();
  const router = useRouter();
  const { getToken, isSignedIn } = useAuth();
  const toast = useToast();

  const obtainToken = useCallback(async () => {
    if (typeof getToken !== "function") return null;
    try {
      let token = await getToken({ template: "default" }).catch(() => null);
      if (!token) {
        token = await getToken({ forceRefresh: true }).catch(() => null);
      }
      return token;
    } catch {
      return null;
    }
  }, [getToken]);

  const [storedInvoices, setStoredInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = await obtainToken();
      const headers = { Accept: "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${API_BASE_URL}/api/invoices`, {
        method: "GET",
        headers,
      });

      const json = await res.json().catch(() => null);

      if (res.status === 401) {
        setError("Unauthorized. Please sign in.");
        setStoredInvoices([]);
        return;
      }

      if (!res.ok) {
        throw new Error(json?.message || `Failed to load invoices (${res.status})`);
      }

      const raw = json?.data || [];
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const mapped = (Array.isArray(raw) ? raw : []).map((inv) => {
        const amountVal = Number(
          inv?.total ??
            inv?.amount ??
            (inv?.subtotal !== undefined
              ? inv.subtotal - (inv.discountAmount ?? 0) + (inv.tax ?? 0)
              : 0)
        );
        const currency = (inv?.currency || "USD").toUpperCase();
        let status =
          typeof inv?.status === "string"
            ? capitalize(inv.status)
            : inv?.status || "Draft";

        // Automatically mark past-due non-paid, non-draft invoices as Overdue
        const lowerStatus = String(status).toLowerCase();
        if (inv?.dueDate && lowerStatus !== "paid" && lowerStatus !== "draft") {
          const due = new Date(inv.dueDate);
          if (!Number.isNaN(due.getTime())) {
            due.setHours(0, 0, 0, 0);
            if (due < today) {
              status = "Overdue";
            }
          }
        }

        return {
          ...inv,
          id: inv?.invoiceNumber || inv?._id || String(inv?._id || ""),
          client: normalizeClient(inv?.client),
          amount: amountVal,
          currency,
          status,
        };
      });

      setStoredInvoices(mapped);
    } catch (err) {
      console.error("Failed to fetch invoices:", err);
      setError(err?.message || "Failed to load invoices");
      setStoredInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [obtainToken]);

  useEffect(() => {
    fetchInvoices();

    function onStorage(e) {
      if (e.key === "invoices_v1") fetchInvoices();
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [fetchInvoices, isSignedIn]);

  // Convert each invoice into activeCurrency BEFORE summing KPIs
  const kpis = useMemo(() => {
    const activeInvoices = storedInvoices.filter(
      (inv) => String(inv.status).toLowerCase() !== "draft"
    );
    const totalInvoices = activeInvoices.length;

    const paidInvoices = activeInvoices.filter(
      (inv) => String(inv.status).toLowerCase() === "paid"
    );
    const dueInvoices = activeInvoices.filter(
      (inv) =>
        String(inv.status).toLowerCase() === "due" ||
        String(inv.status).toLowerCase() === "overdue"
    );
    const unpaidInvoices = activeInvoices.filter(
      (inv) => String(inv.status).toLowerCase() === "unpaid"
    );

    const totalPaid = paidInvoices.reduce(
      (sum, inv) =>
        sum + convertAmount(inv.amount || 0, inv.currency, activeCurrency),
      0
    );
    const totalDue = dueInvoices.reduce(
      (sum, inv) =>
        sum + convertAmount(inv.amount || 0, inv.currency, activeCurrency),
      0
    );
    const totalUnpaidAmount = unpaidInvoices.reduce(
      (sum, inv) =>
        sum + convertAmount(inv.amount || 0, inv.currency, activeCurrency),
      0
    );

    const totalUnpaid = totalDue + totalUnpaidAmount;
    const unpaidCount = dueInvoices.length + unpaidInvoices.length;

    const allRateTotal = totalPaid + totalUnpaid;
    const paidRate = allRateTotal > 0 ? (totalPaid / allRateTotal) * 100 : 0;
    const unpaidRate = allRateTotal > 0 ? (totalUnpaid / allRateTotal) * 100 : 0;
    const avgInvoice = totalInvoices > 0 ? allRateTotal / totalInvoices : 0;

    return {
      totalInvoices,
      totalPaid,
      totalUnpaid,
      paidCount: paidInvoices.length,
      unpaidCount,
      paidRate,
      unpaidRate,
      avgInvoice,
    };
  }, [storedInvoices, convertAmount, activeCurrency]);

  const recent = useMemo(() => [...storedInvoices].slice(0, 5), [storedInvoices]);

  function getClientName(inv) {
    return inv?.client?.name || "Unknown";
  }

  function getClientInitial(inv) {
    const name = getClientName(inv);
    return name ? name.charAt(0).toUpperCase() : "?";
  }

  function openInvoice(inv) {
    if (!inv?.id) return;
    router.push(`/app/invoices/${encodeURIComponent(inv.id)}`);
  }

  async function deleteInvoice(inv) {
    if (!inv) return;
    const confirmed = window.confirm(
      `Delete invoice ${inv.id}? This cannot be undone.`
    );
    if (!confirmed) return;

    const targetId = inv._id || inv.id;
    setDeletingId(inv.id);
    try {
      const token = await obtainToken();
      const headers = { Accept: "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(
        `${API_BASE_URL}/api/invoices/${encodeURIComponent(targetId)}`,
        {
          method: "DELETE",
          headers,
        }
      );

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.message || `Failed to load invoices (${res.status})`);
      }

      setStoredInvoices((prev) => prev.filter((item) => item.id !== inv.id));
      toast.success(`Invoice ${inv.id} deleted successfully.`);
    } catch (err) {
      console.error("Delete invoice error:", err);
      toast.error(err?.message || "Could not delete invoice.");
    } finally {
      setDeletingId(null);
    }
  }

  async function updateInvoiceStatus(inv, newStatus) {
    if (!inv || !newStatus) return;
    const targetId = inv._id || inv.id;
    if (!targetId) return;

    setUpdatingId(inv.id);
    try {
      const token = await obtainToken();
      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(
        `${API_BASE_URL}/api/invoices/${encodeURIComponent(targetId)}`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({ status: newStatus.toLowerCase() }),
        }
      );

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          json?.message || `Failed to update status (${res.status})`
        );
      }

      setStoredInvoices((prev) =>
        prev.map((item) =>
          item.id === inv.id ? { ...item, status: capitalize(newStatus) } : item
        )
      );
      toast.success(`Status updated to ${capitalize(newStatus)}.`);
    } catch (err) {
      console.error("Status update error:", err);
      toast.error(err?.message || "Could not update invoice status.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className={`${dashboardStyles.pageContainer} w-full`}>
      <div className={dashboardStyles.headerContainer}>
        <h1 className={dashboardStyles.headerTitle}>Dashboard</h1>
        <p className={dashboardStyles.headerSubtitle}>
          Track your invoicing performance and business insights
        </p>
      </div>

      {loading ? (
        <div className="p-4 sm:p-6">Loading...</div>
      ) : error ? (
        <div className="p-4 sm:p-6">
          <div className="text-red-600 mb-3">Error: {error}</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={fetchInvoices}
              className="px-3 py-1 bg-blue-600 text-white rounded cursor-pointer"
            >
              Retry
            </button>
            {String(error).toLowerCase().includes("unauthorized") && (
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="px-3 py-1 bg-gray-700 text-white rounded cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      ) : null}

      {/* Single Full-Width Row: 3 KPI Cards (already converted to activeCurrency) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 w-full mb-4 sm:mb-6">
        <KpiCard
          value={formatCurrency(kpis.avgInvoice, activeCurrency)}
          hint="Avg. Invoice"
          iconType="document"
          badgeCount={kpis.totalInvoices}
          dualProgress={{ paid: kpis.paidRate, unpaid: kpis.unpaidRate }}
        />
        <KpiCard
          value={formatCurrency(kpis.totalPaid, activeCurrency)}
          hint="Received Amount"
          iconType="revenue"
          badgeCount={kpis.paidCount}
          progress={kpis.paidRate}
          progressLabel="Paid Rate"
          progressColor="emerald"
        />
        <KpiCard
          value={formatCurrency(kpis.totalUnpaid, activeCurrency)}
          hint="Outstanding Balance"
          iconType="clock"
          badgeCount={kpis.unpaidCount}
          progress={kpis.unpaidRate}
          progressLabel="Unpaid Rate"
          progressColor="amber"
        />
      </div>

      {/* Responsive Full-Width Recent Invoices Table */}
      <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-3 sm:px-5 py-2.5 sm:py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-xl font-extrabold text-gray-900 tracking-tight mb-0">
              Recent Invoices
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5 mb-0">
              Latest 5 invoices from your account
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/app/invoices")}
            title="View all"
            aria-label="View all invoices"
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-sm font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 active:scale-95 transition-all cursor-pointer"
          >
            <span className="max-[325px]:hidden">View all</span>
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M5 12h14m-7-7l7 7-7 7" />
            </svg>
          </button>
        </div>

        <div className="w-full">
          <table className="w-full table-auto text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-100 text-[10px] sm:text-[0.8em] font-semibold uppercase tracking-wider text-gray-500 px-2">
                <th className="px-3 sm:px-5 py-2 sm:py-3">Client &amp; ID</th>
                <th className="hidden min-[326px]:table-cell px-2 sm:px-5 py-2 sm:py-3">
                  Amount
                </th>
                <th className="hidden sm:table-cell px-4 sm:px-5 py-2 sm:py-3">
                  Status
                </th>
                <th className="hidden lg:table-cell px-4 sm:px-5 py-2 sm:py-3">
                  Due &amp; Created
                </th>
                <th className="px-3 sm:px-5 py-2 sm:py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {recent.map((inv) => {
                const clientName = getClientName(inv);
                const clientInitial = getClientInitial(inv);
                const lowerStatus = String(inv.status).toLowerCase();
                const isPaid = lowerStatus === "paid";

                let avatarColor = "bg-gray-100 text-gray-600";
                if (lowerStatus === "paid") {
                  avatarColor = "bg-emerald-100 text-emerald-700";
                } else if (lowerStatus === "overdue") {
                  avatarColor = "bg-red-100 text-red-700";
                } else if (lowerStatus === "unpaid" || lowerStatus === "due") {
                  avatarColor = "bg-amber-100 text-amber-700";
                }

                return (
                  <tr
                    key={inv.id}
                    onClick={() => openInvoice(inv)}
                    className="group hover:bg-blue-50/40 active:bg-blue-50/70 transition-all duration-150 cursor-pointer"
                  >
                    <td className="px-2 sm:px-5 py-2 sm:py-3 max-w-[130px] sm:max-w-none">
                      <div className="flex items-center gap-1.5 sm:gap-3">
                        <div
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl font-bold text-base sm:text-lg flex items-center justify-center flex-shrink-0 transition-colors ${avatarColor}`}
                        >
                          {clientInitial}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-semibold text-gray-800 group-hover:text-blue-700 transition-colors truncate">
                            {clientName}
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-gray-400 leading-tight truncate">
                            {inv.id}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Live-converted Amount cell */}
                    <td className="hidden min-[326px]:table-cell px-2 sm:px-5 py-2 sm:py-3 whitespace-nowrap">
                      <div className="text-sm sm:text-base font-bold text-gray-800">
                        {formatCurrency(inv.amount, inv.currency)}
                      </div>
                    </td>

                    {/* Status cell */}
                    <td
                      className="hidden sm:table-cell px-3 sm:px-5 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isPaid ? (
                        <StatusBadge
                          status="Paid"
                          size="small"
                          showIcon={true}
                        />
                      ) : (
                        <select
                          value={capitalize(inv.status)}
                          disabled={updatingId === inv.id}
                          onChange={(e) =>
                            updateInvoiceStatus(inv, e.target.value)
                          }
                          className="text-sm font-semibold rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-gray-700 shadow-sm hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 cursor-pointer transition-all"
                        >
                          <option value="Draft">Draft</option>
                          <option value="Unpaid">Unpaid</option>
                          <option value="Overdue">Overdue</option>
                          <option value="Paid">Paid</option>
                        </select>
                      )}
                    </td>

                    {/* Due & Created cell */}
                    <td className="hidden lg:table-cell px-4 sm:px-5 py-3 whitespace-nowrap">
                      <div className="text-xs sm:text-sm font-semibold text-gray-800">
                        Due: {inv.dueDate ? formatDate(inv.dueDate) : "—"}
                      </div>
                      <div className="text-[11px] text-gray-400 mt-0.5">
                        Created: {formatDateTime(inv.createdAt)}
                      </div>
                    </td>

                    {/* Action Buttons */}
                    <td
                      className="px-2 sm:px-5 py-2 sm:py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-0.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => openInvoice(inv)}
                          title="View invoice"
                          className="p-1.5 rounded-lg sm:rounded-xl text-gray-600 bg-gray-50 hover:text-blue-600 hover:bg-blue-100 active:scale-95 transition-all cursor-pointer"
                        >
                          <EyeIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/app/invoices/${encodeURIComponent(inv.id)}/edit`
                            )
                          }
                          title="Edit invoice"
                          className="p-1.5 rounded-lg sm:rounded-xl text-gray-600 bg-gray-50 hover:text-amber-600 hover:bg-amber-100 active:scale-95 transition-all cursor-pointer"
                        >
                          <Pencil className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === inv.id}
                          onClick={() => deleteInvoice(inv)}
                          title="Delete invoice"
                          className="p-1.5 rounded-lg sm:rounded-xl text-gray-600 bg-gray-50 hover:text-red-600 hover:bg-red-100 active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {recent.length === 0 && !loading && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 sm:px-5 py-8 sm:py-10 text-center"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileTextIcon className="w-8 h-8 text-gray-300" />
                      <div className="text-sm font-medium text-gray-600">
                        No invoices yet
                      </div>
                      <button
                        type="button"
                        onClick={() => router.push("/app/create-invoice")}
                        className="mt-1 px-3.5 py-1.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
                      >
                        Create your first Invoice
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;