"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Lightbulb, Play, Rocket } from "lucide-react";
import { STAGE_LOOK, StageCircle } from "@/components/practice/StageCircle";
import { ROADMAP_SCORES, type RoadmapStatus } from "@/lib/roadmap/types";

/** Shared pieces of the roadmap views (List, Projects): score pills, dropdowns, the group caret. */

/** Each status's name and chip colour, wherever the roadmap shows one. */
export const ROADMAP_STATUS_META: Record<RoadmapStatus, { label: string; chip: string }> = {
  todo: { label: "To do", chip: "bg-slate-200/80 text-slate-700" },
  up_next: { label: "Up next", chip: "bg-orange-100 text-orange-800" },
  in_progress: { label: "In progress", chip: "bg-blue-100 text-blue-800" },
  review: { label: "Review", chip: "bg-yellow-200/80 text-yellow-900" },
  done: { label: "Ready", chip: "bg-emerald-100 text-emerald-800" },
  live: { label: "Live", chip: "bg-slate-300/80 text-slate-700" },
  evaluate: { label: "Evaluate", chip: "bg-violet-100 text-violet-800" },
  parked: { label: "Parked", chip: "bg-slate-200/70 text-slate-500" },
  vetoed: { label: "Vetoed", chip: "bg-rose-100 text-rose-700" },
};

/** Job statuses in pipeline order, like the board left to right; Ideas and To do hold more than one. */
export const JOB_STATUS_SECTIONS: { label: string | null; items: RoadmapStatus[] }[] = [
  { label: "Ideas", items: ["evaluate", "parked", "vetoed"] },
  { label: "To do", items: ["up_next", "todo"] },
  { label: null, items: ["in_progress"] },
  { label: null, items: ["review"] },
  { label: null, items: ["done"] },
  { label: null, items: ["live"] },
];

/** Menu names where a status reads differently inside its section. */
export const JOB_STATUS_MENU_LABEL: Partial<Record<RoadmapStatus, string>> = {
  todo: "Later",
};

/**
 * A job's status icon that opens a status menu (11 Dec), like Linear's lists: in the
 * Jobs list and in an open project row. Pipeline order; Ideas and To do open to show
 * their parts (the one holding the job's status starts open). Clicks stay here, so
 * the row around it can open the job.
 */
