"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { Clock, Loader2 } from "lucide-react";

import { AvaHalo } from "@/components/ava/AvaHalo";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";
import { practiceHeaders } from "@/lib/practiceKnowledge/practiceApi";

import { usePractice } from "../PracticeProvider";
import { COMMENTS_REFRESH_EVENT } from "./SectionCommentsContext";

/**
 * Ava's message to the coach after BCA releases a page (9 Dec), shown to BCA
 * at the bottom of the page's chat. It sends itself at the time shown, into
 * the chat and by email, unless BCA changes it, sends it now or stops it.
 * BCA writing their own message in the chat stops it too (on the server).
 */

/** Something changed Ava's message on this page (a release): the chat looks again. */
const PAGE_MESSAGE_EVENT = "bp-page-message";

export function announcePageMessage() {
  window.dispatchEvent(new Event(PAGE_MESSAGE_EVENT));
}

/** BCA takes a waiting message into their own box below the chat, where they choose email or WhatsApp (14 Dec). */
export const FILL_BOX_EVENT = "bp-fill-chat-box";

export type PageMessage = { id: string; body: string; sendAt: string | null };

type Row = { id: string; kind: string; status: string | null; body: string; payload?: { send_at?: string | null } };

/** Ava's open message on a page, for BCA only. `nudge` changes when the chat does, so a dropped one goes. */
export function usePageMessage(slug: string | null, nudge: number) {
  const { coachId, sample, viewer } = usePractice();
  const on = viewer === "bca" && Boolean(coachId) && !sample && Boolean(slug);
  const [message, setMessage] = useState<PageMessage | null>(null);

  const load = useCallback(async () => {
    if (!on || !coachId || !slug) {
      setMessage(null);
      return;
    }
    const headers = await practiceHeaders(coachId);
    const res = await fetch(`/api/admin/launch/activity?coachId=${encodeURIComponent(coachId)}&job=${encodeURIComponent(`page:${slug}`)}`, {
      headers: headers ?? {},
    }).catch(() => null);
    const data = res?.ok ? ((await res.json().catch(() => null)) as { items?: Row[] } | null) : null;
    if (!data?.items) return;
    const open = data.items.filter((i) => i.kind === "message" && i.status === "open").at(-1);
    setMessage(open ? { id: open.id, body: open.body, sendAt: open.payload?.send_at ?? null } : null);
  }, [on, coachId, slug]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    void load();
  }, [load, nudge]);

  useEffect(() => {
    const again = () => void load();
    window.addEventListener(PAGE_MESSAGE_EVENT, again);
    return () => window.removeEventListener(PAGE_MESSAGE_EVENT, again);
  }, [load]);

  // When its time comes, look again: it goes within a minute, then shows as Ava's message.
  const sendAt = message?.sendAt ?? null;
  useEffect(() => {
    if (!sendAt) return;
    const wait = Math.max(Date.parse(sendAt) - Date.now(), 0) + 75_000;
    const timer = window.setTimeout(() => {
      void load();
      window.dispatchEvent(new Event(COMMENTS_REFRESH_EVENT));
    }, wait);
    return () => window.clearTimeout(timer);
  }, [sendAt, load]);

  return { message, reload: load };
}

/** "06:36" today, else "10 Dec, 06:36". */
export function sendTime(iso: string): string {
  const at = new Date(iso);
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return at.toDateString() === new Date().toDateString() ? time : `${at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${time}`;
}

export function ScheduledMessageCard({ message, onChange }: { message: PageMessage; onChange: () => Promise<void> }) {
  const { coachId, coachName } = usePractice();
  const first = coachName.split(/\s+/)[0] || "the coach";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the words follow the server's until BCA changes them
    if (!editing) setDraft(message.body);
  }, [message.body, editing]);

  async function act(label: string, body: Record<string, unknown>): Promise<boolean> {
    setBusy(label);
    setError(null);
    const headers = await practiceHeaders(coachId);
    const res = await fetch("/api/admin/launch/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(headers ?? {}) },
      body: JSON.stringify({ coachId, ...body }),
    }).catch(() => null);
    const failed = res?.ok ? null : (((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Something went wrong. Try again.");
    await onChange();
    setBusy(null);
    if (failed) setError(failed);
    return !failed;
  }

  const sendNow = async () => {
    const ok = await act("send", { action: "send", id: message.id, text: editing ? draft : message.body });
    if (ok) {
      setEditing(false);
      window.dispatchEvent(new Event(COMMENTS_REFRESH_EVENT));
    }
  };
  // Changing it holds the timer, so half-changed words never go.
  const change = async () => {
    if (message.sendAt && !(await act("pause", { action: "pause_message", id: message.id }))) return;
    setEditing(true);
  };
  const save = async (text: string) => {
    if (await act("save", { action: "edit_message", id: message.id, text })) setEditing(false);
  };

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void save(draft);
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      void save(message.body);
    }
  }

  const spin = (label: string) => (busy === label ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null);

  return (
    <li>
      <article className="bp-chat-msg rounded-xl border border-dashed border-[#b9d6ef] bg-[#f8fbfe] p-3.5">
        <div className="flex items-start gap-2.5">
          <AvaHalo size={28} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="bp-chat-name text-sm font-medium text-[#0b1b2e]">Ava</span>
              <span className="rounded bg-[#e3eef8] px-1 text-caption font-semibold tracking-[0.04em] text-[#0c5290]">AI</span>
              {message.sendAt && !editing ? (
                <span className="inline-flex items-center gap-1 self-center text-xs font-medium text-[#0c5290]" title={`Goes to ${first} here and by email`}>
                  <Clock className="h-3 w-3" aria-hidden />
                  Scheduled for {sendTime(message.sendAt)}
                </span>
              ) : (
                <span className="self-center text-xs font-medium text-[#8a5300]">{editing ? "Waits while you change it" : "Not sent"}</span>
              )}
            </div>
            {editing ? (
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value.slice(0, 2_000))}
                onKeyDown={onKey}
                rows={5}
                autoFocus
                className={fieldClass("textarea", "normal", "bp-input mt-2 resize-none")}
              />
            ) : (
              <p className="bp-chat-body mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#1e2f44]">{message.body}</p>
            )}
            {error ? <p className="mt-1.5 text-xs text-[#9b2c2c]">{error}</p> : null}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button type="button" disabled={Boolean(busy) || (editing && !draft.trim())} onClick={() => void sendNow()} className={buttonClass("main", "small")}>
                {spin("send")}
                Send now
              </button>
              {editing ? (
                <>
                  <button type="button" disabled={Boolean(busy) || !draft.trim()} onClick={() => void save(draft)} className={buttonClass("quiet", "small")}>
                    {spin("save")}
                    Save
                  </button>
                  <button type="button" disabled={Boolean(busy)} onClick={() => void save(message.body)} className={buttonClass("quiet", "small")}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button type="button" disabled={Boolean(busy)} onClick={() => void change()} className={buttonClass("quiet", "small")}>
                    {spin("pause")}
                    Change
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => window.dispatchEvent(new CustomEvent<string>(FILL_BOX_EVENT, { detail: message.body }))}
                    title={`Puts it in the box below, to send to ${first} as you. Choose email or WhatsApp there.`}
                    className={buttonClass("quiet", "small")}
                  >
                    Use in my reply
                  </button>
                  <button type="button" disabled={Boolean(busy)} onClick={() => void act("dismiss", { action: "dismiss", id: message.id })} className={buttonClass("quiet", "small")}>
                    {spin("dismiss")}
                    Don&apos;t send
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </article>
    </li>
  );
}
