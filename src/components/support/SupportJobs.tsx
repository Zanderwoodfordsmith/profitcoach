"use client";

import Link from "next/link";
import { Check, Circle, Loader2, MessageSquare, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supportTicketPath } from "@/components/admin/roadmap/jobCoachOnScreen";
import { AddJobLine } from "@/components/admin/roadmap/QuickAddJobs";
import { ROADMAP_JOB_ADDED_EVENT } from "@/components/admin/roadmap/useRoadmapData";
import { AvaHalo } from "@/components/ava/AvaHalo";
import { supabaseClient } from "@/lib/supabaseClient";
import { dayKey, dueLabel, type SupportTask } from "@/lib/support/followUps";
import {
  addChatJob,
  addJobFromSuggestion,
  dismissSuggestion,
  loadAvaSuggestions,
  loadChatJobs,
  moveChatJob,
  tickChatJob,
  type ChatJob,
} from "@/lib/support/chatJobs";

type Pending = { key: string; title: string; failed: boolean };

/**
 * A chat's jobs (were tasks until 16 Dec, job 437) until they're done, then
 * what Ava thinks BCA promised. Pinned above the messages, or, beside the chat
 * (`side`), every job for the coach, whichever chat it's on, with "+ Add job"
 * under them. Jobs are also added with the Job button or J (the full form).
 */
