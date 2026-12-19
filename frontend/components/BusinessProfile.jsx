"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  Building2,
  Image as ImageIcon,
  Percent,
  Save,
  RotateCcw,
  Upload,
  Trash2,
  AlertCircle,
  CheckCircle2,
  PenTool,
  X,
} from "lucide-react";

const API_BASE = "http://localhost:4000";

const DEFAULT_META = {
  businessName: "",
  email: "",
  street: "",
  region: "",
  country: "",
  pin: "",
  phone: "",
  taxId: "",
  logoUrl: null,
  stampUrl: null,
  signatureUrl: null,
  signatureOwnerName: "",
  signatureOwnerTitle: "",
  defaultTaxPercent: "0",
  profileId: null,
};

function resolveImageUrl(url) {
  if (!url) return null;
  const s = String(url).trim();
  if (s.startsWith("blob:") || s.startsWith("data:")) return s;
  if (/^https?:\/\//i.test(s)) {
    try {
      const parsed = new URL(s);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        return `${API_BASE.replace(/\/+$/, "")}${parsed.pathname}${parsed.search || ""}`;
      }
      return parsed.href;
    } catch {
      return null;
    }
  }
  return `${API_BASE.replace(/\/+$/, "")}/${s.replace(/^\/+/, "")}`;
}

