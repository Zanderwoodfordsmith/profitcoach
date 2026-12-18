"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, CalendarDays, Check, ChevronRight, CircleUserRound, Gauge, Link2, Loader2, MessageSquare, Square, Tag, UserRound, X, Zap } from "lucide-react";
import { useVoiceInput } from "@/components/practice/composer";
import { buttonClass } from "@/components/ui/Button";
import {
  ROADMAP_AREA_META,
  ROADMAP_EASE_LEVELS,
  ROADMAP_IMPACT_LEVELS,
  TEAM_MEMBERS,
  type RoadmapStatus,
} from "@/lib/roadmap/types";
import type { CreateRoadmapJobInput } from "@/lib/roadmap/core";
import { MEMBER_WORK_PROJECT } from "@/lib/roadmap/projectTypes";
import { transcribeBlob } from "@/lib/speech/microphone";
import { dayKey, dueLabel } from "@/lib/support/followUps";
import { JobCoachPicker, useCoachDirectory } from "./JobCoachPicker";
import type { JobTicket } from "./jobCoachOnScreen";
import { OwnerBubble } from "./JobPlanFields";
import { JobIcon, ProjectIcon } from "./roadmapIcons";
import { PropertyPill, ScorePillDropdown } from "./roadmapPills";
import { MetaDropdown, ROADMAP_STATUS_META, useDismiss } from "./roadmapUi";
import { roadmapAuthHeaders } from "./useRoadmapData";

/** Where a new job can start. */
const START_STATUSES: RoadmapStatus[] = ["evaluate", "up_next", "todo", "in_progress"];

/** Longer than this is a thought, not a title (a dictation tool types it all into the title). */
const TITLE_MAX = 120;
/** Spoken words up to this many are the title as they are; more are kept in the description too. */
const SHORT_WORDS = 10;

async function transcribe(blob: Blob): Promise<string | null> {
  const headers = await roadmapAuthHeaders();
  if (!headers) throw new Error("Please sign in again to use the microphone.");
  return transcribeBlob(blob, headers);
}

/** A short title and an area for a rough thought. Without the AI, the title is its first few words. */
async function nameWords(words: string): Promise<{ title: string; area: string | null }> {
  const headers = await roadmapAuthHeaders();
  const res = headers
    ? await fetch("/api/admin/roadmap/from-words", { method: "POST", headers, body: JSON.stringify({ words }) }).catch(() => null)
    : null;
  const body = res?.ok ? ((await res.json().catch(() => null)) as { title?: string | null; area?: string | null } | null) : null;
  if (body?.title) return { title: body.title, area: body.area ?? null };
  return { title: words.length > 80 ? `${words.slice(0, 80).replace(/\s+\S*$/, "")}…` : words, area: null };
}

/**
 * New job, like Linear's New issue: a title, a description and Done when,
 * then the properties as pills. "Create more" keeps it open for the next one.
 * Speak it instead and the words go in the description, with a title written for you.
 */
