import { getPublicAppBaseUrl } from "@/lib/appBaseUrl";
import { BCA_SUPPORT_EMAIL } from "@/config/businessContact";
import { parseStoredCommunityPostMedia, type CommunityPostMediaItem } from "@/lib/communityPostMedia";
import { getSupportMailboxAccount } from "@/lib/support/mailbox";
import { supportMarkdownToEmailInnerHtml } from "@/lib/support/supportMessageHtml";
import { supportComposerFallbackBody, supportReplyBodyForEmail } from "@/lib/support/supportTicketMedia";
import { sendCoachMessageOnWhatsApp } from "@/lib/support/whatsapp";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isUnipileConfigured, sendUnipileEmail } from "@/lib/unipile/client";

import { blueprintPage } from "./blueprint";
import { commentPage } from "./pageChat";
import { addSectionComment, blueprintChatId, markCommentSent, unmarkCommentWhatsApp } from "./sectionComments";
import type { ScheduledComment } from "./sectionCommentTypes";

/**
 * Support's message tools on the Blueprint page chat (5 Nov): attachments,
 * BCA's "also send by email or WhatsApp" (9 Dec) and scheduled messages.
 */

/** Only files uploaded to our own storage bucket, the way the composer uploads them. */
export function commentMediaFromRequest(raw: unknown): CommunityPostMediaItem[] | { error: string } {
  if (raw == null) return [];
  const items = parseStoredCommunityPostMedia(raw) ?? [];
  const base = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/community-posts/`;
  const ours = (url: string | undefined) => !url || url.startsWith(base);
  if (items.some((item) => !ours(item.url) || !ours(item.poster))) {
    return { error: "That attachment could not be used." };
  }
  return items;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Which page the chat is on, and the link that opens it for the coach. */
function commentLink(sectionKey: string, request?: Request) {
  const slug = commentPage(sectionKey);
  const page = slug ? blueprintPage(slug) : null;
  const pageTitle = page?.title ?? "your Blueprint";
  // Lists and campaigns aren't Blueprint pages (7 Dec): their chat opens in Support.
  // A Blueprint page opens with its chat open, where the message is (9 Dec).
  const url = `${getPublicAppBaseUrl(request)}${page?.inApp ? "/coach/support" : `${page?.href ?? "/coach/blueprint"}?panel=chat`}`;
  const open = page?.inApp ? "Open the chat in Support" : `Open ${pageTitle} in your Blueprint`;
  const about = page?.inApp ? `About ${pageTitle}` : `About ${pageTitle} in your Blueprint`;
  return { page, pageTitle, url, open, about };
}

/** "Your Ideal Client", "Your LinkedIn Profile": a page title as the coach's own. */
function yours(title: string): string {
  return /^your /i.test(title) ? title : `Your ${title}`;
}

/**
 * The email for a Blueprint chat message (9 Dec): the message itself, a card
 * for the page it's about, one button that opens the page with its chat, and
 * the sender's name. Inline styles and tables, so it holds up in Gmail and Outlook.
 */
export function pageChatEmailHtml(input: { messageHtml: string; label: string; title: string; line: string; url: string; button: string; signature: string }): string {
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
  return `<div style="background:#f5f8fb;padding:28px 12px;font-family:${font};color:#0f172a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;">
<tr><td style="padding:18px 28px;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0c5290;">Business Coach Academy</td></tr>
<tr><td style="padding:28px 28px 20px;font-size:16px;line-height:1.6;color:#1e2f44;">${input.messageHtml}</td></tr>
<tr><td style="padding:0 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f7fc;border-left:3px solid #1a8fd4;border-radius:6px;">
<tr><td style="padding:14px 18px;">
<div style="font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#0c5290;">${escapeHtml(input.label)}</div>
<div style="margin-top:4px;font-size:17px;font-weight:600;color:#0f172a;">${escapeHtml(input.title)}</div>
${input.line ? `<div style="margin-top:2px;font-size:14px;line-height:1.5;color:#475569;">${escapeHtml(input.line)}</div>` : ""}
</td></tr>
</table>
</td></tr>
<tr><td style="padding:24px 28px 6px;"><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#0c5290;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:999px;">${escapeHtml(input.button)}</a></td></tr>
<tr><td style="padding:10px 28px 0;font-size:14px;line-height:1.5;color:#64748b;">Reply in the chat on the page and we see it straight away.</td></tr>
<tr><td style="padding:22px 28px 28px;font-size:15px;line-height:1.4;color:#0f172a;"><strong>${escapeHtml(input.signature)}</strong><br><span style="color:#64748b;">Business Coach Academy</span></td></tr>
</table>
</div>`;
}

/**
 * Send BCA's Blueprint chat message to the coach on WhatsApp too (9 Dec), from
 * the sender's phone, with a bold line saying which page it's about and the link.
 */
export async function whatsAppCoachAboutComment(input: {
  coachId: string;
  sectionKey: string;
  authorId: string;
  body: string;
  media: CommunityPostMediaItem[];
  request?: Request;
}): Promise<{ ok: true; fromName: string } | { ok: false; error: string }> {
  const { url, about } = commentLink(input.sectionKey, input.request);
  // "Sent a voice note" is only the app's label: on WhatsApp the voice note speaks for itself.
  const voiceOnly =
    input.media.some((item) => item.kind === "audio") &&
    input.body.trim() === supportComposerFallbackBody({ text: "", voice: true });
  const body = voiceOnly ? "" : input.body.trim();
  const text = [`*${about}*`, body, `See it in the app: ${url}`].filter(Boolean).join("\n\n");
  // The coach's answer on WhatsApp comes back to their Blueprint chat, on this page (16 Dec).
  const reportId = await blueprintChatId(input.coachId).catch(() => null);
  return sendCoachMessageOnWhatsApp({ coachId: input.coachId, adminId: input.authorId, text, media: input.media, reportId });
}

/**
 * BCA's message, also by email and on WhatsApp when asked. Marks the message
 * with how it went out. The message is saved already, whatever happens here.
 */
export async function sendCommentElsewhere(input: {
  coachId: string;
  commentId: string;
  sectionKey: string;
  authorId: string;
  body: string;
  media: CommunityPostMediaItem[];
  email: boolean;
  whatsapp: boolean;
  request?: Request;
}): Promise<{ comment: Awaited<ReturnType<typeof markCommentSent>>; emailed: string | null; whatsappFrom: string | null; errors: string[] }> {
  const errors: string[] = [];
  const failed = (err: unknown) => ({ ok: false as const, error: err instanceof Error ? err.message : "failed" });
  // Marked before it goes: WhatsApp echoes each message back within a second,
  // and an echo of an unmarked message is saved as a second copy.
  if (input.whatsapp) await markCommentSent(input.coachId, input.commentId, { whatsappWith: null }).catch(() => null);
  const [mail, wa] = await Promise.all([
    input.email ? emailCoachAboutComment(input).catch(failed) : Promise.resolve(null),
    input.whatsapp ? whatsAppCoachAboutComment(input).catch(failed) : Promise.resolve(null),
  ]);
  if (mail && !mail.ok) errors.push(`the email didn't go: ${mail.error}`);
  if (wa && !wa.ok) {
    errors.push(`WhatsApp didn't go: ${wa.error}`);
    await unmarkCommentWhatsApp(input.coachId, input.commentId);
  }
  const emailed = mail?.ok ? mail.emailed : null;
  const whatsappFrom = wa?.ok ? wa.fromName : null;
  const comment =
    emailed || wa?.ok
      ? await markCommentSent(input.coachId, input.commentId, {
          email: Boolean(emailed),
          ...(wa?.ok ? { whatsappWith: wa.fromName || null } : {}),
        })
      : null;
  return { comment, emailed, whatsappFrom, errors };
}

