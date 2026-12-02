"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { fieldClass } from "@/components/ui/Field";
import {
  dayOffLabel,
  isYearlyDayOff,
  parseDaysOff,
} from "@/lib/booking/daysOff";

/**
 * Dates to skip. Each change saves straight away through `onChange`.
 * Shared by Campaign Sender Settings and calendar settings.
 */
export function DaysOffEditor({
  title = "Days off",
  hint,
  daysOff,
  onChange,
  saving,
}: {
  title?: string;
  hint?: string;
  daysOff: string[];
  onChange: (next: string[]) => void;
  saving?: boolean;
}) {
  const [date, setDate] = useState("");
  const [everyYear, setEveryYear] = useState(true);

  function add() {
    if (!date) return;
    const value = everyYear ? date.slice(5) : date;
    onChange(parseDaysOff([...daysOff, value]));
    setDate("");
  }

  return (
    <div className={cardClass("plain", "p-4")}>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}

      {daysOff.length ? (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {daysOff.map((d) => (
            <li
              key={d}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-2.5 pr-1 text-xs font-medium text-slate-700"
            >
              {dayOffLabel(d)}
              {isYearlyDayOff(d) ? (
                <span className="font-normal text-slate-400">every year</span>
              ) : null}
              <button
                type="button"
                disabled={saving}
                onClick={() => onChange(daysOff.filter((x) => x !== d))}
                aria-label={`Remove ${dayOffLabel(d)}`}
                className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-slate-400">No days off.</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="date"
          aria-label="Day off"
          className={fieldClass("input", "small", "w-40 shrink-0")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
            checked={everyYear}
            onChange={(e) => setEveryYear(e.target.checked)}
          />
          Every year
        </label>
        <button
          type="button"
          disabled={!date || saving}
          onClick={add}
          className={buttonClass("quiet", "small", "ml-auto")}
        >
          Add
        </button>
      </div>
    </div>
  );
}
