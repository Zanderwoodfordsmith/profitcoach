"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";

/** Shared by a job's page and a project's page, so the two look the same (11 Dec). */

/** Headings on a job's page (Done when, Scope). */
export const PAGE_HEADING = "mt-8 text-base font-semibold text-slate-900";

/** ClickUp-style property row: grey icon and label, then the value. */
export function MetaRow({
  icon: Icon,
  label,
  children,
  narrow = false,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
  /** A job page's side panel: a shorter label column so values fit on one line. */
  narrow?: boolean;
}) {
  return (
    <div className={`grid min-h-9 ${narrow ? "grid-cols-[6.25rem_minmax(0,1fr)]" : "grid-cols-[7.5rem_minmax(0,1fr)]"} items-center gap-x-3 text-sm`}>
      <span className="flex items-center gap-2 text-slate-400">
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A job page's side section (Properties, Checklist) that folds, with the arrow after its name. */
export function SidePanel({
  title,
  meta,
  open,
  onToggle,
  children,
}: {
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-slate-200 py-4 first:pt-0 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-900"
      >
        {title}
        {meta ? <span className="font-normal text-slate-400">{meta}</span> : null}
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "" : "-rotate-90"}`} aria-hidden />
      </button>
      {open ? <div className="mt-2">{children}</div> : null}
    </section>
  );
}

/**
 * A job page's slim bar, like Linear's: just under the top menu (which never
 * changes), the way back on the left and the job's buttons on the right. It
 * stays put as you scroll.
 */
export function JobPageBar({
  trail,
  actions,
  stickyTop,
}: {
  trail: React.ReactNode;
  actions?: React.ReactNode;
  stickyTop: number;
}) {
  return (
    <div
      style={{ top: stickyTop }}
      className="sticky z-20 -mx-4 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-4 py-1.5 md:-mx-8 md:px-8"
    >
      {/* Phones show "Jobs › #154" only, so it keeps its width; wide screens truncate the title. */}
      <div className="min-w-0 flex-1 max-md:min-w-fit">{trail}</div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
