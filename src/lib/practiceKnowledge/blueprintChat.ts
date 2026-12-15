import { blueprintPage } from "./blueprint";
import { commentPage } from "./pageChat";
import type { CommentAuthorSide, CommentReads } from "./sectionCommentTypes";

/**
 * The Blueprint chat (15 Dec, job 430): one Support chat per coach for their
 * whole Blueprint. Every message on a Blueprint page is a reply in it, with
 * its page chat key ("market:chat"), so BCA sees it in the Support inbox with
 * a number, grouped by page, and the coach still just sees the chat beside
 * each page. Stored as community_feedback_reports.topic "blueprint".
 */
export const BLUEPRINT_CHAT_TOPIC = "blueprint";
export const BLUEPRINT_CHAT_TITLE = "Blueprint";
export const BLUEPRINT_CHAT_HINT =
  "Every message on this coach's Blueprint pages, by page. The coach sees each page's messages beside that page.";

export function isBlueprintChat(topic: string | null | undefined): boolean {
  return topic === BLUEPRINT_CHAT_TOPIC;
}

/** Who wrote a message in the Blueprint chat, as the page chat names the sides. */
export function replySide(reply: { as_ava?: boolean | null; created_by: string | null }, coachId: string): CommentAuthorSide {
  if (reply.as_ava) return "ava";
  return reply.created_by === coachId ? "coach" : "bca";
}

export type BlueprintChatPage = { slug: string; label: string; href: string };

/** The page a Blueprint chat message is on: its name, and where BCA opens it with its chat. */
export function blueprintChatPage(sectionKey: string | null | undefined, coachId: string): BlueprintChatPage | null {
  const slug = sectionKey ? commentPage(sectionKey) : null;
  const page = slug ? blueprintPage(slug) : null;
  if (!slug || !page) return null;
  return { slug, label: page.title, href: `/admin/blueprint/coach/${slug}?coach=${encodeURIComponent(coachId)}` };
}

/**
 * Where BCA's Support read mark on the Blueprint chat goes, so it agrees with
 * the page chats: just before the oldest coach message BCA hasn't opened on its
 * page, or now when every page is read.
 */
export function adminReadCursor(
  comments: { section_key: string; author_side: CommentAuthorSide; created_at: string }[],
  reads: CommentReads,
  now: string
): string {
  let oldest: number | null = null;
  for (const c of comments) {
    if (c.author_side !== "coach") continue;
    const readAt = reads[c.section_key];
    const at = Date.parse(c.created_at);
    if (readAt && at <= Date.parse(readAt)) continue;
    if (oldest === null || at < oldest) oldest = at;
  }
  return oldest === null ? now : new Date(oldest - 1).toISOString();
}