export function SupportJobList({
  reportId,
  coachId,
  userId,
  refreshKey,
  onChanged,
  side = false,
}: {
  reportId: string;
  /** The chat's coach: their other jobs (beside the chat), and the coach on a job added here. */
  coachId: string | null;
  userId: string | null;
  refreshKey: number;
  onChanged: () => void;
  side?: boolean;
}) {
  const [jobs, setJobs] = useState<ChatJob[]>([]);
  const [suggested, setSuggested] = useState<SupportTask[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const reload = useRef<() => Promise<void>>(async () => {});
  const forCoach = side ? coachId : null;

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      Promise.all([loadChatJobs({ reportId, coachId: forCoach }), loadAvaSuggestions(reportId)])
        .then(([nextJobs, nextSuggested]) => {
          if (cancelled) return;
          setJobs(nextJobs);
          setSuggested(nextSuggested);
        })
        .catch(() => {
          if (!cancelled) setError("Could not load the jobs.");
        });
    reload.current = load;
    void load();
    // Ava suggests a minute or two after a message goes, often with the chat still open;
    // a job can be ticked or moved on the Planner meanwhile.
    const channel = supabaseClient
      .channel(`support-jobs-${side ? "side" : "pinned"}-${reportId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "support_tasks", filter: `report_id=eq.${reportId}` },
        () => void load()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "roadmap_jobs", filter: `support_ticket_id=eq.${reportId}` },
        () => void load()
      );
    if (forCoach) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "roadmap_jobs", filter: `coach_id=eq.${forCoach}` },
        () => void load()
      );
    }
    channel.subscribe();
    const onAdded = () => void load();
    window.addEventListener(ROADMAP_JOB_ADDED_EVENT, onAdded);
    return () => {
      cancelled = true;
      window.removeEventListener(ROADMAP_JOB_ADDED_EVENT, onAdded);
      void supabaseClient.removeChannel(channel);
    };
  }, [reportId, forCoach, side, refreshKey]);

  async function change(next: { jobs?: ChatJob[]; suggested?: SupportTask[] }, save: () => Promise<void>) {
    const before = { jobs, suggested };
    if (next.jobs) setJobs(next.jobs);
    if (next.suggested) setSuggested(next.suggested);
    setError(null);
    try {
      await save();
      onChanged();
    } catch {
      setJobs(before.jobs);
      setSuggested(before.suggested);
      setError("Could not save that. Try again.");
    }
  }

  /** "+ Add job": shows at once, saving, until the list loads it in its place by day. */
  function add(title: string) {
    const key = `new-${++seq.current}`;
    setPending((prev) => [...prev, { key, title, failed: false }]);
    void addChatJob(title, { reportId, coachId })
      .then(async (job) => {
        if (!job) throw new Error("not saved");
        await reload.current();
        setPending((prev) => prev.filter((p) => p.key !== key));
        onChanged();
      })
      .catch(() => setPending((prev) => prev.map((p) => (p.key === key ? { ...p, failed: true } : p))));
  }

  // Beside the chat: the coach's jobs from every chat. Pinned: this chat's only.
  const shownJobs = side ? jobs : jobs.filter((j) => j.support_ticket_id === reportId);
  const shownSuggested = suggested.filter((t) => t.report_id === reportId);
  if (!side && !shownJobs.length && !shownSuggested.length && !error) return null;
  const dot = (
    <span aria-hidden className="text-slate-300">
      ·
    </span>
  );
  return (
    <div className={side ? "" : "shrink-0 border-b border-slate-200/80 bg-white/60 px-4 py-1.5"}>
      {shownJobs.length || pending.length ? (
        <ul>
          {shownJobs.map((job) => {
            const otherChat = side && job.support_ticket_id && job.support_ticket_id !== reportId ? job.support_ticket_id : null;
            return (
              <li key={job.id} className="flex items-start gap-2 py-1.5">
                <button
                  type="button"
                  title="Mark as done"
                  aria-label={`Mark "${job.title}" as done`}
                  onClick={() =>
                    void change({ jobs: jobs.filter((j) => j.id !== job.id) }, () => tickChatJob(job.id))
                  }
                  className="mt-0.5 shrink-0 rounded-full text-slate-300 hover:text-emerald-600"
                >
                  <Circle className="h-4 w-4" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/admin/roadmap/jobs/${job.job_number}`}
                    title={`Open job #${job.job_number}`}
                    className="block break-words text-sm leading-5 text-slate-800 hover:text-[#0c5290]"
                  >
                    {job.title}
                  </Link>
                  {/* Day, owner and (from another chat) which chat: one quiet line under the title. */}
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                    <JobDay
                      label={job.title}
                      day={job.planned_on}
                      due={Boolean(job.planned_on && job.planned_on <= dayKey())}
                      onPick={(dueOn) =>
                        void change(
                          { jobs: jobs.map((j) => (j.id === job.id ? { ...j, planned_on: dueOn } : j)) },
                          () => moveChatJob(job.id, dueOn)
                        )
                      }
                    />
                    {job.assignee ? (
                      <>
                        {dot}
                        <span>{job.assignee}</span>
                      </>
                    ) : null}
                    {otherChat ? (
                      <>
                        {dot}
                        <Link
                          href={supportTicketPath(otherChat)}
                          title="Open that chat"
                          className="inline-flex min-w-0 max-w-full items-center gap-1 hover:text-slate-700 hover:underline"
                        >
                          <MessageSquare className="h-3 w-3 shrink-0" aria-hidden />
                          <span className="truncate">{job.chat?.title?.trim() || "Another chat"}</span>
                        </Link>
                      </>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
          {pending.map((p) => (
            <li key={p.key} className="flex items-start gap-2 py-1.5 text-sm leading-5">
              {p.failed ? (
                <span className="break-words text-rose-600">{p.title} (didn&apos;t save, try again)</span>
              ) : (
                <>
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-slate-300" aria-hidden />
                  <span className="min-w-0 flex-1 break-words text-slate-500">{p.title}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {side ? <AddJobLine onAdd={add} /> : null}
      {shownSuggested.length ? (
        // Not jobs yet: BCA says yes (a job, on the day Ava picked) or no.
        <div className={side ? "mt-3 border-t border-slate-100 pt-3" : "pb-1 pt-1.5"}>
          <p className="flex items-center gap-1.5 text-caption font-medium text-slate-500">
            <AvaHalo size={14} className="shrink-0" />
            Ava thinks we promised
          </p>
          <ul className="mt-1">
            {shownSuggested.map((task) => {
              // A promise from last week is for today once it's noticed.
              const day = task.due_on < dayKey() ? dayKey() : task.due_on;
              return (
                <li key={task.id} className="flex items-start gap-2 py-1.5">
                  <span
                    className="min-w-0 flex-1 break-words text-sm leading-5 text-slate-600"
                    title={task.quote ? `${task.saidBy ?? "BCA"} said: "${task.quote}"` : undefined}
                  >
                    {task.body}
                  </span>
                  <span className="-my-0.5 flex shrink-0 items-center">
                    <button
                      type="button"
                      title={`Add as a job (${dueLabel(day)})`}
                      aria-label={`Add "${task.body}" as a job`}
                      onClick={() =>
                        void change({ suggested: suggested.filter((t) => t.id !== task.id) }, () =>
                          addJobFromSuggestion(task, { coachId, userId, dueOn: day })
                        )
                      }
                      className="rounded-md p-1 text-sky-700 hover:bg-sky-50"
                    >
                      <Check className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      title="Not a job"
                      aria-label={`Dismiss "${task.body}"`}
                      onClick={() =>
                        void change({ suggested: suggested.filter((t) => t.id !== task.id) }, () => dismissSuggestion(task.id))
                      }
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {error ? <p className="py-1 text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}

/** The day itself is the date picker. */
function JobDay({
  label,
  day,
  due,
  onPick,
}: {
  label: string;
  day: string | null;
  /** Today or late: shown in amber. */
  due: boolean;
  onPick: (dueOn: string) => void;
}) {
  return (
    <label
      title="Change the day"
      className={`relative shrink-0 cursor-pointer text-xs hover:underline ${
        due ? "font-medium text-amber-700" : day ? "text-slate-500" : "text-slate-400"
      }`}
    >
      {day ? dueLabel(day) : "No day"}
      <input
        type="date"
        value={day ?? ""}
        min={dayKey()}
        aria-label={`Day for "${label}"`}
        onClick={(e) => e.currentTarget.showPicker?.()}
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
