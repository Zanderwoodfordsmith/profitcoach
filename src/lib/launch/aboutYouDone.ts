import { aboutYouProgress, withinReplyDays } from "@/lib/practiceKnowledge/aboutYouProgress";
import type { PracticeKnowledgeRow } from "@/lib/practiceKnowledge/types";
import { DEFAULT_SUPPORT_ASSIGNEE_ID, isSupportAssignable, type SupportAssignee } from "@/lib/support/assignees";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * The coach has answered the last required About You question (7 Dec, after
 * James waited 11 days for us). With no campaign running they go on the
 * launch list, in BCA to do, and BCA gets one Support alert. Only the first
 * time. Anyone BCA took off the list stays off. Ava drafts nothing until BCA
 * starts her. Never throws, so it can't stop the save.
 */
export async function noteAboutYouDone(coachId: string, before: PracticeKnowledgeRow, after: PracticeKnowledgeRow): Promise<void> {
  if (aboutYouProgress(before).state === "done" || aboutYouProgress(after).state !== "done") return;
  try {
    const [profile, coach, running] = await Promise.all([
      supabaseAdmin.from("profiles").select("full_name, role, access_removed_at").eq("id", coachId).maybeSingle(),
      supabaseAdmin.from("coaches").select("slug, launch_move").eq("id", coachId).maybeSingle(),
      supabaseAdmin.from("linkedin_campaigns").select("id").eq("coach_id", coachId).eq("status", "running").limit(1),
    ]);
    const failed = profile.error ?? coach.error ?? running.error;
    if (failed) throw new Error(failed.message);
    if (profile.data?.role !== "coach" || profile.data.access_removed_at) return;

    // Only one save can fill in the empty date, so two saves at once still make one alert.
    const now = new Date().toISOString();
    const made = await supabaseAdmin.from("coach_getting_live").upsert({ coach_id: coachId }, { onConflict: "coach_id", ignoreDuplicates: true });
    if (made.error) throw new Error(made.error.message);
    const { data: first, error } = await supabaseAdmin
      .from("coach_getting_live")
      .update({ about_you_done_at: now })
      .eq("coach_id", coachId)
      .is("about_you_done_at", null)
      .select("hidden")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!first || running.data?.length) return;

    if (!first.hidden) {
      const added = await supabaseAdmin.from("coach_getting_live").update({ added_by_hand: true, updated_at: now }).eq("coach_id", coachId);
      if (added.error) throw new Error(added.error.message);
      // We were waiting on them: it's our move now.
      if (coach.data?.launch_move === "coach") {
        const moved = await supabaseAdmin.from("coaches").update({ launch_move: null, launch_check_on: null }).eq("id", coachId);
        if (moved.error) throw new Error(moved.error.message);
      }
    }
    await alertBca({
      coachId,
      name: (profile.data.full_name as string | null)?.trim() || "A coach",
      slug: (coach.data?.slug as string | null) ?? null,
      hidden: Boolean(first.hidden),
    });
  } catch (err) {
    console.error("about you done:", err instanceof Error ? err.message : "failed");
  }
}

/** Show the coach our thank you: they finished in the last 2 working days, and BCA was told (on the list, nothing running). */
export async function thankForAboutYou(coachId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("coach_getting_live")
    .select("about_you_done_at, added_by_hand, hidden")
    .eq("coach_id", coachId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.about_you_done_at || !data.added_by_hand || data.hidden || !withinReplyDays(String(data.about_you_done_at), new Date())) return false;
  const running = await supabaseAdmin.from("linkedin_campaigns").select("id").eq("coach_id", coachId).eq("status", "running").limit(1);
  if (running.error) throw new Error(running.error.message);
  return !running.data?.length;
}

/** A ticket only BCA sees (no coach on it), with a staff note naming Pam and Zander: a mention is what lights both their badges. */
async function alertBca(c: { coachId: string; name: string; slug: string | null; hidden: boolean }): Promise<void> {
  const details = c.hidden
    ? "Every required question is answered. You took them off the launch list, so they're still off it."
    : "Every required question is answered. They're on the launch list, in BCA to do. Ava starts when you tell her to.";
  const { data: ticket, error } = await supabaseAdmin
    .from("community_feedback_reports")
    .insert({
      created_by: null,
      type: "question",
      title: `${c.name} has finished About You`.slice(0, 200),
      details,
      submitter_name: "Launch",
      page_path: c.slug ? `/admin/coaches/${encodeURIComponent(c.slug)}?tab=getting-live` : null,
      source: "admin_created",
      assigned_to: DEFAULT_SUPPORT_ASSIGNEE_ID,
      status: "open",
    })
    .select("id")
    .single();
  if (error || !ticket) throw new Error(error?.message ?? "Could not open the alert.");

  const { data: admins } = await supabaseAdmin.from("profiles").select("id, full_name, first_name, last_name").eq("role", "admin");
  const staff = ((admins ?? []) as SupportAssignee[]).filter(isSupportAssignable).map((a) => a.id);
  const noted = await supabaseAdmin
    .from("support_ticket_internal_notes")
    .insert({ report_id: ticket.id, created_by: c.coachId, body: "Finished About You.", mentioned_user_ids: staff });
  if (noted.error) throw new Error(noted.error.message);
}
