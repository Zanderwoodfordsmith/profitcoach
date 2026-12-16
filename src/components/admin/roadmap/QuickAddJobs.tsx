"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import type { RoadmapJob } from "@/lib/roadmap/types";
import { StatusIcon } from "./roadmapUi";

type Added = { key: string; title: string; job: RoadmapJob | null; failed: boolean };

/**
 * A side panel's job list with "+ Add job" under it (11 Dec): a project's Jobs
 * and a job's Sub jobs. Type a title and press Enter: it shows at once under
 * the last one and the box moves below it for the next, while it saves in the
 * background. Escape, or Enter on an empty box, closes it.
 */
export function QuickAddJobs({
  jobs,
  onAdd,
  empty,
  addLabel = "Add job",
}: {
  /** The jobs already there, in the order to show them. */
  jobs: RoadmapJob[];
  onAdd: (title: string) => Promise<RoadmapJob | null>;
  /** Shown when there are no jobs yet. */
  empty: string;
  addLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<Added[]>([]);
  const seq = useRef(0);

  // Ones added here stay at the bottom, in the order typed, even after they save.
  const addedIds = new Set(added.map((a) => a.job?.id).filter(Boolean));
  const existing = jobs.filter((j) => !addedIds.has(j.id));

  const submit = (t: string) => {
    const key = `new-${++seq.current}`;
    setAdded((prev) => [...prev, { key, title: t, job: null, failed: false }]);
    void onAdd(t).then((job) =>
      setAdded((prev) => prev.map((a) => (a.key === key ? { ...a, job, failed: !job } : a))),
    );
  };

  return (
    <div>
      {existing.length || added.length ? (
        <ul className="-mx-1.5">
          {existing.map((j) => (
            <JobLine key={j.id} job={j} />
          ))}
          {added.map((a) =>
            a.job ? (
              <JobLine key={a.key} job={a.job} />
            ) : (
              <li key={a.key} className="flex min-w-0 items-center gap-2 px-1.5 py-1.5 text-sm">
                {a.failed ? (
                  <span className="truncate text-rose-600" title="Didn't save. Refresh and try again.">
                    {a.title} (didn&apos;t save)
                  </span>
                ) : (
                  <>
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-300" aria-hidden />
                    <span className="truncate text-slate-500">{a.title}</span>
                  </>
                )}
              </li>
            ),
          )}
        </ul>
      ) : open ? null : (
        <p className="text-sm text-slate-400">{empty}</p>
      )}
      <AddJobLine label={addLabel} onAdd={submit} onOpenChange={setOpen} />
    </div>
  );
}

/**
 * "+ Add job" that turns into a title box in place: Enter adds it and keeps
 * the box open for the next. Escape, or Enter on an empty box, closes it.
 */
export function AddJobLine({
  label = "Add job",
  onAdd,
  onOpenChange,
}: {
  label?: string;
  onAdd: (title: string) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const [title, setTitle] = useState("");
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const submit = () => {
    const t = title.trim();
    if (!t) {
      setOpen(false);
      return;
    }
    setTitle("");
    onAdd(t);
  };

  return open ? (
    <div className="-mx-1.5 flex items-center gap-2 rounded-lg px-1.5 py-1.5">
      <Plus className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") {
            setTitle("");
            setOpen(false);
          }
        }}
        onBlur={() => {
          if (!title.trim()) setOpen(false);
        }}
        placeholder="Job title, then Enter"
        aria-label="New job title"
        className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
      />
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="-mx-1.5 mt-0.5 flex w-[calc(100%+0.75rem)] items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
    >
      <Plus className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

function JobLine({ job }: { job: RoadmapJob }) {
  return (
    <li>
      <Link
        href={`/admin/roadmap/jobs/${job.job_number}`}
        className="group/job flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm transition hover:bg-slate-50"
      >
        <StatusIcon status={job.status} />
        <span className="truncate text-slate-700 group-hover/job:text-[#0c5290]">{job.title}</span>
      </Link>
    </li>
  );
}
