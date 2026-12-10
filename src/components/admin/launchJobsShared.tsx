"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAvaTurns } from "@/components/ava/avaPageLink";
import { STAGE_LOOK } from "@/components/practice/StageCircle";
import { connectHeld, launchJobSpec, nextToCheck, type LaunchJob, type LaunchJobCoach, type LaunchJobColumn, type LaunchJobId } from "@/lib/launch/jobs";
import type { JobDetail, LaunchFacts } from "@/lib/launch/jobsServer";
import { supabaseClient } from "@/lib/supabaseClient";

/** What the Launch Jobs board and a coach's Launch page share (job 172). */

export const JOB_LOOK: Record<LaunchJobColumn, (typeof STAGE_LOOK)[keyof typeof STAGE_LOOK]> = {
  todo: STAGE_LOOK.bca_todo,
  working: STAGE_LOOK.in_progress,
  check: { fill: 0.75, color: "text-[#0c5290]" },
  coach: STAGE_LOOK.coach_review,
  done: STAGE_LOOK.done,
};

export type PickedJob = { coachId: string; jobId: LaunchJobId };

/** A job on the coach's own Launch page. */
export function jobHref(coach: Pick<LaunchJobCoach, "coach_id" | "slug">, jobId: LaunchJobId): string {
  return `/admin/coaches/${encodeURIComponent(coach.slug ?? coach.coach_id)}?tab=getting-live&job=${jobId}&from=jobs`;
}

/** The draft waiting on Connect, if there is one. */
export function connectDraft(detail: JobDetail) {
  const sections = launchJobSpec("connect")!.sections!;
  return detail.items.find((i) => i.status === "open" && i.kind === "draft" && (i.payload.sections ?? []).some((s) => sections.includes(s.key)));
}

/**
 * The real campaign Connect opens (job 342): the one Ava's waiting words are in, else their own first one. None when she
 * hasn't written it, or her words aren't in a campaign yet: those stay on the card.
 */
export function campaignToOpen(detail: JobDetail): string | null {
  const draft = connectDraft(detail);
  if (!draft) return detail.campaigns[0]?.id ?? null;
  if (connectHeld(draft.payload.sections ?? [])) return null;
  return detail.campaigns.find((c) => c.id === draft.payload.campaign)?.id ?? null;
}

/** The coach's account and the campaign's Steps. The coach is in the address, so Back and a refresh stay on the right one. */
/** check=1 shows BCA's check bar. Without it ("Use as"), the page is just what the coach sees. */
export function campaignHref(coachId: string, campaignId: string): string {
  return `/coach/campaigns/${encodeURIComponent(campaignId)}?impersonate=${encodeURIComponent(coachId)}&check=1&tab=steps`;
}

/** Straight to the campaign when it's known already; the card's own address finds it otherwise. */
export function openHref(coach: Pick<LaunchJobCoach, "coach_id" | "slug">, jobId: LaunchJobId): string {
  const detail = jobId === "connect" ? keptDetail({ coachId: coach.coach_id, jobId }) : null;
  const campaign = detail ? campaignToOpen(detail) : null;
  return campaign ? campaignHref(coach.coach_id, campaign) : jobHref(coach, jobId);
}

/** The rest of this coach first. One coach picked on the board: stay on them until they're clear, then everyone. */
export function nextJob(coaches: LaunchJobCoach[], at: PickedJob): PickedJob | null {
  const only = typeof window === "undefined" ? null : (readBoardPlace()?.only ?? null);
  return (only === at.coachId ? nextToCheck(coaches.filter((c) => c.coach_id === only), at) : null) ?? nextToCheck(coaches, at);
}

export async function jobHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

export function JobFace({ coach, size = 20 }: { coach: Pick<LaunchJobCoach, "name" | "avatar_url">; size?: number }) {
  if (coach.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={coach.avatar_url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 text-[9px] font-semibold text-slate-600" style={{ width: size, height: size }}>
      {coach.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
    </span>
  );
}

// ---------------------------------------------------------------- the jobs

const STORE = "admin-launch-jobs-v1";
/** How often to ask whether Ava has finished, while she's on something, and otherwise. */
const BUSY_MS = 4_000;
const IDLE_MS = 45_000;

/** Kept between the board and the coach pages, so going from one to the next shows at once. */
let kept: LaunchJobCoach[] | null = null;

function readKept(): LaunchJobCoach[] | null {
  if (kept) return kept;
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORE) ?? "null") as LaunchJobCoach[] | null;
    if (Array.isArray(stored)) kept = stored;
  } catch {
    // Nothing kept.
  }
  return kept;
}

