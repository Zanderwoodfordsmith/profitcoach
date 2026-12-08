"use client";

import { useState } from "react";

/** A number box for their figure. Rates are typed as whole percents (50 for 50%). */
export function NowInput({
  label,
  value,
  unit,
  onChange,
  suffix,
  whatif = false,
}: {
  label: string;
  value: number;
  unit: "percent" | "pounds" | "times" | "count";
  onChange: (value: number) => void;
  suffix?: string;
  /** A what-if value: shown in what-if blue. */
  whatif?: boolean;
}) {
  const shown = unit === "percent" ? Math.round(value * 1000) / 10 : Math.round(value * 100) / 100;
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className={whatif ? "pl-input is-whatif" : "pl-input"}>
      {unit === "pounds" ? <span className="pl-input__unit">£</span> : null}
      <input
        inputMode="decimal"
        aria-label={`${label} now`}
        value={draft ?? (shown ? String(shown) : "")}
        onChange={(event) => {
          const text = event.target.value.replace(/[£,%×\s]/g, "");
          setDraft(text);
          const parsed = text === "" ? 0 : Number(text);
          if (!Number.isFinite(parsed) || parsed < 0) return;
          onChange(unit === "percent" ? Math.min(parsed, 100) / 100 : parsed);
        }}
        onBlur={() => setDraft(null)}
      />
      {unit === "percent" ? <span className="pl-input__unit">%</span> : unit === "times" ? <span className="pl-input__unit">×</span> : null}
      {suffix ? <span className="pl-input__unit">{suffix}</span> : null}
    </span>
  );
}
