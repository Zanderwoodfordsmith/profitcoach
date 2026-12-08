"use client";

import { Circle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { AvaHalo } from "@/components/ava/AvaHalo";
import { supabaseClient } from "@/lib/supabaseClient";
import { dayKey, dueLabel, type SupportTask } from "@/lib/support/followUps";
import {
  acceptSuggestedTask,
  dismissSuggestedTask,
  loadOpenSupportTasks,
  moveSupportTask,
  tickSupportTask,
} from "@/lib/support/tasks";

const DAYS = [
  { label: "Today", add: 0 },
  { label: "Tomorrow", add: 1 },
  { label: "In 3 days", add: 3 },
  { label: "Next week", add: 7 },
];

/** The reply box's third option (7 Dec): what BCA needs to do, and the day to come back to it. */
export function SupportTaskComposer({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (body: string, dueOn: string) => void;
}) {
  const [body, setBody] = useState("");
  const [dueOn, setDueOn] = useState(() => dayKey(1));
  const ready = Boolean(body.trim() && dueOn) && !busy;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave(body.trim(), dueOn);
      }}
    >
      <input
        autoFocus
        value={body}
        maxLength={500}
        onChange={(e) => setBody(e.target.value)}
        placeholder="What do we need to do?"
        aria-label="Task"
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-sky-400"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {DAYS.map((day) => {
          const key = dayKey(day.add);
          return (
            <button
              key={day.label}
              type="button"
              aria-pressed={dueOn === key}
              onClick={() => setDueOn(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                dueOn === key
                  ? "bg-sky-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {day.label}
            </button>
          );
        })}
        <input
          type="date"
          value={dueOn}
          min={dayKey()}
          onChange={(e) => setDueOn(e.target.value)}
          aria-label="Day"
          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-600"
        />
        <button
          type="submit"
          disabled={!ready}
          className="ml-auto rounded-md bg-sky-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Add task"}
        </button>
      </div>
    </form>
  );
}

/** A chat's tasks, pinned above the messages until they're ticked, then what Ava thinks BCA promised. */
export function SupportTaskList({
  reportId,
  userId,
  refreshKey,
  onChanged,
}: {
  reportId: string;
  userId: string | null;
  refreshKey: number;
  onChanged: () => void;
}) {
  const [tasks, setTasks] = useState<SupportTask[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      loadOpenSupportTasks(reportId)
        .then((next) => {
          if (!cancelled) setTasks(next);
        })
        .catch(() => {
          if (!cancelled) setError("Could not load this chat's tasks.");
        });
    void load();
    // Ava suggests a minute or two after a message goes, often with the chat still open.
    const channel = supabaseClient
      .channel(`support-tasks-${reportId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "support_tasks", filter: `report_id=eq.${reportId}` },
        () => void load()
      )
      .subscribe();
    return () => {
      cancelled = true;
      void supabaseClient.removeChannel(channel);
    };
  }, [reportId, refreshKey]);

  async function change(next: SupportTask[], save: () => Promise<void>) {
    const before = tasks;
    setTasks(next);
    setError(null);
    try {
      await save();
      onChanged();
    } catch {
      setTasks(before);
      setError("Could not save that. Try again.");
    }
  }

  const mine = tasks.filter((t) => t.report_id === reportId);
  const shown = mine.filter((t) => !t.suggested);
  const suggested = mine.filter((t) => t.suggested);
  if (!mine.length && !error) return null;
  return (
    <div className="shrink-0 border-b border-slate-200/80 bg-white/60 px-4 py-1.5">
      <ul>
        {shown.map((task) => {
          return (
            <li key={task.id} className="flex items-center gap-2 py-1 text-sm text-slate-800">
              <button
                type="button"
                title="Mark as done"
                aria-label={`Mark "${task.body}" as done`}
                onClick={() =>
                  void change(
                    tasks.filter((t) => t.id !== task.id),
                    () => tickSupportTask(task.id, userId)
                  )
                }
                className="shrink-0 rounded-full text-slate-400 hover:text-emerald-600"
              >
                <Circle className="h-4 w-4" aria-hidden />
              </button>
              <span className="min-w-0 flex-1 break-words">{task.body}</span>
              <TaskDay
                task={task}
                day={task.due_on}
                onPick={(dueOn) =>
                  void change(
                    tasks.map((t) => (t.id === task.id ? { ...t, due_on: dueOn } : t)),
                    () => moveSupportTask(task.id, dueOn)
                  )
                }
              />
            </li>
          );
        })}
        {suggested.map((task) => {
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
              <TaskDay
                task={task}
                day={day}
                onPick={(dueOn) =>
                  void change(
                    tasks.map((t) => (t.id === task.id ? { ...t, due_on: dueOn } : t)),
                    () => moveSupportTask(task.id, dueOn)
                  )
                }
              />
              <button
                type="button"
                title="Add as a task"
                aria-label={`Add "${task.body}" as a task`}
                onClick={() =>
                  void change(
                    tasks.map((t) => (t.id === task.id ? { ...t, suggested: false, due_on: day } : t)),
                    () => acceptSuggestedTask(task.id, userId, day)
                  )
                }
                className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
              >
                Add task
              </button>
              <button
                type="button"
                title="Dismiss"
                aria-label={`Dismiss "${task.body}"`}
                onClick={() =>
                  void change(
                    tasks.filter((t) => t.id !== task.id),
                    () => dismissSuggestedTask(task.id)
                  )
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
function TaskDay({ task, day, onPick }: { task: SupportTask; day: string; onPick: (dueOn: string) => void }) {
  return (
    <label
      title="Change the day"
      className={`relative shrink-0 cursor-pointer text-xs font-medium hover:underline ${
        day <= dayKey() && !task.suggested ? "text-amber-700" : "text-slate-500"
      }`}
    >
      {dueLabel(day)}
      <input
        type="date"
        value={day}
        min={dayKey()}
        aria-label={`Day for "${task.body}"`}
        onClick={(e) => e.currentTarget.showPicker?.()}
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