/** Email the coach that BCA wrote in their Blueprint chat, from the support mailbox. */
export async function emailCoachAboutComment(input: {
  coachId: string;
  sectionKey: string;
  authorId: string | null;
  body: string;
  media: CommunityPostMediaItem[];
  request?: Request;
  /** Ava's message after a release: the page is ready for them (subject and card say so). */
  ready?: boolean;
}): Promise<{ ok: true; emailed: string } | { ok: false; error: string }> {
  if (!isUnipileConfigured()) return { ok: false, error: "Email isn't set up (Unipile)." };
  const mailbox = await getSupportMailboxAccount();
  if (!mailbox) return { ok: false, error: "Connect the support mailbox (Admin → Support) before emailing coaches." };
  if (mailbox.status && mailbox.status !== "OK") {
    return { ok: false, error: `The support mailbox needs reconnecting (${mailbox.status}).` };
  }

  const { data: user } = await supabaseAdmin.auth.admin.getUserById(input.coachId);
  const email = user.user?.email?.trim().toLowerCase();
  if (!email) return { ok: false, error: "This coach has no email address." };

  const ids = [input.coachId, input.authorId].filter((id): id is string => Boolean(id));
  const { data: people } = await supabaseAdmin.from("profiles").select("id, full_name, first_name").in("id", ids);
  const coach = people?.find((p) => p.id === input.coachId);
  const author = input.authorId ? people?.find((p) => p.id === input.authorId) : null;
  const coachName = coach?.full_name?.trim() || null;
  const sender = author?.first_name?.trim() || author?.full_name?.trim().split(/\s+/)[0] || null;
  const signature = sender ?? "BCA";

  const { page, pageTitle, url, open } = commentLink(input.sectionKey, input.request);
  const title = page && !page.inApp ? yours(pageTitle) : pageTitle;

  const text = supportReplyBodyForEmail(input.body, input.media).slice(0, 4000);
  const html = pageChatEmailHtml({
    messageHtml: supportMarkdownToEmailInnerHtml(text),
    label: input.ready ? "Ready on your Blueprint" : page?.inApp ? "About" : "On your Blueprint",
    title,
    line: page?.short ?? "",
    url,
    button: page?.inApp ? open : `Open ${title.replace(/^Your /, "your ")}`,
    signature,
  });

  const to = [{ identifier: email, ...(coachName ? { display_name: coachName } : {}) }];
  const subject = input.ready ? `${title} is ready for you` : `${signature} sent you a message about ${title.replace(/^Your /, "your ")}`;
  let res = await sendUnipileEmail({
    account_id: mailbox.unipile_account_id,
    to,
    // From the support address, in the name of the person (9 Dec): "Zander at Business Coach Academy".
    from: { identifier: BCA_SUPPORT_EMAIL, display_name: sender ? `${sender} at Business Coach Academy` : "Business Coach Academy Support" },
    subject,
    body: html,
  });
  // Gmail sometimes rejects a custom From; the connected mailbox is already support@.
  if (!res.ok) res = await sendUnipileEmail({ account_id: mailbox.unipile_account_id, to, subject, body: html });
  if (!res.ok) return { ok: false, error: res.error || "Could not send the email." };
  return { ok: true, emailed: email };
}

