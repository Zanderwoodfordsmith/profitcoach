"use client";

import type { CampaignKind } from "@/lib/practiceKnowledge/boardData";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpDown, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, FileCheck2, GripVertical, ListChecks, MessageSquare, Plus, Search, Send, Zap } from "lucide-react";

import type { BoardCoach } from "@/app/api/admin/blueprints/route";
import type { LaunchStepKey } from "@/lib/practiceKnowledge/boardData";
import { COACH_HEALTH_NUMBER_COLUMNS, type CoachHealthNumberKey } from "@/components/admin/CoachHealthCells";
import type { CoachHealthRow } from "@/lib/coachHealth";
import { jobHref } from "@/components/admin/launchJobsShared";
import { PageIcon } from "@/components/practice/pageIcons";
import { STAGE_LOOK, StageCircle } from "@/components/practice/StageCircle";
import { BLUEPRINT_GROUPS, blueprintPage } from "@/lib/practiceKnowledge/blueprint";
import { BOARD_COLUMNS, BOARD_TAGS, progressOf, type BoardColumnId, type BoardTag } from "@/lib/practiceKnowledge/blueprintBoard";
import type { ChainState, ToCheckItem } from "@/lib/launch/avaAuto";
import { dayString, groupCoaches, LAUNCH_GROUPS, launchDue, launchFacts, launchGroup, launchWaits, type LaunchGroupId, type LaunchMove } from "@/lib/launch/launchGroup";
import { launchPercent, launchPieces } from "@/lib/launch/launchProgress";
import { formatSupportRelativeCompact } from "@/lib/support/tickets";
import { supabaseClient } from "@/lib/supabaseClient";
import { TablePaginationFooter } from "@/components/table/TablePaginationFooter";
import { TableToolbarButton } from "@/components/table/TableToolbarButton";
import { usePagedRows } from "@/components/table/usePagedRows";
import { useImpersonation } from "@/contexts/ImpersonationContext";

type Page = { slug: string; title: string };
type NoteUpdate = { note?: string | null; order?: number | null; move?: LaunchMove | null; check_on?: string | null };
type View = "check" | "board" | "coaches";

const VIEW_KEY = "admin-blueprints-view";
const GROUP_KEY = "admin-blueprints-grouped";
const SORT_KEY = "admin-blueprints-sort";
const EMBEDDED_SORT_KEY = "admin-coaches-launch-sort";
const EMBEDDED_PAGE_SIZE_KEY = "admin-coaches-launch-page-size";
const FOLDED_KEY = "admin-coaches-launch-folded";

export type LaunchSort = "order" | "check" | "newest" | "oldest" | "needs" | "least" | "name";
type Sort = LaunchSort;
export const LAUNCH_SORTS: { id: Sort; label: string }[] = [
  { id: "order", label: "Your order" },
  { id: "check", label: "Most to check first" },
  { id: "newest", label: "Newest to join first" },
  { id: "oldest", label: "Longest ago first" },
  { id: "needs", label: "Most for BCA first" },
  { id: "least", label: "Least progress first" },
  { id: "name", label: "Name, A to Z" },
];
const SORTS: { id: Sort; label: string }[] = [
  { id: "check", label: "Most to check first" },
  { id: "newest", label: "Newest to join first" },
  { id: "oldest", label: "Longest ago first" },
  { id: "needs", label: "Most for BCA first" },
  { id: "least", label: "Least progress first" },
  { id: "name", label: "Name, A to Z" },
];

/** A coach we're launching: how far the launch is. Anyone else: how far their Blueprint is. */
function percentOf(coach: BoardCoach): number {
  return coach.launching ? launchPercent(launchPieces(coach)) : progressOf(Object.values(coach.cards)).percent;
}

/** A slim bar and the percentage. On hover, for a launch: each piece and where it is (7 Dec). */
function ProgressCell({ coach }: { coach: BoardCoach }) {
  const percent = percentOf(coach);
  const bar = (
    <span className="flex h-8 items-center gap-2 px-1.5">
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <span className="block h-full rounded-full bg-[#1a8fd4]" style={{ width: `${percent}%` }} />
      </span>
      <span className="text-sm tabular-nums text-slate-700">{percent}%</span>
    </span>
  );
  if (!coach.launching) return <span title="How much of their Blueprint is done">{bar}</span>;
  const pieces = launchPieces(coach);
  const rows = (stage: 1 | 2) => pieces.filter((p) => p.stage === stage).map((p) => [p.label, p.note, `${Math.round(p.share * 100)}%`]);
  const hasContent = pieces.some((p) => p.stage === 2);
  return (
    <HoverCard
      card={
        <span className="flex flex-col gap-4">
          <span className="block">
            <CardSection>1. Set up and campaigns</CardSection>
            <PieceTable rows={rows(1)} />
          </span>
          <span className="block">
            <CardSection>2. Content</CardSection>
            {hasContent ? <PieceTable rows={rows(2)} /> : <span className="block text-xs text-slate-500">Not counted: they can&apos;t market themselves openly yet.</span>}
          </span>
        </span>
      }
    >
      {bar}
    </HoverCard>
  );
}

