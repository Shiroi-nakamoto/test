"use client";

import { Calendar } from "lucide-react";
import { useTranslation } from "@/lib/i18n";

export type TimeRangeValue = {
  mode: "days" | "custom";
  days: string; // "7" | "30" | "0" (0 = ALL)
  startDate: string;
  endDate: string;
};

interface TimeRangeControlProps {
  value: TimeRangeValue;
  onChange: (value: TimeRangeValue) => void;
  options?: { label: string; value: string }[];
}

const DEFAULT_OPTIONS = [
  { label: "7D", value: "7" },
  { label: "30D", value: "30" },
  { label: "ALL", value: "0" },
];

/**
 * Mismo look & feel que el selector de rango de fechas de /maps:
 * botones 7D / 30D / ALL + un botón de calendario que revela un rango
 * de fecha inicio -> fecha fin manual.
 */
export default function TimeRangeControl({
  value,
  onChange,
  options,
}: TimeRangeControlProps) {
  const { t } = useTranslation();
  const resolvedOptions = options ?? [
    { label: t("common.days7"), value: "7" },
    { label: t("common.days30"), value: "30" },
    { label: t("common.daysAll"), value: "0" },
  ];
  const showCustomDate = value.mode === "custom";

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="flex rounded-xl p-1 border border-white/10 bg-black/40 shadow-inner">
        {resolvedOptions.map((opt) => (
          <button
            key={opt.value}
            onClick={() =>
              onChange({ ...value, mode: "days", days: opt.value })
            }
            className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all ${
              value.mode === "days" && value.days === opt.value
                ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                : "text-gray-500 hover:text-white"
            }`}
          >
            {opt.label}
          </button>
        ))}
        <button
          onClick={() =>
            onChange({ ...value, mode: showCustomDate ? "days" : "custom" })
          }
          className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
            showCustomDate
              ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
              : "text-gray-500 hover:text-white"
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>

      {showCustomDate && (
        <div className="flex items-center rounded-xl p-1 border border-white/10 bg-black/40 shadow-inner animate-in fade-in slide-in-from-right-4 duration-500">
          <div className="flex items-center px-2 py-0.5 gap-2">
            <input
              type="date"
              value={value.startDate}
              onChange={(e) =>
                onChange({ ...value, startDate: e.target.value })
              }
              className="text-[10px] text-white font-black focus:outline-none [color-scheme:dark] w-24"
            />
            <span className="text-primary font-black text-[10px] opacity-50">
              {t("common.to")}
            </span>
            <input
              type="date"
              value={value.endDate}
              onChange={(e) => onChange({ ...value, endDate: e.target.value })}
              className="text-[10px] text-white font-black focus:outline-none [color-scheme:dark] w-24"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// update v1.1
