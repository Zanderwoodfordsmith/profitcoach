"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { AvaHalo } from "@/components/ava/AvaHalo";
import { StageCircle } from "@/components/practice/StageCircle";
import { inCheckOrder, LAUNCH_JOB_COLUMNS, type LaunchJob, type LaunchJobCoach } from "@/lib/launch/jobs";

import { JOB_LOOK, JobFace, jobHref, readBoardPlace, saveBoardPlace, useLaunchJobs } from "./launchJobsShared";

/**
 * Admin → Coaches → Launch Jobs (job 172, 7 Dec): the coach is the project and
 * everything that gets them launched is a job. A card opens on the coach's own
 * Launch page; tell Ava what to change or press Good there, and go on to the
 * next one. She works in the background and the card comes back to Your check
 * by itself.
 */

export function LaunchJobsBoard() {
  const router = useRouter();
  const { coaches, error } = useLaunchJobs();
  const [only, setOnly] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const loaded = Boolean(coaches);

  // Back from a card: the same coach picked, at the same place.
  useEffect(() => {
    const place = readBoardPlace();
    if (!loaded || !place) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
    setOnly(place.only);
    setShowDone(place.showDone);
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: place.top, left: place.left }));
  }, [loaded]);

  const openCard = (coach: LaunchJobCoach, job: LaunchJob) => {
    saveBoardPlace({ only, showDone, top: scroller.current?.scrollTop ?? 0, left: scroller.current?.scrollLeft ?? 0 });
    router.push(jobHref(coach, job.id));
  };

  const shown = useMemo(() => (coaches ?? []).filter((c) => !only || c.coach_id === only), [coaches, only]);
  const checks = (c: LaunchJobCoach) => c.jobs.filter((j) => j.column === "check").length;
  const total = (coaches ?? []).reduce((n, c) => n + checks(c), 0);

  if (!coaches) return <p className="p-6 text-sm text-slate-500">{error ?? "Loading the jobs…"}</p>;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 px-3 py-2" role="group" aria-label="Coaches">
        <button type="button" aria-pressed={!only} onClick={() => setOnly(null)} className={chip(!only)}>
          Everyone
          {total ? <span className="tabular-nums opacity-70">{total}</span> : null}
        </button>
        {coaches.map((c) => (
          <button
            key={c.coach_id}
            type="button"
            aria-pressed={only === c.coach_id}
            onClick={() => setOnly(only === c.coach_id ? null : c.coach_id)}
            title={`${c.name}${c.sending ? ", sending" : ""}${checks(c) ? `, ${checks(c)} to check` : ""}`}
            className={chip(only === c.coach_id)}
          >
            <JobFace coach={c} size={18} />
            {shortName(c, coaches)}
            {checks(c) ? <span className="tabular-nums opacity-70">{checks(c)}</span> : null}
          </button>
        ))}
      </div>
      {error ? <p className="px-4 pt-3 text-sm text-rose-700">{error}</p> : null}
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto p-3">
        <div className="grid min-w-[62rem] grid-cols-5 gap-3">
          {LAUNCH_JOB_COLUMNS.map((column) => {
            // Your check is in the order Next goes; the rest go coach by coach.
            const all = column.id === "check" ? inCheckOrder(shown) : shown.flatMap((coach) => coach.jobs.map((job) => ({ coach, job })));
            // A job waiting on an earlier one only shows when you're looking at that coach.
            const cards = all.filter(({ job }) => job.column === column.id && (only || !job.blocked));
            const folded = column.id === "done" && !showDone && !only;
            return (
              <section key={column.id} aria-label={column.label} className="min-w-0 rounded-lg bg-slate-100/80 p-2">
                <h2 className="flex items-center gap-2 px-1.5 pb-2 pt-1 text-sm font-semibold text-slate-900" title={column.hint}>
                  <StageCircle look={JOB_LOOK[column.id]} />
                  {column.label}
                  <span className="font-normal tabular-nums text-slate-500">{cards.length}</span>
                </h2>
                {folded && cards.length ? (
                  <button type="button" onClick={() => setShowDone(true)} className="px-1.5 pb-1 text-sm font-medium text-[#0c5290] hover:underline">
                    Show them
                  </button>
                ) : cards.length ? (
                  <ul className="space-y-1.5">
                    {cards.map(({ coach, job }) => (
                      <li key={`${coach.coach_id}:${job.id}`}>
                        <JobCard
                          coach={coach}
                          job={job}
                          onOpen={() => openCard(coach, job)}
                        />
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
    </div>
  );
}

function chip(active: boolean): string {
  return `inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[13px] font-medium transition-colors ${
    active ? "border-sky-600 bg-sky-600 text-white" : "border-transparent text-slate-700 hover:bg-slate-100"
  }`;
}

/** First name, with the last initial when two coaches share it (three Pauls, two Peters). */
function shortName(coach: LaunchJobCoach, all: LaunchJobCoach[]): string {
  const [first, ...rest] = coach.name.trim().split(/\s+/);
  const shared = all.some((c) => c.coach_id !== coach.coach_id && c.name.trim().split(/\s+/)[0] === first);
  return shared && rest.length ? `${first} ${rest[rest.length - 1][0]}` : first;
}

function JobCard({ coach, job, onOpen }: { coach: LaunchJobCoach; job: LaunchJob; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`block w-full rounded-lg bg-white px-2.5 py-2 text-left ring-1 ring-inset ring-slate-200/80 transition hover:shadow-sm hover:ring-slate-300 ${job.blocked ? "opacity-60" : ""}`}
    >
      <span className="flex items-center gap-2">
        <JobFace coach={coach} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-600">{coach.name}</span>
        {job.column === "working" ? <AvaHalo size={18} state="thinking" /> : null}
      </span>
      <span className="mt-1.5 block truncate text-sm font-semibold text-slate-900">{job.title}</span>
      <span className={`mt-0.5 line-clamp-2 text-[13px] leading-snug ${job.error ? "text-rose-700" : "text-slate-600"}`}>{job.error ?? job.note}</span>
    </button>
  );
}
