"use client";

import { Mail, MonitorSmartphone, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { JobStatusCircle } from "@/components/jobs/jobParts";
import { CoachSwitcher, type CoachOptionLite } from "@/components/support/CoachSwitcher";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { supabaseClient } from "@/lib/supabaseClient";
import {
  SUPPORT_STATUS_ADMIN_LABELS,
  SUPPORT_STATUS_JOB,
  type SupportTicketStatus,
} from "@/lib/support/tickets";

/**
 * Timeline view (11 Dec, trial beside By coach): one coach's chats as a
 * channel of rows. Each chat is one post (who started it, when, its
 * title) with its replies folded under "N replies"; click it to open the
 * thread on the right and reply there. Day dividers between days, oldest at
 * the top. Announcements aren't counted. A WhatsApp chat is one long thread per
 * phone: it's pinned as a chip at the top, each past conversation in it (a new
 * one after 3 quiet days) is a small centred line on the day it started, and
 * the current one is a full row on the day the coach last wrote there.
 */

export type TimelineChat = {
  id: string;
  ticketNumber: number;
  title: string;
  source: string;
  createdAt: string;
  openerLabel: string;
  openerAvatarUrl: string | null;
  /** WhatsApp only: whose phone (Zander, Pam). */
  phoneOwner: string | null;
  needsUs: boolean;
  done: boolean;
  /** As the inbox shows it (BCA to do, In progress, Needs coach, Coach review, Done). */
  status: SupportTicketStatus;
  /** Who it's assigned to (Zander, Pam). */
  owner: { label: string; avatarUrl: string | null } | null;
};

type Way = "WhatsApp" | "Email" | "App";

type Author = { id: string; role: string | null; first_name: string | null; full_name: string | null; avatar_url: string | null };

type ReplyRow = {
  report_id: string;
  created_at: string;
  body: string | null;
  as_ava: boolean | null;
  author: Author | Author[] | null;
};

type Face = { key: string; label: string; avatarUrl: string | null };

type ChatSummary = { count: number; lastAt: string | null; faces: Face[] };

/** One row: a chat, or one WhatsApp conversation inside a chat. */
type Item = TimelineChat & {
  key: string;
  summary: ChatSummary;
  /** A past WhatsApp conversation: a small centred line. */
  messages: boolean;
  /** The current WhatsApp conversation: a full row, counted in messages. */
  live: boolean;
};

const WHATSAPP_QUIET_DAYS = 3;

const NO_REPLIES: ReplyRow[] = [];

function sourceWay(source: string): Way {
  if (source === "whatsapp") return "WhatsApp";
  if (source === "email_inbox") return "Email";
  return "App";
}

function WayIcon({ way }: { way: Way }) {
  if (way === "WhatsApp") return <WhatsAppIcon className="h-3 w-3 shrink-0 text-emerald-600" />;
  const Icon = way === "Email" ? Mail : MonitorSmartphone;
  const tone = way === "Email" ? "text-sky-600" : "text-slate-400";
  return <Icon className={`h-3 w-3 shrink-0 ${tone}`} aria-label={way} />;
}

function initials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function Avatar({ label, url, size, square }: { label: string; url: string | null; size: "lg" | "sm" | "xs"; square?: boolean }) {
  const box = size === "xs"
    ? "h-5 w-5 text-[0.55rem] rounded-full"
    : square
    ? size === "lg"
      ? "h-9 w-9 text-caption rounded-md"
      : "h-6 w-6 text-[0.6rem] rounded-md"
    : size === "lg"
      ? "h-8 w-8 text-caption rounded-full"
      : "h-6 w-6 text-[0.6rem] ring-2 ring-white rounded-full";
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" title={label} referrerPolicy="no-referrer" className={`${box} shrink-0 object-cover`} />;
  }
  return (
    <span title={label} className={`${box} flex shrink-0 items-center justify-center bg-slate-200 font-semibold text-slate-700`}>
      {initials(label)}
    </span>
  );
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** The divider: "Thu 10 Dec · 1d", the days only for the last 30. */
function dividerLabel(iso: string): string {
  const day = new Date(iso);
  const today = new Date();
  const days = Math.round(
    (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())) /
      86_400_000
  );
  const ago = days <= 0 ? "today" : days <= 30 ? `${days}d` : "";
  return ago ? `${dayLabel(iso)} · ${ago}` : dayLabel(iso);
}

/** Whose phone, in their colour: Pam pink (as in the inbox), everyone else BCA blue. */
function ownerTone(owner: string | null): string {
  return owner?.toLowerCase() === "pam" ? "text-[#9d2b85]" : "text-sky-700";
}

