import { getPublicAppBaseUrl } from "@/lib/appBaseUrl";
import { bodyPreviewWithoutRawUuids } from "@/lib/communityMentions";
import { getSupportMailboxAccount } from "@/lib/support/mailbox";
import { supportMarkdownToEmailInnerHtml } from "@/lib/support/supportMessageHtml";
import { isMediaOnlyBody, parseSupportReplyMedia } from "@/lib/support/supportTicketMedia";
import { sendStaffMessageOnWhatsApp } from "@/lib/support/whatsapp";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { sendUnipileEmail } from "@/lib/unipile/client";

export type NoteChannel = "whatsapp" | "email";

/**
 * Send an internal note to the BCA people mentioned in it, with a link to the
 * chat. Only ever to admins: a coach mentioned by mistake is skipped.
 */
export async function sendInternalNoteToStaff(input: {
  reportId: string;
  noteId: string;
  authorId: string;
  channels: NoteChannel[];
  request?: Request;
}): Promise<
  | { ok: true; whatsappTo: string[]; emailedTo: string[]; errors: string[] }
  | { ok: false; error: string }
> {
  const { data: note } = await supabaseAdmin
    .from("support_ticket_internal_notes")
    .select("id, body, media, mentioned_user_ids, whatsapp_to, emailed_to")
    .eq("id", input.noteId)
    .eq("report_id", input.reportId)
    .eq("created_by", input.authorId)
    .maybeSingle();
  if (!note) return { ok: false, error: "Note not found." };

  const ids = ((note.mentioned_user_ids as string[] | null) ?? []).filter((id) => id !== input.authorId);
  const { data: people } = ids.length
    ? await supabaseAdmin.from("profiles").select("id, first_name, full_name").in("id", ids).eq("role", "admin")
    : { data: [] };
  if (!people?.length) return { ok: false, error: "Type @ to choose who gets it." };

  const [{ data: report }, { data: author }] = await Promise.all([
    supabaseAdmin
      .from("community_feedback_reports")
      .select("title, submitter_name, created_by")
      .eq("id", input.reportId)
      .maybeSingle(),
    supabaseAdmin.from("profiles").select("first_name, full_name").eq("id", input.authorId).maybeSingle(),
  ]);
  const { data: coach } = report?.created_by
    ? await supabaseAdmin.from("profiles").select("full_name").eq("id", report.created_by).maybeSingle()
    : { data: null };
  const who = String(coach?.full_name || report?.submitter_name || "").trim();
  const title = String(report?.title || "").trim();
  const about = [who, title].filter(Boolean).join(": ") || "a Support chat";
  const link = `${getPublicAppBaseUrl(input.request)}/admin/support?ticket=${input.reportId}`;
  const media = parseSupportReplyMedia(note.media);
  const typed = bodyPreviewWithoutRawUuids(String(note.body || "")).trim();
  const text = isMediaOnlyBody(typed, media) ? "" : typed;
  const firstName = (p: { first_name?: string | null; full_name?: string | null } | null) =>
    p?.first_name?.trim() || p?.full_name?.trim().split(/\s+/)[0] || "BCA";

  const whatsappTo = new Set((note.whatsapp_to as string[] | null) ?? []);
  const emailedTo = new Set((note.emailed_to as string[] | null) ?? []);
  const errors: string[] = [];

  for (const person of people) {
    const name = firstName(person);
    if (input.channels.includes("whatsapp")) {
      const sent = await sendStaffMessageOnWhatsApp({
        fromAdminId: input.authorId,
        toAdminId: person.id as string,
        text: [`*Internal note about ${about}*`, text, link].filter(Boolean).join("\n\n"),
        media: note.media,
      }).catch((err) => ({
        ok: false as const,
        error: err instanceof Error ? err.message : "WhatsApp did not send.",
      }));
      if (sent.ok) whatsappTo.add(name);
      else errors.push(`WhatsApp to ${name} did not send: ${sent.error}`);
    }
    if (input.channels.includes("email")) {
      const sent = await emailNote({
        toAdminId: person.id as string,
        toName: name,
        subject: `Internal note about ${about}`.slice(0, 200),
        markdown: [
          `${firstName(author)} left you an internal note about ${about}.`,
          text,
          media.length ? "There's a voice note with it. Open the chat to listen." : "",
          `[Open the chat](${link})`,
          "Answer in Support, not by replying to this email.",
        ]
          .filter(Boolean)
          .join("\n\n"),
      }).catch((err) => ({
        ok: false as const,
        error: err instanceof Error ? err.message : "try again.",
      }));
      if (sent.ok) emailedTo.add(name);
      else errors.push(`Email to ${name} did not send: ${sent.error}`);
    }
  }

  await supabaseAdmin
    .from("support_ticket_internal_notes")
    .update({ whatsapp_to: [...whatsappTo], emailed_to: [...emailedTo] })
    .eq("id", input.noteId);
  return { ok: true, whatsappTo: [...whatsappTo], emailedTo: [...emailedTo], errors };
}

async function emailNote(input: {
  toAdminId: string;
  toName: string;
  subject: string;
  markdown: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const mailbox = await getSupportMailboxAccount();
  if (!mailbox || (mailbox.status && mailbox.status !== "OK")) {
    return { ok: false, error: "the support mailbox needs connecting." };
  }
  const { data } = await supabaseAdmin.auth.admin.getUserById(input.toAdminId);
  const email = data.user?.email;
  if (!email) return { ok: false, error: "no email address." };
  const res = await sendUnipileEmail({
    account_id: mailbox.unipile_account_id,
    to: [{ identifier: email, display_name: input.toName }],
    subject: input.subject,
    body: supportMarkdownToEmailInnerHtml(input.markdown),
  });
  return res.ok ? { ok: true } : { ok: false, error: res.error || "try again." };
}
