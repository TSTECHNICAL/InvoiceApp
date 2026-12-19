"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getNavState, setNavState } from "@/lib/navState";
import {
  ArrowLeft,
  Pencil,
  Printer,
  FileX2,
  Loader2,
  Save,
  AlertCircle,
  CheckCircle2,
  X,
  ArrowRight,
  ReceiptText,
} from "lucide-react";

const API_BASE = "http://localhost:4000";
const PROFILE_ENDPOINT = `${API_BASE}/api/businessProfile/me`;
const INVOICE_ENDPOINT = (id) => `${API_BASE}/api/invoices/${id}`;

function resolveImageUrl(url) {
  if (!url) return null;
  const s = String(url).trim();
  if (s.startsWith("data:") || s.startsWith("blob:")) return s;

  if (/localhost|127\.0\.0\.1/.test(s)) {
    try {
      const parsed = new URL(s);
      return `${API_BASE.replace(/\/+$/, "")}${parsed.pathname}${
        parsed.search || ""
      }${parsed.hash || ""}`;
    } catch {
      const path = s.replace(/^https?:\/\/[^/]+/, "");
      return `${API_BASE.replace(/\/+$/, "")}${path}`;
    }
  }

  if (/^https?:\/\//i.test(s)) return s;
  return `${API_BASE.replace(/\/+$/, "")}/${s.replace(/^\/+/, "")}`;
}

function readJSON(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

const defaultProfile = {
  businessName: "",
  email: "",
  address: "",
  region: "",
  country: "",
  pin: "",
  phone: "",
  taxId: "",
  gst: "",
  stampDataUrl: null,
  signatureDataUrl: null,
  logoDataUrl: null,
  defaultTaxPercent: 0,
  signatureName: "",
  signatureTitle: "",
};

function currencyFmt(amount = 0, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
  } catch {
    return `${currency} ${Number(amount || 0).toFixed(2)}`;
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

function normalizeClient(raw) {
  if (!raw) {
    return {
      name: "",
      email: "",
      address: "",
      region: "",
      country: "",
      pin: "",
      phone: "",
    };
  }
  if (typeof raw === "string") {
    return {
      name: raw,
      email: "",
      address: "",
      region: "",
      country: "",
      pin: "",
      phone: "",
    };
  }
  return {
    name: raw.name ?? raw.company ?? raw.client ?? "",
    email: raw.email ?? raw.emailAddress ?? "",
    address: raw.address ?? raw.street ?? raw.addr ?? raw.clientAddress ?? "",
    region: raw.region ?? raw.state ?? "",
    country: raw.country ?? "",
    pin: raw.pin ?? raw.zip ?? raw.postalCode ?? "",
    phone: raw.phone ?? raw.contact ?? raw.mobile ?? "",
  };
}

/**
 * Joins address parts into a single clean string while deduplicating
 * repeated state, postal code, or country values.
 */
function formatSingleAddress(street, region, country, pin) {
  const seen = new Set();
  const parts = [];

  const pushUnique = (val) => {
    const cleaned = String(val || "").trim();
    if (!cleaned) return;
    const key = cleaned.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(cleaned);
  };

  if (street) {
    String(street)
      .split(",")
      .forEach((seg) => pushUnique(seg));
  }
  pushUnique(region);
  pushUnique(country);
  pushUnique(pin);

  return parts.join(", ");
}

function normalizeInvoiceData(data, fallbackId) {
  if (!data) return null;
  const clientObj = normalizeClient(data.client);
  return {
    ...data,
    id: data.invoiceNumber || data._id || data.id || fallbackId,
    client: clientObj,
    items: Array.isArray(data.items) ? data.items : [],
    currency: (data.currency || "USD").toUpperCase(),
  };
}

export default function InvoicePreview() {
  const { id } = useParams();
  const router = useRouter();
  const { getToken } = useAuth();
  const toast = useToast();

  const invoiceFromState = id ? getNavState(id) : null;
  const [invoice, setInvoice] = useState(() =>
    invoiceFromState ? normalizeInvoiceData(invoiceFromState, id) : null
  );
  const [loadingInvoice, setLoadingInvoice] = useState(
    !invoiceFromState && Boolean(id)
  );
  const [profile, setProfile] = useState(
    () => readJSON("business_profile", defaultProfile) || defaultProfile
  );
  const [profileLoading, setProfileLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null); // { type: "success" | "error", text }

  const prevTitleRef = useRef(
    typeof document !== "undefined" ? document.title : ""
  );

  const obtainToken = useCallback(async () => {
    if (typeof getToken !== "function") return null;
    try {
      let token = await getToken({ template: "default" }).catch(() => null);
      if (!token)
        token = await getToken({ forceRefresh: true }).catch(() => null);
      return token;
    } catch {
      return null;
    }
  }, [getToken]);

  // Fetch invoice by ID when not handed off via navigation state
  useEffect(() => {
    let mounted = true;

    async function fetchInvoice() {
      if (!id || invoiceFromState) return;
      setLoadingInvoice(true);
      try {
        const token = await obtainToken();
        const headers = { Accept: "application/json" };
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(INVOICE_ENDPOINT(encodeURIComponent(id)), {
          method: "GET",
          headers,
        });

        if (res.ok) {
          const json = await res.json().catch(() => null);
          const data = json?.data ?? json ?? null;
          if (mounted && data) {
            setInvoice(normalizeInvoiceData(data, id));
            return;
          }
        }
      } catch (err) {
        console.warn("Error fetching invoice:", err);
      } finally {
        if (mounted) {
          const stored = readJSON("invoices_v1", []) || [];
          const found = stored.find(
            (x) => x && (x.id === id || x._id === id || x.invoiceNumber === id)
          );
          if (found) setInvoice(normalizeInvoiceData(found, id));
          setLoadingInvoice(false);
        }
      }
    }

    fetchInvoice();
    return () => {
      mounted = false;
    };
  }, [id, invoiceFromState, obtainToken]);

  // Fetch business profile for fallback only
  useEffect(() => {
    let mounted = true;

    async function fetchProfile() {
      setProfileLoading(true);
      try {
        const token = await obtainToken();
        if (!token) return;

        const res = await fetch(PROFILE_ENDPOINT, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok || res.status === 204) return;
        const json = await res.json().catch(() => null);
        const data = json?.data ?? json ?? null;

        if (mounted && data && typeof data === "object") {
          const normalized = {
            businessName: data.businessName ?? data.name ?? "",
            email: data.email ?? "",
            address: data.street ?? data.address ?? "",
            region: data.region ?? data.state ?? "",
            country: data.country ?? "",
            pin: data.pin ?? data.zip ?? "",
            phone: data.phone ?? "",
            taxId: data.taxId ?? data.gst ?? "",
            gst: data.gst ?? "",
            stampDataUrl: data.stampUrl ?? data.stampDataUrl ?? null,
            signatureDataUrl:
              data.signatureUrl ?? data.signatureDataUrl ?? null,
            logoDataUrl: data.logoUrl ?? data.logoDataUrl ?? null,
            defaultTaxPercent: Number.isFinite(Number(data.defaultTaxPercent))
              ? Number(data.defaultTaxPercent)
              : 0,
            signatureName: data.signatureOwnerName ?? data.signatureName ?? "",
            signatureTitle:
              data.signatureOwnerTitle ?? data.signatureTitle ?? "",
          };
          setProfile(normalized);
          writeJSON("business_profile", normalized);
        }
      } catch (err) {
        console.warn("Error fetching profile:", err);
      } finally {
        if (mounted) setProfileLoading(false);
      }
    }

    fetchProfile();
    return () => {
      mounted = false;
    };
  }, [obtainToken]);

  // Keep page title clean for PDF export
  useEffect(() => {
    if (!invoice) return;
    const invoiceNumber =
      invoice.invoiceNumber || invoice.id || `invoice-${Date.now()}`;
    const safe = `Invoice-${String(invoiceNumber).replace(
      /[^\w\-_.() ]/g,
      "_"
    )}`;
    const prev = prevTitleRef.current ?? document.title;
    document.title = safe;
    return () => {
      try {
        document.title = prev;
      } catch {}
    };
  }, [invoice]);

  const handlePrint = useCallback(() => {
    const invoiceNumber =
      (invoice && (invoice.invoiceNumber || invoice.id)) ||
      `invoice-${Date.now()}`;
    const safe = `Invoice-${String(invoiceNumber).replace(
      /[^\w\-_.() ]/g,
      "_"
    )}`;
    const prevTitle = document.title;
    document.title = safe;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  }, [invoice]);

  const goToEdit = () => {
    if (!invoice) return;
    const editId = invoice.invoiceNumber || invoice._id || invoice.id || id;
    setNavState(editId, invoice);
    router.push(`/app/invoices/${encodeURIComponent(editId)}/edit`);
  };

  if (!invoice && (loadingInvoice || profileLoading)) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-gray-500">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        <span className="text-sm sm:text-[15px] font-medium">
          Loading invoice preview...
        </span>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center mx-auto">
            <FileX2 className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-0">
            Invoice Not Found
          </h3>
          <p className="text-sm text-gray-500 mb-0">
            The invoice you are looking for does not exist or may have been
            deleted.
          </p>
          <button
            type="button"
            onClick={() => router.push("/app/invoices")}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Invoices</span>
          </button>
        </div>
      </div>
    );
  }

  // ---- Totals Calculation (Subtotal -> Discount -> Tax -> Total) ----
  const items = (Array.isArray(invoice.items) ? invoice.items : []).filter(
    Boolean
  );
  const subtotal = items.reduce(
    (sum, it) => sum + Number(it.qty || 0) * Number(it.unitPrice || 0),
    0
  );

  const discountType = invoice.discountType === "fixed" ? "fixed" : "percent";
  const discountValue = Math.max(0, Number(invoice.discountValue || 0));
  const computedDiscount =
    discountType === "percent"
      ? Math.min(subtotal, (subtotal * Math.min(discountValue, 100)) / 100)
      : Math.min(subtotal, discountValue);

  const discountAmount =
    discountValue > 0
      ? computedDiscount
      : Math.max(0, Number(invoice.discountAmount || 0));

  const discountLabel =
    discountType === "percent"
      ? discountValue > 0
        ? `Discount (${discountValue}%)`
        : "Discount (%)"
      : "Discount (Fixed)";

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxPercent = Number(
    invoice.taxPercent ?? profile.defaultTaxPercent ?? 0
  );
  const tax = (taxableAmount * taxPercent) / 100;
  const total = taxableAmount + tax;

  // ---- Assets ----
  const logo = resolveImageUrl(
    invoice.logoDataUrl ?? invoice.logoUrl ?? profile.logoDataUrl ?? null
  );
  const stamp = resolveImageUrl(
    invoice.stampDataUrl ?? invoice.stampUrl ?? profile.stampDataUrl ?? null
  );
  const signature = resolveImageUrl(
    invoice.signatureDataUrl ??
      invoice.signatureUrl ??
      profile.signatureDataUrl ??
      null
  );

  const signatureName = invoice.signatureName || profile.signatureName || "";
  const signatureTitle = invoice.signatureTitle || profile.signatureTitle || "";

  // ---- Single Source Address Logic (NEVER mixes invoice & profile addresses) ----
  const hasInvoiceFromAddress = Boolean(
    String(invoice.fromAddress || "").trim() ||
      String(invoice.fromRegion || "").trim() ||
      String(invoice.fromCountry || "").trim() ||
      String(invoice.fromPin || "").trim()
  );

  const fromAddressDisplay = hasInvoiceFromAddress
    ? formatSingleAddress(
        invoice.fromAddress,
        invoice.fromRegion,
        invoice.fromCountry,
        invoice.fromPin
      )
    : formatSingleAddress(
        profile.address,
        profile.region,
        profile.country,
        profile.pin
      );

  const client = normalizeClient(invoice.client);
  const clientAddressDisplay = formatSingleAddress(
    client.address,
    client.region,
    client.country,
    client.pin
  );

  const fromEmailDisplay = invoice.fromEmail || profile.email || "";
  const fromPhoneDisplay = invoice.fromPhone || profile.phone || "";
  const taxIdDisplay =
    invoice.fromTaxId || invoice.fromGst || profile.taxId || profile.gst || "";
  const invoiceCurrency = (invoice.currency || "USD").toUpperCase();

  const statusLower = String(invoice.status || "draft").toLowerCase();
  const statusClasses =
    statusLower === "paid"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : statusLower === "overdue"
      ? "bg-red-50 text-red-700 border-red-200"
      : statusLower === "unpaid"
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : "bg-slate-100 text-slate-700 border-slate-200";

  // Save invoice & navigate to Invoices list
  const handleContinueAndSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const token = await obtainToken();
      if (!token) {
        setNotice({
          type: "error",
          text: "Please sign in to save this invoice.",
        });
        return;
      }

      const payload = {
        ...invoice,
        fromEmail: fromEmailDisplay,
        fromPhone: fromPhoneDisplay,
        fromAddress: hasInvoiceFromAddress
          ? invoice.fromAddress || ""
          : profile.address || "",
        fromRegion: hasInvoiceFromAddress
          ? invoice.fromRegion || ""
          : profile.region || "",
        fromCountry: hasInvoiceFromAddress
          ? invoice.fromCountry || ""
          : profile.country || "",
        fromPin: hasInvoiceFromAddress
          ? invoice.fromPin || ""
          : profile.pin || "",
        client,
        items: items.map((it) => ({
          ...it,
          description: it.description?.trim() || "Item & Services",
          qty: Number(it.qty || 0),
          unitPrice: Number(it.unitPrice || 0),
        })),
        discountType,
        discountValue,
        discountAmount,
        taxPercent,
        subtotal,
        tax,
        total,
      };

      const hasExistingServerId = Boolean(invoice._id);
      const endpoint = hasExistingServerId
        ? INVOICE_ENDPOINT(encodeURIComponent(invoice._id))
        : `${API_BASE}/api/invoices`;
      const method = hasExistingServerId ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.message || `Save failed (${res.status})`);
      }
      toast.success(
        hasExistingServerId
          ? "Invoice updated successfully."
          : "Invoice saved successfully."
      );
      router.push("/app/invoices");
    } catch (err) {
      toast.error(err?.message || "Failed to save invoice.");
      setNotice({
        type: "error",
        text: err?.message || "Failed to save invoice. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-full overflow-x-clip space-y-4 sm:space-y-5 pb-10">
      {/* A4 Portrait Print Rules */}
      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 10mm;
        }
        @media print {
          html,
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 210mm !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #print-area,
          #print-area * {
            visibility: visible !important;
          }
          #print-area {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 190mm !important;
            max-width: 190mm !important;
            min-height: 277mm !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Top Action Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => router.push("/app/invoices")}
            title="Back to invoices"
            className="mt-0.5 p-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight mb-0 leading-tight">
              Invoice Preview
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5 mb-0 truncate">
              Receipt no:{" "}
              <span className="font-semibold text-gray-700">
                {invoice.invoiceNumber || invoice.id}
              </span>
            </p>
          </div>
        </div>

        {/* Responsive Action Buttons: 2-col + full-width primary on mobile, single row on sm+ */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={goToEdit}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 active:scale-95 transition-all cursor-pointer"
          >
            <Pencil className="w-4 h-4 flex-shrink-0" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl text-sm font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300 active:scale-95 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 flex-shrink-0" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            onClick={handleContinueAndSave}
            disabled={saving}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-200 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            ) : (
              <Save className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{saving ? "Saving..." : "Continue & Save"}</span>
            {!saving && <ArrowRight className="w-4 h-4 flex-shrink-0" />}
          </button>
        </div>
      </div>

      {/* Inline Status Notice */}
      {notice && (
        <div
          role="alert"
          className={`no-print flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-sm font-medium ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            )}
            <span className="break-words">{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Fluid Responsive Sheet (Auto-adjusts to mobile/tablet/desktop with ZERO horizontal scroll) */}
      <div
        id="print-area"
        className="mx-auto w-full max-w-[210mm] md:min-h-[260mm] lg:min-h-[297mm] bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col justify-between transition-all"
      >
        <div>
          {/* Top Accent Bar */}
          <div className="h-2 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500" />

          <div className="p-4 sm:p-7 md:p-10 space-y-5 sm:space-y-7">
            {/* Header: Invoice From + Logo (Left) | Title & Dates (Right) */}
            <div className="flex flex-col sm:flex-row print:flex-row sm:items-start print:items-start justify-between gap-5 pb-5 sm:pb-6 border-b border-gray-200">
              <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
                {logo && (
                  <div
                    className="flex-shrink-0 rounded-xl border border-gray-200 bg-white p-1.5 flex items-center justify-center overflow-hidden"
                    style={{ width: "64px", height: "64px" }}
                  >
                    <img
                      src={logo}
                      alt="Company Logo"
                      style={{
                        maxWidth: "52px",
                        maxHeight: "52px",
                        width: "auto",
                        height: "auto",
                        objectFit: "contain",
                        display: "block",
                      }}
                      onError={(e) => {
                        e.currentTarget.parentElement.style.display = "none";
                      }}
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                    Invoice From
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-gray-900 leading-tight break-words">
                    {invoice.fromBusinessName || profile.businessName || "—"}
                  </div>
                  <div className="text-xs sm:text-[13px] text-gray-600 space-y-0.5 pt-1 break-words">
                    {fromAddressDisplay && (
                      <div>
                        <span className="font-semibold text-gray-800">
                          Address :
                        </span>{" "}
                        {fromAddressDisplay}
                      </div>
                    )}
                    {fromEmailDisplay && (
                      <div className="break-all sm:break-normal">
                        <span className="font-semibold text-gray-800">
                          Email :
                        </span>{" "}
                        {fromEmailDisplay}
                      </div>
                    )}
                    {fromPhoneDisplay && (
                      <div>
                        <span className="font-semibold text-gray-800">
                          Phone No :
                        </span>{" "}
                        {fromPhoneDisplay}
                      </div>
                    )}
                    {taxIdDisplay && (
                      <div>
                        <span className="font-semibold text-gray-800">
                          Tax ID :
                        </span>{" "}
                        {taxIdDisplay}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:items-end print:items-end text-left sm:text-right print:text-right flex-shrink-0 pt-4 sm:pt-0 print:pt-0 border-t sm:border-t-0 print:border-t-0 border-gray-100 space-y-1.5">
                <div className="text-2xl sm:text-3xl font-black tracking-tight text-blue-600 leading-none">
                  INVOICE
                </div>
                <div className="text-sm font-bold text-gray-700 break-all">
                  {invoice.invoiceNumber || invoice.id}
                </div>
                <div className="pt-1.5 space-y-1 text-xs sm:text-[13px] w-full sm:w-auto">
                  <div className="flex justify-between sm:justify-end print:justify-end items-center gap-3">
                    <span className="text-gray-500">Issue Date:</span>
                    <span className="font-semibold text-gray-900">
                      {invoice.issueDate ? formatDate(invoice.issueDate) : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between sm:justify-end print:justify-end items-center gap-3">
                    <span className="text-gray-500">Due Date:</span>
                    <span className="font-semibold text-gray-900">
                      {invoice.dueDate ? formatDate(invoice.dueDate) : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between sm:justify-end print:justify-end items-center gap-3 pt-1">
                    <span className="text-gray-500">Status:</span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusClasses}`}
                    >
                      {statusLower.charAt(0).toUpperCase() +
                        statusLower.slice(1)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bill To Band */}
            <div className="bg-slate-50/80 rounded-xl border border-slate-100 p-4 flex flex-col sm:flex-row print:flex-row sm:items-start print:items-start justify-between gap-4">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  Bill To
                </div>
                <div className="text-base font-bold text-gray-900 break-words">
                  {client.name || "Client Name"}
                </div>
                <div className="text-xs sm:text-[13px] text-gray-600 space-y-0.5 pt-0.5 break-words">
                  <div className="break-all sm:break-normal">
                    <span className="font-semibold text-gray-800">
                      Email :
                    </span>{" "}
                    {client.email || "—"}
                  </div>
                  <div>
                    <span className="font-semibold text-gray-800">
                      Address :
                    </span>{" "}
                    {clientAddressDisplay || "—"}
                  </div>
                  <div>
                    <span className="font-semibold text-gray-800">
                      Phone No :
                    </span>{" "}
                    {client.phone || "—"}
                  </div>
                </div>
              </div>

              <div className="flex sm:flex-col print:flex-col justify-between items-center sm:items-end print:items-end pt-3 sm:pt-0 print:pt-0 border-t sm:border-t-0 print:border-t-0 border-slate-200 flex-shrink-0 text-xs sm:text-[13px] text-gray-600">
                <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400 sm:mb-1 print:mb-1">
                  Currency
                </div>
                <div className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm font-bold text-gray-900">
                  {invoiceCurrency}
                </div>
              </div>
            </div>

            {/* Line Items: Mobile Cards (no scroll view!) */}
            <div className="sm:hidden print:hidden space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-gray-500 px-1">
                <span>Items &amp; Services</span>
                <span>{items.length} total</span>
              </div>

              {items.length ? (
                items.map((it, idx) => {
                  const rowTotal =
                    Number(it.qty || 0) * Number(it.unitPrice || 0);
                  return (
                    <div
                      key={it.id || idx}
                      className="rounded-xl border border-gray-200 bg-white p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 text-slate-600 text-xs font-bold flex-shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-semibold text-gray-900 break-words leading-snug">
                            {it.description?.trim() || "Item & Services"}
                          </span>
                        </div>
                        <span className="text-sm font-extrabold text-gray-900 whitespace-nowrap">
                          {currencyFmt(rowTotal, invoiceCurrency)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-gray-500 pt-1.5 border-t border-gray-100">
                        <span>
                          Qty:{" "}
                          <strong className="text-gray-800">
                            {it.qty ?? 0}
                          </strong>
                        </span>
                        <span>
                          Unit Price:{" "}
                          <strong className="text-gray-800">
                            {currencyFmt(it.unitPrice, invoiceCurrency)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-gray-200 py-6 text-center text-sm text-gray-400">
                  No items added to this invoice
                </div>
              )}
            </div>

            {/* Line Items: Tablet / Desktop / Print Table */}
            <div className="hidden sm:block print:block w-full rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full table-auto border-collapse text-left">
                <thead>
                  <tr className="bg-slate-800 text-white text-[0.75em] font-bold uppercase tracking-wider">
                    <th className="py-2 px-3 w-20 text-center">Sr no.</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 w-20 text-right">Qty</th>
                    <th className="py-2.5 px-3 w-32 text-right">Unit Price</th>
                    <th className="py-2.5 px-3 w-32 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-[13px]">
                  {items.length ? (
                    items.map((it, idx) => (
                      <tr
                        key={it.id || idx}
                        className={
                          idx % 2 === 1 ? "bg-gray-50/50" : "bg-white"
                        }
                      >
                        <td className="py-2.5 px-3 text-center text-gray-500 font-semibold">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-gray-900 break-words">
                          {it.description?.trim() || "Item & Services"}
                        </td>
                        <td className="py-2.5 px-3 text-right text-gray-700 whitespace-nowrap">
                          {it.qty ?? 0}
                        </td>
                        <td className="py-2.5 px-3 text-right text-gray-700 whitespace-nowrap">
                          {currencyFmt(it.unitPrice, invoiceCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-gray-900 whitespace-nowrap">
                          {currencyFmt(
                            Number(it.qty || 0) * Number(it.unitPrice || 0),
                            invoiceCurrency
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-sm text-gray-400"
                      >
                        No items added to this invoice
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Notes & Totals Summary */}
            <div className="grid grid-cols-1 md:grid-cols-12 print:grid-cols-12 gap-4 sm:gap-6 items-start">
              <div className="md:col-span-7 print:col-span-7 order-2 md:order-1 print:order-1">
                {invoice.notes && (
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
                      Notes / Payment Terms
                    </div>
                    <div className="text-xs sm:text-[13px] text-gray-700 whitespace-pre-line leading-relaxed break-words">
                      {invoice.notes}
                    </div>
                  </div>
                )}
              </div>

              <div className="md:col-span-5 print:col-span-5 order-1 md:order-2 print:order-2 bg-gray-50 rounded-xl border border-gray-200 p-4 space-y-2 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-semibold text-gray-900 whitespace-nowrap">
                    {currencyFmt(subtotal, invoiceCurrency)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-emerald-700">
                  <span>{discountLabel}</span>
                  <span className="font-semibold whitespace-nowrap">
                    {discountAmount > 0 ? "-" : ""}
                    {currencyFmt(discountAmount, invoiceCurrency)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-600">Tax ({taxPercent}%)</span>
                  <span className="font-semibold text-gray-900 whitespace-nowrap">
                    {currencyFmt(tax, invoiceCurrency)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-300 text-base font-extrabold">
                  <span className="text-gray-900">Total</span>
                  <span className="text-blue-600 whitespace-nowrap">
                    {currencyFmt(total, invoiceCurrency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Signature & Stamp Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-6 pt-4 sm:pt-6 items-start sm:items-end print:items-end">
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  Authorized Signature
                </div>
                {signature ? (
                  <div className="space-y-1">
                    <div className="flex items-end" style={{ height: "46px" }}>
                      <img
                        src={signature}
                        alt="Authorized Signature"
                        style={{
                          maxHeight: "42px",
                          maxWidth: "145px",
                          width: "auto",
                          height: "auto",
                          objectFit: "contain",
                          display: "block",
                        }}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    </div>
                    <div className="w-44 border-t border-gray-300 pt-1">
                      {signatureName && (
                        <div className="text-xs font-bold text-gray-900">
                          {signatureName}
                        </div>
                      )}
                      {signatureTitle && (
                        <div className="text-[11px] text-gray-500">
                          {signatureTitle}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="h-14 w-44 rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-xs text-gray-400">
                    No Signature
                  </div>
                )}
              </div>

              <div className="space-y-1.5 flex flex-col items-start sm:items-end print:items-end">
                <div className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  Company Stamp
                </div>
                {stamp ? (
                  <div
                    className="flex items-center justify-center"
                    style={{ height: "72px", width: "72px" }}
                  >
                    <img
                      src={stamp}
                      alt="Company Stamp"
                      style={{
                        maxHeight: "70px",
                        maxWidth: "70px",
                        width: "auto",
                        height: "auto",
                        objectFit: "contain",
                        display: "block",
                      }}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </div>
                ) : (
                  <div className="h-16 w-16 rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-[11px] text-gray-400">
                    No Stamp
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Redesigned Invoice Footer */}
        <div className="px-4 sm:px-7 md:px-10 py-4 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-2 text-center sm:text-left print:text-left">
          <div className="text-xs text-gray-600 leading-relaxed">
            {invoice.terms ||
              invoice.footnote ||
              "Thank you for your business. We appreciate your trust in our services."}
          </div>
          <div className="inline-flex items-center justify-center sm:justify-end gap-1.5 text-[11px] font-medium text-gray-400 whitespace-nowrap flex-shrink-0">
            <ReceiptText className="w-3.5 h-3.5 text-blue-500" />
            <span>PromptToInvoice</span>
            <span>•</span>
            <span>{formatDate(new Date())}</span>
          </div>
        </div>
      </div>
    </div>
  );
}