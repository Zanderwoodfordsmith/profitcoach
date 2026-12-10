import { stripEmailQuotedReply } from "./ingestEmailReply";

/**
 * Which chats Ava may close because the coach only said thanks (job 364).
 * Plain rules here; Ava's own read of the words is in thankYouClose.ts.
 */

export type ThanksTicket = {
  created_by: string | null;
  source: string;
  created_by_admin?: string | null;
};

export type ThanksReply = {
  id: string;
  created_by: string | null;
  body: string;
  as_ava?: boolean | null;
  media?: unknown;
  seen_reaction?: string | null;
  seen_at?: string | null;
  unipile_email_id?: string | null;
  bird_message_id?: string | null;
  ava_thanks_check?: string | null;
};

/** Longer than this is more than a thank-you: left for BCA. */
export const THANKS_MAX_CHARS = 200;

const THANKS_WORD =
  /\b(thanks|thank\s*you|thankyou|thx|cheers|ta|appreciated|appreciate it|much appreciated)\b/i;

/** As the status trigger reads it: the ticket's coach, or anything that came in by email. */
export function fromCoach(ticket: ThanksTicket, reply: ThanksReply): boolean {
  if (reply.as_ava) return false;
  if (ticket.created_by && reply.created_by === ticket.created_by) return true;
  return Boolean(reply.unipile_email_id || reply.bird_message_id);
}

/** The coach's own words, without the quoted email under them. */
export function ownWords(body: string): string {
  let text = stripEmailQuotedReply(body);
  // "On Wed, 9 Dec … Support <\nsupport@…> wrote:" can wrap onto two lines.
  const wrapped = text.search(/\n\s*On [\s\S]{0,200}?wrote:/i);
  if (wrapped > 0) text = text.slice(0, wrapped);
  return text.trim();
}

function hasMedia(media: unknown): boolean {
  return Array.isArray(media) ? media.length > 0 : Boolean(media);
}

export type ThanksCandidate = {
  reply: ThanksReply;
  /** The coach's words. */
  text: string;
  /** What BCA said just before. */
  bcaReply: ThanksReply | null;
};

export type ThanksVerdict =
  | { kind: "ask"; candidate: ThanksCandidate }
  | { kind: "keep"; reply: ThanksReply }
  | { kind: "none" };

/**
 * Looks at the last message only. Ava asks herself about it when it's a short
 * thank-you from the coach straight after BCA answered. It's kept open
 * without asking when it's a thank-you with a question mark, a picture or too
 * many words. Never on the coach's first message, so "Thanks for your help"
 * opening a chat is always left for BCA.
 */
export function thanksVerdict(ticket: ThanksTicket, replies: ThanksReply[]): ThanksVerdict {
  const last = replies[replies.length - 1];
  if (!last || !fromCoach(ticket, last)) return { kind: "none" };
  if (last.ava_thanks_check || last.seen_at || last.seen_reaction) return { kind: "none" };

  const before = replies[replies.length - 2] ?? null;
  const bcaSpokeLast = before
    ? !fromCoach(ticket, before)
    : ticket.source === "admin_created" || Boolean(ticket.created_by_admin);
  if (!bcaSpokeLast) return { kind: "none" };

  const text = ownWords(last.body);
  if (!text || !THANKS_WORD.test(text)) return { kind: "none" };
  if (text.includes("?") || text.length > THANKS_MAX_CHARS || hasMedia(last.media)) {
    return { kind: "keep", reply: last };
  }
  return { kind: "ask", candidate: { reply: last, text, bcaReply: before } };
}
