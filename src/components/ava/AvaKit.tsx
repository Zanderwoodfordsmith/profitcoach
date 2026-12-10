"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  BarChart3,
  Check,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  ListPlus,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Mic,
  Newspaper,
  PauseCircle,
  PenLine,
  Search,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  UserSearch,
  type LucideIcon,
} from "lucide-react";

import type { AgentChatSummary, ReplyThumb } from "@/components/agent/useAgentConversation";
import { commentWhen } from "@/components/practice/comments/SectionCommentsUI";
import { ProfitCoachAiMarkdown } from "@/components/profitCoachAi/ProfitCoachAiMarkdown";
import type { AgentActionView, AgentDisplayItem } from "@/lib/agent/types";

import { AvaHalo } from "./AvaHalo";
import { useAvaWaitLine } from "./waitLines";
import "./ava.css";

/**
 * The parts every Ava surface is built from. The Blueprint side panel, the
 * app-wide panel and the full-screen stage all use these, so Ava looks and
 * behaves the same wherever she opens. The room decides layout; colours
 * come from the tokens in ava.css.
 */

export type AvaRoom = "panel" | "stage";

/** Where Ava is drawn, and whether that room is her dark blue one. */
const AvaRoomContext = createContext<{ room: AvaRoom; dark: boolean }>({ room: "panel", dark: false });

export function AvaRoomProvider({ room, dark = room === "stage", children }: { room: AvaRoom; dark?: boolean; children: ReactNode }) {
  return <AvaRoomContext.Provider value={{ room, dark }}>{children}</AvaRoomContext.Provider>;
}

export function useAvaRoom(): AvaRoom {
  return useContext(AvaRoomContext).room;
}

/** True in her dark blue room: her page, her full screen and the side panel. */
export function useAvaDark(): boolean {
  return useContext(AvaRoomContext).dark;
}

export type AvaVoice = {
  recording: boolean;
  transcribing: boolean;
  failed: string | null;
  toggle: () => Promise<void> | void;
};

/** A header action: a labelled pill in the panel, a round glass button on the stage. */
export function AvaAction({
  icon,
  label,
  onClick,
  active = false,
  iconOnly = false,
  showLabel = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  /** Panel only: drop the label (expand, close). */
  iconOnly?: boolean;
  /** Stage only: a glass pill with the word, not just the icon (Ava's page). */
  showLabel?: boolean;
}) {
  const room = useAvaRoom();
  if (room === "stage") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={showLabel ? undefined : label}
        title={showLabel ? undefined : label}
        className={`ava-glass-btn ${showLabel ? "is-labelled" : ""} ${active ? "is-active" : ""}`}
      >
        {icon}
        {showLabel ? label : null}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={`ava-action inline-flex shrink-0 items-center gap-1 rounded-full text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)] ${
        iconOnly ? "p-1.5" : "px-2 py-1"
      } ${
        active
          ? "bg-[var(--ava-tint-strong)] text-[var(--ava-ink)]"
          : "text-[var(--ava-muted)] hover:bg-[var(--ava-tint)] hover:text-[var(--ava-ink)]"
      }`}
    >
      {icon}
      {iconOnly ? null : label}
    </button>
  );
}

export function AvaBubble({ role, children }: { role: "user" | "assistant"; children: ReactNode }) {
  return role === "user" ? (
    <div className="flex justify-end">
      <div className="ava-user-bubble max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-[var(--ava-user-bg)] px-4 py-2.5 text-[0.9375rem] leading-[1.6] text-[var(--ava-user-ink)]">
        {children}
      </div>
    </div>
  ) : (
    <div className="ava-reply max-w-[94%] rounded-2xl rounded-tl-md bg-[var(--ava-reply-bg)] px-4 py-3 text-[0.9375rem] leading-[1.6] text-[var(--ava-ink)]">
      {children}
    </div>
  );
}