export default function BusinessProfile() {
  const { getToken, isSignedIn, isLoaded } = useAuth();

  const [meta, setMeta] = useState(DEFAULT_META);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null); // { type: "success" | "error", message: string }

  const [files, setFiles] = useState({
    logo: null,
    stamp: null,
    signature: null,
  });

  const [previews, setPreviews] = useState({
    logo: null,
    stamp: null,
    signature: null,
  });

  const getAuthToken = useCallback(async () => {
    if (!isLoaded || !isSignedIn || typeof getToken !== "function") return null;
    try {
      let t = await getToken({ template: "default" }).catch(() => null);
      if (!t) t = await getToken({ forceRefresh: true }).catch(() => null);
      return t || null;
    } catch {
      return null;
    }
  }, [getToken, isLoaded, isSignedIn]);

  // Load existing business profile with separate address fields
  useEffect(() => {
    let mounted = true;

    async function fetchProfile() {
      if (!isLoaded || !isSignedIn) return;
      const token = await getAuthToken();
      if (!token) return;

      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/businessProfile/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || res.status === 204) return;

        const json = await res.json().catch(() => null);
        const data = json?.data;
        if (!data || !mounted) return;

        const serverMeta = {
          businessName: data.businessName ?? "",
          email: data.email ?? "",
          street: data.street ?? data.address ?? "",
          region: data.region ?? data.state ?? "",
          country: data.country ?? "",
          pin: data.pin ?? "",
          phone: data.phone ?? "",
          taxId: data.taxId ?? data.gst ?? "",
          logoUrl: data.logoUrl ?? null,
          stampUrl: data.stampUrl ?? null,
          signatureUrl: data.signatureUrl ?? null,
          signatureOwnerName: data.signatureOwnerName ?? "",
          signatureOwnerTitle: data.signatureOwnerTitle ?? "",
          defaultTaxPercent:
            data.defaultTaxPercent !== undefined && data.defaultTaxPercent !== null
              ? String(data.defaultTaxPercent)
              : "0",
          profileId: data._id ?? null,
        };

        setMeta(serverMeta);
        setPreviews({
          logo: resolveImageUrl(serverMeta.logoUrl),
          stamp: resolveImageUrl(serverMeta.stampUrl),
          signature: resolveImageUrl(serverMeta.signatureUrl),
        });
      } catch (err) {
        console.error("fetchProfile error:", err);
        if (mounted) {
          setBanner({
            type: "error",
            message: "Could not load your business profile. Please try again.",
          });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    fetchProfile();
    return () => {
      mounted = false;
    };
  }, [getAuthToken, isLoaded, isSignedIn]);

  const updateMeta = (field, value) => {
    setMeta((prev) => ({ ...prev, [field]: value }));
    if (banner?.type === "success") setBanner(null);
  };

  const handleLocalFilePick = (kind, file) => {
    if (!file) return;
    if (previews[kind]?.startsWith("blob:")) {
      URL.revokeObjectURL(previews[kind]);
    }
    const objUrl = URL.createObjectURL(file);
    setFiles((prev) => ({ ...prev, [kind]: file }));
    setPreviews((prev) => ({ ...prev, [kind]: objUrl }));
    setBanner(null);
  };

  const removeLocalFile = (kind) => {
    if (previews[kind]?.startsWith("blob:")) {
      URL.revokeObjectURL(previews[kind]);
    }
    setFiles((prev) => ({ ...prev, [kind]: null }));
    setPreviews((prev) => ({ ...prev, [kind]: null }));
    updateMeta(
      kind === "logo"
        ? "logoUrl"
        : kind === "stamp"
        ? "stampUrl"
        : "signatureUrl",
      null
    );
  };

  const handleClearProfile = () => {
    Object.values(previews).forEach((src) => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
    });
    setMeta((prev) => ({ ...DEFAULT_META, profileId: prev.profileId }));
    setFiles({ logo: null, stamp: null, signature: null });
    setPreviews({ logo: null, stamp: null, signature: null });
    setBanner(null);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    setSaving(true);
    setBanner(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        setBanner({
          type: "error",
          message: "Please sign in to save your business profile.",
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const fd = new FormData();
      fd.append("businessName", meta.businessName.trim());
      fd.append("email", meta.email.trim());
      // Keep every address field separate — never merge into one string
      fd.append("address", meta.street.trim());
      fd.append("region", meta.region.trim());
      fd.append("country", meta.country.trim());
      fd.append("pin", meta.pin.trim());
      fd.append("phone", meta.phone.trim());
      fd.append("taxId", meta.taxId.trim());
      fd.append("signatureOwnerName", meta.signatureOwnerName.trim());
      fd.append("signatureOwnerTitle", meta.signatureOwnerTitle.trim());
      fd.append(
        "defaultTaxPercent",
        String(parseFloat(meta.defaultTaxPercent) || 0)
      );

      if (files.logo) fd.append("logo", files.logo);
      else if (meta.logoUrl === null) fd.append("logoUrl", "null");

      if (files.stamp) fd.append("stamp", files.stamp);
      else if (meta.stampUrl === null) fd.append("stampUrl", "null");

      if (files.signature) fd.append("signature", files.signature);
      else if (meta.signatureUrl === null) fd.append("signatureUrl", "null");

      const url = meta.profileId
        ? `${API_BASE}/api/businessProfile/${meta.profileId}`
        : `${API_BASE}/api/businessProfile`;
      const method = meta.profileId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.message || `Save failed (${res.status})`);
      }

      const saved = json?.data;
      if (saved) {
        setMeta((prev) => ({
          ...prev,
          businessName: saved.businessName ?? prev.businessName,
          email: saved.email ?? prev.email,
          street: saved.street ?? saved.address ?? prev.street,
          region: saved.region ?? saved.state ?? prev.region,
          country: saved.country ?? prev.country,
          pin: saved.pin ?? prev.pin,
          phone: saved.phone ?? prev.phone,
          taxId: saved.taxId ?? prev.taxId,
          logoUrl: saved.logoUrl ?? prev.logoUrl,
          stampUrl: saved.stampUrl ?? prev.stampUrl,
          signatureUrl: saved.signatureUrl ?? prev.signatureUrl,
          signatureOwnerName:
            saved.signatureOwnerName ?? prev.signatureOwnerName,
          signatureOwnerTitle:
            saved.signatureOwnerTitle ?? prev.signatureOwnerTitle,
          defaultTaxPercent:
            saved.defaultTaxPercent !== undefined
              ? String(saved.defaultTaxPercent)
              : prev.defaultTaxPercent,
          profileId: saved._id ?? prev.profileId,
        }));
        setPreviews({
          logo: resolveImageUrl(saved.logoUrl),
          stamp: resolveImageUrl(saved.stampUrl),
          signature: resolveImageUrl(saved.signatureUrl),
        });
        setFiles({ logo: null, stamp: null, signature: null });
      }

      setBanner({
        type: "success",
        message: "Business profile saved successfully.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("handleSave error:", err);
      setBanner({
        type: "error",
        message: err?.message || "Failed to save business profile.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  // Matching CreateInvoice.jsx (~1.2x larger readable typography for mobile & tablet)
  const inputCls =
    "w-full min-w-0 px-3 sm:px-3.5 py-2.5 text-[15px] sm:text-base bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all";
  const labelCls =
    "block text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-gray-600 mb-1.5";

  const uploadCards = [
    { kind: "logo", title: "Company Logo", subtitle: "PNG or JPG up to 5MB" },
    {
      kind: "stamp",
      title: "Digital Stamp",
      subtitle: "Transparent PNG recommended",
    },
    {
      kind: "signature",
      title: "Digital Signature",
      subtitle: "Transparent PNG recommended",
    },
  ];

  return (
    <div className="w-full space-y-4 sm:space-y-6 pb-8">
      {/* Header matching CreateInvoice.jsx */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-[28px] font-extrabold text-gray-900 tracking-tight mb-0 leading-tight">
            Business Profile
          </h1>
          <p className="text-sm sm:text-base text-gray-500 mt-0.5 mb-0">
            Configure your company details, branding assets, and invoice
            defaults
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleClearProfile}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-[15px] sm:text-base font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 hover:shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-[15px] sm:text-base font-semibold text-white bg-blue-600 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-200 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Save className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>{saving ? "Saving..." : "Save Profile"}</span>
          </button>
        </div>
      </div>

      {/* Signed-out warning */}
      {isLoaded && !isSignedIn && (
        <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm sm:text-[15px] font-medium">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
          <span>
            You are not signed in. Please sign in to load and save your business
            profile.
          </span>
        </div>
      )}

      {/* Inline Success / Error Banner */}
      {banner && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border text-sm sm:text-[15px] font-medium ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {banner.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
            className={`p-1.5 rounded-lg active:scale-95 transition-all cursor-pointer flex-shrink-0 ${
              banner.type === "success"
                ? "text-emerald-600 hover:bg-emerald-100"
                : "text-red-500 hover:bg-red-100"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 sm:space-y-6">
        {/* Card 1: Business Information */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-0">
              Business Information
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className={labelCls}>Business Name</label>
              <input
                className={inputCls}
                value={meta.businessName}
                onChange={(e) => updateMeta("businessName", e.target.value)}
                placeholder="Your company name"
              />
            </div>

            <div>
              <label className={labelCls}>Email</label>
              <input
                type="email"
                className={inputCls}
                value={meta.email}
                onChange={(e) => updateMeta("email", e.target.value)}
                placeholder="billing@company.com"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>Street Address</label>
              <input
                className={inputCls}
                value={meta.street}
                onChange={(e) => updateMeta("street", e.target.value)}
                placeholder="Street, building, suite"
              />
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <label className={labelCls}>Region / State</label>
                <input
                  className={inputCls}
                  value={meta.region}
                  onChange={(e) => updateMeta("region", e.target.value)}
                  placeholder="State"
                />
              </div>
              <div>
                <label className={labelCls}>Country</label>
                <input
                  className={inputCls}
                  value={meta.country}
                  onChange={(e) => updateMeta("country", e.target.value)}
                  placeholder="Country"
                />
              </div>
              <div>
                <label className={labelCls}>PIN / Postal</label>
                <input
                  className={inputCls}
                  value={meta.pin}
                  onChange={(e) => updateMeta("pin", e.target.value)}
                  placeholder="Postal code"
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Phone</label>
              <input
                className={inputCls}
                value={meta.phone}
                onChange={(e) => updateMeta("phone", e.target.value)}
                placeholder="+1 712 223 5638"
              />
            </div>

            <div>
              <label className={labelCls}>Tax ID (EIN / VAT)</label>
              <input
                className={inputCls}
                value={meta.taxId}
                onChange={(e) => updateMeta("taxId", e.target.value)}
                placeholder="EIN / VAT / GST"
              />
            </div>
          </div>
        </div>

        {/* Card 2: Invoice Defaults */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <Percent className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-0">
              Invoice Defaults
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 items-end">
            <div>
              <label className={labelCls}>Default Tax Percentage</label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className={`${inputCls} pr-10`}
                  value={meta.defaultTaxPercent}
                  onChange={(e) =>
                    updateMeta("defaultTaxPercent", e.target.value)
                  }
                  placeholder="0"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm sm:text-base font-bold text-gray-400 pointer-events-none">
                  %
                </span>
              </div>
            </div>
            <p className="sm:col-span-1 lg:col-span-2 text-xs sm:text-sm text-gray-500 mb-1">
              Pre-filled automatically whenever you create a new invoice. You
              can still adjust the tax rate per invoice.
            </p>
          </div>
        </div>

        {/* Card 3: Branding & Digital Assets */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-100">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-0">
              Logo, Stamp &amp; Signature
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {uploadCards.map(({ kind, title, subtitle }) => (
              <div key={kind}>
                <label className={labelCls}>{title}</label>
                <div className="h-36 sm:h-40 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:border-blue-300 hover:bg-blue-50/30 transition-all flex items-center justify-center p-3">
                  {previews[kind] ? (
                    <div className="flex flex-col items-center gap-2.5 w-full">
                      <img
                        src={previews[kind]}
                        alt={`${kind} preview`}
                        className="max-h-16 sm:max-h-20 object-contain rounded"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 active:scale-95 transition-all cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Change</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleLocalFilePick(kind, e.target.files?.[0])
                            }
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => removeLocalFile(kind)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-1.5 text-center w-full h-full cursor-pointer">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-sm font-semibold text-blue-600">
                        Upload {title.split(" ").pop()}
                      </span>
                      <span className="text-xs text-gray-400">{subtitle}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleLocalFilePick(kind, e.target.files?.[0])
                        }
                      />
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className={labelCls}>
                <span className="inline-flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-gray-400" />
                  Signature Owner Name
                </span>
              </label>
              <input
                className={inputCls}
                value={meta.signatureOwnerName}
                onChange={(e) =>
                  updateMeta("signatureOwnerName", e.target.value)
                }
                placeholder="John Doe"
              />
            </div>

            <div>
              <label className={labelCls}>Signature Title / Designation</label>
              <input
                className={inputCls}
                value={meta.signatureOwnerTitle}
                onChange={(e) =>
                  updateMeta("signatureOwnerTitle", e.target.value)
                }
                placeholder="Director / CEO"
              />
            </div>
          </div>
        </div>

        {/* Bottom Action Bar for easy mobile/tablet thumb reach */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 pt-1">
          <button
            type="button"
            onClick={handleClearProfile}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-[15px] sm:text-base font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 active:scale-95 transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Clear Profile</span>
          </button>

          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl text-[15px] sm:text-base font-semibold text-white bg-blue-600 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-200 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Save className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>{saving ? "Saving..." : "Save Profile"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}