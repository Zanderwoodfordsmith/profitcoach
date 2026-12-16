"use client";

import Link from "next/link";
import { Circle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { OwnerBubble } from "@/components/admin/roadmap/JobPlanFields";
import { ROADMAP_JOB_ADDED_EVENT } from "@/components/admin/roadmap/useRoadmapData";
import { AvaHalo } from "@/components/ava/AvaHalo";
import { supabaseClient } from "@/lib/supabaseClient";
import { dayKey, dueLabel, type SupportTask } from "@/lib/support/followUps";
import {
  addJobFromSuggestion,
  dismissSuggestion,
  loadAvaSuggestions,
  loadChatJobs,
  moveChatJob,
  moveSuggestion,
  tickChatJob,
  type ChatJob,
} from "@/lib/support/chatJobs";

/**
 * A chat's jobs (were tasks until 16 Dec, job 437), pinned above the messages
 * until they're done, then what Ava thinks BCA promised. Jobs are added with
 * the Job button or J, the same New job form as anywhere else.
 */
export function SupportJobList({
  reportId,
  coachId,
  userId,
  refreshKey,
  onChanged,
}: {
  reportId: string;
  /** The chat's coach, for a job added from Ava's suggestion. */
  coachId: string | null;
  userId: string | null;
  refreshKey: number;
  onChanged: () => void;
}) {
  const [jobs, setJobs] = useState<ChatJob[]>([]);
  const [suggested, setSuggested] = useState<SupportTask[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      Promise.all([loadChatJobs(reportId), loadAvaSuggestions(reportId)])
        .then(([nextJobs, nextSuggested]) => {
          if (cancelled) return;
          setJobs(nextJobs);
          setSuggested(nextSuggested);
        })
        .catch(() => {
          if (!cancelled) setError("Could not load this chat's jobs.");
        });
    void load();
    // Ava suggests a minute or two after a message goes, often with the chat still open;
    // a job can be ticked or moved on the Planner meanwhile.
    const channel = supabaseClient
      .channel(`support-jobs-${reportId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "support_tasks", filter: `report_id=eq.${reportId}` },
        () => void load()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "roadmap_jobs", filter: `support_ticket_id=eq.${reportId}` },
        () => void load()
      )
      .subscribe();
    const onAdded = () => void load();
    window.addEventListener(ROADMAP_JOB_ADDED_EVENT, onAdded);
    return () => {
      cancelled = true;
      window.removeEventListener(ROADMAP_JOB_ADDED_EVENT, onAdded);
      void supabaseClient.removeChannel(channel);
    };
  }, [reportId, refreshKey]);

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

  const shownJobs = jobs.filter((j) => j.support_ticket_id === reportId);
  const shownSuggested = suggested.filter((t) => t.report_id === reportId);
  if (!shownJobs.length && !shownSuggested.length && !error) return null;
  return (
    <div className="shrink-0 border-b border-slate-200/80 bg-white/60 px-4 py-1.5">
      <ul>
        {shownJobs.map((job) => (
          <li key={job.id} className="flex items-center gap-2 py-1 text-sm text-slate-800">
            <button
              type="button"
              title="Mark as done"
              aria-label={`Mark "${job.title}" as done`}
              onClick={() =>
                void change({ jobs: jobs.filter((j) => j.id !== job.id) }, () => tickChatJob(job.id))
              }
              className="shrink-0 rounded-full text-slate-400 hover:text-emerald-600"
            >
              <Circle className="h-4 w-4" aria-hidden />
            </button>
            <Link
              href={`/admin/roadmap/jobs/${job.job_number}`}
              title="Open the job"
              className="min-w-0 flex-1 break-words hover:underline"
            >
              <span className="mr-1.5 text-xs tabular-nums text-slate-400">#{job.job_number}</span>
              {job.title}
            </Link>
            {job.assignee ? <OwnerBubble name={job.assignee} className="h-4 w-4 shrink-0 text-[9px]" /> : null}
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
          </li>
        ))}
        {shownSuggested.map((task) => {
          // A promise from last week is for today once it's noticed.
          const day = task.due_on < dayKey() ? dayKey() : task.due_on;
          return (
            <li key={task.id} className="flex items-center gap-2 py-1 text-sm text-slate-600">
              <AvaHalo size={16} className="shrink-0" />
              <span
                className="min-w-0 flex-1 break-words"
                title={task.quote ? `${task.saidBy ?? "BCA"} said: "${task.quote}"` : undefined}
              >
                {task.body}
              </span>
              <JobDay
                label={task.body}
                day={day}
                due={false}
                onPick={(dueOn) =>
                  void change(
                    { suggested: suggested.map((t) => (t.id === task.id ? { ...t, due_on: dueOn } : t)) },
                    () => moveSuggestion(task.id, dueOn)
                  )
                }
              />
              <button
                type="button"
                title="Add it to the job list, on this chat"
                aria-label={`Add "${task.body}" as a job`}
                onClick={() =>
                  void change({ suggested: suggested.filter((t) => t.id !== task.id) }, () =>
                    addJobFromSuggestion(task, { coachId, userId, dueOn: day })
                  )
                }
                className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
              >
                Add job
              </button>
              <button
                type="button"
                title="Dismiss"
                aria-label={`Dismiss "${task.body}"`}
                onClick={() =>
                  void change({ suggested: suggested.filter((t) => t.id !== task.id) }, () => dismissSuggestion(task.id))
                }
                className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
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
      className={`relative shrink-0 cursor-pointer text-xs font-medium hover:underline ${
        due ? "text-amber-700" : day ? "text-slate-500" : "text-slate-400"
      }`}
    >
      {day ? dueLabel(day) : "Add day"}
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
