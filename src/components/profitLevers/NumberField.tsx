"use client";

import { useState } from "react";

/** A number box that lets the owner's figure be typed freely, and only passes on numbers. */
export function NumberField({
  id,
  value,
  onChange,
  prefix,
  suffix,
  max,
  width = "w-full",
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  max?: number;
  width?: string;
}) {
  const shown = value ? String(Math.round(value * 100) / 100) : "";
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className={`flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-[#0c5290] focus-within:ring-2 focus-within:ring-sky-100 ${width}`}>
      {prefix ? <span className="text-slate-400">{prefix}</span> : null}
      <input
        id={id}
        inputMode="decimal"
        className="w-full min-w-0 bg-transparent tabular-nums text-slate-900 outline-none"
        value={draft ?? shown}
        onChange={(event) => {
          const text = event.target.value.replace(/[£,%×\s]/g, "");
          setDraft(text);
          const parsed = text === "" ? 0 : Number(text);
          if (Number.isFinite(parsed) && parsed >= 0) onChange(max !== undefined ? Math.min(parsed, max) : parsed);
        }}
        onBlur={() => setDraft(null)}
      />
      {suffix ? <span className="text-slate-400">{suffix}</span> : null}
    </span>
  );
}
