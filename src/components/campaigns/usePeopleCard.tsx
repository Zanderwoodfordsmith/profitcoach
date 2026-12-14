"use client";

import { ListFilter, Star, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ProspectTableAvatar } from "@/components/prospects/ProspectTableAvatar";
import { buttonClass } from "@/components/ui/Button";
import { poolDisplayName, poolLeadCompany, type PoolPerson } from "@/lib/pool/poolPeople";
import type { InsightGroup } from "@/lib/pool/ownersInsights";

/**
 * Hover any part of a chart to see who is in it: a white card with the people
 * and a button that filters the list to them. Click keeps it open. It sits on
 * top of the page, so no panel can cut it off.
 */

const WIDTH = 328;
const OPEN_MS = 160;
/** Slower to swap while a card is open, so crossing other counties to reach it doesn't change it. */
const SWAP_MS = 260;
const PEOPLE_SHOWN = 100;

export type PeopleFilter = { kind: string; label: string; ids: string[] };
type Open = { kind: string; group: InsightGroup; anchor: DOMRect; y: number; pinned: boolean; from: Element };

export function isVipPerson(person: PoolPerson | undefined): boolean {
  return Boolean(person?.tags.some((tag) => tag.toLowerCase() === "vip"));
}

export function usePeopleCard(
  rows: PoolPerson[],
  total: number,
  onFilter: (filter: PeopleFilter) => void,
  /** Something more to show in a group's card, above the filter button. */
  more?: (kind: string, label: string) => ReactNode
) {
  const [open, setOpen] = useState<Open | null>(null);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const timer = useRef<{ run: () => void; ms: number; id: number } | null>(null);
  const pointerY = useRef(0);

  const cancel = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current.id);
    timer.current = null;
  }, []);
  const later = useCallback(
    (ms: number, run: () => void) => {
      cancel();
      timer.current = { run, ms, id: window.setTimeout(run, ms) };
    },
    [cancel]
  );
  const restart = useCallback(() => {
    if (timer.current) later(timer.current.ms, timer.current.run);
  }, [later]);
  const close = useCallback(() => {
    cancel();
    setOpen(null);
  }, [cancel]);
  useEffect(() => cancel, [cancel]);

  const show = useCallback((kind: string, group: InsightGroup, from: Element, pinned: boolean) => {
    // Beside the whole chart where one is marked, so the card never covers the next bar or county.
    const anchor = (from.closest("[data-people-anchor]") ?? from).getBoundingClientRect();
    setOpen({ kind, group, anchor, y: pointerY.current || anchor.top + 40, pinned, from });
  }, []);

  /** Spread onto a bar, slice, county or row. */
  const bind = useCallback(
    (kind: string, group: InsightGroup) => {
      if (!group.count) return {};
      return {
        onPointerEnter: (e: PointerEvent<Element>) => {
          if (e.pointerType !== "mouse" || openRef.current?.pinned) return;
          pointerY.current = e.clientY;
          const from = e.currentTarget;
          if (openRef.current?.from === from) cancel();
          else later(openRef.current ? SWAP_MS : OPEN_MS, () => show(kind, group, from, false));
        },
        onPointerMove: (e: PointerEvent<Element>) => {
          if (!openRef.current) pointerY.current = e.clientY;
        },
        onPointerLeave: (e: PointerEvent<Element>) => {
          if (e.pointerType !== "mouse" || openRef.current?.pinned) return;
          later(SWAP_MS, () => setOpen(null));
        },
        onClick: (e: MouseEvent<Element>) => {
          cancel();
          // A key press has no pointer position.
          pointerY.current = e.detail ? e.clientY : e.currentTarget.getBoundingClientRect().top + 20;
          show(kind, group, e.currentTarget, true);
        },
      };
    },
    [cancel, later, show]
  );

  const card = open ? (
    <PeopleCard
      key={`${open.kind}:${open.group.label}`}
      open={open}
      rows={rows}
      total={total}
      onHold={cancel}
      onApproach={restart}
      onLeave={() => !open.pinned && later(SWAP_MS, () => setOpen(null))}
      onClose={close}
      onFilter={(filter) => {
        close();
        onFilter(filter);
      }}
    >
      {more?.(open.kind, open.group.label)}
    </PeopleCard>
  ) : null;

  /** The part that's open now, if it's in one of these charts. */
  const openIn = (...kinds: string[]) => (open && kinds.includes(open.kind) ? open.group.label : null);
  return { bind, card, openIn };
}

