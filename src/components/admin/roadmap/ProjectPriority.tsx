"use client";

import { PROJECT_PRIORITIES, PROJECT_PRIORITY_LABEL, type ProjectPriority } from "@/lib/roadmap/projectTypes";
import { MetaDropdown } from "./roadmapUi";
import { PropertyPill } from "./roadmapPills";

/** Linear's priority icons: three dashes for none, a red "!" for Urgent, then three, two or one bars filled. */
export function PriorityIcon({ priority, className = "h-3.5 w-3.5" }: { priority: ProjectPriority | null; className?: string }) {
  if (priority === "urgent") {
    return (
      <svg viewBox="0 0 14 14" className={`shrink-0 ${className}`} aria-hidden>
        <rect x="0.5" y="0.5" width="13" height="13" rx="3" fill="#dc2626" />
        <path d="M7 3.5v4.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="7" cy="10.2" r="1" fill="#fff" />
      </svg>
    );
  }
  if (!priority) {
    return (
      <svg viewBox="0 0 14 14" className={`shrink-0 ${className}`} aria-hidden>
        {[1.5, 5.75, 10].map((x) => (
          <rect key={x} x={x} y="6.25" width="2.5" height="1.5" rx="0.5" fill="#94a3b8" />
        ))}
      </svg>
    );
  }
  const filled = priority === "high" ? 3 : priority === "medium" ? 2 : 1;
  return (
    <svg viewBox="0 0 14 14" className={`shrink-0 ${className}`} aria-hidden>
      {[0, 1, 2].map((i) => {
        const h = 4 + i * 3.5;
        return <rect key={i} x={1.5 + i * 4.25} y={13 - h} width="2.75" height={h} rx="0.75" fill={i < filled ? "#334155" : "#cbd5e1"} />;
      })}
    </svg>
  );
}

export function PriorityLabel({ priority }: { priority: ProjectPriority | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-800">
      <PriorityIcon priority={priority} />
      {priority ? PROJECT_PRIORITY_LABEL[priority] : "No priority"}
    </span>
  );
}

/** Pick a priority. Bare (the list) shows only the icon; otherwise the icon and its name, or a pill in a sheet. */
export function PriorityDropdown({
  value,
  onChange,
  look = "label",
}: {
  value: ProjectPriority | null;
  onChange: (next: ProjectPriority | null) => void;
  look?: "icon" | "label" | "pill";
}) {
  const title = value ? `Priority: ${PROJECT_PRIORITY_LABEL[value]}` : "Set priority";
  const display =
    look === "icon" ? (
      <span title={title} aria-label={title} className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-slate-200/60">
        <PriorityIcon priority={value} />
      </span>
    ) : look === "pill" ? (
      <PropertyPill muted={!value}>
        <PriorityIcon priority={value} />
        {value ? PROJECT_PRIORITY_LABEL[value] : "Priority"}
      </PropertyPill>
    ) : (
      <PriorityLabel priority={value} />
    );
  return (
    <MetaDropdown
      bare={look !== "label"}
      display={display}
      options={[null, ...PROJECT_PRIORITIES].map((p) => ({
        key: p ?? "none",
        selected: value === p,
        onSelect: () => onChange(p),
        node: <PriorityLabel priority={p} />,
      }))}
    />
  );
}
