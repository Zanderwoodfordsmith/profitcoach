"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AgentActionView, AgentCoach, AgentDisplayItem, AgentPeople, AgentShow, AgentStreamEvent } from "@/lib/agent/types";

/**
 * One conversation with Ava: sending, streaming the reply, confirm cards, and
 * opening a past chat. Shared by the app-wide AI panel and the Blueprint.
 */

export type AgentChatSummary = {
  id: string;
  title: string;
  updated_at: string;
  by?: "you" | "coach" | "bca";
  /** Set when the person pinned it: it sits under Pinned at the top of the list. */
  pinned_at?: string | null;
};

/** The people a chat is about, kept in this tab so a refresh still has them. One chat at a time. */
const PEOPLE_KEY = "ava-chat-people";
function keepPeople(chatId: string, people: AgentPeople): void {
  try {
    window.sessionStorage.setItem(PEOPLE_KEY, JSON.stringify({ chatId, people }));
  } catch {
    /* private window */
  }
}
function keptPeople(chatId: string): AgentPeople | null {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(PEOPLE_KEY) ?? "null") as { chatId?: string; people?: AgentPeople } | null;
    return kept?.chatId === chatId ? (kept.people ?? null) : null;
  } catch {
    return null;
  }
}

export type ReplyThumb = "good" | "off";

