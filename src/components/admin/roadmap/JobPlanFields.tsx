"use client";

import { MetaDropdown } from "./roadmapUi";
import { TEAM_MEMBERS } from "@/lib/roadmap/types";
import { WEEKDAY_SHORT, recurrenceLabel, type JobRecurrence } from "@/lib/roadmap/recurrence";

/**
 * A job's planning fields (11 Dec): who it's for, the day it's planned for, and
 * whether it repeats. On the job page's Properties and on the Planner.
 */

const OWNER_TONE: Record<string, string> = {
  Zander: "bg-[#0c5290] text-white",
  Pam: "bg-pink-100 text-pink-800",
  Jesse: "bg-amber-100 text-amber-900",
  Jay: "bg-emerald-100 text-emerald-800",
  Alex: "bg-violet-100 text-violet-800",
  "Jan Christian": "bg-indigo-100 text-indigo-800",
};

/** A small round initial for a person, like ClickUp's assignee bubble. */
export function OwnerBubble({ name, className = "h-5 w-5 text-[10px]" }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span title={name} className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${OWNER_TONE[name] ?? "bg-slate-200 text-slate-700"} ${className}`}>
      {initials}
    </span>
  );
}

export function OwnerDropdown({ value, onChange }: { value: string | null; onChange: (next: string | null) => void }) {
  return (
    <MetaDropdown
      display={
        value ? (
          <span className="flex items-center gap-2 font-medium text-slate-800">
            <OwnerBubble name={value} />
            {value}
          </span>
        ) : (
          <span className="text-slate-400">No owner</span>
        )
      }
      options={[
        { key: "none", selected: !value, onSelect: () => onChange(null), node: <span className="text-slate-500">No owner</span> },
        ...TEAM_MEMBERS.map((m) => ({
          key: m,
          selected: value === m,
          onSelect: () => onChange(m),
          node: (
            <span className="flex items-center gap-2">
              <OwnerBubble name={m} />
              {m}
            </span>
          ),
        })),
      ]}
    />
  );
}

/** The Planner day: a date box, with a clear button. */
export function PlannedDayField({ value, onChange }: { value: string | null; onChange: (next: string | null) => void }) {
  return (
    <span className="flex items-center gap-1">
      <input
        type="date"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        aria-label="Planned for"
        className={`rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:bg-slate-100 focus:border-sky-400 focus:bg-white focus:outline-none ${value ? "font-medium text-slate-800" : "text-slate-400"}`}
      />
      {value ? (
        <button type="button" onClick={() => onChange(null)} className="text-caption text-slate-400 hover:text-slate-700">
          Clear
        </button>
      ) : null}
    </span>
  );
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Doesn't repeat, every day, weekdays, weekly on chosen days, or monthly. Starts from the planned day (or today). */
export function RepeatField({
  value,
  plannedOn,
  onChange,
}: {
  value: JobRecurrence | null;
  plannedOn: string | null;
  onChange: (next: JobRecurrence | null) => void;
}) {
  const from = plannedOn ?? todayIso();
  const [y, m, d] = from.split("-").map(Number);
  const startDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const options: { key: string; label: string; rec: JobRecurrence | null }[] = [
    { key: "none", label: "Doesn't repeat", rec: null },
    { key: "daily", label: "Every day", rec: { freq: "daily", from } },
    { key: "weekdays", label: "Weekdays", rec: { freq: "weekdays", from } },
    { key: "weekly", label: `Weekly on ${WEEKDAY_SHORT[startDow]}`, rec: { freq: "weekly", days: [startDow], from } },
    { key: "monthly", label: recurrenceLabel({ freq: "monthly", from }) ?? "Monthly", rec: { freq: "monthly", from } },
  ];
  const toggleDay = (day: number) => {
    if (!value || value.freq !== "weekly") return;
    const days = (value.days ?? []).includes(day) ? (value.days ?? []).filter((x) => x !== day) : [...(value.days ?? []), day];
    if (days.length) onChange({ ...value, days: days.sort() });
  };
  return (
    <div className="min-w-0">
      <MetaDropdown
        display={
          value ? (
            <span className="font-medium text-slate-800">{recurrenceLabel(value)}</span>
          ) : (
            <span className="text-slate-400">Doesn&apos;t repeat</span>
          )
        }
        options={options.map((o) => ({
          key: o.key,
          selected: (value?.freq ?? "none") === o.key,
          onSelect: () => onChange(o.rec),
          node: <span>{o.label}</span>,
        }))}
      />
      {value?.freq === "weekly" ? (
        <div className="mt-1 flex gap-1 px-2" role="group" aria-label="Repeat on">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => {
            const on = (value.days ?? []).includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() => toggleDay(day)}
                className={`h-6 w-7 rounded text-caption font-medium transition ${on ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
              >
                {WEEKDAY_SHORT[day].slice(0, 2)}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
