"use client";
import React from "react";
import { FileText, DollarSign, Clock } from "lucide-react";

const ICON_MAP = {
  document: {
    Icon: FileText,
    bg: "bg-blue-50 text-blue-600",
  },
  revenue: {
    Icon: DollarSign,
    bg: "bg-emerald-50 text-emerald-600",
  },
  clock: {
    Icon: Clock,
    bg: "bg-amber-50 text-amber-600",
  },
};

export default function KpiCard({
  value,
  hint,
  iconType = "document",
  progress = null,
  progressLabel = "",
  progressColor = "emerald",
  dualProgress = null,
  badgeCount = null,
}) {
  const { Icon, bg } = ICON_MAP[iconType] || ICON_MAP.document;
  const clampedProgress =
    typeof progress === "number"
      ? Math.max(0, Math.min(100, progress))
      : null;

  const barColors = {
    emerald: { bar: "bg-emerald-500", text: "text-emerald-600" },
    amber: { bar: "bg-amber-500", text: "text-amber-600" },
    blue: { bar: "bg-blue-500", text: "text-blue-600" },
  };
  const activeColor = barColors[progressColor] || barColors.emerald;

  const paidPct = dualProgress
    ? Math.max(0, Math.min(100, dualProgress.paid || 0))
    : 0;
  const unpaidPct = dualProgress
    ? Math.max(0, Math.min(100 - paidPct, dualProgress.unpaid || 0))
    : 0;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all duration-200 p-4 flex flex-col justify-between gap-3 h-full">
      {/* Top row: Icon (with top-left red badge) on left, Value + Hint on right */}
      <div className="flex flex-row items-center justify-between gap-3">
        <div className="relative flex-shrink-0">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center ${bg}`}
          >
            <Icon className="w-8 h-8" />
          </div>
          {badgeCount !== null && badgeCount !== undefined && (
            <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[1em] leading-none font-bold flex items-center justify-center border-1 border-white shadow-sm tabular-nums">
  {badgeCount}
</span>
          )}
        </div>

        <div className="text-right min-w-0">
          <div className="text-2xl font-bold text-gray-900 tracking-tight leading-tight">
            {value}
          </div>
          {hint && <div className="text-xs text-gray-500 mt-0.5">{hint}</div>}
        </div>
      </div>

      {/* Dual-color progress bar */}
      {dualProgress && (
        <div className="w-full pt-0.5">
          <div className="flex items-center justify-between text-[11px] font-medium mb-1">
            <span className="text-emerald-600 font-semibold">
              Paid {paidPct.toFixed(1)}%
            </span>
            <span className="text-amber-600 font-semibold">
              Unpaid {unpaidPct.toFixed(1)}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${paidPct}%` }}
            />
            <div
              className="h-full bg-amber-500 transition-all duration-500"
              style={{ width: `${unpaidPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Single-color progress bar */}
      {!dualProgress && clampedProgress !== null && (
        <div className="w-full pt-0.5">
          <div className="flex items-center justify-between text-[11px] font-medium mb-1">
            <span className="text-gray-500">{progressLabel || "Rate"}</span>
            <span className={`${activeColor.text} font-semibold`}>
              {clampedProgress.toFixed(1)}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={`h-full ${activeColor.bar} rounded-full transition-all duration-500`}
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}