const SCHEDULED_COLUMNS = "id, section_key, body, media, email_notify, whatsapp_notify, scheduled_for, status, last_error";

type ScheduledRow = {
  id: string;
  coach_id?: string;
  section_key: string;
  author_id?: string | null;
  body: string;
  media: unknown;
  email_notify: boolean;
  whatsapp_notify?: boolean | null;
  scheduled_for: string;
  status: string;
  last_error: string | null;
  attempts?: number;
};

function toScheduled(row: ScheduledRow): ScheduledComment {
  return {
    id: row.id,
    section_key: row.section_key,
    body: row.body,
    media: parseStoredCommunityPostMedia(row.media) ?? [],
    email_notify: row.email_notify,
    whatsapp_notify: Boolean(row.whatsapp_notify),
    scheduled_for: row.scheduled_for,
    status: row.status === "failed" ? "failed" : "scheduled",
    last_error: row.last_error,
  };
}

/** Waiting (or failed) scheduled messages on one coach's Blueprint, soonest first. */
export async function listScheduledComments(coachId: string): Promise<ScheduledComment[]> {
  const { data, error } = await supabaseAdmin
    .from("practice_scheduled_comments")
    .select(SCHEDULED_COLUMNS)
    .eq("coach_id", coachId)
    .in("status", ["scheduled", "failed"])
    .order("scheduled_for", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as ScheduledRow[]).map(toScheduled);
}

