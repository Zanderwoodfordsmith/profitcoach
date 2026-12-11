"use client";

import { ChevronDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * The Timeline header (11 Dec): the coach's photo and name; click to jump to
 * any other coach. A search box at the top, then the coaches opened most
 * recently on this browser, then everyone A to Z.
 */

export type CoachOptionLite = { key: string; label: string; avatarUrl: string | null };

const RECENT_KEY = "support-timeline-recent";
const RECENT_MAX = 6;

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function initials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function Face({ label, url, big }: { label: string; url: string | null; big?: boolean }) {
  const box = big ? "h-9 w-9 text-caption" : "h-6 w-6 text-[0.6rem]";
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" referrerPolicy="no-referrer" className={`${box} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <span className={`${box} flex shrink-0 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-700`}>
      {initials(label)}
    </span>
  );
}

export function CoachSwitcher({
  current,
  options,
  subtitle,
  onPick,
}: {
  current: CoachOptionLite;
  options: CoachOptionLite[];
  subtitle: string;
  onPick: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Opening a coach puts them first in Recent.
  useEffect(() => {
    const next = [current.key, ...readRecent().filter((k) => k !== current.key)].slice(0, RECENT_MAX);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  }, [current.key]);

  function show() {
    setRecent(readRecent().filter((k) => k !== current.key));
    setQuery("");
    setOpen(true);
  }

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const byKey = useMemo(() => new Map(options.map((o) => [o.key, o])), [options]);
  const az = useMemo(() => [...options].sort((a, b) => a.label.localeCompare(b.label)), [options]);
  const q = query.trim().toLowerCase();
  const matches = q ? az.filter((o) => o.label.toLowerCase().includes(q)) : az;
  const recentOptions = q ? [] : recent.map((k) => byKey.get(k)).filter((o): o is CoachOptionLite => Boolean(o));

  function pick(key: string) {
    setOpen(false);
    if (key !== current.key) onPick(key);
  }

  const row = (o: CoachOptionLite) => (
    <li key={o.key}>
      <button
        type="button"
        onClick={() => pick(o.key)}
        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
          o.key === current.key ? "bg-sky-50 font-semibold text-sky-800" : "text-slate-800 hover:bg-slate-50"
        }`}
      >
        <Face label={o.label} url={o.avatarUrl} />
        <span className="truncate">{o.label}</span>
      </button>
    </li>
  );

  return (
    <div className="relative min-w-0">
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        aria-expanded={open}
        className="flex min-w-0 items-center gap-2.5 rounded-lg py-0.5 pr-2 text-left hover:bg-slate-50"
      >
        <Face label={current.label} url={current.avatarUrl} big />
        <span className="min-w-0">
          <span className="flex items-center gap-1 text-sm font-semibold text-slate-900">
            <span className="truncate">{current.label}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
          </span>
          <span className="block truncate text-xs text-slate-500">{subtitle}</span>
        </span>
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-30" aria-hidden onClick={() => setOpen(false)} />
          <div
            className="absolute left-0 top-full z-40 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
          >
            <label className="mb-2 flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && matches[0]) pick(matches[0].key);
                }}
                placeholder="Find a coach"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </label>
            <div className="max-h-80 overflow-y-auto">
              {recentOptions.length ? (
                <>
                  <p className="px-2 pb-1 pt-0.5 text-caption font-semibold uppercase tracking-wide text-slate-400">Recent</p>
                  <ul className="mb-2">{recentOptions.map(row)}</ul>
                  <p className="px-2 pb-1 text-caption font-semibold uppercase tracking-wide text-slate-400">All coaches</p>
                </>
              ) : null}
              {matches.length ? (
                <ul>{matches.map(row)}</ul>
              ) : (
                <p className="px-2 py-3 text-sm text-slate-500">No coach by that name.</p>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
