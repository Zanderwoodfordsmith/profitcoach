"use client";

import { useEffect, useState } from "react";

import { SupportChatThread } from "@/components/support/SupportChatBubbles";
import { threadForBlueprintSection } from "@/lib/launch/threads";
import { blueprintPage, sectionByKey, type SectionRef } from "@/lib/practiceKnowledge/blueprint";
import { commentPage } from "@/lib/practiceKnowledge/pageChat";
import type { SectionComment } from "@/lib/practiceKnowledge/sectionCommentTypes";
import { JobStatusCircle } from "@/components/jobs/jobParts";
import {
  SUPPORT_STATUS_JOB,
  type SupportReply,
  type SupportTicketStatus,
} from "@/lib/support/tickets";
import type { LaunchProgress } from "@/lib/launch/progress";
import { supabaseClient } from "@/lib/supabaseClient";

/** Conversation pieces shared by the Blueprint Jobs pages: faces, statuses, and Blueprint comments filed by thread. */

function initialsFromLabel(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export type ThreadActivity = {
  count: number;
  lastAt: string | null;
  people: { id: string; label: string; avatarUrl: string | null }[];
};

export function TinyAvatar({ label, avatarUrl }: { label: string; avatarUrl: string | null }) {
  return avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarUrl}
      alt=""
      title={label}
      referrerPolicy="no-referrer"
      className="h-5 w-5 rounded object-cover ring-2 ring-white"
    />
  ) : (
    <span
      title={label}
      className="flex h-5 w-5 items-center justify-center rounded bg-slate-200 text-[9px] font-semibold text-slate-700 ring-2 ring-white"
    >
      {initialsFromLabel(label)}
    </span>
  );
}

/** Thread activity with the thread's Blueprint comments added in. */
export function withBlueprintActivity(
  activity: ThreadActivity | undefined,
  comments: SupportReply[] | undefined
): ThreadActivity | undefined {
  if (!comments?.length) return activity;
  const merged: ThreadActivity = {
    count: (activity?.count ?? 0) + comments.length,
    lastAt: activity?.lastAt ?? null,
    people: [...(activity?.people ?? [])],
  };
  for (const c of [...comments].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))) {
    if (!merged.lastAt || c.created_at > merged.lastAt) merged.lastAt = c.created_at;
    if (merged.people.length < 3 && !merged.people.some((p) => p.id === c.created_by)) {
      merged.people.push({
        id: c.created_by,
        label: c.author?.full_name ?? "?",
        avatarUrl: c.author?.avatar_url ?? null,
      });
    }
  }
  return merged;
}

/**
 * A coach's Blueprint comments, filed under the launch thread their section
 * belongs to, shaped like support replies so threads can show them in order.
 * They stay stored with the Blueprint; each links back to its section.
 */
export function useBlueprintComments(
  coachId: string | null,
  refreshKey: number,
  sectionHref: (ref: SectionRef, key: string, coachId: string) => string
) {
  const [byThread, setByThread] = useState<Record<string, SupportReply[]>>({});
  useEffect(() => {
    setByThread({});
    if (!coachId) return;
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token || cancelled) return;
      // Admins read a coach's comments by naming them; a coach only ever gets their own.
      const res = await fetch("/api/coach/practice/comments", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "x-impersonate-coach-id": coachId,
        },
      }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { comments?: SectionComment[] } | null;
      if (cancelled || !body?.comments) return;
      const next: Record<string, SupportReply[]> = {};
      for (const c of body.comments) {
        const ref = sectionByKey(c.section_key);
        (next[threadForBlueprintSection(c.section_key)] ??= []).push({
          id: `blueprint:${c.id}`,
          created_at: c.created_at,
          report_id: "",
          created_by: c.author_id ?? `ava:${c.author_side}`,
          body: c.body,
          community_comment_id: null,
          edited_at: c.updated_at,
          // Ava's comments show her icon, like her messages in the chat.
          as_ava: c.author_side === "ava",
          author: {
            id: c.author_id ?? "ava",
            full_name: c.author_name,
            first_name: null,
            last_name: null,
            avatar_url: c.author_avatar_url,
            role: c.author_side === "coach" ? "coach" : "admin",
          },
          origin: {
            // The page, not the part (5 Nov): one chat per page now.
            label: `Blueprint · ${blueprintPage(commentPage(c.section_key) ?? "")?.title ?? "chat"}`,
            href: ref ? sectionHref(ref, c.section_key, coachId) : null,
          },
        });
      }
      setByThread(next);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sectionHref is a plain helper
  }, [coachId, refreshKey]);
  return byThread;
}

/** One coach's launch jobs (admin only: it reads their Blueprint and Getting live). */
export function useLaunchProgress(coachId: string | null, refreshKey: number) {
  // Kept with the coach it belongs to, so switching coach never shows the last one's jobs.
  const [loaded, setLoaded] = useState<{ coachId: string; progress: LaunchProgress } | null>(null);
  useEffect(() => {
    if (!coachId) return;
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token || cancelled) return;
      const res = await fetch(`/api/admin/launch/progress?coachId=${encodeURIComponent(coachId)}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { progress?: LaunchProgress } | null;
      if (!cancelled && body?.progress) setLoaded({ coachId, progress: body.progress });
    })();
    return () => {
      cancelled = true;
    };
  }, [coachId, refreshKey]);
  return loaded && loaded.coachId === coachId ? loaded.progress : {};
}

/** Blueprint comments already filed under a thread nobody has written in yet. */
export function BlueprintCommentsBlock({ comments, audience }: { comments: SupportReply[]; audience: "admin" | "coach" }) {
  if (comments.length === 0) return null;
  return (
    <div className="pt-2">
      <h3 className="px-3 pb-1.5 text-kicker font-semibold uppercase tracking-wide text-slate-400">
        {audience === "coach" ? "From your Blueprint" : "From the Blueprint"}
      </h3>
      <SupportChatThread layout="slack" replies={comments} viewerId={null} perspective={audience === "coach" ? "member" : "admin"} />
    </div>
  );
}

/** A one-off message's status: the jobs' own circle and words (11 Nov). */
export function MessageStatusCircle({
  status,
  audience,
}: {
  status: SupportTicketStatus;
  audience: "admin" | "coach";
}) {
  return <JobStatusCircle status={SUPPORT_STATUS_JOB[status]} audience={audience} />;
}