/** Piece, where it is, how much of it is done. */
function PieceTable({ rows }: { rows: string[][] }) {
  return (
    <table className="w-full border-collapse text-xs">
      <tbody>
        {rows.map(([label, note, share]) => (
          <tr key={label} className="border-b border-slate-100 last:border-0">
            <td className="whitespace-nowrap py-1 pr-3 text-slate-900">{label}</td>
            <td className="w-full py-1 text-slate-500">{note}</td>
            <td className="py-1 pl-3 text-right tabular-nums text-slate-700">{share}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The one number for launches (3 Dec): how many coaches we're launching are sending and how
 * much of Ava's work waits for BCA. Who has waited longest shows on hover. Sits in the
 * toolbar row beside the coach count (7 Dec).
 */
function LaunchScore({ coaches, toCheck }: { coaches: BoardCoach[]; toCheck: number | null }) {
  const launching = coaches.filter((c) => c.launching);
  if (!launching.length) return null;
  const sending = launching.filter((c) => c.connect_live).length;
  // Only new coaches (joined in the last 90 days): older ones on the list have sent before.
  const newSince = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const waiting = launching
    .filter((c) => !c.connect_live && c.joined_at && c.joined_at >= newSince)
    .sort((a, b) => (a.joined_at ?? "").localeCompare(b.joined_at ?? ""))[0];
  const waitDays = waiting?.joined_at ? Math.floor((Date.now() - Date.parse(waiting.joined_at)) / 86_400_000) : null;
  const hint = waiting && waitDays != null ? `Waiting longest to start sending: ${waiting.name}, ${waitDays} days` : undefined;
  return (
    <p className="whitespace-nowrap text-xs text-slate-500 tabular-nums" title={hint}>
      <span className="font-semibold text-slate-900">
        {sending} of {launching.length}
      </span>{" "}
      sending
      {toCheck ? (
        <>
          {" · "}
          <span className="font-semibold text-slate-900">{toCheck}</span> to check
        </>
      ) : null}
    </p>
  );
}

/** What BCA has to do for a coach: to check first, then Ava ready, then BCA to do. */
function bcaLoad(coach: BoardCoach): [number, number, number] {
  const cards = Object.values(coach.cards);
  return [
    cards.filter((c) => c.tag === "ava_done" || c.tag === "to_send").length,
    cards.filter((c) => c.tag === "ava_ready").length,
    cards.filter((c) => c.column === "bca_todo").length,
  ];
}

function sortCoaches(list: BoardCoach[], sort: Sort, checkCounts?: Map<string, number>): BoardCoach[] {
  const joined = (c: BoardCoach) => c.joined_at ?? "";
  return [...list].sort((a, b) => {
    if (sort === "order") {
      // Zander's working order (28 Nov); coaches without a number follow, most to check first.
      const o = (c: BoardCoach) => c.launch_order ?? 10_000;
      const n = (c: BoardCoach) => checkCounts?.get(c.coach_id) ?? 0;
      return o(a) - o(b) || n(b) - n(a) || a.name.localeCompare(b.name);
    }
    if (sort === "check") {
      const n = (c: BoardCoach) => checkCounts?.get(c.coach_id) ?? 0;
      // Ties: longest since joining first, as they're furthest into their 4 months (21 Nov).
      return n(b) - n(a) || (joined(a) || "9999").localeCompare(joined(b) || "9999") || a.name.localeCompare(b.name);
    }
    if (sort === "newest") return joined(b).localeCompare(joined(a)) || a.name.localeCompare(b.name);
    if (sort === "oldest") return (joined(a) || "9999").localeCompare(joined(b) || "9999") || a.name.localeCompare(b.name);
    if (sort === "least") return percentOf(a) - percentOf(b) || a.name.localeCompare(b.name);
    if (sort === "needs") {
      const [x, y] = [bcaLoad(a), bcaLoad(b)];
      return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || a.name.localeCompare(b.name);
    }
    return a.name.localeCompare(b.name);
  });
}


/**
 * Open the coach's page in My Blueprint as they see it (Zander, 21 Nov), with
 * "Use as" switched to that coach. Ava's drafts and Release show there for BCA.
 */
/** Somewhere in the coach's app, seen as them (3 Dec: Contacts and Campaigns, not the Blueprint pages). */
function asCoach(coach: BoardCoach, path: string): string {
  return `${path}?impersonate=${encodeURIComponent(coach.coach_id)}`;
}

/** Their campaign of this kind (running first), or their Campaigns page when there's none yet. */
function campaignHref(coach: BoardCoach, kind: CampaignKind): string {
  const list = coach.outputs?.campaigns?.[kind] ?? [];
  const pick = list.find((c) => c.status === "running") ?? list[0];
  return asCoach(coach, pick ? `/coach/campaigns/${encodeURIComponent(pick.id)}` : "/coach/campaigns");
}

function cardHref(coach: BoardCoach, page: string): string {
  // Campaign words are checked on the coach's Launch tab (7 Dec).
  if (page === "campaigns" && coach.launching) return jobHref(coach, "connect");
  const path = blueprintPage(page)?.href ?? `/coach/blueprint/${encodeURIComponent(page)}`;
  return `${path}?impersonate=${encodeURIComponent(coach.coach_id)}`;
}

function Face({ coach, size = 24 }: { coach: Pick<BoardCoach, "name" | "avatar_url">; size?: number }) {
  if (coach.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={coach.avatar_url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600"
      style={{ width: size, height: size }}
    >
      {coach.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join("")}
    </span>
  );
}

/**
 * Admin → Coaches → Blueprint (3 Nov): BCA's own board. Every coach's
 * Blueprint pages as cards, by whose move it is; or a row per coach. A card
 * opens that coach's page with Ava's Activity open beside it.
 */
async function adminHeaders(): Promise<Record<string, string> | null> {
  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : null;
}

type BoardData = { coaches: BoardCoach[]; pages: Page[] };
type CheckData = { items: ToCheckItem[]; chains: Record<string, ChainState[]> };

/**
 * The last board and To check this browser saw (23 Nov), so the Launch view
 * shows every coach and their last state at once, then refreshes underneath.
 * The board only mounts after the page loads, so reading storage here can't
 * clash with server rendering.
 */
const BOARD_STORE = "admin-launch-board-v3";
const CHECK_STORE = "admin-launch-to-check-v1";

function readStored<T>(key: string, valid: (v: T) => boolean): T | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "null") as T | null;
    return value && valid(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Full or blocked: the next visit just waits for the fresh load.
  }
}

let lastBoard: BoardData | null = null;
let lastCheck: CheckData | null = null;

function storedBoard(): BoardData | null {
  lastBoard ??= readStored<BoardData>(BOARD_STORE, (v) => Array.isArray(v.coaches) && Array.isArray(v.pages));
  return lastBoard;
}

function storedCheck(): CheckData | null {
  lastCheck ??= readStored<CheckData>(CHECK_STORE, (v) => Array.isArray(v.items) && typeof v.chains === "object" && v.chains !== null);
  return lastCheck;
}

/**
 * `embedded`: the Launch view inside Admin → Coaches → All coaches (21 Nov).
 * Only the By page grid, with a To check column. The page's own toolbar row
 * drives it: search, the Launching / Everyone filter and the sort; Add a coach
 * is portalled into `addSlot` in that row, and the sending count into `scoreSlot`.
 */
export function BlueprintsBoard({
  embedded = false,
  search = "",
  everyone: everyoneProp,
  sort: sortProp,
  addSlot = null,
  scoreSlot = null,
  health,
}: {
  embedded?: boolean;
  search?: string;
  everyone?: boolean;
  sort?: LaunchSort;
  addSlot?: HTMLElement | null;
  scoreSlot?: HTMLElement | null;
  /** Campaign results per coach id, the same numbers as the All view (7 Dec). */
  health?: Map<string, CoachHealthRow>;
} = {}) {
  const { setImpersonatingCoachId } = useImpersonation();
  const [data, setData] = useState<BoardData | null>(storedBoard);
  const [toCheck, setToCheck] = useState<ToCheckItem[] | null>(() => storedCheck()?.items ?? null);
  const [chains, setChains] = useState<Record<string, ChainState[]>>(() => storedCheck()?.chains ?? {});
  const [error, setError] = useState<string | null>(null);
  const [view, setViewState] = useState<View>(embedded ? "coaches" : "board");
  const [everyone, setEveryone] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [grouped, setGroupedState] = useState(true);
  const [sort, setSortState] = useState<Sort>(embedded ? "check" : "newest");
  const [menu, setMenu] = useState<"sort" | "add" | null>(null);
  const [addQuery, setAddQuery] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const sortKey = embedded ? EMBEDDED_SORT_KEY : SORT_KEY;
  useEffect(() => {
    try {
      if (embedded) {
        const savedSort = window.localStorage.getItem(EMBEDDED_SORT_KEY);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- read browser storage after hydration
        if (SORTS.some((o) => o.id === savedSort)) setSortState(savedSort as Sort);
        return;
      }
      const saved = window.localStorage.getItem(VIEW_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read browser storage after hydration
      if (saved === "coaches" || saved === "check") setViewState(saved);
      if (window.localStorage.getItem(GROUP_KEY) === "no") setGroupedState(false);
      const savedSort = window.localStorage.getItem(SORT_KEY);
      if (SORTS.some((o) => o.id === savedSort)) setSortState(savedSort as Sort);
    } catch {
      // Storage blocked: the board.
    }
  }, [embedded]);
  const setView = (next: View) => {
    setViewState(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Not remembered; the switch still works.
    }
  };

  const setGrouped = (next: boolean) => {
    setGroupedState(next);
    try {
      window.localStorage.setItem(GROUP_KEY, next ? "yes" : "no");
    } catch {
      // Not remembered; the switch still works.
    }
  };

  const setSort = (next: Sort) => {
    setSortState(next);
    setMenu(null);
    try {
      window.localStorage.setItem(sortKey, next);
    } catch {
      // Not remembered; the sort still works.
    }
  };

  const load = useCallback(async (isCancelled: () => boolean = () => false) => {
    const headers = await adminHeaders();
    if (!headers) return;
    const res = await fetch("/api/admin/blueprints", { headers }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { coaches?: BoardCoach[]; pages?: Page[]; error?: string } | null;
    if (isCancelled()) return;
    if (!res?.ok || !body?.coaches || !body.pages) {
      setError(body?.error ?? "Could not load the Blueprints.");
      return;
    }
    setError(null);
    lastBoard = { coaches: body.coaches, pages: body.pages };
    writeStored(BOARD_STORE, lastBoard);
    setData(lastBoard);
  }, []);

  /** What Ava has waiting for BCA, across coaches (16 Nov). */
  const loadToCheck = useCallback(async () => {
    const headers = await adminHeaders();
    if (!headers) return;
    const res = await fetch("/api/admin/launch/to-check", { headers }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { items?: ToCheckItem[]; chains?: Record<string, ChainState[]> } | null;
    if (!body?.items) return;
    lastCheck = { items: body.items, chains: body.chains ?? {} };
    writeStored(CHECK_STORE, lastCheck);
    setToCheck(lastCheck.items);
    setChains(lastCheck.chains);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch, not during the effect
    void loadToCheck();
  }, [loadToCheck, view]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch, not during the effect
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  /** Tick a launch step by hand, or put a coach on the launch list: the same save as Getting live. */
  const saveLaunch = useCallback(
    async (update: { coach_id: string; tick?: { step: LaunchStepKey; on: boolean }; add?: boolean }) => {
      const headers = await adminHeaders();
      if (!headers) return;
      const res = await fetch("/api/admin/getting-live", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(update),
      }).catch(() => null);
      if (!res?.ok) {
        const body = (await res?.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Could not save that.");
      }
      await load();
    },
    [load]
  );

  // Keep the stored copy in step with what's saved here, so a reload doesn't show a coach back in their old group (7 Dec).
  useEffect(() => {
    if (!data || data === lastBoard) return;
    lastBoard = data;
    writeStored(BOARD_STORE, data);
  }, [data]);

  /** Save BCA's next step and order for a coach, and show it straight away. */
  const saveNote = useCallback(
    async (coach_id: string, update: NoteUpdate) => {
      const headers = await adminHeaders();
      if (!headers) return false;
      const res = await fetch("/api/admin/launch/note", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ coach_id, ...update }),
      }).catch(() => null);
      if (!res?.ok) {
        const body = (await res?.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Could not save that.");
        return false;
      }
      setData((cur) =>
        cur
          ? {
              ...cur,
              coaches: cur.coaches.map((c) =>
                c.coach_id === coach_id
                  ? {
                      ...c,
                      ...("note" in update ? { launch_note: update.note?.trim() || null } : {}),
                      ...("order" in update ? { launch_order: update.order ?? null } : {}),
                      ...("move" in update ? { launch_move: update.move ?? null, launch_check_on: update.check_on ?? null } : {}),
                    }
                  : c
              ),
            }
          : cur
      );
      return true;
    },
    []
  );

  /** Drag and drop in Your order: number the coaches shown 1, 2, 3 in their new order and save them together. */
  const saveOrder = useCallback(async (orderedIds: string[]) => {
    const orderOf = new Map(orderedIds.map((id, i) => [id, i + 1]));
    setData((cur) =>
      cur ? { ...cur, coaches: cur.coaches.map((c) => (orderOf.has(c.coach_id) ? { ...c, launch_order: orderOf.get(c.coach_id)! } : c)) } : cur
    );
    const headers = await adminHeaders();
    if (!headers) return;
    const res = await fetch("/api/admin/launch/note", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ orders: orderedIds.map((coach_id, i) => ({ coach_id, order: i + 1 })) }),
    }).catch(() => null);
    if (!res?.ok) setError("Could not save the new order.");
  }, []);

  const launchingCount = data?.coaches.filter((c) => c.launching).length ?? 0;
  /** What's waiting for BCA per coach, and the page to open first (the To check column). */
  const checkByCoach = useMemo(() => {
    const map = new Map<string, { count: number; page: string }>();
    for (const item of toCheck ?? []) {
      const entry = map.get(item.coach_id);
      if (entry) entry.count += 1;
      else {
        const first = chains[item.coach_id]?.find((c) => c.state === "check")?.scope ?? item.job_key;
        map.set(item.coach_id, { count: 1, page: checkPage(first) });
      }
    }
    return map;
  }, [toCheck, chains]);
  /** Every page with something of Ava's waiting, per coach: lead-list plans count on Lead lists (21 Nov). */
  const checkPagesByCoach = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const item of toCheck ?? []) {
      const set = map.get(item.coach_id) ?? new Set<string>();
      const page = checkPage(item.job_key);
      // The Voice guide is Ava's draft on About You: it has its own Voice column (4 Dec).
      set.add(page === "about" && item.kind === "draft" ? "voice" : page);
      map.set(item.coach_id, set);
    }
    return map;
  }, [toCheck]);
  const checkCounts = useMemo(
    () => new Map([...checkByCoach].map(([id, v]) => [id, v.count])),
    [checkByCoach]
  );
  const showEveryone = embedded ? Boolean(everyoneProp) : everyone;
  const activeSort = embedded ? (sortProp ?? "order") : sort;
  const query = search.trim().toLowerCase();
  const today = dayString(new Date());
  const coaches = useMemo(() => {
    if (!data) return [];
    const sorted = sortCoaches(
      data.coaches.filter((c) => (showEveryone || c.launching) && (!query || c.name.toLowerCase().includes(query))),
      activeSort,
      checkCounts
    );
    // The Launch view groups by whose move it is (7 Dec), before paging so a group never splits out of order.
    return embedded ? groupCoaches(sorted, today) : sorted;
  }, [data, showEveryone, activeSort, checkCounts, query, embedded, today]);
  const moveCounts = useMemo(() => {
    const counts = new Map<LaunchGroupId, number>();
    for (const c of coaches) counts.set(launchGroup(c, today), (counts.get(launchGroup(c, today)) ?? 0) + 1);
    return counts;
  }, [coaches, today]);
  const paged = usePagedRows(coaches, EMBEDDED_PAGE_SIZE_KEY, `${query}|${showEveryone}|${activeSort}`);
  const pages = data?.pages ?? [];
  const notLaunching = useMemo(() => {
    const q = addQuery.trim().toLowerCase();
    return (data?.coaches ?? [])
      .filter((c) => !c.launching && (!q || c.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data, addQuery]);

  /** A drag moves rows within the page shown; the coaches on other pages keep their places. */
  const reorderPage = (ids: string[]) => {
    const all = coaches.map((c) => c.coach_id);
    all.splice(paged.start, ids.length, ...ids);
    void saveOrder(all);
  };

  const switchButton = (id: View, label: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={view === id}
      onClick={() => setView(id)}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        view === id ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
      }`}
    >
      {label}
    </button>
  );

  const tab = (on: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${on ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"}`;
  const popover = "absolute left-0 top-full z-[90] mt-1 rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.35)]";

  const addControl = (
            <div className="relative">
              <TableToolbarButton
                label={embedded ? "Add to launch" : "Add a coach"}
                aria-haspopup="true"
                aria-expanded={menu === "add"}
                active={menu === "add"}
                onClick={() => setMenu((m) => (m === "add" ? null : "add"))}
                icon={<Plus className="h-5 w-5 text-slate-500" aria-hidden />}
              />
              {menu === "add" ? (
                <div className={`${popover} w-72 p-1.5`}>
                  <p className="px-2 pb-1 pt-1 text-xs font-semibold text-slate-700">Add to Launching</p>
                  <input
                    autoFocus
                    value={addQuery}
                    onChange={(e) => setAddQuery(e.target.value)}
                    placeholder="Search coaches"
                    className="mb-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm outline-none focus:border-slate-400"
                  />
                  <div className="max-h-72 overflow-y-auto">
                    {notLaunching.length === 0 ? <p className="px-2 py-1.5 text-sm text-slate-500">Nobody else to add.</p> : null}
                    {notLaunching.map((c) => (
                      <button
                        key={c.coach_id}
                        type="button"
                        onClick={() => {
                          setMenu(null);
                          setAddQuery("");
                          void saveLaunch({ coach_id: c.coach_id, add: true });
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <Face coach={c} size={20} />
                        <span className="truncate">{c.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
  );

  const toolbar = (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${embedded ? "px-4 py-3" : "px-4 pb-5 pt-6 md:px-6"}`}>
      {embedded ? null : (
        <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-inset ring-slate-200" role="group" aria-label="Columns">
          {switchButton("check", toCheck?.length ? `To check ${toCheck.length}` : "To check")}
          {switchButton("board", "By status")}
          {switchButton("coaches", "By page")}
        </div>
      )}
      {data ? (
        <>
          <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-inset ring-slate-200" role="group" aria-label="Which coaches">
            <button type="button" aria-pressed={!everyone} onClick={() => setEveryone(false)} className={tab(!everyone)}>
              Launching <span className={`tabular-nums ${!everyone ? "text-slate-300" : "text-slate-400"}`}>{launchingCount}</span>
            </button>
            <button type="button" aria-pressed={everyone} onClick={() => setEveryone(true)} className={tab(everyone)}>
              Everyone <span className={`tabular-nums ${everyone ? "text-slate-300" : "text-slate-400"}`}>{data.coaches.length}</span>
            </button>
          </div>
          {view === "board" ? (
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
              <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} className="h-4 w-4 accent-slate-900" />
              Group by coach
            </label>
          ) : null}
          <div ref={menuRef} className="flex items-center gap-1">
            <div className="relative">
              <TableToolbarButton
                label="Sort"
                aria-haspopup="true"
                aria-expanded={menu === "sort"}
                active={menu === "sort"}
                onClick={() => setMenu((m) => (m === "sort" ? null : "sort"))}
                icon={<ArrowUpDown className="h-5 w-5 text-slate-500" aria-hidden />}
              />
              {menu === "sort" ? (
                <div className={`${popover} w-60 p-1.5`}>
                  <p className="px-2 pb-1 pt-1 text-xs font-semibold text-slate-700">Sort coaches by</p>
                  {SORTS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setSort(o.id)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <span className="flex-1">{o.label}</span>
                      {sort === o.id ? <Check className="h-4 w-4 text-slate-500" aria-hidden /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            {addControl}
          </div>
        </>
      ) : null}
    </div>
  );

  // Page links open My Blueprint as that coach. "?impersonate=" only counts on a full load
  // (or a new tab), so switch "Use as" here too when one is clicked in place.
  const openAsCoach = (event: React.MouseEvent) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[href*='impersonate=']");
    const id = link ? new URL(link.href).searchParams.get("impersonate") : null;
    if (id) setImpersonatingCoachId(id);
  };

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${embedded ? "" : "bg-slate-50"}`} onClickCapture={openAsCoach}>
      {embedded ? (addSlot && data ? createPortal(<div ref={menuRef}>{addControl}</div>, addSlot) : null) : toolbar}
      {error ? <p className="px-6 py-4 text-sm text-rose-700">{error}</p> : null}
      {!data && !error ? <p className="px-6 py-4 text-sm text-slate-500">Loading the Blueprints…</p> : null}
      {data && scoreSlot ? createPortal(<LaunchScore coaches={data.coaches} toCheck={toCheck?.length ?? null} />, scoreSlot) : null}
      {data && view === "board" && !grouped ? (
        <Board coaches={coaches} pages={pages} showDone={showDone} onShowDone={() => setShowDone(true)} />
      ) : null}
      {data && view === "board" && grouped ? (
        <Lanes coaches={coaches} pages={pages} showDone={showDone} onShowDone={() => setShowDone(true)} />
      ) : null}
      {data && view === "check" ? <ToCheck items={toCheck} chains={chains} coaches={data.coaches} pages={pages} /> : null}
      {data && view === "coaches" ? (
        <PageLanes
          coaches={embedded ? paged.pageRows : coaches}
          pages={pages}
          onTick={(coach_id, step, on) => void saveLaunch({ coach_id, tick: { step, on } })}
          onSaveNote={embedded ? saveNote : undefined}
          onReorder={embedded && activeSort === "order" && !query ? reorderPage : undefined}
          checkByCoach={embedded ? checkByCoach : undefined}
          checkPagesByCoach={embedded ? checkPagesByCoach : undefined}
          moveCounts={embedded ? moveCounts : undefined}
          bare={embedded}
          scrollRef={paged.scrollRef}
          health={health}
        />
      ) : null}
      {data && embedded && coaches.length > 0 ? (
        <TablePaginationFooter {...paged.footer} noun="coaches" ariaLabel="Launch pages" className="px-4 max-md:rounded-b-2xl" />
      ) : null}
    </div>
  );
}

/** What each waiting thing is about, for cardHref: its Blueprint page, their Contacts or their Launch tab. */
function checkPage(jobKey: string): string {
  if (jobKey === "lead-list") return "lists";
  return jobKey.startsWith("page:") ? jobKey.slice(5) : "market";
}

function CheckIcon({ kind }: { kind: ToCheckItem["kind"] }) {
  const Icon = kind === "searches" ? Search : kind === "message" ? MessageSquare : kind === "answers" ? ListChecks : FileCheck2;
  return <Icon className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />;
}

const CHAIN_LOOK: Record<ChainState["state"], { dot: string; text: string }> = {
  released: { dot: "bg-emerald-500", text: "text-slate-500" },
  check: { dot: "bg-amber-500", text: "text-amber-700" },
  next: { dot: "bg-sky-500", text: "text-sky-700" },
  waiting: { dot: "bg-slate-300", text: "text-slate-500" },
};

/** The launch chain (18 Nov): each step in order, and where it is. A step to check opens the page with Ava's strip. */
function ChainList({ chain, coach }: { chain: ChainState[]; coach: BoardCoach | null }) {
  return (
    <ol className="divide-y divide-slate-100">
      {chain.map((step, i) => {
        const look = CHAIN_LOOK[step.state];
        const href = step.state === "check" && coach ? cardHref(coach, checkPage(step.scope)) : null;
        const body = (
          <>
            <span className="w-4 shrink-0 text-right text-xs tabular-nums text-slate-400">{i + 1}</span>
            <span className={`h-2 w-2 shrink-0 rounded-full ${look.dot}`} aria-hidden />
            <span className={`min-w-0 flex-1 truncate text-sm ${step.state === "released" ? "text-slate-500" : "font-semibold text-slate-900"}`}>{step.label}</span>
            <span className={`shrink-0 truncate text-sm ${look.text}`}>{step.note}</span>
            {href ? <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden /> : <span className="w-4 shrink-0" />}
          </>
        );
        return (
          <li key={step.id}>
            {href ? (
              <Link href={href} className="flex items-center gap-3 px-4 py-2 hover:bg-slate-50">
                {body}
              </Link>
            ) : (
              <div className="flex items-center gap-3 px-4 py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * To check (16 Nov): everything Ava drafted by herself that waits for BCA,
 * by coach, oldest first. Each row opens the coach's page with Ava's strip
 * open: read it, change it, then Release (or Import it, or Send). Since 18 Nov
 * each coach shows the launch chain first, then anything else waiting.
 */
function ToCheck({
  items,
  chains,
  coaches,
  pages,
}: {
  items: ToCheckItem[] | null;
  chains: Record<string, ChainState[]>;
  coaches: BoardCoach[];
  pages: Page[];
}) {
  if (!items) return <p className="px-6 py-4 text-sm text-slate-500">Loading what&rsquo;s waiting…</p>;
  if (!items.length) {
    return <p className="px-6 py-4 text-sm text-slate-500">Nothing waiting for you. Ava drafts each piece as soon as what she needs is in.</p>;
  }
  const byId = new Map(coaches.map((c) => [c.coach_id, c]));
  const groups: { coach: BoardCoach | null; coachId: string; items: ToCheckItem[] }[] = [];
  for (const item of items) {
    let group = groups.find((g) => g.coachId === item.coach_id);
    if (!group) {
      group = { coach: byId.get(item.coach_id) ?? null, coachId: item.coach_id, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto px-4 pb-10 md:px-6">
      <ul className="max-w-3xl space-y-4">
        {groups.map((group) => (
          <li key={group.coachId} className="overflow-hidden rounded-lg bg-white ring-1 ring-inset ring-slate-200">
            <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-2.5">
              {group.coach ? <Face coach={group.coach} size={24} /> : null}
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{group.coach?.name ?? "Coach"}</span>
              <span className="text-sm tabular-nums text-slate-500">{group.items.length} to check</span>
              {group.coach && (group.items[0] || chains[group.coachId]?.length) ? (
                <Link
                  // Their Blueprint, on the first page waiting on BCA: Ava's drafts show in place there (job 248, 21 Nov).
                  href={cardHref(group.coach, checkPage(chains[group.coachId]?.find((c) => c.state === "check")?.scope ?? group.items[0]?.job_key ?? "page:market"))}
                  className="text-sm font-medium text-sky-700 hover:underline"
                >
                  Open Blueprint
                </Link>
              ) : null}
            </div>
            {chains[group.coachId]?.length ? <ChainList chain={chains[group.coachId]} coach={group.coach} /> : null}
            {chains[group.coachId]?.length && group.items.some((item) => !chains[group.coachId].some((c) => c.itemId === item.id)) ? (
              <p className="border-t border-slate-100 px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Also waiting</p>
            ) : null}
            <ul className="divide-y divide-slate-100">
              {group.items.filter((item) => !chains[group.coachId]?.some((c) => c.itemId === item.id)).map((item) => {
                const slug = checkPage(item.job_key);
                const page = pages.find((p) => p.slug === slug);
                const href = group.coach ? cardHref(group.coach, slug) : null;
                const body = (
                  <>
                    <CheckIcon kind={item.kind} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900">
                        {item.job_key === "lead-list" ? "Prospect lists" : (page?.title ?? slug)}
                      </span>
                      <span className="block truncate text-sm text-slate-600">{item.what}</span>
                    </span>
                    <time dateTime={item.created_at} className="shrink-0 text-xs tabular-nums text-slate-400">
                      {formatSupportRelativeCompact(item.created_at)}
                    </time>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  </>
                );
                return (
                  <li key={item.id}>
                    {href ? (
                      <Link href={href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-2.5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "1 Oct": the day and short month they joined. */
function joinedLabel(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(ms) ? "" : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(ms);
}

/** The About You pages: the coach fills these in. */
const COACH_PAGES = new Set(BLUEPRINT_GROUPS.filter((g) => g.yours).flatMap((g) => g.pages.map((p) => p.slug)));

type Card = { coach: BoardCoach; page: Page; column: BoardColumnId; tag: BoardTag | null; note: string; changed?: string; unread: number; check_on?: string };

/** Ava done and To send wait on BCA's check. */
const forCheck = (card: Pick<Card, "tag">) => card.tag === "ava_done" || card.tag === "to_send";

/** A tag inside In progress: an icon, with its name on hover. */
function TagIcon({ tag }: { tag: BoardTag }) {
  const Icon = tag === "ava_ready" ? Zap : tag === "ava_done" ? FileCheck2 : Send;
  const colour = tag === "ava_ready" ? "text-[#0c5290]" : "text-amber-600";
  return (
    <span className="shrink-0" title={`${BOARD_TAGS[tag].label}: ${BOARD_TAGS[tag].hint}`}>
      <Icon className={`h-3.5 w-3.5 ${colour}`} aria-label={BOARD_TAGS[tag].label} />
    </span>
  );
}

function Board({
  coaches,
  pages,
  showDone,
  onShowDone,
}: {
  coaches: BoardCoach[];
  pages: Page[];
  showDone: boolean;
  onShowDone: () => void;
}) {
  const cards: Card[] = coaches.flatMap((coach) =>
    pages.map((page) => ({ coach, page, ...coach.cards[page.slug] })).filter((card) => Boolean(card.column))
  );
  return (
    <div className="min-h-0 flex-1 overflow-auto px-4 pb-10 md:px-6">
      <div className="grid min-w-[68rem] grid-cols-5 gap-3">
        {BOARD_COLUMNS.map((column) => {
          const mine = cards.filter((c) => c.column === column.id);
          const folded = column.id === "done" && !showDone;
          return (
            <section key={column.id} aria-label={column.label} className="min-w-0 rounded-xl bg-slate-100/80 p-2">
              <h2 className="flex items-center gap-2 px-1.5 pb-2 pt-1 text-sm font-semibold text-slate-900" title={column.hint}>
                <StageCircle look={STAGE_LOOK[column.id]} />
                {column.label}
                <span className="font-normal tabular-nums text-slate-500">{mine.length}</span>
              </h2>
              {folded && mine.length ? (
                <button type="button" onClick={onShowDone} className="px-1.5 pb-1 text-sm font-medium text-[#0c5290] hover:underline">
                  Show them
                </button>
              ) : mine.length ? (
                <ul className="space-y-1.5">
                  {mine.map((card) => (
                    <li key={`${card.coach.coach_id}:${card.page.slug}`}>
                      <CardLink card={card} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-1.5 pb-1 text-sm text-slate-500">Nothing here.</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The Board grouped by coach (4 Nov): the same columns with a row per coach,
 * so you can work coach by coach. The coach who most needs BCA comes first.
 * Rows start folded to a count per column; open one to see its cards, which
 * are just the page: the column already says what's next.
 */
/** One row per coach, in the chosen sort. Both views share it. */
function laneRows(coaches: BoardCoach[], pages: Page[]) {
  return coaches
    .map((coach) => {
      const cards: Card[] = pages
        .map((page) => ({ coach, page, ...coach.cards[page.slug] }))
        .filter((card) => Boolean(card.column));
      const count = (id: BoardColumnId) => cards.filter((c) => c.column === id).length;
      return { coach, cards, check: cards.filter(forCheck).length, ava: cards.filter((c) => c.tag === "ava_ready").length, bca: count("bca_todo") };
    });
}

function JoinedCell({ iso }: { iso: string | null }) {
  return <span className="flex h-8 items-center whitespace-nowrap px-1.5 text-sm tabular-nums text-slate-600">{joinedLabel(iso)}</span>;
}

function Lanes({
  coaches,
  pages,
  showDone,
  onShowDone,
}: {
  coaches: BoardCoach[];
  pages: Page[];
  showDone: boolean;
  onShowDone: () => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const lanes = laneRows(coaches, pages);
  const row = "grid grid-cols-[4.5rem_13rem_6rem_repeat(5,minmax(0,1fr))] gap-2";

  return (
    <div className="min-h-0 flex-1 overflow-auto px-4 pb-10 md:px-6">
      <div className="min-w-[68rem]">
        <div className={`${row} sticky top-0 z-10 bg-slate-50 pb-2`}>
          <h2 className="px-1.5 pt-1 text-sm font-semibold text-slate-900">Joined</h2>
          <span />
          <h2 className="px-1.5 pt-1 text-sm font-semibold text-slate-900">Progress</h2>
          {BOARD_COLUMNS.map((column) => (
            <h2 key={column.id} className="flex items-center gap-2 px-1.5 pt-1 text-sm font-semibold text-slate-900" title={column.hint}>
              <StageCircle look={STAGE_LOOK[column.id]} />
              {column.label}
              <span className="font-normal tabular-nums text-slate-500">
                {lanes.reduce((n, l) => n + l.cards.filter((c) => c.column === column.id).length, 0)}
              </span>
            </h2>
          ))}
        </div>
        {lanes.length === 0 ? <p className="px-1.5 text-sm text-slate-500">No coaches here.</p> : null}
        <div className="divide-y divide-slate-200 rounded-xl bg-white ring-1 ring-inset ring-slate-200">
          {lanes.map((lane) => {
            const id = lane.coach.coach_id;
            const isOpen = Boolean(open[id]);
            const toggle = () => setOpen((o) => ({ ...o, [id]: !isOpen }));
            return (
              <section key={id} aria-label={lane.coach.name} className={`${row} items-start px-2 py-1.5 ${isOpen ? "bg-slate-50/70" : "hover:bg-slate-50"}`}>
                <JoinedCell iso={lane.coach.joined_at} />
                <button type="button" aria-expanded={isOpen} onClick={toggle} className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left">
                  {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />}
                  <Face coach={lane.coach} />
                  <span className="truncate text-sm font-semibold text-slate-900" title={lane.coach.name}>
                    {lane.coach.name}
                  </span>
                </button>
                <ProgressCell coach={lane.coach} />
                {BOARD_COLUMNS.map((column) => {
                  const mine = lane.cards.filter((c) => c.column === column.id);
                  if (!isOpen) {
                    return (
                      <button
                        key={column.id}
                        type="button"
                        onClick={toggle}
                        aria-label={`${lane.coach.name}: ${mine.length} ${column.label}`}
                        className="flex h-8 items-center px-1.5 text-left text-sm tabular-nums text-slate-700"
                      >
                        {mine.length || <span className="text-slate-300">·</span>}
                        {column.id === "in_progress" && mine.some(forCheck) ? (
                          <span className="ml-1.5 whitespace-nowrap text-xs font-semibold text-amber-700">· {mine.filter(forCheck).length} to check</span>
                        ) : null}
                      </button>
                    );
                  }
                  if (column.id === "done" && !showDone && mine.length) {
                    return (
                      <div key={column.id} className="min-w-0 py-1">
                        <button type="button" onClick={onShowDone} className="px-1.5 text-sm font-medium text-[#0c5290] hover:underline">
                          {mine.length} done · Show them
                        </button>
                      </div>
                    );
                  }
                  return (
                    <ul key={column.id} className="min-w-0 space-y-1.5 py-1" aria-label={column.label}>
                      {mine.map((card) => (
                        <li key={card.page.slug}>
                          <CardLink card={card} compact />
                        </li>
                      ))}
                    </ul>
                  );
                })}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CardLink({ card, compact = false }: { card: Card; compact?: boolean }) {
  const href = cardHref(card.coach, card.check_on ?? card.page.slug);
  const unread = card.unread ? (
    <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold tabular-nums text-rose-700" title={`${card.unread} new in the chat`}>
      <MessageSquare className="h-3 w-3" aria-hidden />
      {card.unread}
    </span>
  ) : null;
  const title = (
    <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-slate-900">
      <PageIcon slug={card.page.slug} className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      <span className="truncate">{card.page.title}</span>
      {card.tag ? <TagIcon tag={card.tag} /> : null}
    </span>
  );
  const body = compact ? (
    <span className="flex items-center gap-2">
      {title}
      {unread}
    </span>
  ) : (
    <>
      <span className="flex items-center gap-2">
        <Face coach={card.coach} size={20} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-600">{card.coach.name}</span>
        {unread}
      </span>
      <span className="mt-1.5 flex">{title}</span>
      <span className="mt-0.5 block text-[13px] leading-snug text-slate-600">{card.note}</span>
    </>
  );
  // About You is the coach's part: grey, so BCA's pages stand out (4 Nov).
  const coachPart = COACH_PAGES.has(card.page.slug);
  const cls = `block rounded-lg px-2.5 py-2 ring-1 ring-inset transition hover:ring-slate-300 hover:shadow-sm ${
    coachPart ? "bg-slate-100 ring-slate-200/60" : "bg-white ring-slate-200/80"
  }`;
  return href ? (
    <Link href={href} className={cls} title={coachPart ? "The coach's part (About You)" : undefined}>
      {body}
    </Link>
  ) : (
    <div className={cls} title="This coach has no profile address yet">
      {body}
    </div>
  );
}

/**
 * By page (4 Nov): the same rows, with a column per Blueprint page and its
 * status circle in each cell. The coach's own pages (About You) are grey.
 */
/** A filled circle: green with a tick when LinkedIn is connected, red with a cross when not. */
function ConnectedMark({ connected, what = "LinkedIn connected" }: { connected: boolean; what?: string }) {
  const label = connected ? what : `No: ${what}`;
  return (
    <svg viewBox="0 0 14 14" className={`h-3.5 w-3.5 shrink-0 ${connected ? "text-emerald-500" : "text-rose-500"}`} role="img" aria-label={label}>
      <title>{label}</title>
      <circle cx="7" cy="7" r="7" fill="currentColor" />
      {connected ? (
        <path d="M4.2 7.2 6.1 9 9.8 5.2" stroke="white" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M4.8 4.8 9.2 9.2 M9.2 4.8 4.8 9.2" stroke="white" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** Light grey circle with a white bar: can't tell yet, waiting on something else (21 Nov). Same size as the tick and cross. */
function WaitingMark({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0 text-slate-300" role="img" aria-label={label}>
      <title>{label}</title>
      <circle cx="7" cy="7" r="7" fill="currentColor" />
      <path d="M4.3 7h5.4" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Ava's work waiting for BCA (21 Nov): a slim, solid lightning bolt in blue. */
function AvaBolt() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} className="shrink-0 text-sky-600" aria-hidden>
      <path fill="currentColor" d="M16.8 1 4.8 14.2h6.6L7.4 23 19.2 9.6h-6.6L16.8 1Z" />
    </svg>
  );
}

/** Column headings short enough for one line: "Your Ideal Client" is "Ideal Client", "LinkedIn Profile" is "LI Profile". */
function shortTitle(title: string): string {
  return title.replace(/^Your /, "").replace(/^LinkedIn Profile$/, "LI Profile");
}

/** The launch steps that aren't pages, after the pages (4 Nov). Ticked from the app where it can see them, else by hand. */
const LAUNCH_COLUMNS: { key: LaunchStepKey; label: string; hint: string }[] = [
  { key: "blueprint_call", label: "Call", hint: "Blueprint call held" },
  { key: "leads_found", label: "Prospects", hint: "A prospect list of 2,500 people" },
  { key: "campaign_live", label: "Live", hint: "The campaign is turned on" },
];

/** Green tick when done, an empty ring when not: the same ring as the status circles' BCA to do (16 Nov). */
function StepMark({ done }: { done: boolean }) {
  if (!done) {
    return (
      <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden>
      <circle cx="7" cy="7" r="7" fill="currentColor" />
      <path d="M4.2 7.2 6.1 9 9.8 5.2" stroke="white" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LaunchCell({
  coach,
  column,
  onTick,
}: {
  coach: BoardCoach;
  column: (typeof LAUNCH_COLUMNS)[number];
  onTick: (coachId: string, step: LaunchStepKey, on: boolean) => void;
}) {
  const cell = "flex min-h-11 items-center justify-center gap-1.5 px-2 border-l border-slate-100";
  const step = coach.launch?.[column.key];
  if (!step) return <span className={cell} title="Not on the launch list" />;
  // The prospect count, until the list is full: "1,840 of 2,500" shows as 1,840.
  const count = column.key === "leads_found" && !step.done ? step.detail?.split(" of ")[0] : null;
  const body = count ? <span className="text-xs tabular-nums text-slate-600">{count}</span> : <StepMark done={step.done} />;
  const detail = step.detail ? `: ${step.detail}` : "";
  if (step.source === "app") {
    return (
      <span className={cell} title={`${column.hint}${detail} (from the app)`}>
        {body}
      </span>
    );
  }
  const label = `${column.hint}${detail}. ${step.done ? "Click to untick" : "Click to tick by hand"}`;
  return (
    <button type="button" title={label} aria-label={`${coach.name}: ${label}`} onClick={() => onTick(coach.coach_id, column.key, !step.done)} className={`${cell} hover:bg-slate-200/70`}>
      {body}
    </button>
  );
}

/**
 * The Launch view's Outputs columns (28 Nov): the agreed outputs in launch
 * order, instead of Blueprint pages. Pages keep their marks and links; the
 * rest come from the coach's campaigns, newsletters, posts and booking pages.
 */
type OutputGroup = "coach" | "build" | "contacts" | "campaigns" | "content" | "results";
type OutputColumn = { group: OutputGroup } & (
  | { key: string; label: string; hint: string; kind: "page" | "lists"; page: string }
  | { key: string; label: string; hint: string; kind: "linkedin" | "email" | "booking" | "whatsapp" | "newsletters" | "posts" | "connections" | "owners" | "notbuilt" | "voice" | "other" }
  | { key: string; label: string; hint: string; kind: "tagged"; tag: "vip" | "referral" }
  | { key: string; label: string; hint: string; kind: "result"; result: CoachHealthNumberKey }
  | { key: string; label: string; hint: string; kind: "folded" }
  | { key: string; label: string; hint: string; kind: "campaign"; campaign: CampaignKind; page?: string; appCant?: boolean }
);

/**
 * The column groups, left to right (3 Dec): what the coach sets up (grey band),
 * then what BCA builds, their Contacts, the campaigns, the content and the results
 * (7 Dec). Click a group's name to fold it to one narrow column.
 */
const OUTPUT_GROUPS: { id: OutputGroup; label: string; hint: string }[] = [
  { id: "coach", label: "Coach sets up", hint: "The coach's part: connections and answers only they can give" },
  { id: "build", label: "BCA builds", hint: "Ava drafts these, BCA checks and releases" },
  { id: "contacts", label: "Contacts", hint: "Who they can message: their lists, connections and the people they've tagged" },
  { id: "campaigns", label: "Campaigns", hint: "The three campaigns every launch has" },
  { id: "content", label: "Content", hint: "Newsletters and posts" },
  { id: "results", label: "Results", hint: "What their campaigns have brought in: the same numbers as the All view" },
];

/** The All view's numbers that show on Launch, in order. */
const RESULT_KEYS: CoachHealthNumberKey[] = ["invites", "acceptRate", "replies", "interested", "calls", "firstCall", "firstClient"];

const OUTPUT_COLUMNS: OutputColumn[] = [
  { group: "coach", key: "li", label: "LinkedIn", hint: "Coach: LinkedIn connected, with Sales Navigator (tick), without it (half), or not connected (cross)", kind: "linkedin" },
  { group: "coach", key: "about", label: "About You", hint: "Coach: About You", kind: "page", page: "about" },
  { group: "coach", key: "email", label: "Email", hint: "Coach: Google or Outlook connected in Settings → Integrations. One connection brings in both their email and their calendar", kind: "email" },
  { group: "coach", key: "booking", label: "Booking", hint: "Coach: at least one booking page switched on", kind: "booking" },
  { group: "coach", key: "whatsapp", label: "WhatsApp", hint: "Coach: WhatsApp connected in Settings → Integrations", kind: "whatsapp" },
  { group: "build", key: "market", label: "Ideal client", hint: "Build: ideal client and market", kind: "page", page: "market" },
  { group: "build", key: "voice", label: "Voice", hint: "Build: the voice guide (how they sound), filed under About You. Lightning: Ava's draft to check. Tick: released", kind: "voice" },
  { group: "build", key: "profile", label: "Profile", hint: "Build: LinkedIn profile", kind: "page", page: "linkedin" },
  { group: "build", key: "other", label: "Other", hint: "Ava's work waiting on a page with no column here (Offer, Content and the rest). Click to open it", kind: "other" },
  { group: "contacts", key: "conns", label: "Connections", hint: "Build: how many of their own LinkedIn connections are in Contacts (brought in once, at launch). Click to open their Contacts", kind: "connections" },
  { group: "contacts", key: "owners", label: "Connected owners", hint: "Build: their connections with an owner title (the Connected owners list), Good fit in green, OK in amber, Bad in red, not checked yet in grey. Click to open their Contacts", kind: "owners" },
  { group: "contacts", key: "lists", label: "Prospects", hint: "Build: people on their ideal client lists (imports, not their connections), Good fit in green and OK in amber, each person once. Hover for Bad fits and each list, click to open their Contacts", kind: "lists", page: "lists" },
  { group: "contacts", key: "vip-tags", label: "VIP", hint: "Coach: people they've tagged VIP", kind: "tagged", tag: "vip" },
  { group: "campaigns", key: "connect", label: "Connect", hint: "Campaign: Connect, to people they aren't connected to", kind: "campaign", campaign: "connect", page: "campaigns" },
  { group: "campaigns", key: "vip", label: "VIP", hint: "Campaign: VIP, personal messages to connected owners who fit", kind: "campaign", campaign: "vip", appCant: true },
  { group: "campaigns", key: "interested", label: "Interested", hint: "Campaign: Interested, follow-up after a yes, a BOSS Score or a no-show", kind: "campaign", campaign: "interested", appCant: true },
  { group: "content", key: "news", label: "Newsletters", hint: "Content: newsletters published, out of 6", kind: "newsletters" },
  { group: "content", key: "posts", label: "Posts", hint: "Content: LinkedIn posts in the last 30 days", kind: "posts" },
  ...RESULT_KEYS.map((key): OutputColumn => {
    const col = COACH_HEALTH_NUMBER_COLUMNS.find((c) => c.key === key)!;
    return { group: "results", key: `result-${key}`, label: col.label, hint: col.title, kind: "result", result: key };
  }),
];

/** The columns to show: a folded group is one empty, narrow column under its name. */
const shownColumns = (folded: Set<OutputGroup>): OutputColumn[] =>
  OUTPUT_GROUPS.flatMap((g) =>
    folded.has(g.id)
      ? [{ group: g.id, key: `folded-${g.id}`, label: "", hint: `${g.label} is folded`, kind: "folded" as const }]
      : OUTPUT_COLUMNS.filter((c) => c.group === g.id)
  );

function storedFolded(): Set<OutputGroup> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(FOLDED_KEY) ?? "[]");
    return new Set(OUTPUT_GROUPS.map((g) => g.id).filter((id) => Array.isArray(saved) && saved.includes(id)));
  } catch {
    return new Set();
  }
}

/** The coach's columns read as one grey band, as on the Pages view. */
const coachBand = (c: OutputColumn) => (c.group === "coach" ? "bg-slate-100" : "");

/** How many they've tagged VIP or Referral, against the starting aims (28 Nov). */
function TaggedCount({ coach, tag }: { coach: BoardCoach; tag: "vip" | "referral" }) {
  if (tag === "referral" && coach.outputs?.referral_off) {
    return (
      <span className="text-xs font-medium text-slate-500" title="They chose not to use their network for referrals for now">
        Off
      </span>
    );
  }
  const n = coach.outputs?.tagged?.[tag] ?? 0;
  const aim = tag === "vip" ? 50 : 10;
  const label = tag === "vip" ? "VIP" : "Referral";
  return (
    <span
      className={`text-xs font-semibold tabular-nums ${n >= aim ? "text-emerald-700" : n > 0 ? "text-slate-700" : "text-slate-400"}`}
      title={`${n} tagged ${label}. Aim for ${aim} to start, ${tag === "vip" ? 100 : 20}+ is great.`}
    >
      {n}/{aim}
    </span>
  );
}

function OutputCampaignCell(props: { coach: BoardCoach; column: Extract<OutputColumn, { kind: "campaign" }>; waitingHere: boolean; href: string | null }) {
  const { coach, column, waitingHere, href } = props;
  const mark = <OutputCampaignMark {...props} />;
  // Ava's draft waiting opens it on their Launch tab; otherwise go to the campaign itself (3 Dec).
  if (waitingHere && href) return mark;
  const list = coach.outputs?.campaigns?.[column.campaign] ?? [];
  const to = campaignHref(coach, column.campaign);
  const label = list.length ? `Open their ${column.label} campaign` : "Open their Campaigns";
  return (
    <Link href={to} aria-label={label} className="flex h-full w-full items-center justify-center hover:bg-slate-200/70">
      {mark}
    </Link>
  );
}

function OutputCampaignMark({ coach, column, waitingHere, href }: { coach: BoardCoach; column: Extract<OutputColumn, { kind: "campaign" }>; waitingHere: boolean; href: string | null }) {
  const list = coach.outputs?.campaigns?.[column.campaign] ?? [];
  const running = list.filter((c) => c.status === "running");
  const names = list.map((c) => `${c.name} (${c.status})`).join(", ");
  const matched = "Matched by its playbook and name.";
  if (running.length) return <ConnectedMark connected what={`${column.label} running: ${names}. ${matched}`} />;
  if (waitingHere && href) {
    return (
      <Link href={href} title={`${column.label}: Ava's draft is waiting for you. Click to check it`} className="flex h-full w-full items-center justify-center hover:bg-slate-200/70">
        <AvaBolt />
      </Link>
    );
  }
  // The tagged counts sit under Contacts (3 Dec); here only the campaign itself.
  if (column.campaign === "referral" && coach.outputs?.referral_off) {
    return (
      <span className="text-xs font-medium text-slate-500" title="They chose not to use their network for referrals for now">
        Off
      </span>
    );
  }
  if (list.length) return <StepMark done={false} />;
  if (column.appCant) return <NotBuiltMark label={`${column.label}: the app can't set this up yet`} />;
  return <WaitingMark label={`No ${column.label} campaign yet`} />;
}

/** Half done (LinkedIn without Sales Navigator): the same half circle as In progress, in amber. */
function HalfMark({ label }: { label: string }) {
  return <StageCircle look={{ ...STAGE_LOOK.in_progress, color: "text-amber-500" }} label={label} />;
}

function NotBuiltMark({ label }: { label: string }) {
  return (
    <span className="text-sm text-slate-300" title={label} aria-label={label}>
      –
    </span>
  );
}

/** A hover card in a floating layer, so the scrolling grid can't clip it. */
function HoverCard({ children, card, className }: { children: React.ReactNode; card: React.ReactNode; className?: string }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const width = 400;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 8));
    // Low on the screen, the card opens upwards so it isn't cut off.
    setPos(r.bottom > window.innerHeight * 0.5 ? { bottom: window.innerHeight - r.top + 6, left } : { top: r.bottom + 6, left });
  };
  return (
    <span
      className={className}
      onMouseEnter={(e) => show(e.currentTarget)}
      onMouseLeave={() => setPos(null)}
      onFocus={(e) => show(e.currentTarget)}
      onBlur={() => setPos(null)}
    >
      {children}
      {pos && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              className="pointer-events-none fixed z-[80] w-[400px] rounded-lg border border-slate-200 bg-white p-4 text-left text-sm text-slate-700 shadow-[0_12px_32px_-12px_rgba(5,30,54,0.35)]"
              style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
            >
              {card}
            </div>,
            document.body
          )
        : null}
    </span>
  );
}

/** Hover card pieces (4 Dec): a title, small section heads and simple tables. */
function CardTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <span className="mb-2 block">
      <span className="block text-sm font-semibold text-slate-900">{title}</span>
      {sub ? <span className="block text-xs text-slate-500">{sub}</span> : null}
    </span>
  );
}

function CardSection({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-xs font-semibold text-slate-900">{children}</span>;
}

/** A small table: the first column is the name, the rest are right-aligned numbers. */
function CardTable({ head, rows, foot }: { head: string[]; rows: React.ReactNode[][]; foot?: React.ReactNode[] }) {
  const right = (i: number) => (i === 0 ? "text-left" : "text-right whitespace-nowrap");
  return (
    <table className="w-full table-fixed border-collapse text-xs">
      <colgroup>
        <col />
        {head.slice(1).map((h) => (
          <col key={h} className={head.length > 3 ? "w-16" : "w-20"} />
        ))}
      </colgroup>
      <thead>
        <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500">
          {head.map((h, i) => (
            <th key={h} className={`py-1 font-medium ${right(i)} ${i > 0 ? "pl-2" : ""}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri} className="border-b border-slate-100 last:border-0">
            {r.map((cellValue, i) => (
              <td key={i} className={`py-1 ${right(i)} ${i > 0 ? "pl-2 tabular-nums text-slate-600" : "truncate text-slate-800"}`}>
                {cellValue}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {foot ? (
        <tfoot>
          <tr className="border-t border-slate-300 font-semibold text-slate-900">
            {foot.map((cellValue, i) => (
              <td key={i} className={`py-1 ${right(i)} ${i > 0 ? "pl-2 tabular-nums" : ""}`}>
                {cellValue}
              </td>
            ))}
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

type FitCounts = { good: number; ok: number; bad: number; unchecked: number };

/** Good / OK / Bad / not checked, each with its dot, a count and its share. */
function FitTable({ fit }: { fit: FitCounts }) {
  const total = fit.good + fit.ok + fit.bad + fit.unchecked;
  const fmt = (n: number) => n.toLocaleString("en-GB");
  const pct = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : "–");
  const row = (label: string, dot: string, n: number) => [
    <span key="l" className="flex items-center gap-1.5">
      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
      {label}
    </span>,
    fmt(n),
    pct(n),
  ];
  return (
    <CardTable
      head={["Fit", "People", "Share"]}
      rows={[
        row("Good fit", "bg-emerald-500", fit.good),
        row("OK fit", "bg-amber-400", fit.ok),
        row("Bad fit", "bg-rose-500", fit.bad),
        row("Not checked yet", "bg-slate-300", fit.unchecked),
      ]}
      foot={["Total", fmt(total), ""]}
    />
  );
}

/** Their own LinkedIn connections, brought in once at launch (not an imported prospect list). */
const isConnectionsList = (l: { name: string; source: string }) => l.source === "connections" || /1st.degree|all connections/i.test(l.name);

function sourceLabel(source: string) {
  if (source === "sales_nav" || source === "sales_nav_csv") return "Sales Nav";
  if (source === "google_maps") return "Google Maps";
  if (source === "manual") return "Upload";
  if (source === "mixed") return "Mixed";
  if (source === "connections") return "Connections";
  return source || "–";
}

/** Connected owners for one coach: the fit dots as the mark, the fit table on hover (4 Dec). */
function OwnersCell({ coach, className }: { coach: BoardCoach; className: string }) {
  const o = coach.outputs;
  const ow = o?.lists?.owners ?? null;
  const total = ow ? ow.good + ow.ok + ow.bad + ow.unchecked : 0;
  const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  if (!ow || !total) {
    return (
      <span className={className} title={o?.connections_imported_at ? "No connections with an owner title" : "Connections not imported yet"}>
        <StepMark done={false} />
      </span>
    );
  }
  const conns = o?.lists?.connections ?? null;
  const card = (
    <span className="flex flex-col gap-1.5">
      <CardTitle
        title="Connected owners"
        sub="Their own LinkedIn connections with an owner title (owner, founder, MD and so on). Not imported prospects."
      />
      <FitTable fit={ow} />
      <span className="block text-xs text-slate-500">
        {conns != null ? `Out of ${conns.toLocaleString("en-GB")} connections brought in. ` : ""}Good and OK fits are the ones to tag VIP.
      </span>
    </span>
  );
  return (
    <HoverCard className={className} card={card}>
      <Link href={asCoach(coach, "/coach/contacts")} aria-label={`Contacts for ${coach.name}`} className="flex h-full w-full items-center justify-center hover:bg-slate-200/70">
        <span className="flex flex-col items-start gap-0.5 text-xs font-semibold tabular-nums text-slate-700">
          {(
            [
              [ow.good, "bg-emerald-500"],
              [ow.ok, "bg-amber-400"],
              [ow.bad, "bg-rose-500"],
              [ow.unchecked, "bg-slate-300"],
            ] as const
          )
            .filter(([n]) => n > 0)
            .map(([n, dot]) => (
              <span key={dot} className="flex items-center gap-1">
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                {short(n)}
              </span>
            ))}
        </span>
      </Link>
    </HoverCard>
  );
}

/** Their LinkedIn connections brought into Contacts: the count as the mark, the detail on hover (4 Dec). */
function ConnectionsCell({ coach, className }: { coach: BoardCoach; className: string }) {
  const o = coach.outputs;
  const at = o?.connections_imported_at;
  if (!at) {
    return (
      <span className={className} title="Not imported yet: happens the next time Ava's launch chain runs for them, once LinkedIn is connected">
        <StepMark done={false} />
      </span>
    );
  }
  const fmt = (n: number) => n.toLocaleString("en-GB");
  const n = o?.lists?.connections ?? null;
  const ow = o?.lists?.owners ?? null;
  const owners = ow ? ow.good + ow.ok + ow.bad + ow.unchecked : null;
  const when = new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const connLists = (o?.lists?.lists ?? []).filter(isConnectionsList);
  const card = (
    <span className="flex flex-col gap-1.5">
      <CardTitle title="Connections" sub={`Their own LinkedIn connections, brought into Contacts once on ${when}. Not imported prospects.`} />
      <CardTable
        head={["", "People"]}
        rows={[
          ["Connections brought in", n != null ? fmt(n) : "–"],
          ...(owners != null ? [["With an owner title (Connected owners)", fmt(owners)]] : []),
          ...connLists.map((l) => [`List: ${l.name}`, fmt(l.count)]),
        ]}
      />
    </span>
  );
  return (
    <HoverCard className={className} card={card}>
      <Link href={asCoach(coach, "/coach/contacts")} aria-label={`Contacts for ${coach.name}`} className="flex h-full w-full items-center justify-center hover:bg-slate-200/70">
        {n != null ? <span className="text-xs font-semibold tabular-nums text-slate-700">{n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n}</span> : <ConnectedMark connected what={`Connections imported ${when}`} />}
      </Link>
    </HoverCard>
  );
}

/** Prospects for one coach: the total as the mark, each list on hover (28 Nov). */
function ListsCell({ coach, waiting, href, className }: { coach: BoardCoach; waiting: boolean; href: string | null; className: string }) {
  const facts = coach.outputs?.lists;
  const pool = facts?.pool ?? 0;
  const fit = facts?.fit ?? null;
  const fmt = (n: number) => n.toLocaleString("en-GB");
  const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n));
  const plan = facts?.plan ?? null;
  const imported = (facts?.lists ?? []).filter((l) => !isConnectionsList(l));
  const card = (
    <span className="flex flex-col gap-4">
      {fit ? (
        <span className="block">
          <CardTitle title="Prospects" sub="People on the lists BCA imported for them, each person once. Their own connections aren't counted here." />
          <FitTable fit={fit} />
          <span className="mt-1.5 block text-xs text-slate-500">Target: 1,000 to 2,500 Good or OK.</span>
        </span>
      ) : (
        <span className="block">
          <CardTitle title="Prospects" sub="Fit not checked for this coach yet (only coaches on the launch list)." />
          <span className="block text-xs text-slate-600">{fmt(pool)} people in Contacts in all, connections included. Target: 1,000 to 2,500.</span>
        </span>
      )}
      {plan ? (
        <span className="block">
          <CardSection>Ava&apos;s list plan · {plan.status === "open" ? "waiting for your check" : "released"}</CardSection>
          <CardTable
            head={["List", "Size", "Imported"]}
            rows={plan.planned.slice(0, 8).map((p) => [
              p.label,
              p.size != null ? `~${fmt(p.size)}` : "–",
              p.imported != null ? fmt(p.imported) : <span className="text-slate-400">Not yet</span>,
            ])}
          />
          {plan.planned.length > 8 ? <span className="mt-1 block text-xs text-slate-500">and {plan.planned.length - 8} more</span> : null}
        </span>
      ) : null}
      {imported.length ? (
        <span className="block">
          <CardSection>Imported lists</CardSection>
          <CardTable
            head={["List", "From", "People"]}
            rows={imported.slice(0, 8).map((l) => [l.name, sourceLabel(l.source), fmt(l.count)])}
          />
          {imported.length > 8 ? <span className="mt-1 block text-xs text-slate-500">and {imported.length - 8} more</span> : null}
          <span className="mt-1 block text-xs text-slate-500">One person can be on more than one list, so these add up to more than the total.</span>
        </span>
      ) : null}
    </span>
  );
  const fits = fit && fit.good + fit.ok + fit.bad + fit.unchecked > 0 ? fit : null;
  const mark = fits ? (
    <span className="flex items-center gap-1">
      <span className="flex flex-col items-start gap-0.5 text-xs font-semibold tabular-nums text-slate-700">
        <span className="flex items-center gap-1">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {short(fits.good)}
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          {short(fits.ok)}
        </span>
      </span>
      {waiting ? <AvaBolt /> : null}
    </span>
  ) : waiting ? (
    <AvaBolt />
  ) : pool >= 1000 ? (
    <span className="text-xs font-semibold tabular-nums text-emerald-700">{short(pool)}</span>
  ) : pool > 0 ? (
    <span className="text-xs font-semibold tabular-nums text-slate-700">{short(pool)}</span>
  ) : (
    <StepMark done={false} />
  );
  return (
    <HoverCard className={className} card={card}>
      {href ? (
        <Link href={href} aria-label={waiting ? `Check Ava's lists for ${coach.name}` : `Contacts for ${coach.name}`} className="flex h-full w-full items-center justify-center hover:bg-slate-200/70">
          {mark}
        </Link>
      ) : (
        mark
      )}
    </HoverCard>
  );
}

const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const daysFromNow = (days: number) => dayString(new Date(Date.now() + days * 86_400_000));

/** The coach's place in Zander's order, whose move it is, what the app can see (`facts`) and BCA's next step. Click to change any but the facts (28 Nov, 7 Dec). */
function NextStepCell({ coach, facts, onSave }: { coach: BoardCoach; facts: string[]; onSave: (coachId: string, update: NoteUpdate) => Promise<boolean> }) {
  const today = dayString(new Date());
  // What the picker shows: sending coaches with nothing set are Sending, everyone else BCA to do.
  const current: LaunchMove | "sending" = coach.launch_move ?? (coach.connect_live ? "sending" : "ours");
  const [move, setMove] = useState(current);
  const [checkOn, setCheckOn] = useState(coach.launch_check_on ?? "");
  const waits = launchWaits(move);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(coach.launch_note ?? "");
  const [order, setOrder] = useState(coach.launch_order == null ? "" : String(coach.launch_order));
  const [saving, setSaving] = useState(false);
  const open = () => {
    setNote(coach.launch_note ?? "");
    setOrder(coach.launch_order == null ? "" : String(coach.launch_order));
    setMove(current);
    setCheckOn(coach.launch_check_on ?? "");
    setEditing(true);
  };
  const save = async () => {
    setSaving(true);
    const n = order.trim() ? Number(order) : null;
    // BCA to do is the default for a coach who isn't sending, so they go to Sending by themselves later.
    const savedMove = move === "sending" || (move === "ours" && !coach.connect_live) ? null : move;
    const ok = await onSave(coach.coach_id, {
      ...(note.trim() !== (coach.launch_note ?? "").trim() ? { note: note.trim() || null } : {}),
      order: Number.isFinite(n) ? n : null,
      ...(coach.launching ? { move: savedMove, check_on: waits ? checkOn : null } : {}),
    });
    setSaving(false);
    if (ok) setEditing(false);
  };
  if (editing) {
    return (
      <span className="flex flex-col gap-1.5 px-1.5 py-2">
        <span className="flex items-center gap-2">
          <label className="text-xs text-slate-600" htmlFor={`order-${coach.coach_id}`}>
            Order
          </label>
          <input
            id={`order-${coach.coach_id}`}
            value={order}
            onChange={(e) => setOrder(e.target.value.replace(/[^0-9]/g, ""))}
            inputMode="numeric"
            className="h-7 w-12 rounded-md border border-slate-300 px-1.5 text-sm tabular-nums focus:border-[#0C5290] focus:outline-none"
          />
          {coach.launching ? (
            <select
              value={move}
              onChange={(e) => {
                const next = e.target.value as typeof move;
                setMove(next);
                if (next === "coach" || next === "review") setCheckOn(daysFromNow(3));
                if (next === "later") setCheckOn(daysFromNow(30));
              }}
              aria-label={`Status for ${coach.name}`}
              className="h-7 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 text-sm focus:border-[#0C5290] focus:outline-none"
            >
              {LAUNCH_GROUPS.filter((g) => g.id !== "none" && (g.id !== "sending" || coach.connect_live)).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          ) : null}
        </span>
        {coach.launching && waits ? (
          <label className="flex items-center gap-2 text-xs text-slate-600">
            {move === "later" ? "Back on" : "Chase on"}
            <input
              type="date"
              value={checkOn}
              onChange={(e) => setCheckOn(e.target.value)}
              className="h-7 min-w-0 flex-1 rounded-md border border-slate-300 px-1.5 text-sm tabular-nums focus:border-[#0C5290] focus:outline-none"
            />
          </label>
        ) : null}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
            if (e.key === "Escape") setEditing(false);
          }}
          rows={3}
          autoFocus
          aria-label={`Next step for ${coach.name}`}
          className="w-full resize-y rounded-md border border-slate-300 px-2 py-1 text-sm leading-snug focus:border-[#0C5290] focus:outline-none"
        />
        <span className="flex items-center gap-3 text-xs">
          <button type="button" onClick={() => void save()} disabled={saving || (coach.launching && waits && !checkOn)} className="font-semibold text-[#0C5290] hover:underline disabled:opacity-60">
            {saving ? "Saving" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="text-slate-600 hover:underline">
            Cancel
          </button>
        </span>
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={open}
      title={[facts.join("\n"), coach.launch_note ?? "Add the next step"].filter(Boolean).join("\n\n")}
      className="flex min-w-0 items-start gap-2 px-1.5 py-2 text-left hover:bg-slate-100"
    >
      <span className="mt-px w-5 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900">{coach.launch_order ?? ""}</span>
      <span className="min-w-0">
        {coach.launching && coach.launch_check_on && launchWaits(coach.launch_move) ? (
          <span className={`block text-xs font-semibold ${launchDue(coach, today) ? "text-amber-700" : "text-slate-500"}`}>
            {coach.launch_move === "later" ? "Back" : "Chase"} {shortDay(coach.launch_check_on)}
          </span>
        ) : null}
        {facts.map((fact) => (
          <span key={fact} className="block truncate text-xs font-medium leading-5 text-slate-500">
            {fact}
          </span>
        ))}
        <span className={`${facts.length ? "line-clamp-2" : "line-clamp-3"} text-sm leading-snug ${coach.launch_note ? "text-slate-700" : "text-slate-400"}`}>
          {coach.launch_note ?? "Add the next step"}
        </span>
      </span>
    </button>
  );
}

function PageLanes({
  coaches,
  pages,
  onTick,
  onSaveNote,
  onReorder,
  checkByCoach,
  checkPagesByCoach,
  moveCounts,
  bare = false,
  scrollRef,
  health,
}: {
  coaches: BoardCoach[];
  pages: Page[];
  onTick: (coachId: string, step: LaunchStepKey, on: boolean) => void;
  /** The Launch view on All coaches: BCA's next step and order per coach (28 Nov). */
  onSaveNote?: (coachId: string, update: NoteUpdate) => Promise<boolean>;
  /** Drag rows to reorder (Launch view, sorted by Your order, 28 Nov). */
  onReorder?: (orderedIds: string[]) => void;
  /** The Launch view on All coaches: a To check column after Progress (21 Nov). */
  checkByCoach?: Map<string, { count: number; page: string }>;
  /** Pages with something waiting in To check, so they show the lightning even if the page's stage doesn't know. */
  checkPagesByCoach?: Map<string, Set<string>>;
  /** The Launch view: rows come grouped by whose move it is, with how many are in each group across all pages (7 Dec). */
  moveCounts?: Map<LaunchGroupId, number>;
  /** Inside a card already: no frame of its own. */
  bare?: boolean;
  scrollRef?: React.Ref<HTMLDivElement>;
  health?: Map<string, CoachHealthRow>;
}) {
  const lanes = laneRows(coaches, pages);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const today = dayString(new Date());
  const moveOf = (id: string | null) => {
    const coach = lanes.find((l) => l.coach.coach_id === id)?.coach;
    return coach && moveCounts ? launchGroup(coach, today) : null;
  };
  const drop = (targetId: string) => {
    // A drag changes the order inside a group; whose move it is changes in the Next step cell.
    if (!onReorder || !dragId || dragId === targetId || moveOf(dragId) !== moveOf(targetId)) return;
    const ids = lanes.map((l) => l.coach.coach_id).filter((id) => id !== dragId);
    const at = ids.indexOf(targetId);
    const from = lanes.findIndex((l) => l.coach.coach_id === dragId);
    const to = lanes.findIndex((l) => l.coach.coach_id === targetId);
    // Dragging down drops after the target, dragging up drops before it.
    ids.splice(from < to ? at + 1 : at, 0, dragId);
    onReorder(ids);
  };
  const factsOf = (coach: BoardCoach) => {
    const slugs = [...(checkPagesByCoach?.get(coach.coach_id) ?? [])];
    return launchFacts(coach, slugs.map((slug) => (slug === "voice" ? "Voice" : shortTitle(blueprintPage(slug)?.title ?? slug).replace("LI Profile", "Profile"))));
  };
  const withCheck = Boolean(checkByCoach);
  const withNote = Boolean(onSaveNote);
  // The Launch view shows the agreed outputs as its columns (Zander picked Outputs over Pages, 28 Nov).
  // Elsewhere this grid keeps one column per Blueprint page.
  const outputsMode = withNote;
  const [folded, setFolded] = useState<Set<OutputGroup>>(storedFolded);
  const toggleGroup = (id: OutputGroup) => {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFolded(next);
    try {
      window.localStorage.setItem(FOLDED_KEY, JSON.stringify([...next]));
    } catch {
      /* noop */
    }
  };
  const columns = shownColumns(folded);
  /** True for the first column of each group: it gets the dividing line. */
  const startsGroup = (i: number) => i === 0 || columns[i - 1].group !== columns[i].group;
  // LinkedIn connected leads the coach's grey band, then a column per page, then the launch steps.
  const style = {
    gridTemplateColumns: `13rem ${withNote ? (outputsMode ? "16rem " : "19rem ") : ""}4.5rem 6rem ${withCheck ? "6.5rem " : ""}${
      outputsMode
        ? columns.map((c) => (c.kind === "folded" ? "7rem" : "minmax(4.75rem, 1fr)")).join(" ")
        : `repeat(${pages.length + 3 + LAUNCH_COLUMNS.length}, minmax(0, 1fr))`
    }`,
  };
  // As wide as the columns add up to, so the Coach column can stay put all the way across.
  const minWidth = outputsMode
    ? `${1 + 13 + 16 + 4.5 + 6 + (withCheck ? 6.5 : 0) + columns.reduce((sum, c) => sum + (c.kind === "folded" ? 7 : 4.75), 0)}rem`
    : "68rem";
  // The Coach column stays on the left while the rest scrolls (7 Dec). Not on a phone: it would fill the screen.
  const pinned = outputsMode ? "md:sticky md:-left-px md:z-[1] md:border-r md:border-slate-200" : "";
  // Coach, Next step, Joined, Progress and To check: the columns before the outputs.
  const fixedColumns = 3 + (withNote ? 1 : 0) + (withCheck ? 1 : 0);
  // Launch has the group names above, so its column names sit in a slimmer row (7 Dec).
  const headHeight = outputsMode ? "h-8" : "h-10";
  // The coach's pages read as one grey band, top to bottom.
  const band = (slug: string) => (COACH_PAGES.has(slug) ? "bg-slate-100" : "");
  return (
    <div ref={scrollRef} className={`min-h-0 flex-1 overflow-auto ${bare ? "overscroll-contain" : "px-4 pb-10 md:px-6"}`}>
      <div
        className={bare ? "" : "rounded-xl bg-white ring-1 ring-inset ring-slate-200"}
        style={{ minWidth }}
      >
        <div className={`sticky top-0 z-10 grid border-b border-slate-200 bg-white px-2 ${bare ? "" : "rounded-t-xl"}`} style={style}>
          {outputsMode ? (
            <>
              {/* The group names over the columns (3 Dec). */}
              <span aria-hidden className={`bg-white ${pinned}`} />
              <span aria-hidden style={{ gridColumn: `span ${fixedColumns - 1}` }} />
              {OUTPUT_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => toggleGroup(g.id)}
                  aria-expanded={!folded.has(g.id)}
                  title={`${g.hint}. Click to ${folded.has(g.id) ? "open" : "fold"}`}
                  style={{ gridColumn: `span ${columns.filter((c) => c.group === g.id).length}` }}
                  className={`flex h-6 items-center justify-center gap-1 whitespace-nowrap border-l border-slate-200 px-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 ${g.id === "coach" ? "bg-slate-100" : ""}`}
                >
                  {g.label}
                  {folded.has(g.id) ? <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                </button>
              ))}
            </>
          ) : null}
          {/* Coach then Joined, the same as the All coaches table (21 Nov). */}
          <h2 className={`flex ${headHeight} items-center bg-white px-1.5 text-sm font-semibold text-slate-900 ${pinned}`}>Coach</h2>
          {withNote ? (
            <h2 className={`flex ${headHeight} items-center px-1.5 text-sm font-semibold text-slate-900`} title="Your working order and what happens next for this coach. Click to change.">
              Next step
            </h2>
          ) : null}
          <h2 className={`flex ${headHeight} items-center px-1.5 text-sm font-semibold text-slate-900`}>Joined</h2>
          <h2 className={`flex ${headHeight} items-center px-1.5 text-sm font-semibold text-slate-900`}>Progress</h2>
          {withCheck ? (
            <h2 className={`flex ${headHeight} items-center px-1.5 text-sm font-semibold text-slate-900`} title="What Ava has waiting for BCA to check or release. Opens their Blueprint on the first one.">
              To check
            </h2>
          ) : null}
          {outputsMode ? (
            columns.map((c, i) => (
              <h2
                key={c.key}
                className={`flex h-8 items-center justify-center px-1 text-center text-xs font-semibold leading-tight text-slate-900 ${startsGroup(i) ? "border-l border-slate-200" : ""} ${coachBand(c)}`}
                title={c.hint}
              >
                {c.label}
              </h2>
            ))
          ) : (
            <>
          <h2 className="flex h-10 items-center justify-center px-2 text-xs font-semibold text-slate-900 bg-slate-100" title="Have they connected their LinkedIn?">
            <span className="truncate">LI connected</span>
          </h2>
          <h2 className="flex h-10 items-center justify-center px-2 text-xs font-semibold text-slate-900 bg-slate-100" title="Do they have Sales Navigator on their LinkedIn? We need it to build their lists.">
            <span className="truncate">Sales Nav</span>
          </h2>
          <h2
            className="flex h-10 items-center justify-center px-2 text-xs font-semibold text-slate-900 bg-slate-100"
            title="Their LinkedIn Social Selling Index, out of 100. It loads when they connect LinkedIn and updates when they open it in the app. Needs Sales Navigator."
          >
            <span className="truncate">SSI</span>
          </h2>
          {pages.map((p) => (
            <h2
              key={p.slug}
              className={`flex h-10 items-center justify-center gap-1.5 px-2 text-xs font-semibold text-slate-900 ${band(p.slug)}`}
              title={COACH_PAGES.has(p.slug) ? `${p.title}: the coach's part` : p.title}
            >
              <span className="truncate">{shortTitle(p.title)}</span>
            </h2>
          ))}
          {LAUNCH_COLUMNS.map((c) => (
            <h2 key={c.key} className="flex h-10 items-center justify-center border-l border-slate-100 px-2 text-xs font-semibold text-slate-900" title={c.hint}>
              <span className="truncate">{c.label}</span>
            </h2>
          ))}
            </>
          )}
        </div>
        {lanes.length === 0 ? <p className="px-3.5 py-3 text-sm text-slate-500">No coaches here.</p> : null}
        <div className="divide-y divide-slate-200">
          {lanes.map((lane, laneIndex) => (
            <Fragment key={lane.coach.coach_id}>
            {moveCounts && (laneIndex === 0 || moveOf(lanes[laneIndex - 1].coach.coach_id) !== moveOf(lane.coach.coach_id)) ? (
              <MoveRow first={laneIndex === 0} id={launchGroup(lane.coach, today)} count={moveCounts.get(launchGroup(lane.coach, today)) ?? 0} />
            ) : null}
            <section
              aria-label={lane.coach.name}
              draggable={Boolean(onReorder)}
              onDragStart={(e) => {
                if (!onReorder) return;
                // Selecting text in a note being edited is not a row drag.
                if ((e.target as HTMLElement).closest?.("textarea, input")) {
                  e.preventDefault();
                  return;
                }
                setDragId(lane.coach.coach_id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!onReorder || !dragId || moveOf(dragId) !== moveOf(lane.coach.coach_id)) return;
                e.preventDefault();
                if (overId !== lane.coach.coach_id) setOverId(lane.coach.coach_id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(lane.coach.coach_id);
                setDragId(null);
                setOverId(null);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              className={`group/lane grid items-stretch px-2 hover:bg-slate-50 ${dragId === lane.coach.coach_id ? "opacity-50" : ""} ${
                overId === lane.coach.coach_id && dragId && dragId !== lane.coach.coach_id ? "bg-sky-50 ring-2 ring-inset ring-sky-400" : ""
              }`}
              style={style}
            >
              <span className={`flex min-w-0 items-center gap-2 px-1 py-2 ${pinned} ${outputsMode ? "bg-white group-hover/lane:bg-slate-50" : ""}`}>
                {onReorder ? (
                  <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-300 hover:text-slate-500" aria-label="Drag to reorder" />
                ) : null}
                <Face coach={lane.coach} />
                {lane.coach.slug ? (
                  <Link
                    href={`/admin/coaches/${encodeURIComponent(lane.coach.slug)}`}
                    className="truncate text-sm font-semibold text-slate-900 hover:underline"
                    title={lane.coach.name}
                  >
                    {lane.coach.name}
                  </Link>
                ) : (
                  <span className="truncate text-sm font-semibold text-slate-900" title={lane.coach.name}>
                    {lane.coach.name}
                  </span>
                )}
              </span>
              {onSaveNote ? <NextStepCell coach={lane.coach} facts={factsOf(lane.coach)} onSave={onSaveNote} /> : null}
              <span className="flex items-center">
                <JoinedCell iso={lane.coach.joined_at} />
              </span>
              <span className="flex items-center">
                <ProgressCell coach={lane.coach} />
              </span>
              {withCheck ? (
                <span className="flex items-center px-1.5">
                  {(() => {
                    const waiting = checkByCoach?.get(lane.coach.coach_id);
                    if (!waiting) return <span className="text-sm text-slate-300">·</span>;
                    return (
                      <Link
                        href={cardHref(lane.coach, waiting.page)}
                        className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200"
                        title="Open their Blueprint on the first thing waiting"
                      >
                        {waiting.count} to check
                      </Link>
                    );
                  })()}
                </span>
              ) : null}
              {outputsMode ? (
                columns.map((c, i) => {
                  const cell = `flex min-h-11 items-center justify-center gap-1.5 px-1.5 ${startsGroup(i) ? "border-l border-slate-100" : ""} ${coachBand(c)}`;
                  const o = lane.coach.outputs;
                  if (c.kind === "folded") return <span key={c.key} className={cell} />;
                  if (c.kind === "result") {
                    const row = health?.get(lane.coach.coach_id);
                    const fromCampaigns = c.result === "calls" && row?.campaign_calls_30d ? `. ${row.campaign_calls_30d} from campaigns` : "";
                    const value = !row ? "–" : c.result === "calls" ? row.calls_30d : COACH_HEALTH_NUMBER_COLUMNS.find((x) => x.key === c.result)!.value(row);
                    return (
                      <span key={c.key} className={`${cell} whitespace-nowrap text-xs font-semibold tabular-nums text-slate-700`} title={`${c.hint}${fromCampaigns}`}>
                        {value}
                      </span>
                    );
                  }
                  if (c.kind === "voice") {
                    const v = Boolean(checkPagesByCoach?.get(lane.coach.coach_id)?.has("voice")) || lane.coach.voice === "check" ? "check" : lane.coach.voice;
                    if (v === "check") {
                      return (
                        <Link key={c.key} href={cardHref(lane.coach, "about")} title="Voice guide: Ava's draft to check. Click to check it" aria-label="Voice guide: Ava's draft to check" className={`${cell} hover:bg-slate-200/70`}>
                          <AvaBolt />
                        </Link>
                      );
                    }
                    return (
                      <span key={c.key} className={cell}>
                        {v === "released" ? <ConnectedMark connected what="Voice guide released" /> : <WaitingMark label="Voice guide not written yet" />}
                      </span>
                    );
                  }
                  if (c.kind === "other") {
                    const shown = new Set(["about", "voice", "market", "linkedin", "lists", "campaigns"]);
                    const elsewhere = [...(checkPagesByCoach?.get(lane.coach.coach_id) ?? [])].filter((slug) => !shown.has(slug));
                    if (!elsewhere.length) return <span key={c.key} className={cell} />;
                    const label = `Ava's work waiting on ${elsewhere.map((slug) => blueprintPage(slug)?.title ?? slug).join(", ")}. Click to open it`;
                    return (
                      <Link key={c.key} href={cardHref(lane.coach, elsewhere[0])} title={label} aria-label={label} className={`${cell} hover:bg-slate-200/70`}>
                        <AvaBolt />
                      </Link>
                    );
                  }
                  if (c.kind === "lists") {
                    const card = lane.cards.find((x) => x.page.slug === c.page);
                    const waiting = Boolean(checkPagesByCoach?.get(lane.coach.coach_id)?.has(c.page)) || Boolean(card && forCheck(card));
                    return <ListsCell key={c.key} coach={lane.coach} waiting={waiting} href={waiting ? cardHref(lane.coach, c.page) : asCoach(lane.coach, "/coach/contacts")} className={cell} />;
                  }
                  if (c.kind === "page" || (c.kind === "campaign" && c.page)) {
                    const slug = c.kind === "page" ? c.page : c.page!;
                    const card = lane.cards.find((x) => x.page.slug === slug);
                    const waitingHere = Boolean(checkPagesByCoach?.get(lane.coach.coach_id)?.has(slug));
                    const href = cardHref(lane.coach, card?.check_on ?? slug);
                    if (c.kind === "campaign") {
                      return (
                        <span key={c.key} className={cell}>
                          <OutputCampaignCell coach={lane.coach} column={c} waitingHere={waitingHere || Boolean(card && forCheck(card))} href={href} />
                        </span>
                      );
                    }
                    if (!card) return <span key={c.key} className={cell} />;
                    const needsCheck = forCheck(card) || waitingHere;
                    const column = BOARD_COLUMNS.find((x) => x.id === card.column)!;
                    const label = needsCheck ? `${card.page.title}: waiting for your check. Click to check it` : `${card.page.title}: ${column.label}${card.changed ? `. ${card.changed}` : ""}`;
                    return (
                      <Link key={c.key} href={href} title={label} aria-label={label} className={`${cell} hover:bg-slate-200/70`}>
                        {needsCheck ? <AvaBolt /> : <StageCircle look={STAGE_LOOK[card.column]} />}
                        {card.changed ? <span className="ml-1 size-1.5 shrink-0 rounded-full bg-sky-600" aria-hidden /> : null}
                      </Link>
                    );
                  }
                  if (c.kind === "campaign") {
                    return (
                      <span key={c.key} className={cell}>
                        <OutputCampaignCell coach={lane.coach} column={c} waitingHere={false} href={null} />
                      </span>
                    );
                  }
                  if (c.kind === "linkedin") {
                    // One column for both (28 Nov): Sales Navigator only counts once LinkedIn is connected.
                    const li = lane.coach.linkedin_connected;
                    const sn = lane.coach.sales_navigator;
                    return (
                      <span key={c.key} className={cell}>
                        {!li ? (
                          <ConnectedMark connected={false} />
                        ) : sn === true ? (
                          <ConnectedMark connected what="LinkedIn connected, with Sales Navigator" />
                        ) : sn === false ? (
                          <HalfMark label="LinkedIn connected, but no Sales Navigator yet" />
                        ) : (
                          <WaitingMark label="LinkedIn connected. Sales Navigator not checked (only checked for coaches on the launch list)" />
                        )}
                      </span>
                    );
                  }
                  if (c.kind === "newsletters") {
                    const n = o?.newsletters_published ?? 0;
                    return (
                      <span key={c.key} className={cell} title={`${n} newsletter${n === 1 ? "" : "s"} published in the last 120 days (6 is the launch target)`}>
                        {n ? <span className="text-xs font-semibold tabular-nums text-slate-700">{Math.min(n, 6)}/6</span> : <StepMark done={false} />}
                      </span>
                    );
                  }
                  if (c.kind === "posts") {
                    const n = o?.posts_30d ?? 0;
                    return (
                      <span key={c.key} className={cell} title={`${n} LinkedIn post${n === 1 ? "" : "s"} in the last 30 days (from their imported history)`}>
                        {n ? <span className="text-xs font-semibold tabular-nums text-slate-700">{n}</span> : <StepMark done={false} />}
                      </span>
                    );
                  }
                  if (c.kind === "connections") return <ConnectionsCell key={c.key} coach={lane.coach} className={cell} />;
                  if (c.kind === "owners") return <OwnersCell key={c.key} coach={lane.coach} className={cell} />;
                  if (c.kind === "tagged") {
                    return (
                      <Link key={c.key} href={asCoach(lane.coach, "/coach/contacts")} aria-label={`Open their Contacts`} className={`${cell} hover:bg-slate-200/70`}>
                        <TaggedCount coach={lane.coach} tag={c.tag} />
                      </Link>
                    );
                  }
                  if (c.kind === "email") {
                    return (
                      <span key={c.key} className={cell}>
                        <ConnectedMark connected={Boolean(o?.calendar_connected)} what="Email and calendar connected (Google or Outlook)" />
                      </span>
                    );
                  }
                  if (c.kind === "booking") {
                    const pagesOn = o?.booking_pages ?? 0;
                    return (
                      <span key={c.key} className={cell}>
                        <ConnectedMark connected={pagesOn > 0} what={pagesOn ? `${pagesOn} booking page${pagesOn === 1 ? "" : "s"} switched on` : "Booking page switched on"} />
                      </span>
                    );
                  }
                  if (c.kind === "whatsapp") {
                    return (
                      <span key={c.key} className={cell}>
                        <ConnectedMark connected={Boolean(o?.whatsapp_connected)} what="WhatsApp connected" />
                      </span>
                    );
                  }
                  return (
                    <span key={c.key} className={cell}>
                      <NotBuiltMark label={c.hint} />
                    </span>
                  );
                })
              ) : (
                <>
              <span className="flex min-h-11 items-center justify-center bg-slate-100 px-2">
                <ConnectedMark connected={lane.coach.linkedin_connected} />
              </span>
              <span className="flex min-h-11 items-center justify-center bg-slate-100 px-2">
                {lane.coach.sales_navigator == null ? (
                  <WaitingMark label="Can't tell until their LinkedIn is connected" />
                ) : (
                  <ConnectedMark connected={lane.coach.sales_navigator} what="Sales Navigator" />
                )}
              </span>
              <span className="flex min-h-11 items-center justify-center bg-slate-100 px-2">
                {lane.coach.ssi == null ? (
                  <WaitingMark label="No SSI: their LinkedIn isn't connected, or they don't have Sales Navigator" />
                ) : (
                  <span
                    className="text-xs font-semibold tabular-nums text-slate-700"
                    title={`SSI ${lane.coach.ssi} out of 100${lane.coach.ssi_checked_at ? `, as of ${new Date(lane.coach.ssi_checked_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}`}
                  >
                    {Math.round(lane.coach.ssi)}
                  </span>
                )}
              </span>
              {pages.map((p) => {
                const card = lane.cards.find((c) => c.page.slug === p.slug);
                const cell = `flex min-h-11 items-center justify-center gap-1.5 px-2 ${band(p.slug)}`;
                if (!card) return <span key={p.slug} className={cell} />;
                // By page there's no Voice column: the voice guide still shows on Ideal client, and opens About You.
                const waits = checkPagesByCoach?.get(lane.coach.coach_id);
                const voiceOnly = p.slug === "market" && Boolean(waits?.has("voice")) && !waits?.has("market") && !forCheck(card);
                const waitingHere = Boolean(waits?.has(p.slug)) || voiceOnly;
                const column = BOARD_COLUMNS.find((c) => c.id === card.column)!;
                const label = forCheck(card) || waitingHere
                  ? `${p.title}: ${card.tag ? BOARD_TAGS[card.tag].label : "To check"}. Click to check it`
                  : `${p.title}: ${column.label}${card.changed ? `. ${card.changed}` : ""}`;
                const href = cardHref(lane.coach, voiceOnly ? "about" : (card.check_on ?? p.slug));
                // One mark a cell (21 Nov): an orange lightning when Ava's work is waiting for BCA's check, else the stage circle.
                const needsCheck = forCheck(card) || waitingHere;
                const body = (
                  <>
                    {needsCheck ? (
                      <AvaBolt />
                    ) : (
                      <StageCircle look={STAGE_LOOK[card.column]} />
                    )}
                    {card.changed ? <span className="size-1.5 shrink-0 rounded-full bg-sky-600" aria-hidden /> : null}
                    {card.unread ? (
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums text-rose-700">
                        <MessageSquare className="h-3 w-3" aria-hidden />
                        {card.unread}
                      </span>
                    ) : null}
                  </>
                );
                return href ? (
                  <Link key={p.slug} href={href} title={label} aria-label={label} className={`${cell} hover:bg-slate-200/70`}>
                    {body}
                  </Link>
                ) : (
                  <span key={p.slug} title={label} className={cell}>
                    {body}
                  </span>
                );
              })}
              {LAUNCH_COLUMNS.map((c) => (
                <LaunchCell key={c.key} coach={lane.coach} column={c} onTick={onTick} />
              ))}
                </>
              )}
            </section>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Each group's look: the Blueprint's status circle, on a small tag in its colour. Later has no Blueprint status, so it gets a clock. */
const GROUP_LOOK: Record<LaunchGroupId, { look: (typeof STAGE_LOOK)[BoardColumnId] | null; tag: string }> = {
  ours: { look: STAGE_LOOK.bca_todo, tag: "bg-slate-100 text-slate-800" },
  coach: { look: STAGE_LOOK.needs_coach, tag: "bg-rose-50 text-rose-800" },
  review: { look: STAGE_LOOK.coach_review, tag: "bg-amber-50 text-amber-800" },
  later: { look: null, tag: "bg-slate-100 text-slate-600" },
  sending: { look: STAGE_LOOK.done, tag: "bg-emerald-50 text-emerald-800" },
  none: { look: null, tag: "bg-slate-100 text-slate-600" },
};

/** The heading over each group on the Launch view, like ClickUp's: a status tag and how many, with space above. Stays left as the columns scroll. */
function MoveRow({ id, count, first }: { id: LaunchGroupId; count: number; first: boolean }) {
  const group = LAUNCH_GROUPS.find((g) => g.id === id)!;
  const { look, tag } = GROUP_LOOK[id];
  return (
    <div className={`bg-white pb-2 ${first ? "pt-3" : "pt-8"}`}>
      <h3 className="sticky left-0 inline-flex items-center gap-2 px-3.5 text-sm font-semibold">
        <span className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 ${tag}`}>
          {look ? <StageCircle look={look} /> : id === "later" ? <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
          {group.label}
        </span>
        <span className="tabular-nums text-slate-500">{count}</span>
        <span className="text-xs font-normal text-slate-500">{group.hint}</span>
      </h3>
    </div>
  );
}