export function JobStatusMenu({
  status,
  onChange,
  trigger,
  up = false,
}: {
  /** Null when several jobs are picked at once (the bulk bar). */
  status: RoadmapStatus | null;
  onChange: (next: RoadmapStatus) => void;
  /** Shown instead of the status icon, e.g. a "Status" button. */
  trigger?: React.ReactNode;
  /** Open upwards, for the bar at the bottom of the screen. */
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const ref = useDismiss(open, () => setOpen(false));
  const pick = (next: RoadmapStatus) => {
    setOpen(false);
    if (next !== status) onChange(next);
  };
  const item = (st: RoadmapStatus, indent: boolean) => (
    <button
      key={st}
      type="button"
      onClick={() => pick(st)}
      className={`flex w-full items-center gap-2 rounded-lg py-1.5 pr-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 ${indent ? "pl-7" : "pl-2"}`}
    >
      <StatusIcon status={st} />
      <span className="flex-1">{JOB_STATUS_MENU_LABEL[st] && indent ? JOB_STATUS_MENU_LABEL[st] : ROADMAP_STATUS_META[st].label}</span>
      {status === st ? <Check className="h-4 w-4 text-slate-500" aria-hidden /> : null}
    </button>
  );
  return (
    <span ref={ref} className="relative inline-flex shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-expanded={open}
        title={status ? `Status: ${ROADMAP_STATUS_META[status].label}. Change it` : "Change status"}
        onClick={() => {
          setOpen((o) => !o);
          setOpenSection(JOB_STATUS_SECTIONS.find((sec) => sec.label && status && sec.items.includes(status))?.label ?? null);
        }}
        className={trigger ? "inline-flex" : "inline-flex h-5 w-5 items-center justify-center rounded hover:bg-slate-200/70"}
      >
        {trigger ?? (status ? <StatusIcon status={status} /> : null)}
      </button>
      {open ? (
        <div className={`absolute left-0 z-30 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg ${up ? "bottom-full mb-2" : "top-full mt-1"}`}>
          {JOB_STATUS_SECTIONS.map((sec) => {
            if (!sec.label) return sec.items.map((st) => item(st, false));
            const expanded = openSection === sec.label;
            return (
              <div key={sec.label}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenSection(expanded ? null : sec.label)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 transition hover:bg-slate-50"
                >
                  <StatusIcon status={sec.label === "To do" ? "todo" : sec.items[0]} />
                  <span className="flex-1">{sec.label}</span>
                  {!expanded && status && sec.items.includes(status) ? <Check className="h-4 w-4 text-slate-500" aria-hidden /> : null}
                  <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${expanded ? "" : "-rotate-90"}`} aria-hidden />
                </button>
                {expanded ? sec.items.map((st) => item(st, true)) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </span>
  );
}

/** Red at 1 up to green at 5, for impact, ease and their total. */
export const SCORE_TONE: Record<number, { fill: string; text: string; soft: string }> = {
  1: { fill: "bg-rose-500", text: "text-rose-700", soft: "bg-rose-50" },
  2: { fill: "bg-orange-400", text: "text-orange-700", soft: "bg-orange-50" },
  3: { fill: "bg-amber-400", text: "text-amber-700", soft: "bg-amber-50" },
  4: { fill: "bg-lime-500", text: "text-lime-700", soft: "bg-lime-50" },
  5: { fill: "bg-emerald-500", text: "text-emerald-700", soft: "bg-emerald-50" },
};

export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, close]);
  return ref;
}

export function MetaDropdown({
  display,
  options,
  onClear,
  bare = false,
  alignRight = false,
}: {
  display: React.ReactNode;
  options: { key: string; node: React.ReactNode; selected: boolean; onSelect: () => void }[];
  onClear?: () => void;
  /** The display is its own pill, chevron included. */
  bare?: boolean;
  /** Open the menu leftwards, for cells at the right edge. */
  alignRight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative inline-flex max-w-full">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={
          bare
            ? "inline-flex max-w-full rounded-full px-1 py-0.5 text-left transition hover:opacity-90"
            : "inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-left transition hover:bg-slate-100"
        }
      >
        {display}
        {bare ? null : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
        )}
      </button>
      {open ? (
        <div className={`absolute top-full z-30 mt-1 ${alignRight ? "right-0" : "left-0"} min-w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg`}>
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => {
                o.onSelect();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 transition hover:bg-slate-50"
            >
              <span className="flex flex-1 items-center gap-2">{o.node}</span>
              {o.selected ? <Check className="h-4 w-4 text-slate-500" aria-hidden /> : null}
            </button>
          ))}
          {onClear ? (
            <button
              type="button"
              onClick={() => {
                onClear();
                setOpen(false);
              }}
              className="mt-1 w-full rounded-lg border-t border-slate-100 px-2 py-1.5 text-left text-xs font-medium text-slate-500 transition hover:bg-slate-50"
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Score as one coloured pill: number and short name, red at 1 to green at 5. */
export function ScorePill({
  value,
  name,
  chevron = false,
}: {
  value: number | null;
  name?: string;
  chevron?: boolean;
}) {
  if (!value) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-sm text-slate-500">
        Set
        {chevron ? <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden /> : null}
      </span>
    );
  }
  const tone = SCORE_TONE[value];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold ${tone.soft} ${tone.text}`}
    >
      <span className="tabular-nums">{value}</span>
      {name ? <span className="font-medium">{name}</span> : null}
      {chevron ? <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden /> : null}
    </span>
  );
}

/** Score as five rising bars (like Linear's priority icon), filled up to the score in its colour. */
export function ScoreBars({
  value,
  label,
  names,
}: {
  value: number | null;
  label: string;
  names?: Record<number, string>;
}) {
  const tone = value ? SCORE_TONE[value] : null;
  const title = value ? `${label} ${value}${names?.[value] ? `: ${names[value]}` : ""}` : `${label}: not set`;
  return (
    <span title={title} aria-label={title} role="img" className="inline-flex h-3.5 items-end gap-px">
      {ROADMAP_SCORES.map((n) => (
        <span
          key={n}
          className={`w-[3px] rounded-[1px] ${tone && value !== null && n <= value ? tone.fill : "bg-slate-200"}`}
          style={{ height: `${4 + (n - 1) * 2.5}px` }}
        />
      ))}
    </span>
  );
}

/** Impact and ease side by side as bar icons, for cards. */
export function ScoreBarsPair({
  impact,
  ease,
  impactNames,
  easeNames,
}: {
  impact: number | null;
  ease: number | null;
  impactNames?: Record<number, string>;
  easeNames?: Record<number, string>;
}) {
  if (impact === null && ease === null) return null;
  return (
    <span className="inline-flex items-end gap-1.5">
      <ScoreBars value={impact} label="Impact" names={impactNames} />
      <ScoreBars value={ease} label="Ease" names={easeNames} />
    </span>
  );
}

export function ScoreDropdown({
  value,
  names,
  onChange,
  label = "Score",
  compact,
}: {
  value: number | null;
  names: Record<number, string>;
  onChange: (value: number | null) => void;
  /** Impact or Ease: names the bars for hover and screen readers. */
  label?: string;
  /** In a right-hand table cell: open the menu leftwards. */
  compact?: { label: string };
}) {
  const name = compact?.label ?? label;
  return (
    <MetaDropdown
      bare
      alignRight={Boolean(compact)}
      display={
        <span className="inline-flex items-center px-1 py-1">
          <ScoreBars value={value} label={name} names={names} />
        </span>
      }
      options={[...ROADMAP_SCORES].reverse().map((n) => ({
        key: String(n),
        selected: value === n,
        onSelect: () => onChange(n),
        node: <ScoreChoice value={n} label={name} names={names} />,
      }))}
      onClear={value ? () => onChange(null) : undefined}
    />
  );
}

/** A score in a picker menu: its bars and its word, e.g. Big. */
export function ScoreChoice({ value, label, names }: { value: number; label: string; names: Record<number, string> }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <ScoreBars value={value} label={label} names={names} />
      <span className="text-slate-700">{names[value]}</span>
    </span>
  );
}

export function Caret({ open, className = "h-3.5 w-3.5 text-slate-500" }: { open: boolean; className?: string }) {
  return (
    <Play
      aria-hidden
      fill="currentColor"
      strokeWidth={0}
      className={`shrink-0 transition-transform ${className} ${
        open ? "rotate-90" : ""
      }`}
    />
  );
}


/** The Board / List / Graph style switch, for the roadmap tabs. */
export function ViewToggle<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { key: T; label: string; icon: React.ComponentType<{ className?: string }> }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex overflow-hidden rounded-lg border border-slate-200">
      {options.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition ${
            value === key ? "bg-sky-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Icon className="h-3.5 w-3.5" /> {label}
        </button>
      ))}
    </div>
  );
}

/**
 * A job's status, drawn like the Blueprint's (StageCircle): grey ring to do,
 * blue half in progress, amber three quarters in review, green tick ready.
 * Ideas are a light bulb, Live a rocket, Vetoed a red cross.
 */
const CIRCLE_LOOK = {
  todo: STAGE_LOOK.bca_todo,
  up_next: { fill: 0, color: "text-orange-500" },
  in_progress: STAGE_LOOK.in_progress,
  review: STAGE_LOOK.coach_review,
  done: STAGE_LOOK.done,
} as const;

export function StatusIcon({ status, className = "h-3.5 w-3.5" }: { status: RoadmapStatus; className?: string }) {
  if (status === "evaluate" || status === "parked") {
    return (
      <Lightbulb
        className={`shrink-0 ${status === "evaluate" ? "text-violet-500" : "text-slate-400"} ${className}`}
        aria-hidden
      />
    );
  }
  if (status === "live") return <Rocket className={`shrink-0 text-emerald-700 ${className}`} aria-hidden />;
  if (status === "vetoed") {
    return (
      <svg viewBox="0 0 14 14" className={`shrink-0 text-rose-500 ${className}`} aria-hidden fill="none">
        <circle cx="7" cy="7" r="7" fill="currentColor" />
        <path d="M4.8 4.8 9.2 9.2M9.2 4.8 4.8 9.2" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  return <StageCircle look={CIRCLE_LOOK[status]} className={className} />;
}