/** Titles start with a capital, whatever the coach typed. */
function capitalise(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function CoachTimeline({
  coach,
  coachOptions,
  onPickCoach,
  onNewChat,
  chats,
  selectedChatId,
  onOpenChat,
}: {
  coach: CoachOptionLite;
  coachOptions: CoachOptionLite[];
  onPickCoach: (key: string) => void;
  /** Start a new chat with this coach (null for a guest with no account). */
  onNewChat: (() => void) | null;
  chats: TimelineChat[];
  selectedChatId: string | null;
  onOpenChat: (chatId: string) => void;
}) {
  const coachLabel = coach.label;
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const idsKey = chats.map((c) => c.id).sort().join(",");
  // What's loaded, and for which chats: another coach's list reads as still loading.
  const [loaded, setLoaded] = useState<{ key: string; replies: ReplyRow[]; error: string | null } | null>(null);
  const replies = !idsKey ? NO_REPLIES : loaded?.key === idsKey ? loaded.replies : null;
  const error = loaded?.key === idsKey ? loaded.error : null;

  useEffect(() => {
    let cancelled = false;
    const ids = idsKey ? idsKey.split(",") : [];
    if (ids.length === 0) return;
    void (async () => {
      const { data, error: err } = await supabaseClient
        .from("community_feedback_replies")
        .select("report_id, created_at, body, as_ava, author:profiles!created_by ( id, role, first_name, full_name, avatar_url )")
        .in("report_id", ids)
        .eq("broadcast", false)
        .order("created_at", { ascending: true })
        .limit(2000);
      if (cancelled) return;
      setLoaded({ key: idsKey, replies: (data ?? []) as ReplyRow[], error: err?.message ?? null });
    })();
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  const items = useMemo((): Item[] => {
    const byChat = new Map<string, ReplyRow[]>();
    for (const r of replies ?? []) byChat.set(r.report_id, [...(byChat.get(r.report_id) ?? []), r]);
    const authorOf = (r: ReplyRow) => (Array.isArray(r.author) ? r.author[0] ?? null : r.author);
    const face = (r: ReplyRow): Face => {
      const a = authorOf(r);
      return {
        key: r.as_ava ? "ava" : a?.id ?? "unknown",
        label: r.as_ava ? "Ava" : a?.full_name?.trim() || a?.first_name?.trim() || coachLabel,
        avatarUrl: r.as_ava ? null : a?.avatar_url?.trim() || null,
      };
    };
    const summarise = (list: ReplyRow[]): ChatSummary => {
      const faces: Face[] = [];
      for (const r of list) {
        const f = face(r);
        if (!faces.some((x) => x.key === f.key)) faces.push(f);
      }
      return { count: list.length, lastAt: list.at(-1)?.created_at ?? null, faces };
    };
    const out: Item[] = [];
    for (const chat of chats) {
      const list = byChat.get(chat.id) ?? [];
      if (chat.source !== "whatsapp" || list.length === 0) {
        out.push({ ...chat, key: chat.id, summary: summarise(list), messages: false, live: false });
        continue;
      }
      // Split the phone's one long thread wherever it went quiet for 3 days.
      const parts: ReplyRow[][] = [];
      for (const r of list) {
        const last = parts.at(-1)?.at(-1);
        if (last && Date.parse(r.created_at) - Date.parse(last.created_at) <= WHATSAPP_QUIET_DAYS * 86_400_000) {
          parts.at(-1)!.push(r);
        } else {
          parts.push([r]);
        }
      }
      parts.forEach((part, i) => {
        if (i === parts.length - 1) return;
        const first = part.find((r) => r.body?.trim()) ?? part[0];
        const opener = face(part[0]);
        out.push({
          ...chat,
          key: `${chat.id}:${i}`,
          createdAt: part[0].created_at,
          title: first.body?.replace(/\s+/g, " ").trim().slice(0, 140) || chat.title,
          openerLabel: opener.label,
          openerAvatarUrl: opener.avatarUrl,
          needsUs: false,
          done: false,
          summary: summarise(part),
          messages: true,
          live: false,
        });
      });
      // The current conversation: a full row on the day the coach last wrote (ours if they never have).
      const current = parts.at(-1)!;
      const fromCoach = (r: ReplyRow) => !r.as_ava && authorOf(r)?.role !== "admin";
      const lastCoach = [...list].reverse().find(fromCoach) ?? list.at(-1)!;
      const said = [...list].reverse().find((r) => fromCoach(r) && r.body?.trim()) ?? lastCoach;
      const who = face(lastCoach);
      out.push({
        ...chat,
        key: `${chat.id}:live`,
        createdAt: lastCoach.created_at,
        title: said.body?.replace(/\s+/g, " ").trim().slice(0, 140) || chat.title,
        openerLabel: who.label,
        openerAvatarUrl: who.avatarUrl,
        summary: summarise(current),
        messages: false,
        live: true,
      });
    }
    return out.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }, [replies, chats, coachLabel]);

  // The row last clicked; before any click, the newest row of the chat open on the right.
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const fallbackKey = [...items].reverse().find((it) => it.id === selectedChatId)?.key ?? null;
  const pickedRow =
    pickedKey && (pickedKey === `${selectedChatId}:chip` || items.some((it) => it.key === pickedKey && it.id === selectedChatId))
      ? pickedKey
      : fallbackKey;
  function open(item: Item) {
    setPickedKey(item.key);
    onOpenChat(item.id);
  }

  useEffect(() => {
    if (replies) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [replies, idsKey]);

  const needsUsCount = chats.filter((c) => c.needsUs).length;
  const whatsAppChats = chats.filter((c) => c.source === "whatsapp");

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-3">
        <div className="min-w-0 flex-1">
          <CoachSwitcher
            current={coach}
            options={coachOptions}
            onPick={onPickCoach}
            subtitle={`${chats.length} chat${chats.length === 1 ? "" : "s"}${
              needsUsCount ? ` · ${needsUsCount} need${needsUsCount === 1 ? "s" : ""} us` : " · nothing waiting on us"
            }`}
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {whatsAppChats.length ? (
            <>
              {whatsAppChats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setPickedKey(`${c.id}:chip`);
                    onOpenChat(c.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    pickedRow === `${c.id}:chip` ? "border-sky-300 bg-sky-50 text-sky-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  } ${c.done ? "opacity-60" : ""}`}
                >
                  <WhatsAppIcon className="h-3 w-3 text-emerald-600" />
                  <span className={c.phoneOwner ? ownerTone(c.phoneOwner) : ""}>{c.phoneOwner ?? "WhatsApp"}</span>
                  {c.needsUs ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Needs us" /> : null}
                </button>
              ))}
            </>
          ) : null}
          {onNewChat ? (
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              New chat
            </button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2">
        {error ? <p className="px-5 py-2 text-xs text-rose-700">{error}</p> : null}
        {!replies ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading…</p>
        ) : (
          <ol>
            {items.map((chat, i) => {
              const s = chat.summary;
              const prevRow = items.slice(0, i).reverse().find((it) => !it.messages);
              const newDay = !chat.messages && (!prevRow || dayLabel(prevRow.createdAt) !== dayLabel(chat.createdAt));
              const picked = chat.key === pickedRow;
              const countWord = s.count === 1 ? "reply" : "replies";
              return (
                <li key={chat.key}>
                  {chat.messages ? (
                    <div className="my-1.5 flex justify-center px-5">
                      <button
                        type="button"
                        onClick={() => open(chat)}
                        className={`flex w-56 max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-left text-caption ${
                          picked ? "bg-sky-50 text-sky-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        }`}
                      >
                        <WhatsAppIcon className="h-3 w-3 shrink-0 text-emerald-600" />
                        <span className="w-11 shrink-0 tabular-nums">{shortDay(chat.createdAt)}</span>
                        <span className="w-12 shrink-0 font-medium">
                          <span className={ownerTone(chat.phoneOwner)}>{chat.phoneOwner ?? "WhatsApp"}</span>
                        </span>
                        <span className="truncate">
                          {s.count} {countWord}
                        </span>
                        {chat.needsUs ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" title="Needs us" /> : null}
                      </button>
                    </div>
                  ) : null}
                  {chat.messages ? null : newDay ? (
                    <div className="relative my-3 flex items-center justify-center" role="separator">
                      <span className="absolute inset-x-0 top-1/2 border-t border-slate-200" aria-hidden />
                      <span className="relative rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-semibold text-slate-700">
                        {dividerLabel(chat.createdAt)}
                      </span>
                    </div>
                  ) : null}
                  {chat.messages ? null : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => open(chat)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        open(chat);
                      }
                    }}
                    className={`flex cursor-pointer items-center gap-2 px-5 py-2 ${
                      picked ? "bg-sky-50" : "hover:bg-slate-50"
                    } ${chat.done && !picked ? "opacity-60" : ""}`}
                  >
                    <span title={SUPPORT_STATUS_ADMIN_LABELS[chat.status]} className="flex shrink-0">
                      <JobStatusCircle status={SUPPORT_STATUS_JOB[chat.status]} audience="admin" className="h-3.5 w-3.5" />
                    </span>
                    <span className="w-8 shrink-0 text-caption tabular-nums text-slate-400">#{chat.ticketNumber}</span>
                    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-slate-900">
                      <span className="flex w-5 shrink-0 justify-center" title={chat.owner ? `Assigned to ${chat.owner.label}` : undefined}>
                        {chat.owner ? <Avatar label={chat.owner.label} url={chat.owner.avatarUrl} size="xs" /> : null}
                      </span>
                      <span className="truncate font-medium">{capitalise(chat.title)}</span>
                      <WayIcon way={sourceWay(chat.source)} />
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="w-[4.5rem] text-right text-xs font-semibold text-sky-700">
                        {s.count > 0 ? `${s.count} ${countWord}` : <span className="font-normal text-slate-400">No replies</span>}
                      </span>
                    </div>
                  </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
