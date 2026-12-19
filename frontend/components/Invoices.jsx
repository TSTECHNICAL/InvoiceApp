"use client";

import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import StatusBadge from "@/components/StatusBadge";
import AiInvoiceModal from "@/components/AiInvoiceModal";
import GeminiIcon from "@/components/GeminiIcon";
import { useAuth } from "@/context/AuthContext";
import { setNavState } from "@/lib/navState";
import { EyeIcon, FileTextIcon, Pencil, Trash2 } from "lucide-react";

const API_BASE = "http://localhost:4000";

/* ---------- helpers ---------- */
function resolveImageUrl(url) {
  if (!url) return null;
  const s = String(url).trim();
  if (s.startsWith("data:") || s.startsWith("blob:")) return s;

  if (/^https?:\/\//i.test(s)) {
    try {
      const parsed = new URL(s);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        const path =
          parsed.pathname + (parsed.search || "") + (parsed.hash || "");
        return `${API_BASE.replace(/\/+$/, "")}${path}`;
      }
      return parsed.href;
    } catch {
      // fall through
    }
  }
  return `${API_BASE.replace(/\/+$/, "")}/${s.replace(/^\/+/, "")}`;
}

function capitalize(s) {
  if (!s) return s;
  return String(s).charAt(0).toUpperCase() + String(s).slice(1);
}

function normalizeInvoiceFromServer(inv = {}) {
  const id = inv.invoiceNumber || inv.id || inv._id || String(inv._id || "");
  const amount =
    inv.total ??
    inv.amount ??
    (inv.subtotal !== undefined ? inv.subtotal + (inv.tax ?? 0) : 0);
  let status = inv.status ?? inv.statusLabel ?? "Draft";
  status = typeof status === "string" ? capitalize(status) : status;

  const lowerStatus = String(status).toLowerCase();
  if (inv?.dueDate && lowerStatus !== "paid" && lowerStatus !== "draft") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(inv.dueDate);
    if (!Number.isNaN(due.getTime())) {
      due.setHours(0, 0, 0, 0);
      if (due < today) status = "Overdue";
    }
  }

  return {
    ...inv,
    id,
    amount: Number(amount || 0),
    currency: (inv?.currency || "USD").toUpperCase(),
    status,
    logo: resolveImageUrl(inv.logoDataUrl ?? inv.logoUrl ?? inv.logo ?? null),
    stamp: resolveImageUrl(
      inv.stampDataUrl ?? inv.stampUrl ?? inv.stamp ?? null
    ),
    signature: resolveImageUrl(
      inv.signatureDataUrl ?? inv.signatureUrl ?? inv.signature ?? null
    ),
  };
}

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

function formatCurrency(amount = 0, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(Number(amount || 0));
  } catch {
    return `${currency} ${amount}`;
  }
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

