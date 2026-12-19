"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
} from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const noop = () => {};
const ToastContext = createContext({
  success: noop,
  error: noop,
  info: noop,
  dismiss: noop,
});

const STYLES = {
  success: {
    box: "bg-white/95 border-emerald-200 text-emerald-950 shadow-emerald-900/10",
    iconWrap: "bg-emerald-100 text-emerald-600",
    bar: "bg-emerald-500",
    Icon: CheckCircle2,
    defaultTitle: "Success",
  },
  error: {
    box: "bg-white/95 border-red-200 text-red-950 shadow-red-900/10",
    iconWrap: "bg-red-100 text-red-600",
    bar: "bg-red-500",
    Icon: AlertCircle,
    defaultTitle: "Action Failed",
  },
  info: {
    box: "bg-white/95 border-blue-200 text-slate-900 shadow-blue-900/10",
    iconWrap: "bg-blue-100 text-blue-600",
    bar: "bg-blue-500",
    Icon: Info,
    defaultTitle: "Notice",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type, message, title) => {
      if (!message) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const duration = type === "error" ? 4500 : 3200;

      // Keep at most 3 toasts on screen for a clean UI
      setToasts((prev) => [
        ...prev.slice(-2),
        { id, type, message: String(message), title, duration },
      ]);

      const timer = setTimeout(() => dismiss(id), duration);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  // Clear pending timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const api = useMemo(
    () => ({
      success: (message, title) => push("success", message, title),
      error: (message, title) => push("error", message, title),
      info: (message, title) => push("info", message, title),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {/* Global Toast Container */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="print:hidden pointer-events-none fixed top-4 left-3 right-3 sm:left-auto sm:right-5 sm:top-5 sm:w-[360px] z-[100] flex flex-col gap-2.5"
      >
        {toasts.map((t) => {
          const cfg = STYLES[t.type] || STYLES.info;
          const Icon = cfg.Icon;
          return (
            <div
              key={t.id}
              role={t.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto relative overflow-hidden rounded-2xl border backdrop-blur-md shadow-lg p-3.5 flex items-start gap-3 toast-slide-in ${cfg.box}`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${cfg.iconWrap}`}
              >
                <Icon className="w-4 h-4" />
              </span>

              <div className="min-w-0 flex-1 pt-0.5">
                <div className="text-xs font-bold uppercase tracking-wider opacity-70 leading-none mb-1">
                  {t.title || cfg.defaultTitle}
                </div>
                <div className="text-sm font-semibold leading-snug break-words">
                  {t.message}
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg opacity-50 hover:opacity-100 hover:bg-black/5 transition-opacity cursor-pointer flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Progress bar */}
              <span
                className={`absolute bottom-0 left-0 h-0.5 toast-progress ${cfg.bar}`}
                style={{ animationDuration: `${t.duration}ms` }}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}