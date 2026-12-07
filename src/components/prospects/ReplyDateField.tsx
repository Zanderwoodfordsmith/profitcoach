"use client";

import { fieldClass } from "@/components/ui/Field";
import { replyDateRange, type ReplyDateFilter } from "@/lib/prospects/replyDateFilter";

/** "Replied" date picker inside a Filter menu. */
export function ReplyDateField({
  value,
  onChange,
}: {
  value: ReplyDateFilter;
  onChange: (next: ReplyDateFilter) => void;
}) {
  const range = replyDateRange(value);
  return (
    <div className="mt-3">
      <label className="block text-xs font-medium text-slate-600">
        Date they replied
        <select
          className={fieldClass("select", "small", "mt-1")}
          value={range ? "range" : value}
          onChange={(e) => onChange(e.target.value === "range" ? ".." : e.target.value)}
        >
          <option value="all">Any time</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="range">Choose dates</option>
        </select>
      </label>
      {range ? (
        <div className="mt-2 space-y-2">
          <label className="block text-xs font-medium text-slate-600">
            From
            <input
              type="date"
              className={fieldClass("input", "small", "mt-1")}
              value={range.from}
              max={range.to || undefined}
              onChange={(e) => onChange(`${e.target.value}..${range.to}`)}
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            To
            <input
              type="date"
              className={fieldClass("input", "small", "mt-1")}
              value={range.to}
              min={range.from || undefined}
              onChange={(e) => onChange(`${range.from}..${e.target.value}`)}
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