export function useAgentConversation({
  authHeaders,
  screenPath,
  defaultCoach,
  onWrote,
  onTool,
  onShow,
  onGo,
  spoken,
}: {
  authHeaders: () => Promise<Record<string, string> | null>;
  /** The page open. A function is read when the message is sent. */
  screenPath: string | null | (() => string | null);
  defaultCoach: AgentCoach | null;
  /** Something changed in the app (a tool wrote, or a card was confirmed). */
  onWrote?: () => void;
  /** One tool finished, while she may still be working on the rest. */
  onTool?: (name: string) => void;
  /** Ava wants a Blueprint page or section on screen. Without it, she leaves a link instead. */
  onShow?: (show: AgentShow) => void;
  /** Ava is taking the person to a page (the link stays in the chat too). */
  onGo?: (href: string) => void;
  /** They're talking to her now, so she answers to be heard. Read when the message is sent. */
  spoken?: () => boolean;
}) {
  const [items, setItems] = useState<AgentDisplayItem[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [coach, setCoach] = useState<AgentCoach | null>(defaultCoach);
  const [title, setTitle] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  /** Your thumbs on Ava's replies, by turn (the reply to your Nth message). */
  const [marks, setMarks] = useState<Record<number, ReplyThumb>>({});
  const [streaming, setStreaming] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** People picked on Contacts for this chat (Check fit, Ask Ava). */
  const [people, setPeople] = useState<AgentPeople | null>(null);
  const peopleRef = useRef<AgentPeople | null>(null);
  const about = useCallback((next: AgentPeople | null) => {
    peopleRef.current = next;
    setPeople(next);
  }, []);
  const showRef = useRef(onShow);
  const goRef = useRef(onGo);
  useEffect(() => {
    showRef.current = onShow;
    goRef.current = onGo;
  });

  const apply = useCallback((event: AgentStreamEvent) => {
    if (event.type === "show" && showRef.current) {
      showRef.current(event.show);
      return;
    }
    if (event.type === "link" && event.link.go) goRef.current?.(event.link.href);
    switch (event.type) {
      case "chat":
        setChatId(event.chatId);
        setCoach(event.coach);
        if (peopleRef.current) keepPeople(event.chatId, peopleRef.current);
        return;
      case "coach":
        setCoach(event.coach);
        return;
      case "title":
        setTitle(event.title);
        return;
      case "error":
        setError(event.message);
        return;
      case "done":
        return;
    }
    setItems((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      switch (event.type) {
        case "text":
          if (last?.type === "assistant") next[next.length - 1] = { ...last, text: last.text + event.delta };
          else next.push({ type: "assistant", text: event.delta });
          return next;
        case "tool_start":
          next.push({ type: "tool", id: event.id, name: event.name, label: event.label, ok: null });
          return next;
        case "tool_end":
          return next.map((item) =>
            item.type === "tool" && item.id === event.id
              ? { ...item, ok: event.ok, ...(event.ok && event.note ? { note: event.note } : {}) }
              : item
          );
        case "capability":
          next.push({ type: "capability", id: event.id, title: event.title });
          return next;
        case "action":
          next.push({ type: "action", action: event.action });
          return next;
        case "link":
          next.push({ type: "link", link: event.link });
          return next;
        case "show":
          next.push({ type: "link", link: { href: event.show.href, label: event.show.label } });
          return next;
      }
      return next;
    });
  }, []);

  const runTurn = useCallback(
    async (body: { message?: string; actionId?: string }, currentChatId: string | null) => {
      setError(null);
      setStreaming(true);
      let wrote = false;
      try {
        const headers = await authHeaders();
        if (!headers) {
          setError("Please sign in again.");
          return;
        }
        const res = await fetch("/api/agent/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({ ...body, chatId: currentChatId, screenPath: typeof screenPath === "function" ? screenPath() : screenPath, ...(spoken?.() ? { spoken: true } : {}), ...(peopleRef.current ? { people: peopleRef.current } : {}) }),
        });
        if (!res.ok || !res.body) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          setError(payload.error || "Something went wrong. Try again.");
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline = buffer.indexOf("\n");
          while (newline >= 0) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            newline = buffer.indexOf("\n");
            if (!line) continue;
            try {
              const event = JSON.parse(line) as AgentStreamEvent;
              apply(event);
              if (event.type === "tool_end" && event.ok) {
                wrote = true;
                onTool?.(event.name);
              }
            } catch {
              // Ignore a malformed line rather than dropping the turn.
            }
          }
        }
      } catch {
        setError("Connection dropped. Try again.");
      } finally {
        setStreaming(false);
        if (wrote) onWrote?.();
      }
    },
    [apply, authHeaders, onTool, onWrote, screenPath, spoken]
  );

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || streaming || readOnly) return false;
      setItems((prev) => [...prev, { type: "user", text: trimmed }]);
      void runTurn({ message: trimmed }, chatId);
      return true;
    },
    [chatId, readOnly, runTurn, streaming]
  );

  const decide = useCallback(
    async (action: AgentActionView, decision: "confirm" | "cancel") => {
      if (deciding || streaming) return;
      setDeciding(action.id);
      setError(null);
      const update = (next: AgentActionView) =>
        setItems((prev) =>
          prev.map((item) => (item.type === "action" && item.action.id === next.id ? { ...item, action: next } : item))
        );
      try {
        if (decision === "confirm") update({ ...action, status: "running" });
        const headers = await authHeaders();
        if (!headers) {
          setError("Please sign in again.");
          update(action);
          return;
        }
        const res = await fetch(`/api/agent/actions/${action.id}`, {
          method: "POST",
          headers,
          body: JSON.stringify({ decision }),
        });
        const body = (await res.json().catch(() => ({}))) as { action?: AgentActionView; error?: string };
        if (!res.ok || !body.action) {
          setError(body.error || "Could not do that. Try again.");
          update(action);
          return;
        }
        update(body.action);
        if (decision === "confirm") {
          onWrote?.();
          onTool?.(action.tool);
        }
        // Let Ava carry on from the result.
        await runTurn({ actionId: body.action.id }, chatId);
      } finally {
        setDeciding(null);
      }
    },
    [authHeaders, chatId, deciding, onTool, onWrote, runTurn, streaming]
  );

  const openChat = useCallback(
    async (id: string, opts?: { quiet?: boolean }) => {
      const headers = await authHeaders();
      if (!headers) return false;
      const res = await fetch(`/api/agent/chats/${id}`, { headers });
      if (!res.ok) {
        if (!opts?.quiet) setError("Could not open that conversation.");
        return false;
      }
      const body = (await res.json()) as {
        chat: { id: string; title?: string; coach: AgentCoach | null; readOnly?: boolean };
        items: AgentDisplayItem[];
        marks?: { turn: number; verdict: ReplyThumb }[];
      };
      setChatId(body.chat.id);
      about(keptPeople(body.chat.id));
      setMarks(Object.fromEntries((body.marks ?? []).map((m) => [m.turn, m.verdict])));
      setCoach(body.chat.coach);
      setTitle(body.chat.title ?? null);
      setReadOnly(Boolean(body.chat.readOnly));
      setItems(body.items);
      setError(null);
      return true;
    },
    [about, authHeaders]
  );

  /** Thumbs up or down on one reply (null takes it back). A note says what was wrong. */
  const markReply = useCallback(
    async (turn: number, verdict: ReplyThumb | null, note?: string) => {
      if (!chatId || readOnly) return false;
      const before = marks[turn];
      setMarks((prev) => {
        const next = { ...prev };
        if (verdict) next[turn] = verdict;
        else delete next[turn];
        return next;
      });
      const headers = await authHeaders();
      const res = headers
        ? await fetch(`/api/agent/chats/${chatId}/marks`, {
            method: "POST",
            headers,
            body: JSON.stringify({ turn, verdict, ...(note ? { note } : {}) }),
          }).catch(() => null)
        : null;
      if (res?.ok) return true;
      setMarks((prev) => {
        const next = { ...prev };
        if (before) next[turn] = before;
        else delete next[turn];
        return next;
      });
      return false;
    },
    [authHeaders, chatId, marks, readOnly]
  );

  const newChat = useCallback(() => {
    setMarks({});
    setItems([]);
    setChatId(null);
    setTitle(null);
    setReadOnly(false);
    setCoach(null);
    setError(null);
    about(null);
  }, [about]);

  /** A new chat about people picked on Contacts. */
  const newChatAbout = useCallback(
    (picked: AgentPeople) => {
      newChat();
      about(picked);
    },
    [about, newChat]
  );

  // Before the first reply, the chat is about the default coach.
  const shownCoach = chatId ? coach : defaultCoach;
  return { items, chatId, coach: shownCoach, title, setTitle, readOnly, streaming, deciding, error, send, decide, openChat, newChat, newChatAbout, people, marks, markReply };
}
