"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getNavState, setNavState } from "@/lib/navState";
import AiInvoiceModal from "@/components/AiInvoiceModal";
import GeminiIcon from "@/components/GeminiIcon";
import { useToast } from "@/context/ToastContext";

import {
  ArrowLeft,
  Eye,
  Plus,
  Save,
  Trash2,
  Upload,
  FileText,
  Building2,
  User,
  Percent,
  DollarSign,
  Image as ImageIcon,
  AlertCircle,
  X,
} from "lucide-react";

const API_BASE = "http://localhost:4000";

export const CURRENCIES = [
  { code: "AUD", label: "AUD (Australian dollar)" },
  { code: "AED", label: "AED (UAE dirham)" },
  { code: "CAD", label: "CAD (Canadian dollar)" },
  { code: "CHF", label: "CHF (Swiss franc)" },
  { code: "CNY", label: "CNY/RMB (Chinese yuan)" },
  { code: "EUR", label: "EUR (Euro)" },
  { code: "GBP", label: "GBP (British pound)" },
  { code: "HKD", label: "HKD (Hong Kong dollar)" },
  { code: "INR", label: "INR (Indian rupee)" },
  { code: "JPY", label: "JPY (Japanese yen)" },
  { code: "NZD", label: "NZD (New Zealand dollar)" },
  { code: "PHP", label: "PHP (Philippine peso)" },
  { code: "SGD", label: "SGD (Singapore dollar)" },
  { code: "USD", label: "USD (United States dollar)" },
];

function uid() {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
  } catch {}
  return Math.random().toString(36).slice(2, 9);
}

function currencyFmt(amount = 0, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(Number(amount) || 0);
  } catch {
    return `${currency} ${(Number(amount) || 0).toFixed(2)}`;
  }
}

function computeTotals(
  items = [],
  taxPercent = 0,
  discountType = "percent",
  discountValue = 0
) {
  const safe = Array.isArray(items) ? items.filter(Boolean) : [];
  const subtotal = safe.reduce(
    (s, it) => s + (parseFloat(it.qty) || 0) * (parseFloat(it.unitPrice) || 0),
    0
  );

  const normalizedType = discountType === "fixed" ? "fixed" : "percent";
  const rawDiscount = Math.max(0, parseFloat(discountValue) || 0);
  const discountAmount =
    normalizedType === "percent"
      ? Math.min(subtotal, (subtotal * Math.min(rawDiscount, 100)) / 100)
      : Math.min(subtotal, rawDiscount);

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const tax = (taxableAmount * (parseFloat(taxPercent) || 0)) / 100;
  const total = taxableAmount + tax;

  return { subtotal, discountAmount, taxableAmount, tax, total };
}

function extractCleanStreet(rawStreet, region, pin, country) {
  if (!rawStreet) return "";
  const extras = new Set(
    [region, pin, country]
      .map((v) => String(v || "").trim().toLowerCase())
      .filter(Boolean)
  );
  if (extras.size === 0) return String(rawStreet).trim();

  const parts = String(rawStreet)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  while (parts.length > 1 && extras.has(parts[parts.length - 1].toLowerCase())) {
    parts.pop();
  }
  return parts.join(", ");
}

function resolveImageUrl(url) {
  if (!url) return null;
  const s = String(url).trim();
  if (s.startsWith("data:") || s.startsWith("blob:")) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return `${API_BASE.replace(/\/+$/, "")}/${s.replace(/^\/+/, "")}`;
}

function normalizeInvoiceFromServer(inv = {}) {
  const id = inv.invoiceNumber || inv.id || inv._id || String(inv._id || "");
  const amount =
    inv.total ??
    inv.amount ??
    (inv.subtotal !== undefined ? inv.subtotal + (inv.tax ?? 0) : 0);

  return {
    ...inv,
    id,
    amount: Number(amount || 0),
    currency: (inv?.currency || "USD").toUpperCase(),
    logoDataUrl: resolveImageUrl(inv.logoDataUrl ?? inv.logoUrl ?? inv.logo ?? null),
    stampDataUrl: resolveImageUrl(inv.stampDataUrl ?? inv.stampUrl ?? inv.stamp ?? null),
    signatureDataUrl: resolveImageUrl(
      inv.signatureDataUrl ?? inv.signatureUrl ?? inv.signature ?? null
    ),
  };
}

function unwrapAiInvoice(bodyJson) {
  let obj = bodyJson?.data ?? bodyJson;
  if (
    obj &&
    typeof obj === "object" &&
    obj.data &&
    typeof obj.data === "object" &&
    !Array.isArray(obj.items) &&
    !obj.client
  ) {
    obj = obj.data;
  }
  return obj;
}