/* icons */
const SearchIcon = ({ className = "w-4 h-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z" />
  </svg>
);
const SortIcon = ({ className = "w-3.5 h-3.5", direction = "asc" }) => (
  <svg
    className={`${className} transition-transform ${
      direction === "desc" ? "rotate-180" : ""
    }`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M7 15l5 5 5-5M7 9l5-5 5 5" />
  </svg>
);
const FilterIcon = ({ className = "w-4 h-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
  </svg>
);
const PlusIcon = ({ className = "w-4 h-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M12 5v14m-7-7h14" />
  </svg>
);
const ResetIcon = ({ className = "w-4 h-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

/* Responsive Pagination component */
function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  const pages = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  for (let i = start; i <= end; i++) pages.push(i);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
      <div className="text-sm font-medium text-gray-500">
        Page <span className="font-bold text-gray-900">{page}</span> of{" "}
        <span className="font-bold text-gray-900">{totalPages}</span>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page === 1}
          className="px-3 py-1.5 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 active:scale-95 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
        >
          Previous
        </button>
        <div className="flex items-center gap-1">
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={`w-8 h-8 rounded-xl text-sm font-semibold transition-all active:scale-95 cursor-pointer ${
                p === page
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-200"
                  : "bg-white text-gray-700 border border-gray-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          className="px-3 py-1.5 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 active:scale-95 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
        >
          Next
        </button>
      </div>
    </div>
  );
}

/* ---------- Component ---------- */
export default function InvoicesPage() {
  const router = useRouter();
  const { getToken, isSignedIn } = useAuth();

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

  const [allInvoices, setAllInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  // filters
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [perPage, setPerPage] = useState(10);

  // sorting/pagination
  const [sortBy, setSortBy] = useState({ key: "issueDate", dir: "desc" });
  const [page, setPage] = useState(1);

  // AI modal
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await obtainToken();
      const headers = { Accept: "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${API_BASE}/api/invoices`, {
        method: "GET",
        headers,
      });
      if (res.status === 401) {
        setError("Unauthorized. Please sign in.");
        setAllInvoices([]);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.message || `Failed to fetch (${res.status})`);
      }
      const json = await res.json().catch(() => null);
      const raw = Array.isArray(json?.data) ? json.data : json || [];
      setAllInvoices(raw.map(normalizeInvoiceFromServer));
    } catch (err) {
      console.error("fetchInvoices error:", err);
      setError(err?.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [obtainToken]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices, isSignedIn]);

  const filtered = useMemo(() => {
    let arr = Array.isArray(allInvoices) ? allInvoices.slice() : [];

    if (search.trim()) {
      const q = search.toLowerCase();
      arr = arr.filter((i) => {
        const client = normalizeClient(i.client);
        return (
          (client.name && client.name.toLowerCase().includes(q)) ||
          (i.id && i.id.toLowerCase().includes(q)) ||
          String(client.email || i.email || "")
            .toLowerCase()
            .includes(q) ||
          String(i.company || "")
            .toLowerCase()
            .includes(q)
        );
      });
    }

    if (status !== "all") {
      arr = arr.filter(
        (i) =>
          (i.status || "").toString().toLowerCase() ===
          status.toString().toLowerCase()
      );
    }

    if (from || to) {
      arr = arr.filter((i) => {
        const d = new Date(i.issueDate || i.date || i.createdAt).setHours(
          0,
          0,
          0,
          0
        );
        if (from && d < new Date(from).setHours(0, 0, 0, 0)) return false;
        if (to && d > new Date(to).setHours(23, 59, 59, 999)) return false;
        return true;
      });
    }

    arr.sort((a, b) => {
      const ak = a[sortBy.key];
      const bk = b[sortBy.key];
      if (typeof ak === "number" && typeof bk === "number")
        return sortBy.dir === "asc" ? ak - bk : bk - ak;

      const ad = Date.parse(ak || a.issueDate || a.dueDate || "");
      const bd = Date.parse(bk || b.issueDate || b.dueDate || "");
      if (!isNaN(ad) && !isNaN(bd))
        return sortBy.dir === "asc" ? ad - bd : bd - ad;

      const as = (
        sortBy.key === "client" ? normalizeClient(ak).name : ak || ""
      )
        .toString()
        .toLowerCase();
      const bs = (
        sortBy.key === "client" ? normalizeClient(bk).name : bk || ""
      )
        .toString()
        .toLowerCase();
      if (as < bs) return sortBy.dir === "asc" ? -1 : 1;
      if (as > bs) return sortBy.dir === "asc" ? 1 : -1;
      return 0;
    });

    return arr;
  }, [allInvoices, search, status, from, to, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const startIndex = (page - 1) * perPage;
  const pageData = filtered.slice(startIndex, startIndex + perPage);

  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [totalPages, page]);

  function handleSort(key) {
    setSortBy((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
  }

  function openInvoice(inv) {
    const found = allInvoices.find((x) => x && x.id === inv.id) || inv;
    setNavState(inv.id, found);
    router.push(`/app/invoices/${inv.id}/preview`);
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

      const res = await fetch(`${API_BASE}/api/invoices/${targetId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ status: newStatus.toLowerCase() }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          json?.message || `Failed to update status (${res.status})`
        );
      }

      setAllInvoices((prev) =>
        prev.map((item) =>
          item.id === inv.id ? { ...item, status: capitalize(newStatus) } : item
        )
      );
    } catch (err) {
      console.error("Status update error:", err);
      alert(err?.message || "Could not update invoice status.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteInvoice(inv) {
    if (!inv?.id) return;
    if (!confirm(`Delete invoice ${inv.id}? This cannot be undone.`)) return;
    setDeletingId(inv.id);
    try {
      const token = await obtainToken();
      if (!token) {
        alert("Delete requires authentication. Please sign in.");
        router.push("/login");
        return;
      }
      const res = await fetch(
        `${API_BASE}/api/invoices/${encodeURIComponent(inv.id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.status === 401) {
        alert("Unauthorized. Please sign in.");
        router.push("/login");
        return;
      }
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.message || `Delete failed (${res.status})`);
      }
      setAllInvoices((prev) => prev.filter((item) => item.id !== inv.id));
    } catch (err) {
      console.error("deleteInvoice error:", err);
      alert(err?.message || "Failed to delete invoice.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleGenerateFromAI(rawText) {
    setAiLoading(true);
    try {
      const token = await obtainToken();
      if (!isSignedIn || !token) {
        setAiOpen(false);
        router.push("/login");
        throw new Error("Please sign in to generate invoices with AI.");
      }

      const aiRes = await fetch(`${API_BASE}/api/ai/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ prompt: rawText }),
      });

      const bodyText = await aiRes.text().catch(() => null);
      let bodyJson = null;
      try {
        bodyJson = bodyText ? JSON.parse(bodyText) : null;
      } catch {
        bodyJson = null;
      }

      if (aiRes.status === 401) {
        setAiOpen(false);
        router.push("/login");
        throw new Error("Session expired. Please sign in again.");
      }

      if (!aiRes.ok) {
        const serverMessage =
          (bodyJson && (bodyJson.message || bodyJson.detail)) ||
          bodyText ||
          `AI generate failed (${aiRes.status})`;
        throw new Error(
          aiRes.status === 429 ||
            /quota|exhausted|resource_exhausted/i.test(serverMessage)
            ? `AI provider quota/exhausted: ${serverMessage}`
            : serverMessage
        );
      }

      const aiInvoice = bodyJson?.data || bodyJson;
      if (!aiInvoice || typeof aiInvoice !== "object") {
        throw new Error("AI returned no invoice data (unexpected response).");
      }

      const aiItems = (Array.isArray(aiInvoice.items) ? aiInvoice.items : []).map(
        (it, idx) => ({
          ...it,
          id: it?.id ? String(it.id) : String(idx + 1),
          description: String(it?.description || "").trim() || "Item & Services",
          qty: Number(it?.qty) >= 0 ? Number(it.qty) : 1,
          unitPrice: Number(it?.unitPrice) >= 0 ? Number(it.unitPrice) : 0,
        })
      );

      if (!aiItems.length) {
        throw new Error(
          "AI did not extract any line items. Include item names and prices and try again."
        );
      }

      const createRes = await fetch(`${API_BASE}/api/invoices`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...aiInvoice, items: aiItems }),
      });

      if (!createRes.ok) {
        const errText = await createRes.text().catch(() => "");
        let errJson = null;
        try {
          errJson = errText ? JSON.parse(errText) : null;
        } catch {}
        throw new Error(
          (errJson && (errJson.message || errJson.detail)) ||
            errText ||
            `Create failed (${createRes.status})`
        );
      }

      const createJson = await createRes.json().catch(() => null);
      const saved = normalizeInvoiceFromServer(createJson?.data || createJson);

      await fetchInvoices();
      setAiOpen(false);
      setNavState(saved.id, saved);
      router.push(`/app/invoices/${encodeURIComponent(saved.id)}/edit`);
    } finally {
      setAiLoading(false);
    }
  }

  const getClientInitial = (client) => {
    const c = normalizeClient(client);
    return c.name ? c.name.charAt(0).toUpperCase() : "C";
  };

  const hasActiveFilters = Boolean(search || status !== "all" || from || to);

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight mb-0">
            Invoice Management
          </h1>
          <p className="text-sm sm:text-sm text-gray-500 mt-0.5 mb-0">
            Search, filter, and manage all your invoices in one place
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="group inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-sm sm:text-sm font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300 hover:shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <GeminiIcon className="w-4 h-4 sm:w-5 sm:h-5 group-hover:scale-110 transition-transform flex-none" />
            <span>Create with AI</span>
          </button>

          <button
            type="button"
            onClick={() => router.push("/app/create-invoice")}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-sm sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-200 active:scale-95 transition-all cursor-pointer"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="p-3 rounded-2xl bg-red-50 border border-red-100 text-red-900 flex flex-wrap items-center justify-between gap-2 text-sm sm:text-sm">
          <div>{error}</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fetchInvoices()}
              className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-sm font-semibold hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
            >
              Retry
            </button>
            {String(error).toLowerCase().includes("unauthorized") && (
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="px-3 py-1.5 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 active:scale-95 transition-all cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      )}

      {/* Responsive Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-5 hover:border-blue-200 hover:shadow-md transition-all">
          <div className="text-xl sm:text-2xl font-extrabold text-gray-900">
            {allInvoices.length}
          </div>
          <div className="text-sm font-medium text-gray-500 mt-0.5">
            Total Invoices
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-5 hover:border-emerald-200 hover:shadow-md transition-all">
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-600">
            {
              allInvoices.filter(
                (inv) => (inv.status || "").toString().toLowerCase() === "paid"
              ).length
            }
          </div>
          <div className="text-sm font-medium text-gray-500 mt-0.5">Paid</div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-5 hover:border-amber-200 hover:shadow-md transition-all">
          <div className="text-xl sm:text-2xl font-extrabold text-amber-600">
            {
              allInvoices.filter((inv) =>
                ["unpaid", "overdue"].includes(
                  (inv.status || "").toString().toLowerCase()
                )
              ).length
            }
          </div>
          <div className="text-sm font-medium text-gray-500 mt-0.5">
            Unpaid / Overdue
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-5 hover:border-gray-300 hover:shadow-md transition-all">
          <div className="text-xl sm:text-2xl font-extrabold text-gray-600">
            {
              allInvoices.filter(
                (inv) => (inv.status || "").toString().toLowerCase() === "draft"
              ).length
            }
          </div>
          <div className="text-sm font-medium text-gray-500 mt-0.5">Drafts</div>
        </div>
      </div>

      {/* Redesigned Responsive Filters & Search Card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <FilterIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-0">
                Filters &amp; Search
              </h2>
            </div>
          </div>
          <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-gray-100 text-sm font-semibold text-gray-600">
            {filtered.length} of {allInvoices.length} shown
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4">
          {/* Search Input */}
          <div className="md:col-span-5">
            <label
              htmlFor="invoice-search"
              className="block text-[0.75em] font-semibold uppercase tracking-wider text-gray-500 mb-1 px-1.5"
            >
              Search Invoices
            </label>
            <div className="relative">
              <SearchIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="invoice-search"
                name="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                onKeyDown={(e) => e.key === "Enter" && setPage(1)}
                placeholder="Client, invoice ID, or email..."
                className="w-full pl-9 pr-3 py-2.5 text-sm sm:text-sm bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
              />
            </div>
          </div>

          {/* Status Select */}
          <div className="md:col-span-3">
            <label
              htmlFor="status-filter"
              className="block text-[0.75em] font-semibold uppercase tracking-wider text-gray-500 mb-1 px-1.5"
            >
              Status
            </label>
            <select
              id="status-filter"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 text-sm sm:text-sm bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-300 transition-all cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Overdue">Overdue</option>
              <option value="Draft">Draft</option>
            </select>
          </div>

          {/* Date Range */}
          <div className="md:col-span-4">
            <label className="block text-[0.75em] font-semibold uppercase tracking-wider text-gray-500 mb-1 px-1.5">
              Date Range
            </label>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
              <input
                id="from-date"
                name="from"
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                aria-label="Start date"
                className="w-full min-w-0 px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              />
              <span className="text-[0.75em] font-semibold text-gray-400">to</span>
              <input
                id="to-date"
                name="to"
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                aria-label="End date"
                className="w-full min-w-0 px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="per-page"
              className="text-sm font-semibold text-gray-500"
            >
              Show
            </label>
            <select
              id="per-page"
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="px-2.5 py-2 text-sm font-semibold bg-gray-50 border border-gray-200 rounded-xl text-gray-800 hover:border-blue-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
            >
              <option value={10}>10 per page</option>
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={() => {
                setSearch("");
                setStatus("all");
                setFrom("");
                setTo("");
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 hover:text-gray-900 active:scale-95 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
            >
              <ResetIcon className="w-4 h-4 " />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => fetchInvoices()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700 active:scale-95 transition-all cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard-Style Responsive Invoices Table */}
      <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-3 sm:px-5 py-2.5 sm:py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-xl font-extrabold text-gray-900 tracking-tight mb-0">
              All Invoices
            </h3>
            <p className="text-sm sm:text-sm text-gray-500 mt-0.5 mb-0">
              Sorted by{" "}
              <span className="font-semibold text-gray-700">{sortBy.key}</span>{" "}
              ·{" "}
              <span className="font-semibold text-gray-700">
                {sortBy.dir === "asc" ? "Ascending" : "Descending"}
              </span>
            </p>
          </div>

          <div className="text-sm text-gray-500 font-medium">
            Showing {filtered.length === 0 ? 0 : startIndex + 1}–
            {Math.min(startIndex + perPage, filtered.length)} of{" "}
            {filtered.length}
          </div>
        </div>

        <div className="w-full">
          <table className="w-full table-auto text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-100 text-[10px] sm:text-[0.8em] font-semibold uppercase tracking-wider text-gray-500 px-2">
                <th
                  onClick={() => handleSort("client")}
                  className="px-3 sm:px-5 py-2 cursor-pointer hover:text-gray-900 select-none transition-colors"
                >
                  <div className="inline-flex items-center gap-1">
                    Client &amp; ID
                    <SortIcon
                      direction={sortBy.key === "client" ? sortBy.dir : "asc"}
                    />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("amount")}
                  className="hidden min-[326px]:table-cell px-2 sm:px-5 py-2 sm:py-3 cursor-pointer hover:text-gray-900 select-none transition-colors"
                >
                  <div className="inline-flex items-center gap-1">
                    Amount
                    <SortIcon
                      direction={sortBy.key === "amount" ? sortBy.dir : "asc"}
                    />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className="hidden sm:table-cell px-4 py-2 sm:px-5 cursor-pointer hover:text-gray-900 select-none transition-colors"
                >
                  <div className="inline-flex items-center gap-1">
                    Status
                    <SortIcon
                      direction={sortBy.key === "status" ? sortBy.dir : "asc"}
                    />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("dueDate")}
                  className="hidden md:table-cell px-4 py-2 sm:px-5 cursor-pointer hover:text-gray-900 select-none transition-colors"
                >
                  <div className="inline-flex items-center gap-1">
                    Due &amp; Created
                    <SortIcon
                      direction={sortBy.key === "dueDate" ? sortBy.dir : "asc"}
                    />
                  </div>
                </th>
                <th className="px-4 py-2 sm:px-5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pageData.map((inv) => {
                const client = normalizeClient(inv.client);
                const clientName = client.name || inv.company || inv.id;
                const clientInitial = getClientInitial(inv.client);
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
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl font-bold text-lg sm:text-lg flex items-center justify-center flex-shrink-0 transition-colors ${avatarColor}`}
                        >
                          {clientInitial}
                        </div>
                        <div className="min-w-0">
                          <div className="text-lg sm:text-lg font-semibold text-gray-800 group-hover:text-blue-700 transition-colors truncate">
                            {clientName}
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-gray-400 leading-tight truncate">
                            {inv.id}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="hidden min-[326px]:table-cell px-2 sm:px-5 py-2 sm:py-3 whitespace-nowrap">
                      <div className="text-lg sm:text-lg font-bold text-gray-900">
                        {formatCurrency(inv.amount || 0, inv.currency)}
                      </div>
                    </td>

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

                    <td className="hidden md:table-cell px-4 sm:px-5 py-3 whitespace-nowrap">
                      <div className="text-sm font-semibold text-gray-800">
                        Due: {inv.dueDate ? formatDate(inv.dueDate) : "—"}
                      </div>
                      <div className="text-[0.75em] text-gray-400 mt-0.5">
                        Created: {formatDateTime(inv.createdAt)}
                      </div>
                    </td>

                    <td
                      className="px-2 sm:px-5 py-2 sm:py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-0.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => openInvoice(inv)}
                          title="View invoice"
                          className="p-1.5 sm:p-1.5 rounded-lg sm:rounded-xl text-gray-600 bg-gray-50 hover:text-blue-600 hover:bg-blue-100 hover:shadow-sm active:scale-95 transition-all cursor-pointer"
                        >
                          <EyeIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(`/app/invoices/${inv.id}/edit`)
                          }
                          title="Edit invoice"
                          className="p-1.5 sm:p-1.5 rounded-lg sm:rounded-xl text-gray-600 bg-gray-50 hover:text-amber-600 hover:bg-amber-100 hover:shadow-sm active:scale-95 transition-all cursor-pointer"
                        >
                          <Pencil className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === inv.id}
                          onClick={() => handleDeleteInvoice(inv)}
                          title="Delete invoice"
                          className="p-1.5 sm:p-1.5 rounded-lg sm:rounded-xl text-gray-600 bg-gray-50 hover:text-red-600 hover:bg-red-100 hover:shadow-sm active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {pageData.length === 0 && !loading && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 sm:px-5 py-8 sm:py-10 text-center"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileTextIcon className="w-8 h-8 text-gray-300" />
                      <div className="text-sm font-medium text-gray-600">
                        No invoices found
                      </div>
                      <p className="text-sm text-gray-400 max-w-xs">
                        Try adjusting your search filters or create a new
                        invoice to get started.
                      </p>
                      <button
                        type="button"
                        onClick={() => router.push("/app/create-invoice")}
                        className="mt-1 px-3.5 py-1.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
                      >
                        Create your first invoice
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 sm:px-5 py-10 text-center text-sm text-gray-500"
                  >
                    Loading invoices...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pageData.length > 0 && (
          <div className="px-3 sm:px-5 py-3 border-t border-gray-100 bg-gray-50/40">
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={(p) => setPage(p)}
            />
          </div>
        )}
      </div>

      {/* AI modal */}
      <AiInvoiceModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        onGenerate={handleGenerateFromAI}
        initialText=""
      />
    </div>
  );
}