export function NewJobComposer({
  areas,
  projects,
  defaultArea,
  defaultProject,
  lockedProject,
  page = null,
  ticket = null,
  defaultCoachId = null,
  onCreate,
  onClose,
}: {
  areas: string[];
  projects: string[];
  defaultArea: string;
  defaultProject: string | null;
  /** On a project's Jobs tab: the project is fixed. */
  lockedProject?: string;
  /** The app page the job is about, when it's added from that page. */
  page?: string | null;
  /** The Support chat it's made on (job 437): pinned there until it's done. */
  ticket?: JobTicket | null;
  /** The coach on screen when it opened (a Support ticket, or viewing as them). */
  defaultCoachId?: string | null;
  onCreate: (input: CreateRoadmapJobInput) => Promise<boolean>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [doneWhen, setDoneWhen] = useState("");
  const [status, setStatus] = useState<RoadmapStatus>("todo");
  const [pickedProject, setProject] = useState<string | null>(lockedProject ?? defaultProject);
  /** Picked by hand, so a coach on the job doesn't move it to Member work. */
  const [projectPicked, setProjectPicked] = useState(false);
  const [area, setArea] = useState(defaultArea);
  /** Picked by hand, so the AI leaves it alone. */
  const [areaPicked, setAreaPicked] = useState(false);
  const [appPath, setAppPath] = useState(page);
  const [linkedTicket, setLinkedTicket] = useState(ticket);
  // Made on a Support chat, it starts on tomorrow, as a Support task did.
  const [plannedOn, setPlannedOn] = useState<string | null>(ticket ? dayKey(1) : null);
  const [pickedCoach, setCoachId] = useState<string | null>(defaultCoachId);
  const coaches = useCoachDirectory();
  // A ticket from someone who isn't a coach: no coach.
  const coachId = pickedCoach && (!coaches.length || coaches.some((c) => c.id === pickedCoach)) ? pickedCoach : null;
  // A job about one coach goes in Member work, unless a project was picked or is fixed.
  const project = lockedProject ?? (coachId && !projectPicked ? MEMBER_WORK_PROJECT : pickedProject);
  const [owner, setOwner] = useState<string | null>(null);
  const [impact, setImpact] = useState<number | null>(null);
  const [ease, setEase] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState(0);
  const titleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // Ahead of the page underneath, so Escape closes this and not its own panels.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const [naming, setNaming] = useState(false);
  const voice = useVoiceInput(transcribe, (said) => {
    if (title.trim() || said.split(/\s+/).length > SHORT_WORDS) setNotes((n) => [n.trim(), said].filter(Boolean).join("\n\n"));
    titleRef.current?.focus();
    if (title.trim()) return;
    setNaming(true);
    void nameWords(said).then((named) => {
      setNaming(false);
      setTitle((t) => (t.trim() ? t : named.title));
      if (named.area && !areaPicked) setArea(named.area);
    });
  });
  const listening = voice.recording || voice.transcribing || naming;

  const create = async () => {
    if (!title.trim() || saving || listening) return;
    setSaving(true);
    setError(null);
    const typed = title.trim();
    const named = typed.length > TITLE_MAX ? await nameWords(typed) : null;
    const ok = await onCreate({
      title: named?.title ?? typed,
      notes: [named ? typed : "", notes.trim()].filter(Boolean).join("\n\n") || null,
      doneWhen: doneWhen.trim() || null,
      appPath,
      status,
      project,
      area: named?.area && !areaPicked ? named.area : area,
      impact,
      ease,
      coachId,
      assignee: owner,
      plannedOn,
      supportTicketId: linkedTicket?.id ?? null,
    });
    setSaving(false);
    if (!ok) {
      setError("That didn't save. Try again.");
      return;
    }
    if (!more) {
      onClose();
      return;
    }
    // Create more: keep the properties, clear the words, ready for the next one.
    setTitle("");
    setNotes("");
    setDoneWhen("");
    setMade((n) => n + 1);
    titleRef.current?.focus();
  };

  const statusMeta = ROADMAP_STATUS_META[status];
  const areaMeta = ROADMAP_AREA_META[area];

  return (
    <div
      className="fixed inset-0 z-[600]"
      role="dialog"
      aria-modal="true"
      aria-label="New job"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void create();
      }}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" />
      <div className="absolute left-1/2 top-[12vh] w-[min(calc(100vw-1.5rem),44rem)] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <p className="flex items-center gap-1.5 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-0.5">
              <JobIcon className="h-3.5 w-3.5" aria-hidden />
              Jobs
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden />
            <span className="font-medium text-slate-900">New job</span>
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-2 pt-4">
          <div className="flex items-center gap-3">
            <input
              ref={titleRef}
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={voice.recording ? "Listening…" : voice.transcribing ? "Turning your voice into text…" : naming ? "Writing a title…" : "Job title"}
              aria-label="Job title"
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-xl font-semibold tracking-tight text-slate-950 placeholder:text-slate-300 focus:outline-none focus:ring-0"
            />
            <button
              type="button"
              onClick={() => void voice.toggle()}
              aria-pressed={voice.recording}
              disabled={voice.transcribing || naming}
              title={voice.recording ? "Stop and turn into a job" : "Speak, and it fills in the job"}
              aria-label={voice.recording ? "Stop and turn into a job" : "Speak, and it fills in the job"}
              className={`shrink-0 rounded-lg p-2 transition ${
                voice.recording ? "bg-rose-50 text-rose-700" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              }`}
            >
              {voice.transcribing || naming ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
              ) : voice.recording ? (
                <Square className="h-5 w-5" aria-hidden />
              ) : (
                <AudioLines className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              )}
            </button>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Add a description…"
            aria-label="Description"
            className="mt-3 w-full resize-none border-0 bg-transparent p-0 text-ui leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
          />
          <input
            value={doneWhen}
            onChange={(e) => setDoneWhen(e.target.value)}
            placeholder="Done when: what finished looks like, in a sentence"
            aria-label="Done when"
            className="mt-1 w-full rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2 text-sm text-emerald-950 placeholder:text-emerald-700/60 focus:border-emerald-300 focus:outline-none"
          />

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <MetaDropdown
              bare
              display={
                <PropertyPill>
                  <span className={`h-2 w-2 rounded-full ${statusMeta.chip.split(" ")[0]}`} aria-hidden />
                  {status === "todo" ? "To do" : statusMeta.label}
                </PropertyPill>
              }
              options={START_STATUSES.map((s) => ({
                key: s,
                selected: status === s,
                onSelect: () => setStatus(s),
                node: (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ROADMAP_STATUS_META[s].chip}`}>
                    {s === "todo" ? "To do" : ROADMAP_STATUS_META[s].label}
                  </span>
                ),
              }))}
            />
            {lockedProject ? (
              <PropertyPill>
                <ProjectIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {lockedProject}
              </PropertyPill>
            ) : (
              <MetaDropdown
                bare
                display={
                  <PropertyPill muted={!project}>
                    <ProjectIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                    {project ?? "Project"}
                  </PropertyPill>
                }
                options={projects.map((p) => ({
                  key: p,
                  selected: project === p,
                  onSelect: () => {
                    setProject(p);
                    setProjectPicked(true);
                  },
                  node: <span className="truncate">{p}</span>,
                }))}
                onClear={
                  project
                    ? () => {
                        setProject(null);
                        setProjectPicked(true);
                      }
                    : undefined
                }
              />
            )}
            <MetaDropdown
              bare
              display={
                <PropertyPill muted={!owner}>
                  {owner ? <OwnerBubble name={owner} className="h-4 w-4 text-[9px]" /> : <UserRound className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
                  {owner ?? "Owner"}
                </PropertyPill>
              }
              options={TEAM_MEMBERS.map((m) => ({
                key: m,
                selected: owner === m,
                onSelect: () => setOwner(m),
                node: (
                  <span className="flex items-center gap-2">
                    <OwnerBubble name={m} />
                    {m}
                  </span>
                ),
              }))}
              onClear={owner ? () => setOwner(null) : undefined}
            />
            <JobCoachPicker
              bare
              value={coachId}
              onChange={setCoachId}
              display={(name) => (
                <PropertyPill muted={!name}>
                  <CircleUserRound className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                  {name ?? "Coach"}
                </PropertyPill>
              )}
            />
            <DayPill value={plannedOn} onChange={setPlannedOn} />
            <MetaDropdown
              bare
              display={
                <PropertyPill>
                  {areaMeta ? <span className={`h-2 w-2 rounded-full ${areaMeta.dot}`} aria-hidden /> : <Tag className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
                  {areaMeta?.label ?? area}
                </PropertyPill>
              }
              options={areas.map((a) => ({
                key: a,
                selected: area === a,
                onSelect: () => {
                  setArea(a);
                  setAreaPicked(true);
                },
                node: (
                  <span className="inline-flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${ROADMAP_AREA_META[a]?.dot ?? "bg-slate-300"}`} aria-hidden />
                    {ROADMAP_AREA_META[a]?.label ?? a}
                  </span>
                ),
              }))}
            />
            <ScorePillDropdown label="Impact" icon={Zap} value={impact} names={ROADMAP_IMPACT_LEVELS} onChange={setImpact} />
            <ScorePillDropdown label="Ease" icon={Gauge} value={ease} names={ROADMAP_EASE_LEVELS} onChange={setEase} />
            {linkedTicket ? (
              <button
                type="button"
                onClick={() => {
                  setLinkedTicket(null);
                  setAppPath(null);
                }}
                title="Made on this Support chat: it shows there until it's done. Click to take it off."
                className="inline-flex min-w-0 max-w-full rounded-full px-1 py-0.5"
              >
                <PropertyPill muted>
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                  <span className="max-w-60 truncate">{linkedTicket.title}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                </PropertyPill>
              </button>
            ) : appPath ? (
              <button type="button" onClick={() => setAppPath(null)} title="The job links to this page. Click to take it off." className="inline-flex min-w-0 max-w-full rounded-full px-1 py-0.5">
                <PropertyPill muted>
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                  <span className="max-w-60 truncate">{appPath}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                </PropertyPill>
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
          <p className="text-sm" aria-live="polite">
            {error || voice.failed ? <span className="font-medium text-rose-600">{error || voice.failed}</span> : made ? <span className="text-slate-500">Added {made}. Next one…</span> : null}
          </p>
          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
              <span className="relative inline-flex">
                <input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} className="peer sr-only" />
                <span className="h-5 w-9 rounded-full bg-slate-200 transition peer-checked:bg-[#0c5290]" />
                <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
              </span>
              Create more
            </label>
            <button type="button" disabled={!title.trim() || saving || listening} title="⌘ Enter" onClick={() => void create()} className={buttonClass("main", "small")}>
              {saving ? "Adding…" : "Create job"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const QUICK_DAYS = [
  { label: "Today", add: 0 },
  { label: "Tomorrow", add: 1 },
  { label: "In 3 days", add: 3 },
  { label: "Next week", add: 7 },
];

/** The day to come back to it: on the Planner, and on a Support chat it brings the chat up under Follow up. */
function DayPill({ value, onChange }: { value: string | null; onChange: (next: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex rounded-full px-1 py-0.5 text-left transition hover:opacity-90"
      >
        <PropertyPill muted={!value}>
          <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden />
          {value ? dueLabel(value) : "Day"}
        </PropertyPill>
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-1 min-w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {QUICK_DAYS.map((d) => {
            const key = dayKey(d.add);
            return (
              <button
                key={d.label}
                type="button"
                onClick={() => {
                  onChange(key);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 transition hover:bg-slate-50"
              >
                <span className="flex-1">{d.label}</span>
                {value === key ? <Check className="h-4 w-4 text-slate-500" aria-hidden /> : null}
              </button>
            );
          })}
          <input
            type="date"
            value={value ?? ""}
            min={dayKey()}
            onChange={(e) => onChange(e.target.value || null)}
            aria-label="Pick a day"
            className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-700 focus:border-sky-400 focus:outline-none"
          />
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="mt-1 w-full rounded-lg border-t border-slate-100 px-2 py-1.5 text-left text-xs font-medium text-slate-500 transition hover:bg-slate-50"
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
