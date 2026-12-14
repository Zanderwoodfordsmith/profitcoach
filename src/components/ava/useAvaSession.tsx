"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useAgentConversation, type AgentChatSummary } from "@/components/agent/useAgentConversation";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import type { AgentCoach, AgentMode, AgentShow } from "@/lib/agent/types";
import { deriveAiScreenContext } from "@/lib/profitCoachAi/screenContext";
import { transcribeBlob } from "@/lib/speech/microphone";
import { supabaseClient } from "@/lib/supabaseClient";

import type { AvaStarterSpec } from "./AvaChat";
import { useAvaTalk } from "./useAvaTalk";
import { avaPageHandlers, avaUsedTool, bumpAvaTurns, requestAvaOpen, useAvaAskedAbout, useAvaPageContext } from "./avaPageLink";

/**
 * The app's one Ava conversation (4 Nov: the Blueprint too): who she is
 * working for, the chat itself, past chats, voice, and what she offers here.
 * The layout holds one for the whole app, so the panel and Ava's own page
 * share it: open her full page mid-chat, or follow a link from the Blueprint
 * to Campaigns, and the chat carries on. A page that registers itself
 * (avaPage) tells her where she is and whose Blueprint it is.
 */

/**
 * What Ava offers on a new chat. Admins see exactly what coaches see (Zander,
 * 24 Oct) and name the coach in what they type, so they get the coach's view.
 */
/** The longer list behind "More ideas", grouped by area. Only jobs her skills can do today. */
const MORE_IDEAS: { group: string; prompts: string[] }[] = [
  {
    group: "Find people",
    prompts: ["Find me new prospects", "Find businesses near me on Google Maps", "Bring in people from a Sales Navigator search"],
  },
  {
    group: "Campaigns",
    prompts: [
      "Set up a new connection campaign",
      "Add my newest list to my Connector campaign",
      "Show me how my campaigns are doing",
      "Pause a campaign, or send more each day",
    ],
  },
  {
    group: "Messages and LinkedIn",
    prompts: [
      "Write the messages for my Connection campaign",
      "Write this week's LinkedIn newsletter",
      "Write a LinkedIn post about a client win",
    ],
  },
  { group: "Your Blueprint", prompts: ["Help me finish my Blueprint", "Go through my Blueprint with me"] },
  { group: "Practise and learn", prompts: ["Practise my pitch with a sceptical owner", "How do I add a list to a campaign?"] },
];

const STARTERS = [
  "Find me new prospects",
  "Add my newest list to my Connector campaign",
  "Write the messages for my Connection campaign",
  "Write this week's LinkedIn newsletter",
];

/** In the admin section Ava works for BCA across every coach (7 Dec), so she offers that first. */
const BCA_STARTERS = ["What should I focus on today?", "Take me through the next launch", "Who is waiting on us, and who are we waiting on?", "Which coaches are stuck?"];

/** The chat open in this tab, so a refresh comes back to it. Only its id is kept. */
const OPEN_CHAT_KEY = "ava-open-chat";
function keptChat(): string | null {
  try {
    return window.sessionStorage.getItem(OPEN_CHAT_KEY);
  } catch {
    return null;
  }
}
function keepChat(id: string | null): void {
  try {
    if (id) window.sessionStorage.setItem(OPEN_CHAT_KEY, id);
    else window.sessionStorage.removeItem(OPEN_CHAT_KEY);
  } catch {
    /* private window */
  }
}

/** Pages whose address says which card is open, after the ?. */
const CARD_PAGES = /^\/admin(\/coaches\/[^/]+)?$/;

/**
 * What to offer first on the page you are on. First match wins. Only pages
 * Ava can act on: she has no Classroom or inbox skills yet.
 */
const PAGE_STARTERS: { segment: string; prompt: string }[] = [
  {
    segment: "campaigns",
    prompt: "Check my campaigns and tell me what to change",
  },
  { segment: "prospects", prompt: "Find me new prospects" },
  { segment: "lead-finder", prompt: "How do I import from Sales Navigator?" },
  { segment: "newsletter", prompt: "Write this week's LinkedIn newsletter" },
];