/** Anything that changes the account or the Blueprint waits here for an OK. */
export function AvaProposalCard({
  action,
  busy,
  showCoach,
  onDecide,
}: {
  action: AgentActionView;
  busy: boolean;
  /** Admins work across coaches, so the card names whose account it touches. */
  showCoach?: boolean;
  onDecide: (decision: "confirm" | "cancel") => void;
}) {
  // A Blueprint draft: nothing is saved until Save. A rewrite can be read before and after.
  const copy = Boolean(action.draft) || action.tool === "propose_copy";
  const [showing, setShowing] = useState<"new" | "now">("new");
  const before = action.before && action.status === "pending" ? action.before : null;
  const changed = action.details.find((row) => row.label === "What changed")?.value;
  const rows = action.details.filter(
    (row) => row.label !== "What changed" && row.label !== "For" && !(copy && row.label === "Section")
  );
  // Clean like Linear (5 Nov): the title, then the words straight on the card at chat size.
  // No status line: the buttons (or "In the Blueprint") at the bottom already say it.
  // A long draft opens to its full length with Show all.
  const coachChip = showCoach && action.coachName && !action.title.includes(action.coachName) ? action.coachName : null;
  // A draft's few facts read as one quiet line ("Not written: About"); a decision keeps its table (cost, how many).
  const meta = copy ? rows.map((row) => `${row.label}: ${row.value}`) : [];
  const previewRef = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const el = previewRef.current;
    if (!el || expanded) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 4);
    check();
    const watch = new ResizeObserver(check);
    watch.observe(el);
    return () => watch.disconnect();
  }, [expanded, showing, action.preview]);
  return (
    <div className="ava-card overflow-hidden rounded-2xl border border-[var(--ava-card-rule)] bg-[var(--ava-card)] shadow-[var(--ava-card-shadow)]">
      <div className="px-5 pt-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-base font-semibold leading-snug text-[var(--ava-ink)]">{action.title}</p>
          {coachChip ? (
            <span className="shrink-0 rounded-full bg-[var(--ava-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ava-muted)]">
              {coachChip}
            </span>
          ) : null}
        </div>
        {meta.length ? <p className="mt-1 text-[13px] leading-5 text-[var(--ava-faint)]">{meta.join(" · ")}</p> : null}
        {changed ? <p className="mt-1.5 text-sm leading-6 text-[var(--ava-muted)]">{changed}</p> : null}
        {rows.length && !copy ? (
          <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            {rows.map((row) => (
              <div key={row.label} className="contents">
                <dt className="text-[var(--ava-faint)]">{row.label}</dt>
                <dd className="min-w-0 break-words text-[var(--ava-ink)]">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {before ? (
        <div className="mx-5 mt-3 flex gap-1" role="tablist" aria-label="Before and after">
          {(["new", "now"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={showing === tab}
              onClick={() => setShowing(tab)}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                showing === tab ? "bg-[var(--ava-tint)] text-[var(--ava-ink)]" : "text-[var(--ava-muted)] hover:text-[var(--ava-ink)]"
              }`}
            >
              {tab === "new" ? "New version" : "What it says now"}
            </button>
          ))}
        </div>
      ) : null}
      {action.preview ? (
        <div
          ref={previewRef}
          className={`ava-card-preview mx-5 mt-3 overflow-hidden ${expanded ? "" : "max-h-80"} ${long && !expanded ? "is-clipped" : ""}`}
        >
          <ProfitCoachAiMarkdown
            content={before && showing === "now" ? before : action.preview}
            className="ava-md text-[0.9375rem] leading-[1.65] text-[var(--ava-body)]"
          />
        </div>
      ) : null}
      {action.warning && action.status === "pending" ? (
        <p className="ava-warn mx-5 mt-3 flex gap-1.5 rounded-lg px-2.5 py-2 text-[13px]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {action.warning}
        </p>
      ) : null}
      <div className="mt-1 flex items-center gap-2 px-5 pb-4 pt-2">
        {action.status === "pending" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide("confirm")}
              className="ava-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
              {copy ? "Save to Blueprint" : "Confirm"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide("cancel")}
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--ava-muted)] hover:bg-[var(--ava-tint)] hover:text-[var(--ava-ink)] disabled:opacity-50"
            >
              {copy ? "Change it" : "Cancel"}
            </button>
          </>
        ) : action.status === "running" ? (
          <span className="inline-flex items-center gap-1.5 text-sm text-[var(--ava-muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving…
          </span>
        ) : action.status === "done" ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ava-ok)]">
            <Check className="h-3.5 w-3.5" aria-hidden /> {copy ? "In the Blueprint" : "Done"}
          </span>
        ) : action.status === "cancelled" ? (
          <span className="text-sm text-[var(--ava-faint)]">{copy ? "Not saved" : "Cancelled"}</span>
        ) : (
          <span className="text-sm font-medium text-[var(--ava-danger)]">Didn&apos;t work{action.error ? `: ${action.error}` : ""}</span>
        )}
        {long || expanded ? (
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold text-[var(--ava-muted)] hover:bg-[var(--ava-tint)] hover:text-[var(--ava-ink)]"
          >
            {expanded ? "Show less" : "Show all"}
            <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}

const linkPill =
  "inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--ava-field-rule)] px-3 py-1.5 text-sm font-semibold text-[var(--ava-sky)] hover:bg-[var(--ava-tint)]";

/** Thumbs on Ava's replies (job 225): your marks by turn, and how to save one. */
export type AvaThumbs = {
  marks: Record<number, ReplyThumb>;
  onMark: (turn: number, verdict: ReplyThumb | null, note?: string) => Promise<boolean>;
};

/** For each turn (the reply to the person's Nth message), the index of Ava's last words in it. */
function replyEnds(items: AgentDisplayItem[]): Map<number, number> {
  const ends = new Map<number, number>();
  let turn = 0;
  items.forEach((item, i) => {
    if (item.type === "user") turn += 1;
    else if (item.type === "assistant" && item.text.trim() && turn > 0) ends.set(i, turn);
  });
  // Keep only the last words of each turn.
  const lastOf = new Map<number, number>();
  for (const [i, t] of ends) lastOf.set(t, i);
  return new Map([...lastOf].map(([t, i]) => [i, t]));
}

/** Up or down under one of Ava's replies. Down asks, optionally, what was wrong. */
function AvaReplyThumbs({ turn, thumbs }: { turn: number; thumbs: AvaThumbs }) {
  const mark = thumbs.marks[turn] ?? null;
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(false);

  async function pick(verdict: ReplyThumb) {
    const next = mark === verdict ? null : verdict;
    setThanks(false);
    setAsking(next === "off");
    await thumbs.onMark(turn, next);
  }

  async function sendNote() {
    const text = note.trim();
    if (!text) return setAsking(false);
    if (await thumbs.onMark(turn, "off", text)) {
      setAsking(false);
      setNote("");
      setThanks(true);
    }
  }

  const button = (verdict: ReplyThumb, label: string, Icon: LucideIcon) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={mark === verdict}
      onClick={() => void pick(verdict)}
      className={`flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-[var(--ava-tint)] ${
        mark === verdict ? "text-[var(--ava-sky)]" : "text-[var(--ava-muted)] opacity-70 hover:opacity-100"
      }`}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2} fill={mark === verdict ? "currentColor" : "none"} aria-hidden />
    </button>
  );

  return (
    <div className="-mt-1.5 pl-1">
      <div className="flex items-center gap-0.5">
        {button("good", "Good reply", ThumbsUp)}
        {button("off", "Not right", ThumbsDown)}
        {thanks ? <span className="ml-1.5 text-xs text-[var(--ava-muted)]">Thanks. This helps us make Ava better.</span> : null}
      </div>
      {asking ? (
        <form
          className="mt-1 flex max-w-[94%] items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void sendNote();
          }}
        >
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setAsking(false);
            }}
            placeholder="What was wrong? (optional)"
            maxLength={2000}
            className="min-w-0 flex-1 rounded-md border border-[var(--ava-field-rule)] bg-transparent px-2.5 py-1.5 text-sm text-[var(--ava-ink)] placeholder:text-[var(--ava-muted)] focus:border-[var(--ava-sky)] focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold text-[var(--ava-sky)] hover:bg-[var(--ava-tint)]"
          >
            {note.trim() ? "Send" : "Skip"}
          </button>
        </form>
      ) : null}
    </div>
  );
}

/** The conversation: bubbles, what Ava saved, cards waiting for an OK, and links. */
export function AvaFeed({
  items,
  busyId,
  streaming,
  showCoach,
  onDecide,
  onNavigate,
  thumbs,
}: {
  items: AgentDisplayItem[];
  busyId: string | null;
  streaming: boolean;
  showCoach?: boolean;
  onDecide: (action: AgentActionView, decision: "confirm" | "cancel") => void;
  /** Called when a link inside the app is followed (the stage docks itself). */
  onNavigate?: () => void;
  /** Thumbs under each finished reply. Left out on chats you can only read. */
  thumbs?: AvaThumbs;
}) {
  const dark = useAvaDark();
  const running = [...items].reverse().find((item) => item.type === "tool" && item.ok === null);
  const last = items[items.length - 1];
  const waiting = streaming && (!last || last.type !== "assistant" || Boolean(running));
  const waitLine = useAvaWaitLine(waiting);
  const ends = thumbs ? replyEnds(items) : null;
  const currentTurn = items.filter((item) => item.type === "user").length;
  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        switch (item.type) {
          case "user":
            return (
              <AvaBubble key={i} role="user">
                {item.text}
              </AvaBubble>
            );
          case "assistant": {
            if (!item.text.trim()) return null;
            const turn = ends?.get(i);
            // No thumbs on the reply still being written.
            const rate = thumbs && turn != null && !(streaming && turn === currentTurn);
            return (
              <div key={i} className="space-y-3">
                <AvaBubble role="assistant">
                  <ProfitCoachAiMarkdown content={item.text} className="ava-md text-[0.9375rem] leading-[1.6]" />
                </AvaBubble>
                {rate ? <AvaReplyThumbs turn={turn} thumbs={thumbs} /> : null}
              </div>
            );
          }
          case "tool":
            // Only what changed is worth showing: "Saved to Story · Results".
            return item.ok && item.note ? (
              <p key={i} className="flex items-center gap-1.5 pl-1 text-xs font-semibold text-[var(--ava-ok)]">
                <Check className="h-3.5 w-3.5" aria-hidden />
                {item.note}
              </p>
            ) : null;
          case "action":
            return (
              <AvaProposalCard
                key={item.action.id}
                action={item.action}
                showCoach={showCoach}
                busy={busyId === item.action.id || streaming}
                onDecide={(decision) => onDecide(item.action, decision)}
              />
            );
          case "link":
            return item.link.href.startsWith("/") ? (
              <Link key={i} href={item.link.href} onClick={onNavigate} className={linkPill}>
                {item.link.label}
              </Link>
            ) : (
              <a key={i} href={item.link.href} target="_blank" rel="noopener noreferrer" className={linkPill}>
                {item.link.label}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            );
          default:
            return null;
        }
      })}
      {waiting ? (
        <p className="flex items-center gap-2.5 pl-0.5 text-sm text-[var(--ava-muted)]">
          <AvaHalo size={20} state="thinking" dark={dark} />
          <span className="ava-shimmer">{running && running.type === "tool" ? `${running.label}…` : waitLine}</span>
        </p>
      ) : null}
    </div>
  );
}

/** A first step offered on an empty conversation. */
export function AvaStarter({ primary = false, onClick, children }: { primary?: boolean; onClick: () => void; children: ReactNode }) {
  const room = useAvaRoom();
  if (room === "stage") {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`ava-pill rounded-full border px-4 py-2 text-[0.8125rem] font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)] ${
          primary ? "is-primary" : ""
        }`}
      >
        {children}
      </button>
    );
  }
  // The side panel (5 Nov): a plain row like Linear's menus, not a card. A small icon for the
  // kind of job, the words, and an arrow that shows on hover.
  const Icon = ideaIcon(typeof children === "string" ? children : "");
  return (
    <button type="button" onClick={onClick} className="ava-idea">
      <span className="ava-idea-icon" aria-hidden>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      <ArrowUpRight className="ava-idea-go h-4 w-4 shrink-0" aria-hidden />
    </button>
  );
}

/** An icon for the kind of job an idea is, from its words. First match wins. */
const IDEA_ICONS: [RegExp, LucideIcon][] = [
  [/google maps|near me/i, MapPin],
  [/sales navigator/i, UserSearch],
  [/prospect|find /i, Search],
  [/add .*list|list to/i, ListPlus],
  [/how .* doing|check my campaigns/i, BarChart3],
  [/pause/i, PauseCircle],
  [/newsletter/i, Newspaper],
  [/post/i, PenLine],
  [/message|write/i, MessageSquare],
  [/campaign/i, Send],
  [/blueprint/i, MapIcon],
  [/practi[sc]e|pitch/i, Mic],
  [/how do i|\?$/i, CircleHelp],
];

function ideaIcon(label: string): LucideIcon {
  return IDEA_ICONS.find(([re]) => re.test(label))?.[1] ?? Sparkles;
}

/** Where you write to Ava. Speak turns your voice into text in the box. */
export function AvaComposer({
  boxRef,
  value,
  onChange,
  onSend,
  placeholder,
  busy,
  voice,
  onTalk,
}: {
  boxRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (next: string) => void;
  onSend: () => void;
  placeholder: string;
  busy: boolean;
  voice: AvaVoice;
  /** Start talking with her out loud. */
  onTalk: () => void;
}) {
  const room = useAvaRoom();
  const dark = useAvaDark();
  const stage = room === "stage";

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  }

  const speak = (
    <button
      type="button"
      onClick={() => void voice.toggle()}
      aria-pressed={voice.recording}
      aria-label={stage ? (voice.recording ? "Stop and turn into text" : "Speak instead of typing") : undefined}
      title={stage ? (voice.recording ? "Stop" : "Speak") : undefined}
      disabled={voice.transcribing}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)] ${
        stage ? "h-10 w-10" : "px-3 py-1.5"
      } ${
        voice.recording
          ? "bg-[var(--ava-danger-tint)] text-[var(--ava-danger)]"
          : "text-[var(--ava-muted)] hover:bg-[var(--ava-tint)] hover:text-[var(--ava-ink)]"
      }`}
    >
      {voice.transcribing ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : voice.recording ? (
        <Square className={stage ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
      ) : (
        <Mic className={stage ? "h-[1.125rem] w-[1.125rem]" : "h-3.5 w-3.5"} aria-hidden />
      )}
      {stage ? null : voice.recording ? "Stop" : "Speak"}
    </button>
  );

  const send = (
    <button
      type="button"
      onClick={onSend}
      disabled={!value.trim() || busy}
      aria-label="Send"
      className={`ava-primary ava-send flex shrink-0 items-center justify-center rounded-full disabled:opacity-35 ${stage ? "h-10 w-10" : "h-8 w-8"}`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowUp className="h-4 w-4" aria-hidden />}
    </button>
  );

  const box = (
    <textarea
      ref={boxRef}
      value={value}
      onChange={(e) => onChange(e.target.value.slice(0, 8_000))}
      onKeyDown={onKey}
      rows={1}
      placeholder={voice.transcribing ? "Turning your voice into text…" : placeholder}
      className={`block w-full resize-none bg-transparent text-[0.9375rem] leading-6 text-[var(--ava-ink)] outline-none placeholder:text-[var(--ava-faint)] ${
        stage || dark ? "min-w-0 flex-1 px-1 py-2" : "px-4 pb-1 pt-3"
      }`}
    />
  );

  if (stage || dark) {
    // Her dark rooms: one glass pill. The microphone types for you; Talk starts a conversation, and becomes Send once there are words to send.
    const typed = Boolean(value.trim()) || busy;
    const voiceButton = (
      <button
        type="button"
        onClick={() => void voice.toggle()}
        aria-pressed={voice.recording}
        aria-label={voice.recording ? "Stop and turn into text" : "Speak instead of typing"}
        title={voice.recording ? "Stop" : "Speak instead of typing"}
        disabled={voice.transcribing}
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)] ${
          voice.recording ? "bg-[var(--ava-danger-tint)] text-[var(--ava-danger)]" : "text-[var(--ava-ink)] hover:bg-[var(--ava-tint)]"
        }`}
      >
        {voice.transcribing ? (
          <Loader2 className="h-[1.125rem] w-[1.125rem] animate-spin" aria-hidden />
        ) : voice.recording ? (
          <Square className="h-4 w-4" aria-hidden />
        ) : (
          <Mic className="h-[1.125rem] w-[1.125rem]" aria-hidden />
        )}
      </button>
    );
    const talkButton = (
      <button
        type="button"
        onClick={onTalk}
        disabled={voice.recording || voice.transcribing}
        aria-label="Talk with Ava"
        title="Talk with Ava"
        className="ava-primary ava-send flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-35"
      >
        <AudioLines className="h-5 w-5" aria-hidden />
      </button>
    );
    return (
      <div className="ava-composer ava-pill-box flex items-end gap-1 border py-1.5 pl-4 pr-1.5">
        {box}
        {voiceButton}
        {typed ? send : talkButton}
      </div>
    );
  }
  return (
    <div className="ava-composer rounded-2xl border border-[var(--ava-field-rule)] bg-[var(--ava-field)] focus-within:border-[var(--ava-sky)] focus-within:ring-2 focus-within:ring-[var(--ava-ring)]">
      {box}
      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
        <div className="flex items-center">
          {speak}
          <button
            type="button"
            onClick={onTalk}
            disabled={voice.recording || voice.transcribing || busy}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--ava-muted)] outline-none transition-colors hover:bg-[var(--ava-tint)] hover:text-[var(--ava-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)] disabled:opacity-35"
          >
            <AudioLines className="h-3.5 w-3.5" aria-hidden /> Talk
          </button>
        </div>
        {send}
      </div>
    </div>
  );
}

/** Past chats in plain groups: Today, Yesterday, Last 7 days, Last 30 days, Older. */
export function groupByDay(chats: AgentChatSummary[]) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const day = 86_400_000;
  const groups: { label: string; chats: AgentChatSummary[] }[] = [
    { label: "Pinned", chats: [] },
    { label: "Today", chats: [] },
    { label: "Yesterday", chats: [] },
    { label: "Last 7 days", chats: [] },
    { label: "Last 30 days", chats: [] },
    { label: "Older", chats: [] },
  ];
  for (const chat of chats) {
    const t = new Date(chat.updated_at).getTime();
    const g = chat.pinned_at ? 0 : t >= today ? 1 : t >= today - day ? 2 : t >= today - 6 * day ? 3 : t >= today - 29 * day ? 4 : 5;
    groups[g].chats.push(chat);
  }
  return groups.filter((g) => g.chats.length);
}

/**
 * Every conversation with Ava, newest first, each with the title she gave it.
 * One list for her page and her side panel: plain rows under a time heading,
 * no cards and no dates. A chat someone else had says who (the coach or BCA).
 */
export function AvaChatList({
  chats,
  currentId,
  coachFirst,
  onOpen,
}: {
  chats: AgentChatSummary[];
  currentId?: string | null;
  coachFirst?: string;
  onOpen: (id: string) => void;
}) {
  return (
    <>
      {groupByDay(chats).map((group) => (
        <section key={group.label} className="mb-4">
          <h3 className="px-2 pb-1 text-xs font-semibold text-[var(--ava-faint)]">{group.label}</h3>
          <ul>
            {group.chats.map((chat) => (
              <li key={chat.id}>
                <button
                  type="button"
                  onClick={() => onOpen(chat.id)}
                  aria-current={currentId === chat.id ? "true" : undefined}
                  className="ava-chat-row"
                >
                  <span className="min-w-0 flex-1 truncate">{chat.title || "Conversation"}</span>
                  {chat.by === "coach" || chat.by === "bca" ? (
                    <span className="shrink-0 text-xs font-normal text-[var(--ava-faint)]">
                      {chat.by === "coach" ? coachFirst || "Coach" : "BCA"}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function AvaHistoryList({
  chats,
  currentId,
  coachFirst,
  onOpen,
  extra,
}: {
  chats: AgentChatSummary[] | null;
  currentId?: string | null;
  coachFirst?: string;
  onOpen: (id: string) => void;
  /** More history under the chats (the Blueprint's earlier interviews). */
  extra?: ReactNode;
}) {
  if (!chats) {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--ava-muted)]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading
      </p>
    );
  }
  if (!chats.length && !extra) {
    return <p className="text-sm leading-6 text-[var(--ava-muted)]">No conversations yet. They will all be here, each with its own title.</p>;
  }
  return (
    <div className="mx-auto max-w-[40rem] pt-1">
      <AvaChatList chats={chats} currentId={currentId} coachFirst={coachFirst} onOpen={onOpen} />
      {extra}
    </div>
  );
}

/** The last few conversations, under the starters on an empty panel. */
export function AvaRecent({ chats, onOpen }: { chats: AgentChatSummary[]; onOpen: (id: string) => void }) {
  if (!chats.length) return null;
  return (
    <div>
      <p className="mb-1.5 pl-1 text-xs font-semibold text-[var(--ava-muted)]">Recent chats</p>
      {chats.slice(0, 3).map((chat) => (
        <button
          key={chat.id}
          type="button"
          onClick={() => onOpen(chat.id)}
          className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-[var(--ava-tint)] focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)]"
        >
          <span className="min-w-0 truncate text-sm text-[var(--ava-ink)]">{chat.title || "Conversation"}</span>
          <span className="shrink-0 text-xs text-[var(--ava-faint)]">{commentWhen(chat.updated_at)}</span>
        </button>
      ))}
    </div>
  );
}

/** Her chats, everywhere (5 Nov): three lines, the last one shorter, like Claude's app. */
export function AvaMenuIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  );
}
