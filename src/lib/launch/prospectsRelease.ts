import { DEFAULT_SUPPORT_ASSIGNEE_ID } from "@/lib/support/assignees";
import { processDueSupportReplyEmails, queueSupportReplyEmailNotify } from "@/lib/support/notifyCoachOfReply";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * Lists BCA releases from Ava's plan land in the coach's Prospects (job 322,
 * 29 Nov): each list is marked New until the coach opens it, and BCA's note
 * goes into the coach's Support chat about Prospects, and by email.
 */

/** The coach's Prospects tab: the Support chat about it uses this link. */
export const PROSPECTS_PATH = "/coach/contacts";

/** Mark a list BCA just brought in as New for the coach. */
export async function markListNewForCoach(listId: string): Promise<void> {
  const { data } = await supabaseAdmin.from("coach_lead_lists").select("filters").eq("id", listId).maybeSingle();
  const filters = data?.filters && typeof data.filters === "object" && !Array.isArray(data.filters) ? (data.filters as Record<string, unknown>) : {};
  await supabaseAdmin
    .from("coach_lead_lists")
    .update({ filters: { ...filters, bca_new: true } })
    .eq("id", listId);
}

/** BCA's note to the coach, in their open Support chat about Prospects (a new one if there isn't one). */
export async function noteCoachAboutProspects(coachId: string, adminId: string, text: string): Promise<boolean> {
  const body = text.trim();
  if (!body) return false;
  const { data: open } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id")
    .eq("created_by", coachId)
    .eq("context_path", PROSPECTS_PATH)
    .neq("status", "resolved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  let reportId = (open?.id as string | undefined) ?? null;
  if (!reportId) {
    const { data: created, error } = await supabaseAdmin
      .from("community_feedback_reports")
      .insert({
        created_by: coachId,
        created_by_admin: adminId,
        source: "admin_created",
        assigned_to: DEFAULT_SUPPORT_ASSIGNEE_ID,
        type: "question",
        title: "About Contacts",
        details: "About Contacts",
        status: "waiting_reply",
        member_notify_email: true,
        page_path: PROSPECTS_PATH.split("?")[0],
        context_path: PROSPECTS_PATH,
      })
      .select("id")
      .single();
    if (error || !created) throw new Error(error?.message ?? "Could not start the Contacts chat.");
    reportId = created.id as string;
  }
  const { error } = await supabaseAdmin
    .from("community_feedback_replies")
    .insert({ report_id: reportId, created_by: adminId, body, via_email: true });
  if (error) throw new Error(error.message);
  const queued = await queueSupportReplyEmailNotify(reportId).catch(() => null);
  if (queued?.ok) await processDueSupportReplyEmails(1, undefined, reportId).catch(() => null);
  return true;
}
