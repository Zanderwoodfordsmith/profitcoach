"use client";

import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Clock, ExternalLink } from "lucide-react";

import { STAGE_LOOK, StageCircle } from "@/components/practice/StageCircle";
import { buttonClass } from "@/components/ui/Button";
import type { LaunchCallId } from "@/lib/activation/launchPlan";
import { CALL_AFTER, CALL_STATE_LABEL, callDue, LAUNCH_CALLS, shortDay, type LaunchCallMark, type LaunchCallMarks, type LaunchCallState } from "@/lib/launch/launchCallMarks";

/** Selected toggle option: solid bright blue with white text (house rule). */
const TOGGLE_ON = "bg-sky-600 text-white";
const TOGGLE_OFF = "text-slate-600 hover:bg-slate-100 hover:text-slate-900";

const callName = (id: LaunchCallId) => `${LAUNCH_CALLS.find((c) => c.id === id)?.label ?? id} call`;

function HeldMark({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0 text-emerald-500" role="img" aria-label={label}>
      <circle cx="7" cy="7" r="7" fill="currentColor" />
      <path d="M4.2 7.2 6.1 9 9.8 5.2" stroke="white" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * One of the three launch calls on the Launch view (9 Dec): held, partly held
 * or booked (the day on hover), or when it's due. Click to mark it, with a link
 * to the recording or Pam's notes.
 */
export function LaunchCallCell({
  coach,
  call,
  className,
  onSave,
}: {
  /** calls can be missing from a board saved in the browser before 9 Dec. */
  coach: { coach_id: string; name: string; slug: string | null; connect_live?: boolean; calls?: LaunchCallMarks };
  call: LaunchCallId;
  className: string;
  onSave: (coachId: string, call: LaunchCallId, mark: LaunchCallMark | null) => Promise<boolean>;
}) {
  const marks = coach.calls ?? {};
  const mark = marks[call] ?? null;
  // A coach already sending is live: no Launch call to chase.
  const due = mark || (call === "launch" && coach.connect_live) ? null : callDue(call, marks);
  const today = new Date().toISOString().slice(0, 10);
  const late = Boolean(due && due < today);
  const rule = CALL_AFTER[call];
  const dueWhy = rule ? `${rule.days} days after the ${callName(rule.after)}` : "";

  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const [state, setState] = useState<LaunchCallState | "none">("none");
  const [on, setOn] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const open = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const width = 340;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 8));
    setPos(r.bottom > window.innerHeight * 0.55 ? { bottom: window.innerHeight - r.top + 6, left } : { top: r.bottom + 6, left });
    setState(mark?.state ?? "none");
    setOn(mark?.on ?? (due && due > today ? due : ""));
    setLink(mark?.link ?? "");
    setNote(mark?.note ?? "");
  };
  const close = () => setPos(null);
  const save = async () => {
    setSaving(true);
    const ok = await onSave(coach.coach_id, call, state === "none" ? null : { state, on: on || null, link: link.trim() || null, note: note.trim() || null });
    setSaving(false);
    if (ok) close();
  };

  const label = mark
    ? `${callName(call)}: ${CALL_STATE_LABEL[mark.state].toLowerCase()}${mark.on ? ` ${mark.state === "booked" ? "for" : "on"} ${shortDay(mark.on)}` : ""}${mark.note ? `. ${mark.note.replace(/[.\s]+$/, "")}` : ""}. Click to change`
    : due
      ? `${callName(call)}: due ${shortDay(due)}, ${dueWhy}. Click to mark it`
      : `${callName(call)}: not held yet. Click to mark it`;

  return (
    <>
      <button type="button" onClick={(e) => open(e.currentTarget)} title={label} aria-label={label} className={`${className} hover:bg-slate-200/70`}>
        {/* The mark only, so a row of ticks lines up; the day is in the hover (9 Dec). */}
        {mark ? (
          mark.state === "held" ? (
            <HeldMark label={CALL_STATE_LABEL.held} />
          ) : mark.state === "partly" ? (
            <StageCircle look={{ ...STAGE_LOOK.in_progress, color: "text-amber-500" }} label={CALL_STATE_LABEL.partly} />
          ) : (
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden />
          )
        ) : due ? (
          <span className={`flex items-center gap-1 whitespace-nowrap text-xs tabular-nums ${late ? "font-semibold text-amber-700" : "text-slate-400"}`}>
            <Clock className="h-3 w-3 shrink-0" aria-hidden />
            {shortDay(due)}
          </span>
        ) : (
          <span className="text-sm text-slate-300">·</span>
        )}
      </button>
      {pos && typeof document !== "undefined"
        ? createPortal(
            <>
              <div className="fixed inset-0 z-[79]" onClick={close} aria-hidden />
              <div
                role="dialog"
                aria-label={`${callName(call)} for ${coach.name}`}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                }}
                className="fixed z-[80] w-[340px] rounded-lg border border-slate-200 bg-white p-4 text-left text-sm text-slate-700 shadow-[0_12px_32px_-12px_rgba(5,30,54,0.35)]"
                style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
              >
                <p className="font-semibold text-slate-900">
                  {callName(call)} · {coach.name}
                </p>
                {!mark && due ? (
                  <p className={`mt-0.5 text-xs ${late ? "text-amber-700" : "text-slate-500"}`}>
                    Due {shortDay(due)}: {dueWhy}.
                  </p>
                ) : null}
                <div className="mt-3 flex items-center gap-1 rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Has it happened?">
                  {(["held", "partly", "booked", "none"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setState(s)}
                      aria-pressed={state === s}
                      className={`flex-1 rounded-md px-2 py-1 text-xs font-medium ${state === s ? TOGGLE_ON : TOGGLE_OFF}`}
                    >
                      {s === "none" ? "Not yet" : s === "partly" ? "Partly" : CALL_STATE_LABEL[s]}
                    </button>
                  ))}
                </div>
                {state !== "none" ? (
                  <div className="mt-3 space-y-2">
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="w-[4.5rem] shrink-0 whitespace-nowrap">{state === "booked" ? "Booked for" : "Held on"}</span>
                      <input
                        type="date"
                        value={on}
                        onChange={(e) => setOn(e.target.value)}
                        className="h-8 min-w-0 flex-1 rounded-md border border-slate-300 px-2 text-sm tabular-nums focus:border-[#0C5290] focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="w-[4.5rem] shrink-0 whitespace-nowrap">Link</span>
                      <input
                        value={link}
                        onChange={(e) => setLink(e.target.value)}
                        placeholder="Recording or notes"
                        className="h-8 min-w-0 flex-1 rounded-md border border-slate-300 px-2 text-sm focus:border-[#0C5290] focus:outline-none"
                      />
                    </label>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={3}
                      placeholder="Note, such as who ran it"
                      className="block w-full resize-none rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-[#0C5290] focus:outline-none"
                    />
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {mark?.link ? (
                    <a href={mark.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline">
                      Open the link
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  ) : null}
                  {coach.slug ? (
                    <Link href={`/admin/coaches/${coach.slug}?tab=sources`} className="font-medium text-sky-700 hover:underline">
                      Their sources
                    </Link>
                  ) : null}
                  <Link href={`/admin/coaches/journey?view=sops&step=${call}`} className="font-medium text-sky-700 hover:underline">
                    How to run it
                  </Link>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={close} className={buttonClass("second", "small")}>
                    Cancel
                  </button>
                  <button type="button" onClick={() => void save()} disabled={saving || (state === "booked" && !on)} className={buttonClass("main", "small")}>
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            </>,
            document.body
          )
        : null}
    </>
  );
}