/** Every launching coach's jobs, kept fresh while the page is open. */
export function useLaunchJobs() {
  const [coaches, setCoaches] = useState<LaunchJobCoach[] | null>(() => kept);
  const [error, setError] = useState<string | null>(null);
  /** Goes up each time the jobs load, so the open one loads again too. */
  const [version, setVersion] = useState(0);
  const runs = useRef<string | null>(null);
  /** Goes up with each move: an answer asked for before it would put a card back where it was. */
  const latest = useRef(0);

  const loadOnce = useCallback(async () => {
    const asked = latest.current;
    const res = await fetch("/api/admin/launch/jobs", { headers: await jobHeaders() }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { coaches?: LaunchJobCoach[]; error?: string } | null;
    if (asked !== latest.current) return;
    if (!res?.ok || !body?.coaches) {
      setError(body?.error ?? "Could not load the jobs.");
      return;
    }
    setError(null);
    kept = body.coaches;
    setCoaches(body.coaches);
    setVersion((v) => v + 1);
    try {
      window.localStorage.setItem(STORE, JSON.stringify(body.coaches));
    } catch {
      // Not kept: the next visit waits for the load.
    }
  }, []);

  /**
   * One load at a time. Asked again during one, it loads once more after it. Starting over each time meant a board
   * slower than the polling never finished loading, and cards stayed on Working (7 Dec).
   */
  const loading = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const load = useCallback((): Promise<void> => {
    if (loading.current) {
      again.current = true;
      return loading.current;
    }
    const run = (async () => {
      do {
        again.current = false;
        await loadOnce();
      } while (again.current);
    })().finally(() => {
      loading.current = null;
    });
    loading.current = run;
    return run;
  }, [loadOnce]);

  useEffect(() => {
    const stored = readKept();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the last jobs show at once, then refresh
    if (stored) setCoaches(stored);
    void load();
  }, [load]);

  // Ava changed, started or agreed a card from her panel: show it now.
  const avaTurns = useAvaTurns();
  const seenTurns = useRef(avaTurns);
  useEffect(() => {
    if (seenTurns.current === avaTurns) return;
    seenTurns.current = avaTurns;
     
    void load();
  }, [avaTurns, load]);

  const busy = Boolean(coaches?.some((c) => c.jobs.some((j) => j.column === "working")));

  // Ask what Ava is on; when that changes, something started or came back.
  useEffect(() => {
    let stopped = false;
    const ask = async () => {
      if (document.visibilityState === "hidden") return;
      const res = await fetch("/api/admin/launch/jobs?runs=1", { headers: await jobHeaders() }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { working?: string[] } | null;
      if (stopped || !body?.working) return;
      const now = [...body.working].sort().join(",");
      const changed = runs.current !== null && runs.current !== now;
      runs.current = now;
      if (changed || (busy && !now && !loading.current)) await load();
    };
    const timer = window.setInterval(() => void ask(), busy ? BUSY_MS : IDLE_MS);
    void ask();
    const onShow = () => void ask();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [busy, load]);

  /** Show a job in its new column straight away; the next load has the truth. */
  const move = useCallback((at: PickedJob, change: Partial<LaunchJob>) => {
    latest.current++;
    const moved =
      kept?.map((c) =>
        c.coach_id === at.coachId
          ? { ...c, jobs: c.jobs.map((j) => (j.id === at.jobId ? { ...j, error: undefined, back: undefined, ...change } : j)) }
          : c
      ) ?? null;
    kept = moved;
    setCoaches(moved);
  }, []);

  return { coaches, error, version, load, move };
}

// ---------------------------------------------------------------- one job, and one coach

const details = new Map<string, JobDetail>();
const facts = new Map<string, LaunchFacts>();

export const keptDetail = (at: PickedJob) => details.get(`${at.coachId}:${at.jobId}`) ?? null;
export const keptFacts = (coachId: string) => facts.get(coachId) ?? null;

/** One job's history and campaigns. Kept, so the next card is there before it's opened. */
export async function fetchDetail(at: PickedJob): Promise<JobDetail | string> {
  const res = await fetch(`/api/admin/launch/jobs?coachId=${encodeURIComponent(at.coachId)}&job=${at.jobId}`, { headers: await jobHeaders() }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as (JobDetail & { error?: string }) | null;
  if (!res?.ok || !data?.items) return data?.error ?? "Could not load this one.";
  details.set(`${at.coachId}:${at.jobId}`, data);
  return data;
}

export async function fetchFacts(coachId: string): Promise<LaunchFacts | null> {
  const res = await fetch(`/api/admin/launch/jobs?coachId=${encodeURIComponent(coachId)}&facts=1`, { headers: await jobHeaders() }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as LaunchFacts | null;
  if (!res?.ok || !data?.results) return null;
  facts.set(coachId, data);
  return data;
}

// ---------------------------------------------------------------- where BCA was on the board

const BOARD_PLACE = "admin-launch-jobs-place";
export type BoardPlace = { only: string | null; showDone: boolean; top: number; left: number };

export function readBoardPlace(): BoardPlace | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(BOARD_PLACE) ?? "null") as BoardPlace | null;
  } catch {
    return null;
  }
}

export function saveBoardPlace(place: BoardPlace) {
  try {
    window.sessionStorage.setItem(BOARD_PLACE, JSON.stringify(place));
  } catch {
    // The board opens at the top.
  }
}
