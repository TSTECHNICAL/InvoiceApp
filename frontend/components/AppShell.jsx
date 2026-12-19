"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useCurrency, AVAILABLE_CURRENCIES } from "@/context/CurrencyContext";
import { useToast } from "@/context/ToastContext";
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  Building2,
  Shield,
  Menu,
  X,
  LogOut,
  KeyRound,
  ChevronDown,
  Globe,
  ChevronsLeft,
  ChevronsRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";

const API_BASE = "http://localhost:4000";

const AppShell = ({ children }) => {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut, user, getToken } = useAuth();
  const { currency, setCurrency, ratesLoading, ratesUpdatedAt } = useCurrency();
  const toast = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwStatus, setPwStatus] = useState(null);
  const [pwLoading, setPwLoading] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("sidebar_collapsed") === "true");
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("sidebar_collapsed", collapsed ? "true" : "false");
    } catch {}
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    function handleOutside(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [profileOpen]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen || pwModalOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen, pwModalOpen]);

  const logout = useCallback(async () => {
    setProfileOpen(false);
    setMobileOpen(false);
    try {
      await signOut();
      toast?.info?.("You have been logged out.");
    } catch (error) {
      console.warn("Signout error:", error);
    }
    router.push("/");
  }, [signOut, router, toast]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwStatus(null);

    if (!pwForm.currentPassword || !pwForm.newPassword) {
      setPwStatus({ type: "error", text: "Please fill in all password fields." });
      return;
    }
    if (pwForm.newPassword.length < 8) {
      setPwStatus({
        type: "error",
        text: "New password must be at least 8 characters.",
      });
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwStatus({ type: "error", text: "New passwords do not match." });
      return;
    }

    setPwLoading(true);
    try {
      const token = await getToken().catch(() => null);
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || `Failed (${res.status})`);
      }

      setPwStatus({ type: "success", text: "Password updated successfully." });
      toast?.success?.("Password updated successfully.");
      setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setTimeout(() => {
        setPwModalOpen(false);
        setPwStatus(null);
      }, 1200);
    } catch (err) {
      setPwStatus({
        type: "error",
        text: err?.message || "Could not update password.",
      });
    } finally {
      setPwLoading(false);
    }
  };

  const displayName = (() => {
    if (!user) return "User";
    return (
      (user.name || "").trim() ||
      (user.email || "").split("@")[0] ||
      "User"
    );
  })();

  const firstName = displayName.split(" ").filter(Boolean)[0] || displayName;

  const initials = (() => {
    const parts = displayName.split(" ").filter(Boolean);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (
      parts[0].charAt(0) + parts[parts.length - 1].charAt(0)
    ).toUpperCase();
  })();

  const isLinkActive = (to) => pathname === to || pathname?.startsWith(`${to}/`);

  const navItems = [
    { href: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/app/invoices", label: "Invoices", icon: FileText },
    { href: "/app/create-invoice", label: "Create Invoice", icon: PlusCircle },
    { href: "/app/business", label: "Business Profile", icon: Building2 },
  ];

  if (user?.role === "admin") {
    navItems.push({ href: "/admin", label: "Admin Panel", icon: Shield });
  }

  return (
    <div className="flex min-h-screen w-full items-stretch bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/40 text-gray-900">
      {/* ===== Translucent Blurred Tablet & Desktop Sidebar (Full Page Height) ===== */}
      <aside
        className={`hidden md:flex md:flex-col self-stretch min-h-full bg-white/65 backdrop-blur-md border-r border-white/70 shadow-[4px_0_24px_rgba(15,23,42,0.04)] flex-shrink-0 transition-all duration-200 z-20 ${
          collapsed ? "w-20" : "md:w-20 lg:w-60 xl:w-64"
        }`}
      >
        <div className="sticky top-0 flex flex-col max-h-screen overflow-y-auto">
          <div
            className={`h-16 px-3 flex items-center border-b border-gray-200/50 flex-shrink-0 ${
              collapsed
                ? "justify-center"
                : "justify-center lg:justify-between"
            }`}
          >
            <Link
              href="/"
              className="flex items-center gap-2.5 text-decoration-none text-gray-900 overflow-hidden"
            >
              <img
                src="/logo.png"
                alt="PromptToInvoice"
                className="w-8 h-8 rounded-lg flex-shrink-0 object-contain"
              />
              {!collapsed && (
                <span className="hidden lg:inline font-extrabold text-base tracking-tight truncate">
                  PromptToInvoice
                </span>
              )}
            </Link>

            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden lg:inline-flex p-1.5 rounded-lg text-gray-500 hover:bg-white/80 hover:text-gray-800 transition-colors cursor-pointer"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="hidden lg:flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-white/80 hover:text-gray-800 transition-colors cursor-pointer"
                aria-label="Expand sidebar"
                title="Expand sidebar"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <nav className="p-3 space-y-1.5">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = isLinkActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  title={label}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-decoration-none transition-all ${
                    collapsed
                      ? "justify-center"
                      : "justify-center lg:justify-start"
                  } ${
                    active
                      ? "bg-blue-600/12 text-blue-700 backdrop-blur-sm border border-blue-200/60 shadow-sm"
                      : "text-gray-700 hover:bg-white/70 hover:text-gray-900"
                  }`}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  {!collapsed && (
                    <span className="hidden lg:inline truncate">{label}</span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* ===== Mobile Horizontal Icon-Only Popup Bar with Blurred Backdrop ===== */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex items-start justify-center pt-4 px-3"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
          />

          <nav className="relative z-10 flex items-center gap-1.5 px-2.5 py-2 rounded-2xl bg-white/90 backdrop-blur-md border border-white/80 shadow-2xl">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = isLinkActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  title={label}
                  onClick={() => setMobileOpen(false)}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all active:scale-95 ${
                    active
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-200"
                      : "text-gray-600 bg-gray-100/80 hover:bg-gray-200 hover:text-gray-900"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </Link>
              );
            })}

            <span className="w-px h-7 bg-gray-200 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="w-11 h-11 rounded-xl flex items-center justify-center bg-red-50 text-red-600 hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </nav>
        </div>
      )}

      {/* ===== Main Content ===== */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-3 sm:px-6 bg-white/75 backdrop-blur-md border-b border-white/70 shadow-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-2 rounded-xl border border-gray-200/80 bg-white/80 text-gray-700 hover:bg-white active:scale-95 transition-all cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0 leading-tight">
              <div className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                Welcome back,{" "}
                <span className="text-blue-600">{firstName}</span>
              </div>
              <div className="hidden sm:block text-xs text-gray-500">
                Ready to create invoices
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={() => router.push("/app/create-invoice")}
              className="inline-flex items-center gap-1 px-3 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
            >
              <span>+</span>
              <span className="hidden sm:inline">Create Invoice</span>
              <span className="sm:hidden">New</span>
            </button>

            {/* Profile Dropdown Trigger */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-expanded={profileOpen}
                className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-xl border border-gray-200/80 bg-white/85 hover:bg-white active:scale-95 transition-all cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                  {initials}
                </span>
                <span className="hidden md:flex flex-col text-left leading-tight">
                  <span className="text-xs font-semibold text-gray-900 max-w-[130px] truncate">
                    {displayName}
                  </span>
                  <span className="text-[11px] text-gray-500 max-w-[130px] truncate">
                    {user?.email}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-500 transition-transform ${
                    profileOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white/95 backdrop-blur-md border border-gray-200/90 shadow-xl p-3 space-y-3 z-40">
                  <div className="px-2 pb-2.5 border-b border-gray-100">
                    <div className="text-sm font-bold text-gray-900 truncate">
                      {displayName}
                    </div>
                    {user?.email && (
                      <div className="text-xs text-gray-500 truncate">
                        {user.email}
                      </div>
                    )}
                  </div>

                  {/* Default Currency with Live FX status */}
                  <div className="px-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="navbar-default-currency"
                        className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500"
                      >
                        <Globe className="w-3.5 h-3.5 text-blue-600" />
                        <span>Default Currency</span>
                      </label>
                      <span className="text-[10px] font-semibold text-emerald-600">
                        {ratesLoading
                          ? "Updating..."
                          : ratesUpdatedAt
                          ? "Live rate"
                          : "Fallback"}
                      </span>
                    </div>
                    <select
                      id="navbar-default-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-semibold bg-gray-50 border border-gray-200 rounded-xl text-gray-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer transition-all"
                    >
                      {AVAILABLE_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="h-px bg-gray-100" />

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setPwStatus(null);
                        setPwModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-gray-500" />
                      <span>Change Password</span>
                    </button>

                    <button
                      type="button"
                      onClick={logout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full p-2 sm:p-4 md:p-6 lg:p-8 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* ===== Change Password Modal ===== */}
      {pwModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Change Password"
        >
          <div
            onClick={() => setPwModalOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-gray-200 shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-blue-600" />
                <h2 className="text-lg font-bold text-gray-900 mb-0">
                  Change Password
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pwStatus && (
              <div
                role="alert"
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium ${
                  pwStatus.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                {pwStatus.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                )}
                <span>{pwStatus.text}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  value={pwForm.currentPassword}
                  onChange={(e) =>
                    setPwForm((p) => ({ ...p, currentPassword: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter current password"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  value={pwForm.newPassword}
                  onChange={(e) =>
                    setPwForm((p) => ({ ...p, newPassword: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Minimum 8 characters"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={pwForm.confirmPassword}
                  onChange={(e) =>
                    setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Re-enter new password"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {pwLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{pwLoading ? "Updating..." : "Update Password"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppShell;