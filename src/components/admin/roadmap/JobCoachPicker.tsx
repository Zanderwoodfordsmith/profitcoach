"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { loadCoachDirectory, peekCoachDirectory, type CoachDirectoryRow } from "@/lib/admin/coachDirectoryClient";
import { useDismiss } from "./roadmapUi";

const RECENT_KEY = "pc-job-coach-recent";
const RECENT_MAX = 5;

function readRecent(): string[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function remember(id: string) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((k) => k !== id)].slice(0, RECENT_MAX)));
  } catch {
    /* private mode */
  }
}

export function coachName(c: CoachDirectoryRow): string {
  return c.full_name?.trim() || c.coach_business_name?.trim() || c.slug || "Coach";
}

/** The coach list, painted from cache first, then fresh. */
export function useCoachDirectory(): CoachDirectoryRow[] {
  const [rows, setRows] = useState<CoachDirectoryRow[]>(() => peekCoachDirectory() ?? []);
  useEffect(() => {
    let cancelled = false;
    void loadCoachDirectory()
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return rows;
}

/**
 * Which coach a job is about (16 Dec). Like Support's coach switcher: a search
 * box, the coaches picked most recently, then everyone else A to Z.
 */
export function JobCoachPicker({
  value,
  onChange,
  display,
  bare = false,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  /** What the button shows, given the picked coach's name (null for none). */
  display: (name: string | null) => React.ReactNode;
  /** The display is its own pill (the New job form). */
  bare?: boolean;
}) {
  const coaches = useCoachDirectory();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const ref = useDismiss(open, () => setOpen(false));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const byId = useMemo(() => new Map(coaches.map((c) => [c.id, c])), [coaches]);
  const current = value ? byId.get(value) : undefined;
  const q = query.trim().toLowerCase();
  const recentRows = useMemo(
    () => (q ? [] : recent.map((id) => byId.get(id)).filter((c): c is CoachDirectoryRow => Boolean(c))),
    [q, recent, byId],
  );
  const rest = useMemo(() => {
    const az = [...coaches].sort((a, b) => coachName(a).localeCompare(coachName(b), undefined, { sensitivity: "base" }));
    if (q) return az.filter((c) => `${c.full_name ?? ""} ${c.coach_business_name ?? ""}`.toLowerCase().includes(q));
    const shown = new Set(recentRows.map((c) => c.id));
    return az.filter((c) => !shown.has(c.id));
  }, [coaches, q, recentRows]);

  const pick = (id: string | null) => {
    if (id) remember(id);
    setOpen(false);
    onChange(id);
  };

  const row = (c: CoachDirectoryRow) => (
    <li key={c.id}>
      <button
        type="button"
        onClick={() => pick(c.id)}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 transition hover:bg-slate-50"
      >
        <span className="min-w-0 flex-1 truncate">{coachName(c)}</span>
        {c.id === value ? <Check className="h-4 w-4 shrink-0 text-slate-500" aria-hidden /> : null}
      </button>
    </li>
  );

  return (
    <div ref={ref} className="relative inline-flex max-w-full">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setRecent(readRecent());
            setQuery("");
          }
          setOpen((o) => !o);
        }}
        className={
          bare
            ? "inline-flex max-w-full rounded-full px-1 py-0.5 text-left transition hover:opacity-90"
            : "inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-left transition hover:bg-slate-100"
        }
      >
        {display(current ? coachName(current) : value ? "Coach" : null)}
        {bare ? null : <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />}
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <label className="mb-1.5 flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                const first = recentRows[0] ?? rest[0];
                if (first) pick(first.id);
              }}
              placeholder="Find a coach"
              aria-label="Find a coach"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </label>
          <div className="max-h-72 overflow-y-auto">
            {recentRows.length ? (
              <>
                <p className="px-2 pb-1 pt-0.5 text-caption font-semibold uppercase tracking-wide text-slate-400">Recent</p>
                <ul className="mb-2">{recentRows.map(row)}</ul>
                <p className="px-2 pb-1 text-caption font-semibold uppercase tracking-wide text-slate-400">All coaches</p>
              </>
            ) : null}
            {rest.length ? (
              <ul>{rest.map(row)}</ul>
            ) : (
              <p className="px-2 py-3 text-sm text-slate-500">{coaches.length ? "No coach by that name." : "Loading coaches…"}</p>
            )}
          </div>
          {value ? (
            <button
              type="button"
              onClick={() => pick(null)}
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