function FieldError({ message }) {
  if (!message) return null;
  return (
    <p className="mt-1 text-xs font-semibold text-red-600 flex items-center gap-1 leading-snug">
      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export default function CreateInvoice() {
  const router = useRouter();
  const { id } = useParams();
  const invoiceFromState = id ? getNavState(id) : null;
  const isEditing = Boolean(id && id !== "new");
  const { getToken, isSignedIn } = useAuth();
  const toast = useToast();

  const obtainToken = useCallback(async () => {
    if (typeof getToken !== "function") return null;
    try {
      let token = await getToken({ template: "default" }).catch(() => null);
      if (!token) token = await getToken({ forceRefresh: true }).catch(() => null);
      return token;
    } catch {
      return null;
    }
  }, [getToken]);

  const buildDefaultInvoice = () => ({
    id: uid(),
    invoiceNumber: "",
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    fromBusinessName: "",
    fromEmail: "",
    fromAddress: "",
    fromRegion: "",
    fromCountry: "",
    fromPin: "",
    fromPhone: "",
    fromTaxId: "",
    client: {
      name: "",
      email: "",
      address: "",
      region: "",
      country: "",
      pin: "",
      phone: "",
    },
    items: [{ id: uid(), description: "", qty: "1", unitPrice: "" }],
    currency: "USD",
    status: "draft",
    logoDataUrl: null,
    stampDataUrl: null,
    signatureDataUrl: null,
    signatureName: "",
    signatureTitle: "",
    taxPercent: 0,
    discountType: "percent",
    discountValue: 0,
    notes: "",
  });

  const [invoice, setInvoice] = useState(buildDefaultInvoice);
  const [items, setItems] = useState(invoice.items);
  const [loading, setLoading] = useState(false);

  // AI modal state
  const [aiOpen, setAiOpen] = useState(false);
  const [, setAiLoading] = useState(false);

  // Inline validation error map & API error banner
  const [fieldErrors, setFieldErrors] = useState({});
  const [bannerError, setBannerError] = useState(null);

  const fieldRefs = useRef({});
  const registerRef = (key, slot = "default") => (el) => {
    if (!fieldRefs.current[key]) fieldRefs.current[key] = {};
    if (el) {
      fieldRefs.current[key][slot] = el;
    } else {
      delete fieldRefs.current[key][slot];
    }
  };

  const focusField = useCallback((key) => {
    if (!key) return;
    const entry = fieldRefs.current[key];
    if (!entry) return;
    const candidates = Object.values(entry).filter(Boolean);
    const target =
      candidates.find((el) => el.offsetParent !== null) || candidates[0];
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        try {
          target.focus({ preventScroll: true });
        } catch {
          target.focus();
        }
      }, 150);
    }
  }, []);

  const clearFieldError = useCallback((key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      if (Object.keys(next).length === 0) setBannerError(null);
      return next;
    });
  }, []);

  const updateInvoiceField = (field, value) => {
    setInvoice((inv) => ({ ...inv, [field]: value }));
    clearFieldError(field);
  };

  const updateClient = (field, value) => {
    setInvoice((inv) => ({
      ...inv,
      client: { ...(inv.client || {}), [field]: value },
    }));
    clearFieldError(`client.${field}`);
  };

  const updateItem = (idx, key, value) => {
    const next = items.slice();
    const it = { ...(next[idx] || {}) };
    if (key === "description") {
      it.description = value;
    } else {
      const cleaned = String(value).replace(/[^0-9.]/g, "");
      const parts = cleaned.split(".");
      it[key] =
        parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
    }
    next[idx] = it;
    setItems(next);
    setInvoice((inv) => ({ ...inv, items: next }));
    clearFieldError(`items.${idx}.${key}`);
  };

  const addItem = () => {
    const next = [
      ...items,
      { id: uid(), description: "", qty: "1", unitPrice: "" },
    ];
    setItems(next);
    setInvoice((inv) => ({ ...inv, items: next }));
    clearFieldError("items");
  };

  const removeItem = (idx) => {
    const next = items.filter((_, i) => i !== idx);
    setItems(next);
    setInvoice((inv) => ({ ...inv, items: next }));
    setFieldErrors((prev) => {
      const copy = { ...prev };
      Object.keys(copy).forEach((k) => {
        if (k.startsWith("items.")) delete copy[k];
      });
      return copy;
    });
  };

  const handleImageUpload = (file, kind) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ({ target }) => {
      if (target?.result) updateInvoiceField(`${kind}DataUrl`, target.result);
    };
    reader.readAsDataURL(file);
  };

  const normalizeItemsForSubmit = (list = []) =>
    list.map((it) => ({
      ...it,
      description: it.description?.trim() || "Item & Services",
      qty: parseFloat(it.qty),
      unitPrice: parseFloat(it.unitPrice),
    }));

  const validateInvoice = (itemsToValidate) => {
    const errorMap = {};
    let firstKey = null;

    const addErr = (key, message) => {
      if (!errorMap[key]) errorMap[key] = message;
      if (!firstKey) firstKey = key;
    };

    // Invoice Details
    if (!invoice.issueDate?.trim()) addErr("issueDate", "Date required");
    if (!invoice.currency?.trim()) addErr("currency", "Select a currency.");

    // Bill From
    if (!invoice.fromBusinessName?.trim())
      addErr("fromBusinessName", "Business name required");
    if (!invoice.fromEmail?.trim())
      addErr("fromEmail", "Enter an email address");
    if (!invoice.fromAddress?.trim()) addErr("fromAddress", "Address required");
    if (!invoice.fromRegion?.trim())
      addErr("fromRegion", "Region/State is required");
    if (!invoice.fromCountry?.trim()) addErr("fromCountry", "Country required");
    if (!invoice.fromPin?.trim()) addErr("fromPin", "Field required");
    if (!invoice.fromPhone?.trim())
      addErr("fromPhone", "Phone number required");

    // Bill To
    if (!invoice.client?.name?.trim())
      addErr("client.name", "Client name required");
    if (!invoice.client?.email?.trim())
      addErr("client.email", "Enter an email address");
    if (!invoice.client?.address?.trim())
      addErr("client.address", "Enter a valid address");
    if (!invoice.client?.region?.trim())
      addErr("client.region", "Region/State is required");
    if (!invoice.client?.country?.trim())
      addErr("client.country", "Country required");
    if (!invoice.client?.pin?.trim()) addErr("client.pin", "Field required");

    // Items & Services
    if (!itemsToValidate || itemsToValidate.length === 0) {
      addErr("items", "Add at least one item or service.");
    } else {
      itemsToValidate.forEach((it, idx) => {
        const qtyStr = String(it.qty ?? "").trim();
        if (qtyStr === "" || Number.isNaN(parseFloat(qtyStr))) {
          addErr(`items.${idx}.qty`, "Field is empty.");
        } else if (parseFloat(qtyStr) < 0) {
          addErr(`items.${idx}.qty`, "Cannot be negative.");
        }

        const priceStr = String(it.unitPrice ?? "").trim();
        if (priceStr === "" || Number.isNaN(parseFloat(priceStr))) {
          addErr(`items.${idx}.unitPrice`, "Unit Price required");
        } else if (parseFloat(priceStr) < 0) {
          addErr(`items.${idx}.unitPrice`, "Cannot be negative.");
        }
      });
    }

    return { errorMap, count: Object.keys(errorMap).length, firstKey };
  };

  const hydrateInvoiceObject = (data) => {
    const defaults = buildDefaultInvoice();
    const rawClient = data.client && typeof data.client === "object" ? data.client : {};
    const fromRegion = data.fromRegion || "";
    const fromCountry = data.fromCountry || "";
    const fromPin = data.fromPin || "";
    const clientRegion = rawClient.region || "";
    const clientCountry = rawClient.country || "";
    const clientPin = rawClient.pin || "";

    return {
      ...defaults,
      ...data,
      id: data._id ?? data.id ?? defaults.id,
      fromAddress: extractCleanStreet(
        data.fromAddress || "",
        fromRegion,
        fromPin,
        fromCountry
      ),
      fromRegion,
      fromCountry,
      fromPin,
      client: {
        ...defaults.client,
        ...rawClient,
        address: extractCleanStreet(
          rawClient.address || "",
          clientRegion,
          clientPin,
          clientCountry
        ),
        region: clientRegion,
        country: clientCountry,
        pin: clientPin,
      },
      discountType: data.discountType === "fixed" ? "fixed" : "percent",
      discountValue: data.discountValue ?? 0,
      logoDataUrl: resolveImageUrl(data.logoDataUrl ?? data.logoUrl ?? null),
      stampDataUrl: resolveImageUrl(data.stampDataUrl ?? data.stampUrl ?? null),
      signatureDataUrl: resolveImageUrl(
        data.signatureDataUrl ?? data.signatureUrl ?? null
      ),
    };
  };

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      if (invoiceFromState) {
        if (mounted) {
          setInvoice(hydrateInvoiceObject(invoiceFromState));
          if (Array.isArray(invoiceFromState.items)) {
            setItems(
              invoiceFromState.items.map((it) => ({
                ...it,
                qty:
                  it.qty === undefined || it.qty === null ? "" : String(it.qty),
                unitPrice:
                  it.unitPrice === undefined || it.unitPrice === null
                    ? ""
                    : String(it.unitPrice),
              }))
            );
          }
        }
        return;
      }

      if (isEditing) {
        setLoading(true);
        try {
          const token = await obtainToken();
          const headers = { Accept: "application/json" };
          if (token) headers.Authorization = `Bearer ${token}`;
          const res = await fetch(
            `${API_BASE}/api/invoices/${encodeURIComponent(id)}`,
            { headers }
          );
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const data = json?.data || json;
            if (data && mounted) {
              setInvoice(hydrateInvoiceObject(data));
              setItems(
                (data.items || []).map((it) => ({
                  ...it,
                  qty:
                    it.qty === undefined || it.qty === null
                      ? ""
                      : String(it.qty),
                  unitPrice:
                    it.unitPrice === undefined || it.unitPrice === null
                      ? ""
                      : String(it.unitPrice),
                }))
              );
            }
          }
        } finally {
          if (mounted) setLoading(false);
        }
      } else if (isSignedIn) {
        const token = await obtainToken();
        if (!token) return;
        const res = await fetch(`${API_BASE}/api/businessProfile/me`, {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null);
        if (res && res.ok && res.status !== 204) {
          const json = await res.json().catch(() => null);
          const p = json?.data;
          if (p && mounted) {
            setInvoice((prev) => ({
              ...prev,
              fromBusinessName: prev.fromBusinessName || p.businessName || "",
              fromEmail: prev.fromEmail || p.email || "",
              fromAddress: prev.fromAddress || p.street || p.address || "",
              fromRegion: prev.fromRegion || p.region || p.state || "",
              fromCountry: prev.fromCountry || p.country || "",
              fromPin: prev.fromPin || p.pin || "",
              fromPhone: prev.fromPhone || p.phone || "",
              fromTaxId: prev.fromTaxId || p.taxId || p.gst || "",
              taxPercent: prev.taxPercent || p.defaultTaxPercent || 0,
              logoDataUrl: prev.logoDataUrl || resolveImageUrl(p.logoUrl),
              stampDataUrl: prev.stampDataUrl || resolveImageUrl(p.stampUrl),
              signatureDataUrl:
                prev.signatureDataUrl || resolveImageUrl(p.signatureUrl),
              signatureName: prev.signatureName || p.signatureOwnerName || "",
              signatureTitle: prev.signatureTitle || p.signatureOwnerTitle || "",
            }));
          }
        }
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEditing, isSignedIn, obtainToken]);

  const totals = computeTotals(
    items,
    invoice.taxPercent,
    invoice.discountType,
    invoice.discountValue
  );

  const handleSave = async () => {
    const validation = validateInvoice(items);
    if (validation.count > 0) {
      setFieldErrors(validation.errorMap);
      focusField(validation.firstKey);
      return;
    }

    setFieldErrors({});
    setBannerError(null);
    setLoading(true);
    try {
      const normalizedItems = normalizeItemsForSubmit(items);
      const finalTotals = computeTotals(
        normalizedItems,
        invoice.taxPercent,
        invoice.discountType,
        invoice.discountValue
      );

      // Keep every address field strictly separate
      const prepared = {
        ...invoice,
        fromAddress: (invoice.fromAddress || "").trim(),
        fromRegion: (invoice.fromRegion || "").trim(),
        fromCountry: (invoice.fromCountry || "").trim(),
        fromPin: (invoice.fromPin || "").trim(),
        client: {
          ...invoice.client,
          address: (invoice.client?.address || "").trim(),
          region: (invoice.client?.region || "").trim(),
          country: (invoice.client?.country || "").trim(),
          pin: (invoice.client?.pin || "").trim(),
        },
        items: normalizedItems,
        taxPercent: parseFloat(invoice.taxPercent) || 0,
        discountType: invoice.discountType === "fixed" ? "fixed" : "percent",
        discountValue: Math.max(0, parseFloat(invoice.discountValue) || 0),
        discountAmount: finalTotals.discountAmount,
        subtotal: finalTotals.subtotal,
        tax: finalTotals.tax,
        total: finalTotals.total,
      };

      const endpoint =
        isEditing && invoice.id
          ? `${API_BASE}/api/invoices/${encodeURIComponent(invoice.id)}`
          : `${API_BASE}/api/invoices`;
      const token = await obtainToken();
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(endpoint, {
        method: isEditing ? "PUT" : "POST",
        headers,
        body: JSON.stringify(prepared),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.message || `Save failed (${res.status})`);
      }
      toast.success(
        isEditing
          ? "Invoice updated successfully."
          : "Invoice created successfully."
      );
      router.push("/app/invoices");
    } catch (err) {
      toast.error(err?.message || "Failed to save invoice.");
      setBannerError(
        err?.message || "Failed to save invoice. Please try again."
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = () => {
    const validation = validateInvoice(items);
    if (validation.count > 0) {
      setFieldErrors(validation.errorMap);
      focusField(validation.firstKey);
      return;
    }

    setFieldErrors({});
    setBannerError(null);
    const normalizedItems = normalizeItemsForSubmit(items);
    const finalTotals = computeTotals(
      normalizedItems,
      invoice.taxPercent,
      invoice.discountType,
      invoice.discountValue
    );

    setNavState(invoice.id, {
      ...invoice,
      discountType: invoice.discountType === "fixed" ? "fixed" : "percent",
      discountValue: Math.max(0, parseFloat(invoice.discountValue) || 0),
      items: normalizedItems,
      ...finalTotals,
    });
    router.push(`/app/invoices/${encodeURIComponent(invoice.id)}/preview`);
  };

  const openAiModal = () => {
    if (!isSignedIn) {
      router.push("/login");
      return;
    }
    setBannerError(null);
    setAiOpen(true);
  };

  // Auth-gated AI invoice generation
  async function handleGenerateFromAI(rawText) {
    setAiLoading(true);
    setBannerError(null);
    try {
      const token = await obtainToken();
      if (!token) {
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
        const fullMsg =
          aiRes.status === 429 ||
          /quota|exhausted|resource_exhausted/i.test(serverMessage)
            ? `AI provider quota/exhausted: ${serverMessage}`
            : serverMessage;
        setBannerError(fullMsg);
        throw new Error(fullMsg);
      }

      const aiInvoice = unwrapAiInvoice(bodyJson);
      if (!aiInvoice || typeof aiInvoice !== "object") {
        throw new Error("AI returned no invoice data.");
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

      const errText = !createRes.ok ? await createRes.text().catch(() => "") : "";
      if (!createRes.ok) {
        let errJson = null;
        try {
          errJson = errText ? JSON.parse(errText) : null;
        } catch {}
        const errMsg =
          (errJson && (errJson.message || errJson.detail)) ||
          errText ||
          `Create failed (${createRes.status})`;
        setBannerError(errMsg);
        throw new Error(errMsg);
      }

      const createJson = await createRes.json().catch(() => null);
      const saved = normalizeInvoiceFromServer(createJson?.data || createJson);

      setAiOpen(false);
      setNavState(saved.id, saved);
      toast.success("AI invoice created and ready to edit.");
      router.push(`/app/invoices/${encodeURIComponent(saved.id)}/edit`);
    } finally {
      setAiLoading(false);
    }
  }

  const getInputCls = (hasError) =>
    hasError
      ? "w-full min-w-0 px-3 sm:px-3.5 py-2.5 text-[1em] sm:text-base bg-red-50/70 border-2 border-red-500 rounded-xl text-red-900 placeholder:text-red-400 focus:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-600 transition-all"
      : "w-full min-w-0 px-3 sm:px-3.5 py-2.5 text-[1em] sm:text-base bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all";

  const getLabelCls = (hasError) =>
    hasError
      ? "block text-xs sm:text-[13px] font-bold uppercase tracking-wider text-red-600 mb-1.5"
      : "block text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-gray-600 mb-1.5";

  const hasRowError = (idx) =>
    Boolean(
      fieldErrors[`items.${idx}.qty`] || fieldErrors[`items.${idx}.unitPrice`]
    );

  return (
    <div className="w-full space-y-4 sm:space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => router.push("/app/invoices")}
            title="Back to invoices"
            className="mt-0.5 p-2.5 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-gray-900 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[28px] font-extrabold text-gray-900 tracking-tight mb-0 leading-tight">
              {isEditing ? "Edit Invoice" : "Create New Invoice"}
            </h1>
            <p className="text-sm sm:text-base text-gray-500 mt-0.5 mb-0">
              Fill in invoice details, currency, discount, and line items
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={openAiModal}
            className="group col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[1em] sm:text-base font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300 hover:shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <GeminiIcon className="w-5 h-5 group-hover:scale-110 transition-transform flex-none" />
            <span>Create with AI</span>
          </button>

          <button
            type="button"
            onClick={handlePreview}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-[1em] sm:text-base font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 hover:shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <Eye className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-[1em] sm:text-base font-semibold text-white bg-blue-600 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-200 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Save className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>
              {loading ? "Saving..." : isEditing ? "Update" : "Create"}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Error Banner */}
      {bannerError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm sm:text-[1em] font-medium"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <span className="break-words">{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label="Dismiss error"
            className="p-1.5 rounded-lg text-red-500 hover:bg-red-100 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Invoice Details Card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <h2 className="text-base sm:text-xl font-bold text-gray-900 mb-0">
            Invoice Details
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className={getLabelCls(false)}>Invoice Number</label>
            <input
              className={getInputCls(false)}
              value={invoice.invoiceNumber || ""}
              onChange={(e) =>
                updateInvoiceField("invoiceNumber", e.target.value)
              }
              placeholder="Auto if empty"
            />
          </div>
          <div>
            <label className={getLabelCls(fieldErrors.issueDate)}>
              Issue Date *
            </label>
            <input
              ref={registerRef("issueDate")}
              type="date"
              className={getInputCls(fieldErrors.issueDate)}
              value={invoice.issueDate || ""}
              onChange={(e) => updateInvoiceField("issueDate", e.target.value)}
            />
            <FieldError message={fieldErrors.issueDate} />
          </div>
          <div>
            <label className={getLabelCls(false)}>Due Date</label>
            <input
              ref={registerRef("dueDate")}
              type="date"
              className={getInputCls(false)}
              value={invoice.dueDate || ""}
              onChange={(e) => updateInvoiceField("dueDate", e.target.value)}
            />
          </div>
          <div>
            <label className={getLabelCls(fieldErrors.currency)}>
              Currency *
            </label>
            <select
              ref={registerRef("currency")}
              className={`${getInputCls(fieldErrors.currency)} cursor-pointer`}
              value={invoice.currency}
              onChange={(e) => updateInvoiceField("currency", e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.currency} />
          </div>
          <div>
            <label className={getLabelCls(false)}>Status</label>
            <select
              ref={registerRef("status")}
              className={`${getInputCls(false)} cursor-pointer`}
              value={invoice.status}
              onChange={(e) => updateInvoiceField("status", e.target.value)}
            >
              <option value="draft">Draft</option>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bill From / Bill To */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Bill From */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-xl font-bold text-gray-900 mb-0">
              Bill From
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={getLabelCls(fieldErrors.fromBusinessName)}>
                Business Name *
              </label>
              <input
                ref={registerRef("fromBusinessName")}
                className={getInputCls(fieldErrors.fromBusinessName)}
                value={invoice.fromBusinessName}
                onChange={(e) =>
                  updateInvoiceField("fromBusinessName", e.target.value)
                }
                placeholder="Your company name"
              />
              <FieldError message={fieldErrors.fromBusinessName} />
            </div>
            <div>
              <label className={getLabelCls(fieldErrors.fromEmail)}>
                Email *
              </label>
              <input
                ref={registerRef("fromEmail")}
                type="email"
                className={getInputCls(fieldErrors.fromEmail)}
                value={invoice.fromEmail}
                onChange={(e) => updateInvoiceField("fromEmail", e.target.value)}
                placeholder="billing@company.com"
              />
              <FieldError message={fieldErrors.fromEmail} />
            </div>
            <div className="sm:col-span-2">
              <label className={getLabelCls(fieldErrors.fromAddress)}>
                Street Address *
              </label>
              <input
                ref={registerRef("fromAddress")}
                className={getInputCls(fieldErrors.fromAddress)}
                value={invoice.fromAddress}
                onChange={(e) =>
                  updateInvoiceField("fromAddress", e.target.value)
                }
                placeholder="54 West Avenue"
              />
              <FieldError message={fieldErrors.fromAddress} />
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={getLabelCls(fieldErrors.fromRegion)}>
                  Region / State *
                </label>
                <input
                  ref={registerRef("fromRegion")}
                  className={getInputCls(fieldErrors.fromRegion)}
                  value={invoice.fromRegion || ""}
                  onChange={(e) =>
                    updateInvoiceField("fromRegion", e.target.value)
                  }
                  placeholder="State"
                />
                <FieldError message={fieldErrors.fromRegion} />
              </div>
              <div>
                <label className={getLabelCls(fieldErrors.fromCountry)}>
                  Country *
                </label>
                <input
                  ref={registerRef("fromCountry")}
                  className={getInputCls(fieldErrors.fromCountry)}
                  value={invoice.fromCountry || ""}
                  onChange={(e) =>
                    updateInvoiceField("fromCountry", e.target.value)
                  }
                  placeholder="Country"
                />
                <FieldError message={fieldErrors.fromCountry} />
              </div>
              <div>
                <label className={getLabelCls(fieldErrors.fromPin)}>
                  ZIP / Postal *
                </label>
                <input
                  ref={registerRef("fromPin")}
                  className={getInputCls(fieldErrors.fromPin)}
                  value={invoice.fromPin || ""}
                  onChange={(e) =>
                    updateInvoiceField("fromPin", e.target.value)
                  }
                  placeholder="Postal code"
                />
                <FieldError message={fieldErrors.fromPin} />
              </div>
            </div>
            <div>
              <label className={getLabelCls(fieldErrors.fromPhone)}>
                Phone number *
              </label>
              <input
                ref={registerRef("fromPhone")}
                className={getInputCls(fieldErrors.fromPhone)}
                value={invoice.fromPhone}
                onChange={(e) => updateInvoiceField("fromPhone", e.target.value)}
                placeholder="Phone number"
              />
              <FieldError message={fieldErrors.fromPhone} />
            </div>
            <div>
              <label className={getLabelCls(false)}>Tax ID</label>
              <input
                ref={registerRef("fromTaxId")}
                className={getInputCls(false)}
                value={invoice.fromTaxId}
                onChange={(e) => updateInvoiceField("fromTaxId", e.target.value)}
                placeholder="EIN / VAT / GST"
              />
            </div>
          </div>
        </div>

        {/* Bill To */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <User className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-xl font-bold text-gray-900 mb-0">
              Bill To
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={getLabelCls(fieldErrors["client.name"])}>
                Client Name *
              </label>
              <input
                ref={registerRef("client.name")}
                className={getInputCls(fieldErrors["client.name"])}
                value={invoice.client?.name || ""}
                onChange={(e) => updateClient("name", e.target.value)}
                placeholder="Client or company"
              />
              <FieldError message={fieldErrors["client.name"]} />
            </div>
            <div>
              <label className={getLabelCls(fieldErrors["client.email"])}>
                Client Email *
              </label>
              <input
                ref={registerRef("client.email")}
                type="email"
                className={getInputCls(fieldErrors["client.email"])}
                value={invoice.client?.email || ""}
                onChange={(e) => updateClient("email", e.target.value)}
                placeholder="client@example.com"
              />
              <FieldError message={fieldErrors["client.email"]} />
            </div>
            <div className="sm:col-span-2">
              <label className={getLabelCls(fieldErrors["client.address"])}>
                Street Address *
              </label>
              <input
                ref={registerRef("client.address")}
                className={getInputCls(fieldErrors["client.address"])}
                value={invoice.client?.address || ""}
                onChange={(e) => updateClient("address", e.target.value)}
                placeholder="456 Client Ave"
              />
              <FieldError message={fieldErrors["client.address"]} />
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={getLabelCls(fieldErrors["client.region"])}>
                  Region / State *
                </label>
                <input
                  ref={registerRef("client.region")}
                  className={getInputCls(fieldErrors["client.region"])}
                  value={invoice.client?.region || ""}
                  onChange={(e) => updateClient("region", e.target.value)}
                  placeholder="State"
                />
                <FieldError message={fieldErrors["client.region"]} />
              </div>
              <div>
                <label className={getLabelCls(fieldErrors["client.country"])}>
                  Country *
                </label>
                <input
                  ref={registerRef("client.country")}
                  className={getInputCls(fieldErrors["client.country"])}
                  value={invoice.client?.country || ""}
                  onChange={(e) => updateClient("country", e.target.value)}
                  placeholder="Country"
                />
                <FieldError message={fieldErrors["client.country"]} />
              </div>
              <div>
                <label className={getLabelCls(fieldErrors["client.pin"])}>
                  PIN / Postal *
                </label>
                <input
                  ref={registerRef("client.pin")}
                  className={getInputCls(fieldErrors["client.pin"])}
                  value={invoice.client?.pin || ""}
                  onChange={(e) => updateClient("pin", e.target.value)}
                  placeholder="Postal code"
                />
                <FieldError message={fieldErrors["client.pin"]} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={getLabelCls(false)}>Client Phone</label>
              <input
                ref={registerRef("client.phone")}
                className={getInputCls(false)}
                value={invoice.client?.phone || ""}
                onChange={(e) => updateClient("phone", e.target.value)}
                placeholder="Client phone number"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Items & Services */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-3 sm:px-5 py-3 sm:py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-0">
              Items &amp; Services
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5 mb-0">
              Add line items, quantities, and unit prices
            </p>
          </div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-gray-100 text-xs sm:text-sm font-semibold text-gray-700">
            {invoice.currency}
          </span>
        </div>

        {/* Desktop / Tablet Table */}
        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full table-auto text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-100 text-[10px] sm:text-[0.8em] font-semibold uppercase tracking-wider text-gray-500 px-2">
                <th className="px-2 py-2 w-20 text-center">Sr. No.</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2 w-32">Qty *</th>
                <th className="px-3 py-2 w-40">Unit Price *</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 w-16">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((it, idx) => {
                const rowTotal =
                  (parseFloat(it.qty) || 0) * (parseFloat(it.unitPrice) || 0);
                const rowInvalid = hasRowError(idx);
                return (
                  <tr
                    key={it.id ?? idx}
                    className={`transition-colors align-top ${
                      rowInvalid
                        ? "bg-red-50/30 hover:bg-red-50/50"
                        : "hover:bg-blue-50/30"
                    }`}
                  >
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex items-center justify-center w-11 h-11 rounded-lg text-xl font-bold ${
                          rowInvalid
                            ? "bg-red-100 text-red-600"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        className={getInputCls(false)}
                        value={it.description ?? ""}
                        onChange={(e) =>
                          updateItem(idx, "description", e.target.value)
                        }
                        placeholder="Enter description"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        ref={registerRef(`items.${idx}.qty`, "desktop")}
                        type="text"
                        inputMode="decimal"
                        className={getInputCls(fieldErrors[`items.${idx}.qty`])}
                        value={it.qty ?? ""}
                        onChange={(e) => updateItem(idx, "qty", e.target.value)}
                        placeholder="Enter"
                      />
                      <FieldError message={fieldErrors[`items.${idx}.qty`]} />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        ref={registerRef(`items.${idx}.unitPrice`, "desktop")}
                        type="text"
                        inputMode="decimal"
                        className={getInputCls(
                          fieldErrors[`items.${idx}.unitPrice`]
                        )}
                        value={it.unitPrice ?? ""}
                        onChange={(e) =>
                          updateItem(idx, "unitPrice", e.target.value)
                        }
                        placeholder="Enter"
                      />
                      <FieldError
                        message={fieldErrors[`items.${idx}.unitPrice`]}
                      />
                    </td>
                    <td className="px-3 py-4 text-right text-base font-bold text-gray-900 whitespace-nowrap">
                      {currencyFmt(rowTotal, invoice.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        title="Remove item"
                        className="p-2.5 rounded-xl text-gray-500 bg-gray-50 hover:text-red-600 hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {items.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-gray-500"
                  >
                    No line items added yet. Click{" "}
                    <span className="font-semibold text-blue-600">
                      Add Line Item
                    </span>{" "}
                    below.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-gray-100">
          {items.map((it, idx) => {
            const rowTotal =
              (parseFloat(it.qty) || 0) * (parseFloat(it.unitPrice) || 0);
            const rowInvalid = hasRowError(idx);
            return (
              <div
                key={it.id ?? idx}
                className={`p-3 space-y-2.5 ${rowInvalid ? "bg-red-50/30" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                      rowInvalid
                        ? "bg-red-100 text-red-600"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    Sr. No. {idx + 1}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[1em] font-bold text-gray-900">
                      {currencyFmt(rowTotal, invoice.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      title="Remove item"
                      className="p-2 rounded-xl text-red-600 bg-red-50 hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className={getLabelCls(false)}>Description</label>
                  <input
                    className={getInputCls(false)}
                    value={it.description ?? ""}
                    onChange={(e) =>
                      updateItem(idx, "description", e.target.value)
                    }
                    placeholder="Enter description"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className={getLabelCls(fieldErrors[`items.${idx}.qty`])}
                    >
                      Qty *
                    </label>
                    <input
                      ref={registerRef(`items.${idx}.qty`, "mobile")}
                      type="text"
                      inputMode="decimal"
                      className={getInputCls(fieldErrors[`items.${idx}.qty`])}
                      value={it.qty ?? ""}
                      onChange={(e) => updateItem(idx, "qty", e.target.value)}
                      placeholder="Enter"
                    />
                    <FieldError message={fieldErrors[`items.${idx}.qty`]} />
                  </div>
                  <div>
                    <label
                      className={getLabelCls(
                        fieldErrors[`items.${idx}.unitPrice`]
                      )}
                    >
                      Unit Price *
                    </label>
                    <input
                      ref={registerRef(`items.${idx}.unitPrice`, "mobile")}
                      type="text"
                      inputMode="decimal"
                      className={getInputCls(
                        fieldErrors[`items.${idx}.unitPrice`]
                      )}
                      value={it.unitPrice ?? ""}
                      onChange={(e) =>
                        updateItem(idx, "unitPrice", e.target.value)
                      }
                      placeholder="Enter"
                    />
                    <FieldError
                      message={fieldErrors[`items.${idx}.unitPrice`]}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {items.length === 0 && (
            <div className="p-5 text-center text-sm text-gray-500">
              No line items added yet.
            </div>
          )}
        </div>

        {/* Footer: Add Item + Notes + Summary */}
        <div className="p-3 sm:p-5 border-t border-gray-100 bg-gray-50/40 flex flex-col lg:flex-row lg:items-start justify-between gap-4 sm:gap-5">
          <div className="space-y-3 flex-1">
            <div>
              <button
                ref={registerRef("items")}
                type="button"
                onClick={addItem}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm sm:text-[1em] font-semibold active:scale-95 transition-all cursor-pointer ${
                  fieldErrors.items
                    ? "text-red-700 bg-red-100 border-2 border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500"
                    : "text-blue-600 bg-blue-50 hover:bg-blue-100"
                }`}
              >
                <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Add Line Item</span>
              </button>
              <FieldError message={fieldErrors.items} />
            </div>

            <div>
              <label className={getLabelCls(false)}>Notes / Payment Terms</label>
              <textarea
                ref={registerRef("notes")}
                rows={3}
                className={getInputCls(false)}
                value={invoice.notes || ""}
                onChange={(e) => updateInvoiceField("notes", e.target.value)}
                placeholder="Thank you for your business! Payment due within 30 days."
              />
            </div>
          </div>

          <div className="w-full lg:w-96 bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center justify-between text-[1em] sm:text-base">
              <span className="text-gray-500 font-medium">Subtotal</span>
              <span className="font-semibold text-gray-900">
                {currencyFmt(totals.subtotal, invoice.currency)}
              </span>
            </div>

            {/* Discount Row */}
            <div className="space-y-1.5 pt-2.5 border-t border-gray-100">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[1em] sm:text-base text-gray-500 font-medium">
                  Discount
                </span>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateInvoiceField("discountType", "percent")
                      }
                      title="Percentage discount"
                      className={`p-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                        invoice.discountType === "percent"
                          ? "bg-white text-blue-600 shadow-sm"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      <Percent className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateInvoiceField("discountType", "fixed")
                      }
                      title="Fixed amount discount"
                      className={`p-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                        invoice.discountType === "fixed"
                          ? "bg-white text-blue-600 shadow-sm"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      <DollarSign className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={invoice.discountType === "percent" ? 100 : undefined}
                    step="0.01"
                    className="w-24 px-2.5 py-2 text-right text-[1em] sm:text-base bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={invoice.discountValue}
                    onChange={(e) =>
                      updateInvoiceField("discountValue", e.target.value)
                    }
                  />
                </div>
              </div>
              {totals.discountAmount > 0 && (
                <>
                  <div className="flex items-center justify-between text-sm text-emerald-600 font-semibold">
                    <span>
                      Discount Applied
                      {invoice.discountType === "percent"
                        ? ` (${parseFloat(invoice.discountValue) || 0}%)`
                        : " (Fixed)"}
                    </span>
                    <span>
                      -{currencyFmt(totals.discountAmount, invoice.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-gray-600 font-medium">
                    <span>After Discount</span>
                    <span>
                      {currencyFmt(totals.taxableAmount, invoice.currency)}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Tax Row */}
            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
              <span className="text-[1em] sm:text-base text-gray-500 font-medium">
                Tax (%)
              </span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="w-24 px-2.5 py-2 text-right text-[1em] sm:text-base bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={invoice.taxPercent}
                onChange={(e) =>
                  updateInvoiceField("taxPercent", e.target.value)
                }
              />
            </div>

            <div className="flex items-center justify-between text-[1em] sm:text-base">
              <span className="text-gray-500 font-medium">Tax Amount</span>
              <span className="font-semibold text-gray-900">
                {currencyFmt(totals.tax, invoice.currency)}
              </span>
            </div>

            {/* Total */}
            <div className="flex items-center justify-between pt-3 border-t border-gray-200">
              <span className="text-base sm:text-lg font-bold text-gray-900">
                Total
              </span>
              <span className="text-xl sm:text-2xl font-extrabold text-blue-600">
                {currencyFmt(totals.total, invoice.currency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Branding Uploads */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
            <ImageIcon className="w-6 h-6" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-0">
            Logo, Stamp &amp; Signature
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          {["logo", "stamp", "signature"].map((kind) => (
            <div key={kind}>
              <label className={getLabelCls(false)}>{kind}</label>
              <div className="h-28 sm:h-36 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:border-blue-300 hover:bg-blue-50/30 transition-all flex items-center justify-center p-3">
                {invoice[`${kind}DataUrl`] ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={invoice[`${kind}DataUrl`]}
                      alt={kind}
                      className="max-h-16 sm:max-h-20 object-contain rounded"
                    />
                    <button
                      type="button"
                      onClick={() => updateInvoiceField(`${kind}DataUrl`, null)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center gap-1.5 text-blue-600 hover:text-blue-700 cursor-pointer text-sm font-semibold">
                    <Upload className="w-5 h-5" />
                    <span className="capitalize">Upload {kind}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e.target.files?.[0], kind)
                      }
                    />
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* AI Invoice Generator Modal */}
      <AiInvoiceModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        onGenerate={handleGenerateFromAI}
        initialText=""
      />
    </div>
  );
}