export async function scheduleComment(opts: {
  coachId: string;
  sectionKey: string;
  authorId: string;
  body: string;
  media: CommunityPostMediaItem[];
  emailNotify: boolean;
  whatsappNotify: boolean;
  scheduledFor: Date;
}): Promise<ScheduledComment> {
  const { data, error } = await supabaseAdmin
    .from("practice_scheduled_comments")
    .insert({
      coach_id: opts.coachId,
      section_key: opts.sectionKey,
      author_id: opts.authorId,
      body: opts.body,
      media: opts.media.length ? opts.media : null,
      email_notify: opts.emailNotify,
      whatsapp_notify: opts.whatsappNotify,
      scheduled_for: opts.scheduledFor.toISOString(),
    })
    .select(SCHEDULED_COLUMNS)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not schedule the message.");
  return toScheduled(data as ScheduledRow);
}

export async function cancelScheduledComment(coachId: string, id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("practice_scheduled_comments")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("coach_id", coachId)
    .in("status", ["scheduled", "failed"])
    .select("id");
  if (error) throw new Error(error.message);
  return Boolean(data?.length);
}

/**
 * Post due scheduled messages into the chat (and email the coach when asked).
 * Runs from the every-minute support cron, and when BCA opens a chat with one
 * due, so it also works where there is no cron (local, staging).
 */
export async function processDueScheduledComments(
  opts: { coachId?: string; limit?: number; request?: Request } = {}
): Promise<{ sent: number; failed: number; errors: string[] }> {
  let query = supabaseAdmin
    .from("practice_scheduled_comments")
    .select(`${SCHEDULED_COLUMNS}, coach_id, author_id, attempts`)
    .eq("status", "scheduled")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(opts.limit ?? 15);
  if (opts.coachId) query = query.eq("coach_id", opts.coachId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let sent = 0;
  let failed = 0;
  const errors: string[] = [];
  for (const row of (data ?? []) as ScheduledRow[]) {
    // Claim it first, so the cron and an open chat never post it twice.
    const { data: claimed } = await supabaseAdmin
      .from("practice_scheduled_comments")
      .update({ status: "sending", attempts: (row.attempts ?? 0) + 1 })
      .eq("id", row.id)
      .eq("status", "scheduled")
      .select("id");
    if (!claimed?.length) continue;

    try {
      const media = parseStoredCommunityPostMedia(row.media) ?? [];
      const comment = await addSectionComment({
        coachId: row.coach_id!,
        sectionKey: row.section_key,
        authorId: row.author_id ?? null,
        side: "bca",
        body: row.body,
        media,
      });
      let lastError: string | null = null;
      if (row.email_notify || row.whatsapp_notify) {
        const out = await sendCommentElsewhere({
          coachId: row.coach_id!,
          commentId: comment.id,
          sectionKey: row.section_key,
          authorId: row.author_id ?? "",
          body: row.body,
          media,
          email: row.email_notify,
          // WhatsApp goes from the sender's phone, so it needs the sender.
          whatsapp: Boolean(row.whatsapp_notify && row.author_id),
          request: opts.request,
        });
        if (row.whatsapp_notify && !row.author_id) out.errors.push("WhatsApp didn't go: no sender.");
        if (out.errors.length) lastError = `Posted, but ${out.errors.join("; ")}`;
      }
      await supabaseAdmin
        .from("practice_scheduled_comments")
        .update({ status: "sent", comment_id: comment.id, last_error: lastError })
        .eq("id", row.id);
      sent += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not post the message.";
      await supabaseAdmin.from("practice_scheduled_comments").update({ status: "failed", last_error: message }).eq("id", row.id);
      failed += 1;
      errors.push(message);
    }
  }
  return { sent, failed, errors };
}
