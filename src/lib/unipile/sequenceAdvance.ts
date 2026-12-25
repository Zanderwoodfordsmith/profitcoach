import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  campaignEventFrom,
  hasEventWait,
  nextSendFrom,
  type CampaignEvent,
} from "@/lib/unipile/eventWait";
import {
  addToCampaignIdFrom,
  callWaitFrom,
  inviteNoConnectFrom,
} from "@/lib/unipile/campaignStepTypes";

type StepRow = {
  id?: string;
  position: number;
  step_type: string;
  wait_hours?: number | null;
  config?: unknown;
};

export async function consumeNonOutboundSteps(input: {
  steps: StepRow[];
  lead: Record<string, unknown>;
  campaignId: string;
  coachId: string;
  startPosition: number;
  /** The campaign's date, when the caller has it. Looked up if a wait needs it. */
  event?: CampaignEvent | null;
  /** They are already waiting at startPosition: count from when it is due. */
  alreadyWaiting?: boolean;
}): Promise<{
  position: number;
  /** Null while a dated wait has no date yet: nothing to book. */
  nextAction: Date | null;
  completed: boolean;
}> {
  const event =
    input.event !== undefined
      ? input.event
      : hasEventWait(input.steps)
        ? await loadCampaignEvent(input.campaignId)
        : null;
  const next = nextSendFrom({
    steps: input.steps,
    position: input.startPosition,
    event,
    now: new Date(),
    alreadyWaiting: input.alreadyWaiting,
  });

  for (const { step, at, missed } of next.passed) {
    if (step.step_type === "add_to_campaign") {
      await enrollLeadInOtherCampaign({
        coachId: input.coachId,
        sourceCampaignId: input.campaignId,
        targetCampaignId: addToCampaignIdFrom(step.config),
        lead: input.lead,
      });
    } else if (step.step_type === "call" && !callWaitFrom(step.config) && !missed) {
      await enqueueCallReminderJob({
        coachId: input.coachId,
        campaignId: input.campaignId,
        leadId: String(input.lead.id),
        stepId: step.id,
        scheduledFor: at,
      });
    }
  }
  return { position: next.position, nextAction: next.at, completed: next.completed };
}

async function loadCampaignEvent(campaignId: string): Promise<CampaignEvent | null> {
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("event_at, timezone")
    .eq("id", campaignId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return campaignEventFrom(data);
}

async function enqueueCallReminderJob(input: {
  coachId: string;
  campaignId: string;
  leadId: string;
  stepId?: string;
  scheduledFor: Date;
}) {
  if (!input.stepId) return;
  const { data: existing } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select("id")
    .eq("lead_id", input.leadId)
    .eq("step_id", input.stepId)
    .in("status", ["pending", "running", "awaiting_coach"])
    .maybeSingle();
  if (existing) return;
  await supabaseAdmin.from("linkedin_send_jobs").insert({
    coach_id: input.coachId,
    campaign_id: input.campaignId,
    lead_id: input.leadId,
    step_id: input.stepId,
    scheduled_for: input.scheduledFor.toISOString(),
    status: "awaiting_coach",
  });
}

export async function enrollLeadInOtherCampaign(input: {
  coachId: string;
  sourceCampaignId: string;
  targetCampaignId: string | null;
  lead: Record<string, unknown>;
}) {
  const targetId = input.targetCampaignId;
  if (!targetId || targetId === input.sourceCampaignId) return;

  const { data: target } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, status")
    .eq("id", targetId)
    .eq("coach_id", input.coachId)
    .maybeSingle();
  if (!target || target.status === "archived") return;

  const contactId =
    typeof input.lead.contact_id === "string" ? input.lead.contact_id : null;

  const { addCampaignLeads, addCampaignLeadsFromContacts } = await import(
    "@/lib/unipile/campaigns"
  );

  if (contactId) {
    await addCampaignLeadsFromContacts(input.coachId, targetId, [contactId]);
    return;
  }

  await addCampaignLeads(input.coachId, targetId, [
    {
      linkedin_url:
        typeof input.lead.linkedin_url === "string"
          ? input.lead.linkedin_url
          : null,
      linkedin_provider_id:
        typeof input.lead.linkedin_provider_id === "string"
          ? input.lead.linkedin_provider_id
          : null,
      first_name:
        typeof input.lead.first_name === "string"
          ? input.lead.first_name
          : null,
      last_name:
        typeof input.lead.last_name === "string" ? input.lead.last_name : null,
      company:
        typeof input.lead.company === "string" ? input.lead.company : null,
      title:
        typeof input.lead.title === "string" ? input.lead.title : null,
      open_profile:
        input.lead.open_profile === true
          ? true
          : input.lead.open_profile === false
            ? false
            : null,
    },
  ]);
}

const INVITE_TIMEOUT_BATCH = 20;

/** After the wait on a connection invite, enrol the lead in another campaign. */
export async function processExpiredInviteTimeouts(): Promise<number> {
  const now = new Date().toISOString();
  const { data: leads, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    // Running campaigns only: leads of a paused campaign are skipped below
    // without being cleared, and 20 of them would hide every other lead.
    .select(
      "id, coach_id, campaign_id, contact_id, linkedin_url, linkedin_provider_id, first_name, last_name, company, title, current_step_position, linkedin_campaigns!inner(status)"
    )
    .eq("linkedin_campaigns.status", "running")
    .eq("status", "invited")
    .lte("next_action_at", now)
    .not("next_action_at", "is", null)
    .limit(INVITE_TIMEOUT_BATCH);
  if (error || !leads?.length) return 0;

  let moved = 0;
  for (const lead of leads) {
    const campaignId = String(lead.campaign_id || "");
    const coachId = String(lead.coach_id || "");
    if (!campaignId || !coachId) continue;

    const { data: campaign } = await supabaseAdmin
      .from("linkedin_campaigns")
      .select("id, status")
      .eq("id", campaignId)
      .eq("coach_id", coachId)
      .maybeSingle();
    if (!campaign || campaign.status !== "running") continue;

    const { data: steps } = await supabaseAdmin
      .from("linkedin_campaign_steps")
      .select("position, step_type, config")
      .eq("campaign_id", campaignId)
      .order("position", { ascending: true });
    const pos = Number(lead.current_step_position ?? 0);
    const inviteStep =
      (steps ?? []).find(
        (s) => s.position === pos && s.step_type === "invite"
      ) ?? (steps ?? []).find((s) => s.step_type === "invite");
    const branch = inviteNoConnectFrom(inviteStep?.config);
    if (
      branch.on_no_connect !== "other_campaign" ||
      !branch.no_connect_campaign_id
    ) {
      await supabaseAdmin
        .from("linkedin_campaign_leads")
        .update({ next_action_at: null })
        .eq("id", lead.id);
      continue;
    }

    await enrollLeadInOtherCampaign({
      coachId,
      sourceCampaignId: campaignId,
      targetCampaignId: branch.no_connect_campaign_id,
      lead,
    });
    await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({
        status: "skipped",
        next_action_at: null,
        last_error: "Did not connect — moved to another campaign",
      })
      .eq("id", lead.id);
    moved += 1;
  }
  return moved;
}
