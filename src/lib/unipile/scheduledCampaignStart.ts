import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { enqueuePendingJobsForCampaign, setCampaignStatus } from "@/lib/unipile/campaigns";
import { raiseOutreachAlert } from "@/lib/unipile/outreachAlerts";

/**
 * Campaigns a coach scheduled to start (Settings → Schedule campaign): when the
 * time comes, turn each On the same way the switch does (launch check, then On,
 * then queue its people). Runs at the top of the 5-minute send run. One that
 * can't start stays Off, loses its time, and BCA gets a Support alert saying why.
 */
export async function startScheduledCampaigns(): Promise<{ started: number; failed: number }> {
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, coach_id, name")
    .lte("scheduled_start_at", new Date().toISOString())
    .not("status", "in", "(running,archived,completed)")
    .limit(50);
  if (error) throw new Error(error.message);

  let started = 0;
  let failed = 0;
  for (const row of data ?? []) {
    const coachId = row.coach_id as string;
    const id = row.id as string;
    try {
      const { checkCampaignById } = await import("@/lib/campaigns/launchCheck");
      const blockers = (await checkCampaignById(coachId, id)).filter((i) => i.level === "blocker");
      if (blockers.length) throw new Error(blockers.map((b) => b.message).join(" "));
      await setCampaignStatus(coachId, id, "running");
      await enqueuePendingJobsForCampaign(coachId, id);
      started++;
    } catch (err) {
      failed++;
      await supabaseAdmin.from("linkedin_campaigns").update({ scheduled_start_at: null }).eq("id", id);
      const { data: coach } = await supabaseAdmin.from("profiles").select("full_name").eq("id", coachId).maybeSingle();
      await raiseOutreachAlert({
        title: `${coach?.full_name || "A coach"}: scheduled campaign "${row.name}" didn't start`,
        details: `It was set to turn on now but is still Off.\n\nWhy: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  return { started, failed };
}
