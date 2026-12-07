import { after } from "next/server";

import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { DEFAULT_SUPPORT_ASSIGNEE_ID } from "./assignees";
import { processDueSupportReplyEmails, queueSupportReplyEmailNotify } from "./notifyCoachOfReply";

/**
 * Ava tells a coach about something in the app, such as one campaign (7 Dec):
 * a Support chat about exactly that, whose button opens it, and an email. It
 * carries on the open chat about it when there is one. BCA has read the words
 * and pressed Send.
 */
export async function tellCoachAbout(opts: {
  coachId: string;
  /** The coach page it's about, e.g. /coach/campaigns/<id>. */
  path: string;
  name: string;
  userId: string;
  text: string;
}): Promise<{ reportId: string; emailed: boolean }> {
  const { data: open, error: findError } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id")
    .eq("created_by", opts.coachId)
    .eq("context_path", opts.path)
    .neq("status", "resolved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (findError) throw new Error(findError.message);

  let reportId = open?.id as string | undefined;
  if (!reportId) {
    const { data: created, error } = await supabaseAdmin
      .from("community_feedback_reports")
      .insert({
        created_by: opts.coachId,
        created_by_admin: opts.userId,
        source: "admin_created",
        assigned_to: DEFAULT_SUPPORT_ASSIGNEE_ID,
        type: "question",
        title: `About ${opts.name}`,
        details: `About ${opts.name}`,
        status: "waiting_reply",
        member_notify_email: true,
        page_path: opts.path,
        context_path: opts.path,
      })
      .select("id")
      .single();
    if (error || !created) throw new Error(error?.message ?? "Could not start the chat.");
    reportId = created.id as string;
  }

  const { error } = await supabaseAdmin
    .from("community_feedback_replies")
    .insert({ report_id: reportId, created_by: opts.userId, body: opts.text, as_ava: true, via_email: true });
  if (error) throw new Error(error.message);

  const queued = await queueSupportReplyEmailNotify(reportId).catch(() => null);
  // Sending the email takes about ten seconds, so it follows behind; if it fails, the queue picks it up.
  if (queued?.ok) after(() => processDueSupportReplyEmails(1, undefined, reportId).catch(() => null));
  return { reportId, emailed: Boolean(queued?.ok) };
}