function pageStarter(pathname: string): string | null {
  const parts = pathname.split("/");
  return PAGE_STARTERS.find((rule) => parts.includes(rule.segment))?.prompt ?? null;
}

function useAvaSessionState(active: boolean) {
  const pathname = usePathname();
  const router = useRouter();
  const { impersonatingCoachId } = useImpersonation();
  const { profile } = useDashboardProfile();
  const page = useAvaPageContext();
  const screen = useMemo(() => deriveAiScreenContext(pathname), [pathname]);
  const [agent, setAgent] = useState<{
    mode: AgentMode;
    coach: AgentCoach | null;
  } | null>(null);
  const [chats, setChats] = useState<AgentChatSummary[] | null>(null);
  const [draft, setDraft] = useState("");

  const authHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) return null;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    };
    // BCA on a coach's Blueprint: Ava works on that coach (only admins' header is read).
    const coachId = page?.coach?.id ?? impersonatingCoachId;
    if (coachId) headers["x-impersonate-coach-id"] = coachId;
    return headers;
  }, [impersonatingCoachId, page?.coach?.id]);

  const refresh = useCallback(() => {
    router.refresh();
    avaPageHandlers().onWrote?.();
  }, [router]);
  const showOnPage = useCallback((show: AgentShow) => avaPageHandlers().onShow?.(show), []);
  const pagePath = page?.screenPath;
  const screenPath = useCallback(
    () => pagePath ?? (CARD_PAGES.test(pathname) ? `${pathname}${window.location.search}` : pathname),
    [pagePath, pathname],
  );
  // Ava puts a launch card on screen: the page moves under her, and from her own page she comes to the side.
  const goTo = useCallback(
    (href: string) => {
      requestAvaOpen();
      router.push(href);
    },
    [router],
  );
  const talking = useRef(false);
  const spoken = useCallback(() => talking.current, []);
  const convo = useAgentConversation({
    authHeaders,
    spoken,
    screenPath,
    onGo: goTo,
    defaultCoach: agent?.coach ?? null,
    onWrote: refresh,
    onTool: avaUsedTool,
    // On the Blueprint she moves the document; elsewhere she leaves a link.
    onShow: page ? showOnPage : undefined,
  });

  // Each finished turn: BCA's waiting work on the page loads again.
  const wasStreaming = useRef(false);
  useEffect(() => {
    if (wasStreaming.current && !convo.streaming) bumpAvaTurns();
    wasStreaming.current = convo.streaming;
  }, [convo.streaming]);

  // BCA opened another coach's Blueprint: a chat about the last coach stays in History, a new one starts.
  // Only on moving to another coach, so an older chat opened from History stays open.
  const { chatId, coach: chatCoach, newChat, openChat } = convo;
  const pageCoachId = page?.coach?.id ?? null;
  const lastPageCoach = useRef(pageCoachId);
  useEffect(() => {
    if (lastPageCoach.current === pageCoachId) return;
    lastPageCoach.current = pageCoachId;
    if (agent?.mode === "admin" && pageCoachId && chatId && chatCoach && chatCoach.id !== pageCoachId) newChat();
  }, [agent?.mode, pageCoachId, chatId, chatCoach, newChat]);

  // Check fit, Ask Ava on Contacts: a new chat about those people, not the one left open.
  const { newChatAbout } = convo;
  const askedAbout = useAvaAskedAbout();
  const aboutSeen = useRef(askedAbout);
  useEffect(() => {
    // Mid-reply: wait, or the rest of that reply lands in the new chat.
    if (!askedAbout || aboutSeen.current === askedAbout || convo.streaming) return;
    aboutSeen.current = askedAbout;
    keepChat(null);
    setDraft("");
    newChatAbout(askedAbout);
  }, [askedAbout, convo.streaming, newChatAbout]);

  // Keep which chat is open; a new chat (not the empty start of a page load) forgets it.
  const hadChat = useRef(false);
  useEffect(() => {
    if (chatId || hadChat.current) keepChat(chatId);
    hadChat.current = Boolean(chatId);
  }, [chatId]);
  const resumed = useRef<Promise<unknown> | null>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    void (async () => {
      const headers = await authHeaders();
      if (!headers) return;
      // After a refresh: the chat that was open comes back before she shows, so it never flashes a new one.
      const kept = keptChat();
      resumed.current ??= kept ? openChat(kept, { quiet: true }).catch(() => false) : Promise.resolve();
      const [res] = await Promise.all([fetch("/api/agent/status", { headers }).catch(() => null), resumed.current]);
      const body = res?.ok
        ? ((await res.json().catch(() => null)) as {
            enabled?: boolean;
            mode?: AgentMode;
            coach?: AgentCoach | null;
          } | null)
        : null;
      if (live) setAgent(body?.enabled && body.mode ? { mode: body.mode, coach: body.coach ?? null } : { mode: "coach", coach: null });
    })();
    return () => {
      live = false;
    };
  }, [active, authHeaders, openChat]);

  const historyCoachId = agent?.mode === "admin" ? (page?.coach?.id ?? null) : null;
  const bcaChatsOnly = Boolean(page?.bcaChatsOnly);
  const loadChats = useCallback(() => {
    let live = true;
    void (async () => {
      const headers = await authHeaders();
      if (!headers) return;
      // BCA on a coach's Blueprint: every chat about that coach, theirs marked Coach.
      const forCoach = historyCoachId ? `?coach=${encodeURIComponent(historyCoachId)}${bcaChatsOnly ? "&bca=1" : ""}` : "";
      const res = await fetch(`/api/agent/chats${forCoach}`, { headers }).catch(() => null);
      const body = res?.ok
        ? ((await res.json().catch(() => null)) as {
            chats?: AgentChatSummary[];
          } | null)
        : null;
      if (live) setChats(body?.chats ?? []);
    })();
    return () => {
      live = false;
    };
  }, [authHeaders, historyCoachId, bcaChatsOnly]);

  /** Pin, unpin or rename one of your chats, then refresh the list. */
  const updateChat = useCallback(
    async (id: string, change: { title?: string; pinned?: boolean }) => {
      const headers = await authHeaders();
      if (!headers) return false;
      const res = await fetch(`/api/agent/chats/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(change),
      }).catch(() => null);
      if (!res?.ok) return false;
      if (change.title && convo.chatId === id) convo.setTitle(change.title);
      loadChats();
      return true;
    },
    [authHeaders, convo, loadChats],
  );

  /** Delete one of your chats; if it is the open one, start a new chat. */
  const deleteChat = useCallback(
    async (id: string) => {
      const headers = await authHeaders();
      if (!headers) return false;
      const res = await fetch(`/api/agent/chats/${encodeURIComponent(id)}`, { method: "DELETE", headers }).catch(() => null);
      if (!res?.ok) return false;
      if (convo.chatId === id) convo.newChat();
      loadChats();
      return true;
    },
    [authHeaders, convo, loadChats],
  );

  // Fetched again whenever a conversation starts or gets its title.
  useEffect(() => (active ? loadChats() : undefined), [active, loadChats, convo.chatId, convo.title]);

  const transcribe = useCallback(
    async (blob: Blob): Promise<string | null> => {
      const headers = await authHeaders();
      if (!headers) throw new Error("Please sign in again.");
      return transcribeBlob(blob, headers);
    },
    [authHeaders],
  );

  const speak = useCallback(
    async (text: string): Promise<Blob | null> => {
      const headers = await authHeaders();
      const res = headers ? await fetch("/api/agent/speak", { method: "POST", headers, body: JSON.stringify({ text }) }) : null;
      return res?.ok ? res.blob() : null;
    },
    [authHeaders],
  );
  const listenToken = useCallback(async (): Promise<string> => {
    const headers = await authHeaders();
    if (!headers) throw new Error("Please sign in again.");
    const res = await fetch("/api/agent/listen", { method: "POST", headers }).catch(() => null);
    if (!res) throw new Error("No connection. Check your internet and try again.");
    const body = (await res.json().catch(() => null)) as { token?: string; error?: string } | null;
    if (!res.ok || !body?.token) throw new Error(body?.error || "Talking isn't working right now. Please type instead.");
    return body.token;
  }, [authHeaders]);
  const talk = useAvaTalk({ items: convo.items, streaming: convo.streaming, listenToken, send: convo.send, speak });
  useEffect(() => {
    talking.current = talk.state !== "off";
  }, [talk.state]);

  const mode = agent?.mode ?? "coach";
  const admin = mode === "admin";
  const first = profile?.first_name?.trim() || profile?.full_name?.split(/\s+/)[0] || "";
  /** Working for BCA, not looking at a coach's own view. */
  const forBca = admin && pathname.startsWith("/admin");
  const subtitle = admin ? `BCA · ${convo.coach ? `Working on ${convo.coach.name}` : `On ${screen.label}`}` : `On ${screen.label}`;

  const send = convo.send;
  const starters = useMemo<AvaStarterSpec[]>(() => {
    if (page?.starters.length) {
      return page.starters.map((starter) => ({
        key: starter.key,
        label: starter.label,
        primary: starter.primary,
        onPick: () => (starter.call ? avaPageHandlers().onCall?.() : starter.prompt ? void send(starter.prompt) : undefined),
      }));
    }
    const here = pageStarter(pathname);
    const prompts = [...(here ? [here] : []), ...(forBca ? BCA_STARTERS : STARTERS).filter((prompt) => prompt !== here)].slice(0, 4);
    return prompts.map((prompt, i) => ({
      key: prompt,
      label: prompt,
      primary: i === 0,
      onPick: () => void send(prompt),
    }));
  }, [send, pathname, page, forBca]);

  /** What a new chat about picked people shows: what to tell her, and the usual check in one tap. */
  const picked = convo.people;
  const task = useMemo(() => {
    if (!picked) return null;
    const n = picked.itemIds.length;
    return {
      title: "Who's a good fit?",
      line: `Tell me who to mark good and who to mark bad, and any tags you want. I'll go through ${n === 1 ? "the 1 person" : `the ${n.toLocaleString()} people`} on the ${picked.listName} tab.`,
      starter: { key: "usual", label: "Use my Ideal Client", primary: true, onPick: () => void send("Check them against my Ideal Client.") },
    };
  }, [picked, send]);

  const moreIdeas = useMemo(
    () =>
      MORE_IDEAS.map((g) => ({
        group: g.group,
        starters: g.prompts.map<AvaStarterSpec>((prompt) => ({ key: prompt, label: prompt, onPick: () => void send(prompt) })),
      })),
    [send],
  );

  return {
    agent,
    task,
    moreIdeas,
    convo,
    chats,
    loadChats,
    updateChat,
    deleteChat,
    transcribe,
    talk,
    starters,
    subtitle,
    admin,
    first,
    greeting: page?.greeting ?? (first ? `Hi ${first}, I'm Ava` : "Hi, I'm Ava"),
    intro:
      page?.intro ??
      (forBca
        ? "I can see every coach's launch. Ask me what to focus on, or go through the cards with me: say the change and I'll make it while you read the next one."
        : "I find prospects, build lists, set up campaigns and write your messages from your Blueprint. Anything that sends, spends money or removes people waits for your OK."),
    /** BCA on a coach's Blueprint page: her panel offers the slot for waiting work. */
    bcaWork: Boolean(page?.bcaWork),
    placeholder: task ? "e.g. Manufacturing is good, print is bad" : "Ask Ava, or tell her what to do",
    draft,
    setDraft,
  };
}

export type AvaSession = ReturnType<typeof useAvaSessionState>;

const AvaSessionContext = createContext<{ session: AvaSession; activate: () => void } | null>(null);

/** Holds Ava's one conversation for the app. Nothing loads until Ava is first opened. */
export function AvaSessionProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const session = useAvaSessionState(active);
  const activate = useCallback(() => setActive(true), []);
  const value = useMemo(() => ({ session, activate }), [session, activate]);
  return <AvaSessionContext.Provider value={value}>{children}</AvaSessionContext.Provider>;
}

/** The shared Ava conversation. Mounting a component that uses it wakes Ava up. */
export function useAvaSession(): AvaSession {
  const ctx = useContext(AvaSessionContext);
  if (!ctx) throw new Error("useAvaSession needs AvaSessionProvider (the coach and admin layouts have it)");
  const { activate } = ctx;
  useEffect(() => activate(), [activate]);
  return ctx.session;
}