function PeopleCard({
  open,
  rows,
  total,
  onHold,
  onApproach,
  onLeave,
  onClose,
  onFilter,
  children,
}: {
  open: Open;
  rows: PoolPerson[];
  total: number;
  onHold: () => void;
  onApproach: () => void;
  onLeave: () => void;
  onClose: () => void;
  onFilter: (filter: PeopleFilter) => void;
  children?: ReactNode;
}) {
  const { kind, group, anchor, pinned, from } = open;
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const people = group.at.map((i) => rows[i]).filter((p): p is PoolPerson => Boolean(p));
  const share = (group.count / total) * 100;
  const more = group.count - Math.min(people.length, PEOPLE_SHOWN);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const gap = 10;
    const edge = 12;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    let left = anchor.right + gap;
    if (left + width > window.innerWidth - edge) left = anchor.left - gap - width;
    // No room either side (a phone): centre it.
    if (left < edge) left = Math.max(edge, (window.innerWidth - width) / 2);
    setPlace({ left, top: Math.max(edge, Math.min(open.y - 72, window.innerHeight - height - edge)) });
  }, [anchor, open.y]);

  // While the pointer is heading for the card, don't close it or swap it.
  useEffect(() => {
    if (pinned) return;
    let last = Infinity;
    const onMove = (e: globalThis.PointerEvent) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const away = Math.hypot(Math.max(box.left - e.clientX, 0, e.clientX - box.right), Math.max(box.top - e.clientY, 0, e.clientY - box.bottom));
      if (away < last) onApproach();
      last = away;
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [pinned, onApproach]);

  useEffect(() => {
    const outside = (e: Event) => !(e.target instanceof Node && ref.current?.contains(e.target));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onClose();
      if (from instanceof HTMLElement) from.focus();
    };
    const onOutside = (e: Event) => outside(e) && onClose();
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onOutside, { capture: true });
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onOutside, { capture: true });
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [onClose, from]);

  useEffect(() => {
    if (pinned) ref.current?.focus({ preventScroll: true });
  }, [pinned]);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={`${group.label}: ${group.count} people`}
      tabIndex={-1}
      onPointerEnter={onHold}
      onPointerLeave={onLeave}
      className="fixed z-[220] flex max-h-[min(30rem,calc(100vh-24px))] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)] outline-none"
      style={{ width: `min(${WIDTH}px, calc(100vw - 24px))`, left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? "visible" : "hidden" }}
    >
      <div aria-hidden className="h-1 shrink-0 bg-gradient-to-r from-sky-800 via-sky-500 to-sky-300" />
      <div className="flex items-start gap-3 px-4 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-ui font-semibold text-slate-900">{group.label === "Not known" ? `${kind} not known` : group.label}</p>
          <p className="text-caption text-slate-500">
            {group.count.toLocaleString("en-GB")} {group.count === 1 ? "person" : "people"}, {share < 1 ? "under 1" : Math.round(share)}% of the list
          </p>
        </div>
        {pinned ? (
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {people.slice(0, PEOPLE_SHOWN).map((person) => (
          <PersonLine key={person.id} person={person} />
        ))}
        {more > 0 ? <li className="px-2 py-2 text-caption text-slate-500">And {more.toLocaleString("en-GB")} more. Apply the filter to see everyone.</li> : null}
      </ul>
      {children}
      <div className="border-t border-slate-100 p-3">
        <button
          type="button"
          onClick={() => onFilter({ kind, label: group.label, ids: people.map((p) => p.id) })}
          className={buttonClass("main", "small", "w-full justify-center")}
        >
          <ListFilter className="h-3.5 w-3.5" aria-hidden />
          Apply filter
        </button>
      </div>
    </div>,
    document.body
  );
}

function PersonLine({ person }: { person: PoolPerson }) {
  const name = poolDisplayName(person);
  const detail = poolLeadCompany(person) ?? person.job_title;
  const inside = (
    <>
      <ProspectTableAvatar name={name} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-ui font-medium text-slate-900">{name}</span>
          {isVipPerson(person) ? <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label="VIP" /> : null}
        </span>
        {detail ? <span className="block truncate text-caption text-slate-500">{detail}</span> : null}
      </span>
    </>
  );
  const line = "flex items-center gap-2.5 rounded-md px-2 py-1.5";
  return (
    <li>
      {person.linkedin_url ? (
        <a href={person.linkedin_url} target="_blank" rel="noreferrer" title="Open on LinkedIn" className={`${line} hover:bg-slate-50`}>
          {inside}
        </a>
      ) : (
        <span className={line}>{inside}</span>
      )}
    </li>
  );
}
