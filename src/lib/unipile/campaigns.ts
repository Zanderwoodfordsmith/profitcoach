import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { noDashes } from "@/lib/writing/noDashes";
import {
  linkedInPublicIdentifier,
  normalizeLinkedInProfileUrl,
  renderOutreachTemplate,
} from "@/lib/unipile/linkedinUrl";
import {
  outreachTemplateVars,
  type OutreachLeadFields,
} from "@/lib/unipile/profileVars";
import {
  campaignChannelsFromSteps,
  campaignStepCreatesJob,
  parseManualFallbackHours,
  type CampaignStepMedia,
  type CampaignStepMediaKind,
  type CampaignStepType,
} from "@/lib/unipile/campaignStepTypes";
import { cleanCampaignStepsForSave, reuseStepIds, stepIdsNowAuto } from "@/lib/unipile/campaignStepReplace";
import {
  campaignCountsBack,
  loadTimedSteps,
  moveCampaignEvent,
  syncReminderTimes,
} from "@/lib/unipile/campaignEventDate";
import { campaignEventFrom, eventIsOver, hasEventWait, isReminderStep } from "@/lib/unipile/eventWait";
import {
  isOpenLeadStatus,
  patchesAfterDeletedWait,
} from "@/lib/unipile/campaignLeadActivity";
import {
  fetchAllSupabasePages,
  selectContactsWithOptionalPhone,
} from "@/lib/contactsSchemaSafeSelect";
import { splitFullName } from "@/lib/splitFullName";
import { loadBcaMembers } from "@/lib/pool/bcaMembers";
import { mergeSocialUrls, socialUrlsFromUnknown } from "@/lib/unipile/socialUrls";
import { normalizeFacebookProfileUrl } from "@/lib/unipile/facebookIdentity";
import { normalizeInstagramProfileUrl } from "@/lib/unipile/instagramIdentity";
import { campaignPriorityValues } from "@/lib/unipile/campaignPriority";
import { placeCampaignAtTopOfList } from "@/lib/unipile/campaignListPlacement";
import {
  clampDailyLimit,
  DAILY_INVITE_LIMIT_MAX,
  DAILY_MESSAGE_LIMIT_MAX,
  DAILY_REACT_LIMIT_MAX,
  DEFAULT_CAMPAIGN_SEND_RULES,
  nextCampaignSendAt,
  parseCampaignSendRules,
  sendsAtAnyHour,
  staggerInviteActionTimes,
} from "@/lib/unipile/campaignSendWindow";
import {
  classifyLeadReply,
  emptyReplyCounts,
} from "@/lib/unipile/interest";
import { parseLinkedInIdentity } from "@/lib/contacts/linkedinIdentity";
import { normalizePoolEmail, normalizePoolPhone } from "@/lib/pool/identity";
import { selectRowsWhereIn } from "@/lib/supabase/inFilterChunks";
import { optionalLeadFlag } from "@/lib/salesNavigator/leadFlags";

const CONTACT_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CampaignStatus =
  | "draft"
  | "running"
  | "paused"
  | "completed"
  | "archived";

export type StepType = CampaignStepType;

export type CampaignStepInput = {
  id?: string;
  position: number;
  step_type: StepType;
  body?: string | null;
  wait_hours?: number | null;
  variants?: Array<{
    key: string;
    label?: string;
    body: string;
    media_kind?: CampaignStepMediaKind | null;
    media?: CampaignStepMedia | null;
  }> | null;
  send_mode?: "auto" | "remind" | null;
  fallback_hours?: number | null;
  fallback_body?: string | null;
  config?: Record<string, unknown> | null;
};

const CAMPAIGN_LIST_SELECT =
  "id, name, status, channel, source_playbook_id, daily_invite_limit, daily_message_limit, daily_react_limit, min_action_delay_seconds, timezone, send_rules, outreach_account_id, outreach_priority, outreach_weight, list_order, stats, hidden_from_coach, bca_new, scheduled_start_at, created_at, updated_at";

type CampaignListRow = {
  id: string;
  name: string;
  status: string;
  channel?: string | null;
  source_playbook_id?: string | null;
  daily_invite_limit: number;
  daily_message_limit?: number | null;
  daily_react_limit?: number | null;
  min_action_delay_seconds?: number | null;
  timezone?: string | null;
  send_rules?: unknown;
  outreach_account_id?: string | null;
  outreach_priority?: number | null;
  outreach_weight?: number | null;
  list_order?: number | null;
  stats?: unknown;
  /** BCA is still checking it: the coach does not see it. */
  hidden_from_coach?: boolean;
  /** BCA added it and the coach hasn't opened it yet. */
  bca_new?: boolean;
  /** Turns itself On at this time (the 5-minute send run). */
  scheduled_start_at?: string | null;
  created_at?: string;
  updated_at: string;
};

type CampaignLeadCountRow = {
  status: string | null;
  interest_outcome: string | null;
  n: number;
};

/**
 * Lead counts per campaign by status and reply outcome. The database does the
 * counting (campaign_lead_counts) instead of sending every lead row here.
 */
async function loadCampaignLeadCounts(
  campaignIds: string[]
): Promise<Map<string, CampaignLeadCountRow[]>> {
  const countRowsByCampaign = new Map<
    string,
    CampaignLeadCountRow[]
  >();
  if (campaignIds.length > 0) {
    const { data: countRows, error: countError } = await fetchAllSupabasePages<{
      campaign_id: string;
      status: string | null;
      interest_outcome: string | null;
      n: number | string;
    }>(async (from, to) =>
      supabaseAdmin
        .rpc("campaign_lead_counts", { p_campaign_ids: campaignIds })
        .range(from, to)
    );
    if (countError) throw new Error(countError.message ?? "Unable to load leads.");
    for (const row of countRows) {
      const list = countRowsByCampaign.get(row.campaign_id) ?? [];
      list.push({
        status: row.status,
        interest_outcome: row.interest_outcome,
        n: Number(row.n) || 0,
      });
      countRowsByCampaign.set(row.campaign_id, list);
    }
  }

  return countRowsByCampaign;
}

/**
 * Per campaign: people who got an Open Profile message instead of a connection
 * request, by status. Connect rates leave them out: there was nothing to accept.
 */
async function loadOpenProfileCounts(
  campaignIds: string[]
): Promise<Map<string, Record<string, number>>> {
  const counts = new Map<string, Record<string, number>>();
  if (!campaignIds.length) return counts;
  const { data, error } = await fetchAllSupabasePages<{
    campaign_id: string;
    status: string | null;
  }>(async (from, to) =>
    supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("campaign_id, status")
      .in("campaign_id", campaignIds)
      .eq("metadata->>open_profile_sent", "true")
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (error) throw new Error(error.message ?? "Unable to load leads.");
  for (const row of data) {
    const byStatus = counts.get(row.campaign_id) ?? {};
    const status = row.status || "queued";
    byStatus[status] = (byStatus[status] || 0) + 1;
    counts.set(row.campaign_id, byStatus);
  }
  return counts;
}

/** People past the first step, by status counts. */
function connectedOrBeyond(counts: Record<string, number>): number {
  return [
    "connected",
    "in_sequence",
    "replied",
    "interested",
    "assessment_sent",
    "assessment_done",
    "call_offered",
    "completed",
  ].reduce((sum, status) => sum + (counts[status] || 0), 0);
}

async function withCampaignListCounts(campaigns: CampaignListRow[]) {
  const campaignIds = campaigns.map((c) => c.id);
  const stepTypesByCampaign = new Map<string, string[]>();
  // Step types and lead counts load side by side.
  const countsPromise = loadCampaignLeadCounts(campaignIds);
  // Awaited below; this stops a failure counting as unhandled meanwhile.
  countsPromise.catch(() => undefined);
  const openProfilePromise = loadOpenProfileCounts(campaignIds);
  openProfilePromise.catch(() => undefined);
  if (campaignIds.length > 0) {
    const { data: stepRows } = await supabaseAdmin
      .from("linkedin_campaign_steps")
      .select("campaign_id, step_type")
      .in("campaign_id", campaignIds);
    for (const row of stepRows ?? []) {
      const id = row.campaign_id as string | null;
      if (!id) continue;
      const list = stepTypesByCampaign.get(id) ?? [];
      list.push(String(row.step_type ?? ""));
      stepTypesByCampaign.set(id, list);
    }
  }

  const countRowsByCampaign = await countsPromise;
  const openProfileByCampaign = await openProfilePromise;

  return Promise.all(
    campaigns.map(async (c) => {
      const status_counts: Record<string, number> = {};
      const replies = emptyReplyCounts();
      let lead_count = 0;
      for (const row of countRowsByCampaign.get(c.id) ?? []) {
        const s = row.status || "queued";
        status_counts[s] = (status_counts[s] || 0) + row.n;
        lead_count += row.n;
        const sentiment = classifyLeadReply(s, row.interest_outcome);
        if (sentiment) replies[sentiment] += row.n;
      }
      const replied = status_counts.replied || 0;
      const interested =
        (status_counts.interested || 0) +
        (status_counts.assessment_sent || 0) +
        (status_counts.assessment_done || 0) +
        (status_counts.call_offered || 0);
      const failed = (status_counts.failed || 0) + (status_counts.skipped || 0);
      const reached = connectedOrBeyond(status_counts);
      const sent = (status_counts.invited || 0) + reached;
      const openProfile = openProfileByCampaign.get(c.id) ?? {};
      const openReached = connectedOrBeyond(openProfile);
      const connected = reached - openReached;
      const requests = sent - openReached - (openProfile.invited || 0);

      const stepTypes = stepTypesByCampaign.get(c.id) ?? [];
      return {
        ...c,
        lead_count,
        has_invite_step: stepTypes.includes("invite"),
        channels: campaignChannelsFromSteps(
          stepTypes,
          c.channel ?? undefined
        ),
        status_counts,
        progress: {
          sent,
          /** Connection requests only: what connect rate is out of. */
          requests,
          connected,
          replied: replied + interested,
          interested,
          failed,
          queued: status_counts.queued || 0,
          remaining: Math.max(0, lead_count - sent - failed),
          in_followup:
            (status_counts.invited || 0) +
            (status_counts.connected || 0) +
            (status_counts.in_sequence || 0) +
            (status_counts.paused || 0),
          replies,
        },
      };
    })
  );
}

/** Ones BCA is still checking are left out unless asked for. */
export async function listCampaigns(coachId: string, options?: { withHidden?: boolean }) {
  try {
    const { ensureDefaultCampaigns } = await import(
      "@/lib/unipile/defaultCampaigns"
    );
    await ensureDefaultCampaigns(coachId);
  } catch (err) {
    console.error("ensureDefaultCampaigns:", err);
  }

  let query = supabaseAdmin
    .from("linkedin_campaigns")
    .select(CAMPAIGN_LIST_SELECT)
    .eq("coach_id", coachId)
    .neq("status", "archived");
  if (!options?.withHidden) query = query.eq("hidden_from_coach", false);
  const { data, error } = await query.order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);

  return withCampaignListCounts((data ?? []) as CampaignListRow[]);
}

/** Same row shape as active campaigns (progress, channels, queue). */
export async function listArchivedCampaigns(coachId: string) {
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select(CAMPAIGN_LIST_SELECT)
    .eq("coach_id", coachId)
    .eq("status", "archived")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return withCampaignListCounts((data ?? []) as CampaignListRow[]);
}

export async function campaignOwnedByCoach(
  coachId: string,
  campaignId: string
) {
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/** BCA is still checking this one, so the coach can't open it. setCampaignStatus won't switch it on. */
export async function campaignIsHidden(campaignId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("linkedin_campaigns").select("hidden_from_coach").eq("id", campaignId).maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data?.hidden_from_coach);
}

/** The coach opened a campaign BCA added: it stops showing New. */
export async function markCampaignSeen(coachId: string, campaignId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("linkedin_campaigns").update({ bca_new: false }).eq("id", campaignId).eq("coach_id", coachId);
  if (error) throw new Error(error.message);
}

const CAMPAIGN_JOBS_SELECT =
  "id, lead_id, step_id, status, scheduled_for, last_error, updated_at";

export async function getCampaignJobs(campaignId: string) {
  const jobsRes = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select(CAMPAIGN_JOBS_SELECT)
    .eq("campaign_id", campaignId)
    .order("scheduled_for", { ascending: true })
    .limit(8000);
  if (jobsRes.error) {
    console.error("linkedin_send_jobs:", jobsRes.error.message);
    return [];
  }
  return jobsRes.data ?? [];
}

export async function getCampaign(
  coachId: string,
  campaignId: string,
  options?: { includeJobs?: boolean }
) {
  const includeJobs = options?.includeJobs !== false;
  const { data: campaign, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("*")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!campaign) return null;

  const dailyLimit =
    typeof campaign.daily_invite_limit === "number"
      ? campaign.daily_invite_limit
      : 20;

  // Older enrollments stamped every lead "due now". Re-pace once when the
  // queue is clearly over today's invite capacity. Not with a date set: people
  // waiting for a reminder keep its time.
  if (!campaign.event_at) {
    const { data: queuedProbe } = await fetchAllSupabasePages<{
      id: string;
      next_action_at: string | null;
    }>(async (from, to) =>
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select("id, next_action_at")
        .eq("campaign_id", campaignId)
        .eq("coach_id", coachId)
        .eq("status", "queued")
        .order("created_at", { ascending: true })
        .range(from, to)
    );
    const dueBunch = queuedProbe.filter((row) => {
      if (!row.next_action_at) return true;
      return (
        new Date(String(row.next_action_at)).getTime() <=
        Date.now() + 12 * 3600 * 1000
      );
    }).length;
    if (dueBunch > dailyLimit) {
      await restaggerQueuedLeadTimes(coachId, campaignId, {
        dailyInviteLimit: dailyLimit,
        timezone: (campaign.timezone as string | null) ?? null,
        sendRules: campaign.send_rules,
      });
    }
  }

  const leadsPage = await fetchAllSupabasePages<Record<string, unknown>>(
    async (from, to) =>
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select(
          "id, contact_id, linkedin_url, linkedin_provider_id, first_name, last_name, company, title, status, interest_outcome, interest_note, interest_logged_at, replied_at, ab_assignments, current_step_position, next_action_at, last_error, created_at, open_profile_sent:metadata->open_profile_sent"
        )
        .eq("campaign_id", campaignId)
        .order("created_at", { ascending: false })
        .range(from, to)
  );

  const [{ data: steps, error: stepsError }, jobs] = await Promise.all([
    supabaseAdmin
      .from("linkedin_campaign_steps")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("position", { ascending: true }),
    includeJobs ? getCampaignJobs(campaignId) : Promise.resolve([]),
  ]);

  if (stepsError) throw new Error(stepsError.message);
  if (leadsPage.error) {
    throw new Error(leadsPage.error.message ?? "Unable to load leads.");
  }
  const leads = leadsPage.data;

  const { signCampaignStepMedia, mediaFromStepConfig } = await import(
    "@/lib/unipile/campaignStepMedia"
  );
  const signedSteps = await Promise.all(
    (steps ?? []).map(async (step) => {
      const media = mediaFromStepConfig(step.config);
      if (!media) return step;
      const signed = await signCampaignStepMedia(media);
      return {
        ...step,
        config: {
          ...((step.config as Record<string, unknown> | null) ?? {}),
          media: signed,
        },
      };
    })
  );

  return {
    campaign,
    steps: signedSteps,
    leads,
    jobs,
  };
}

export type CampaignChannel = "linkedin" | "email" | "whatsapp";

export function campaignChannelFrom(
  raw: string | null | undefined
): CampaignChannel {
  if (raw === "email" || raw === "whatsapp") return raw;
  return "linkedin";
}

export async function createCampaign(
  coachId: string,
  input: {
    name: string;
    outreach_account_id?: string | null;
    channel?: CampaignChannel;
    /** Only BCA sees it until they press Good. */
    hidden?: boolean;
  }
) {
  const name = input.name.trim() || "Untitled campaign";
  const channel = campaignChannelFrom(input.channel);
  const priority = campaignPriorityValues("medium");
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .insert({
      coach_id: coachId,
      name,
      status: "draft",
      channel,
      daily_invite_limit: 20,
      daily_message_limit: 20,
      daily_react_limit: 20,
      timezone: "Europe/London",
      send_rules: DEFAULT_CAMPAIGN_SEND_RULES,
      outreach_account_id: input.outreach_account_id ?? null,
      outreach_priority: priority.outreach_priority,
      outreach_weight: priority.outreach_weight,
      ...(input.hidden ? { hidden_from_coach: true, bca_new: true } : {}),
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  if (channel === "email" && data?.id) {
    await supabaseAdmin.from("linkedin_campaign_steps").insert({
      campaign_id: data.id,
      position: 0,
      step_type: "email",
      body: "Subject: Hello\nPreview: \n\n",
    });
  }
  if (channel === "whatsapp" && data?.id) {
    await supabaseAdmin.from("linkedin_campaign_steps").insert({
      campaign_id: data.id,
      position: 0,
      step_type: "whatsapp",
      body: "Hi,",
    });
  }
  if (data?.id) {
    try {
      await placeCampaignAtTopOfList(coachId, data.id);
    } catch (err) {
      console.error("placeCampaignAtTopOfList:", err);
    }
  }
  return data;
}

export type DuplicateCampaignCopy = "steps" | "people" | "both";

/**
 * Copy a campaign into a new draft: always its settings, plus its steps, its
 * people, or both. People start fresh at the first step (blocked and bad-fit
 * people stay out, as with any import), and nothing sends until it's turned on.
 */
export async function duplicateCampaign(
  coachId: string,
  campaignId: string,
  copy: DuplicateCampaignCopy = "steps"
) {
  const detail = await getCampaign(coachId, campaignId, { includeJobs: false });
  if (!detail) throw new Error("Campaign not found.");

  const source = detail.campaign as {
    name: string;
    daily_invite_limit?: number | null;
    daily_message_limit?: number | null;
    daily_react_limit?: number | null;
    min_action_delay_seconds?: number | null;
    quiet_hours_start?: string | null;
    quiet_hours_end?: string | null;
    timezone?: string | null;
    send_rules?: unknown;
    stop_on_reply?: boolean | null;
    outreach_account_id?: string | null;
    outreach_priority?: number | null;
    outreach_weight?: number | null;
    manual_fallback_hours?: number | null;
  };

  const copyName = `${String(source.name || "Untitled campaign").trim()} (copy)`.slice(
    0,
    200
  );

  const fallbackPriority = campaignPriorityValues("medium");

  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .insert({
      coach_id: coachId,
      name: copyName,
      status: "draft",
      channel: campaignChannelFrom(
        (detail.campaign as { channel?: string | null }).channel
      ),
      daily_invite_limit: source.daily_invite_limit ?? 20,
      daily_message_limit: source.daily_message_limit ?? 20,
      daily_react_limit: source.daily_react_limit ?? 20,
      min_action_delay_seconds: source.min_action_delay_seconds ?? null,
      quiet_hours_start: source.quiet_hours_start ?? null,
      quiet_hours_end: source.quiet_hours_end ?? null,
      timezone: source.timezone ?? "Europe/London",
      send_rules: parseCampaignSendRules(source.send_rules),
      stop_on_reply: source.stop_on_reply ?? true,
      outreach_account_id: source.outreach_account_id ?? null,
      outreach_priority:
        source.outreach_priority ?? fallbackPriority.outreach_priority,
      outreach_weight:
        source.outreach_weight ?? fallbackPriority.outreach_weight,
      manual_fallback_hours: parseManualFallbackHours(
        source.manual_fallback_hours
      ),
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  const stepInputs: CampaignStepInput[] = (detail.steps ?? []).map(
    (s: Record<string, unknown>, i: number) => ({
      position: i,
      step_type: s.step_type as StepType,
      body: (s.body as string | null) ?? null,
      wait_hours: (s.wait_hours as number | null) ?? null,
      variants: Array.isArray(s.variants)
        ? (s.variants as CampaignStepInput["variants"])
        : null,
      send_mode: (s.send_mode as "auto" | "remind" | null) ?? null,
      fallback_hours: (s.fallback_hours as number | null) ?? null,
      fallback_body: (s.fallback_body as string | null) ?? null,
      config:
        s.config && typeof s.config === "object"
          ? (s.config as Record<string, unknown>)
          : null,
    })
  );

  if (copy !== "people" && stepInputs.length > 0) {
    await replaceCampaignSteps(data.id, stepInputs);
  }

  if (copy !== "steps") {
    await copyCampaignPeople(coachId, campaignId, data.id);
  }

  if (data?.id) {
    try {
      await placeCampaignAtTopOfList(coachId, data.id);
    } catch (err) {
      console.error("placeCampaignAtTopOfList:", err);
    }
  }
  return data;
}

/** Everyone in one campaign, added to another as new people. */
async function copyCampaignPeople(
  coachId: string,
  fromCampaignId: string,
  toCampaignId: string
) {
  const { data: leads, error } = await fetchAllSupabasePages<{
    contact_id: string | null;
    linkedin_url: string | null;
    linkedin_provider_id: string | null;
    first_name: string | null;
    last_name: string | null;
    company: string | null;
    title: string | null;
    open_profile: boolean | null;
    metadata: Record<string, unknown> | null;
  }>(async (from, to) =>
    supabaseAdmin
      .from("linkedin_campaign_leads")
      .select(
        "contact_id, linkedin_url, linkedin_provider_id, first_name, last_name, company, title, open_profile, metadata"
      )
      .eq("campaign_id", fromCampaignId)
      .eq("coach_id", coachId)
      .order("created_at", { ascending: true })
      .range(from, to)
  );
  if (error) throw new Error(error.message ?? "Could not read the people.");
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value : null;
  const rows: LeadImportRow[] = (leads ?? []).map((lead) => {
    const meta = lead.metadata ?? {};
    return {
      contact_id: lead.contact_id,
      linkedin_url: lead.linkedin_url,
      linkedin_provider_id: lead.linkedin_provider_id,
      first_name: lead.first_name,
      last_name: lead.last_name,
      company: lead.company,
      title: lead.title,
      open_profile: lead.open_profile,
      email: text(meta.email),
      phone: text(meta.phone),
      instagram_url: text(meta.instagram_url),
      facebook_url: text(meta.facebook_url),
    };
  });
  // addCampaignLeads takes up to 2,500 at a time.
  for (let i = 0; i < rows.length; i += 2500) {
    await addCampaignLeads(coachId, toCampaignId, rows.slice(i, i + 2500));
  }
}

export async function updateCampaign(
  coachId: string,
  campaignId: string,
  patch: Record<string, unknown>
) {
  const allowed = [
    "name",
    "status",
    "daily_invite_limit",
    "daily_message_limit",
    "daily_react_limit",
    "min_action_delay_seconds",
    "quiet_hours_start",
    "quiet_hours_end",
    "timezone",
    "send_rules",
    "stop_on_reply",
    "outreach_account_id",
    "channel",
    "outreach_priority",
    "outreach_weight",
    "manual_fallback_hours",
    "scheduled_start_at",
    "event_at",
  ];
  const update: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in patch) update[key] = patch[key];
  }
  if ("scheduled_start_at" in update) {
    const at = typeof update.scheduled_start_at === "string" ? new Date(update.scheduled_start_at) : null;
    update.scheduled_start_at = at && !Number.isNaN(at.getTime()) ? at.toISOString() : null;
  }
  // On or archived: a scheduled start has nothing left to do.
  if (update.status === "running" || update.status === "archived") {
    update.scheduled_start_at = null;
  }
  if (typeof update.outreach_priority === "number") {
    update.outreach_priority = Math.min(
      10000,
      Math.max(1, Math.round(update.outreach_priority))
    );
  }
  if (typeof update.outreach_weight === "number") {
    update.outreach_weight = Math.min(
      20,
      Math.max(1, Math.round(update.outreach_weight))
    );
  }
  if (typeof update.daily_invite_limit === "number") {
    update.daily_invite_limit = clampDailyLimit(
      update.daily_invite_limit,
      DAILY_INVITE_LIMIT_MAX,
      20
    );
  }
  if (typeof update.daily_message_limit === "number") {
    update.daily_message_limit = clampDailyLimit(
      update.daily_message_limit,
      DAILY_MESSAGE_LIMIT_MAX,
      20
    );
  }
  if (typeof update.daily_react_limit === "number") {
    update.daily_react_limit = clampDailyLimit(
      update.daily_react_limit,
      DAILY_REACT_LIMIT_MAX,
      20
    );
  }
  if ("send_rules" in update) {
    update.send_rules = parseCampaignSendRules(update.send_rules);
  }
  if (typeof update.timezone === "string") {
    update.timezone = update.timezone.trim() || "Europe/London";
  }
  if ("stop_on_reply" in update) {
    update.stop_on_reply = update.stop_on_reply === true;
  }
  if ("manual_fallback_hours" in update) {
    update.manual_fallback_hours = parseManualFallbackHours(
      update.manual_fallback_hours
    );
  }
  if (typeof update.name === "string") {
    update.name = (update.name as string).trim() || "Untitled campaign";
  }

  const eventMove =
    "event_at" in update ? await checkNewEventDate(coachId, campaignId, update) : null;

  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .update(update)
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data && eventMove) {
    await moveCampaignEvent(campaignId, eventMove.from, eventMove.to);
    if (data.status === "running") await enqueuePendingJobsForCampaign(coachId, campaignId);
  }
  return data;
}

/**
 * A new date for the campaign (its webinar), tidied in `update`. Refused if it
 * has passed with nothing left to send: everyone waiting would skip the lot.
 */
async function checkNewEventDate(
  coachId: string,
  campaignId: string,
  update: Record<string, unknown>
): Promise<{ from: Date | null; to: Date } | null> {
  const asked = campaignEventFrom({ event_at: update.event_at });
  const to = asked?.at ?? null;
  const { data: current, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("event_at")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!current) return null;
  const from = campaignEventFrom(current)?.at ?? null;
  if (!asked || !to) {
    if (await campaignCountsBack(campaignId)) {
      throw new Error("Steps in this campaign are timed from the date. Change it instead of clearing it.");
    }
    update.event_at = null;
    return null;
  }
  update.event_at = to.toISOString();
  if (from?.getTime() === to.getTime()) return null;
  const now = new Date();
  if (to <= now && eventIsOver(await loadTimedSteps(campaignId), asked, now)) {
    throw new Error("Pick a date that hasn't passed yet.");
  }
  return { from, to };
}

export async function replaceCampaignSteps(
  campaignId: string,
  steps: CampaignStepInput[],
  options?: { releaseWaitPosition?: number }
) {
  const releaseWaitPosition = options?.releaseWaitPosition;
  const { data: oldStepRows, error: oldStepsError } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select("id, position, step_type, body, wait_hours, send_mode, config")
    .eq("campaign_id", campaignId)
    .order("position", { ascending: true });
  // Saving without the old ids would delete the send records, so stop instead.
  if (oldStepsError) throw new Error(oldStepsError.message);
  const oldSteps = oldStepRows ?? [];
  const cleaned = reuseStepIds(cleanCampaignStepsForSave(steps), oldSteps);

  const { data, error } = await supabaseAdmin.rpc(
    "replace_linkedin_campaign_steps",
    {
      p_campaign_id: campaignId,
      p_steps: cleaned,
    }
  );
  if (error) throw new Error(error.message);

  // A manual step was switched to automatic: clear what was parked for the
  // coach on it, so the queueing below sends it by itself (SUP-0855).
  const nowAuto = stepIdsNowAuto(cleaned, oldSteps);
  if (nowAuto.length) {
    const { error: parkedError } = await supabaseAdmin
      .from("linkedin_send_jobs")
      .delete()
      .eq("campaign_id", campaignId)
      .in("step_id", nowAuto)
      .eq("status", "awaiting_coach");
    if (parkedError) throw new Error(parkedError.message);
  }

  if (releaseWaitPosition != null) {
    const wait = oldSteps.find((s) => s.position === releaseWaitPosition);
    if (wait?.step_type === "wait") {
      await releaseLeadsAfterDeletedWait(
        campaignId,
        releaseWaitPosition,
        oldSteps
      );
    }
  }

  // "2 weeks before" changed to "1 week before": people waiting on it move too.
  if (hasEventWait(cleaned)) await syncReminderTimes(campaignId);

  // Changed or new steps drop the send jobs of the steps they replace
  // (cascade). Queue them again on a live campaign, or it stays On and
  // sends nothing (SUP-0729).
  const { data: campaign } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("coach_id, status")
    .eq("id", campaignId)
    .maybeSingle();
  if (campaign?.status === "running" && campaign.coach_id) {
    try {
      await enqueuePendingJobsForCampaign(
        campaign.coach_id as string,
        campaignId
      );
    } catch (err) {
      console.error("enqueue after step save:", campaignId, err);
    }
  }

  return data ?? [];
}

async function releaseLeadsAfterDeletedWait(
  campaignId: string,
  waitPosition: number,
  oldSteps: Array<{ position: number; step_type: string; config?: unknown }>
) {
  const { data: leads, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, status, current_step_position, next_action_at")
    .eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);

  const nowIso = new Date().toISOString();
  const patches = patchesAfterDeletedWait({
    waitPosition,
    steps: oldSteps,
    leads: leads ?? [],
    nowIso,
  });
  const heldIds = patches
    .filter((patch) => patch.next_action_at)
    .map((patch) => patch.id);

  for (const patch of patches) {
    const { id, ...update } = patch;
    if (Object.keys(update).length === 0) continue;
    const { error: updateError } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update(update)
      .eq("id", id)
      .eq("campaign_id", campaignId);
    if (updateError) throw new Error(updateError.message);
  }

  if (heldIds.length === 0) return;
  const { error: jobError } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ scheduled_for: nowIso })
    .eq("campaign_id", campaignId)
    .in("lead_id", heldIds)
    .in("status", ["pending", "awaiting_coach"]);
  if (jobError) throw new Error(jobError.message);
}

export type LeadImportRow = {
  contact_id?: string | null;
  linkedin_url?: string | null;
  email?: string | null;
  phone?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  title?: string | null;
  linkedin_provider_id?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  open_profile?: boolean | null;
  raw?: unknown;
};

function openProfileFromImport(row: LeadImportRow): boolean | null {
  const raw =
    row.raw && typeof row.raw === "object" && !Array.isArray(row.raw)
      ? (row.raw as Record<string, unknown>)
      : {};
  return optionalLeadFlag(
    row.open_profile,
    raw.open_profile,
    raw.openProfile,
    raw.is_open_profile
  );
}

type OwnedContact = {
  id: string;
  full_name: string;
  business_name: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  linkedin_url: string | null;
  linkedin_provider_id: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
};

async function loadOwnedContactsForImport(
  coachId: string,
  contactIds: string[]
): Promise<Map<string, OwnedContact>> {
  const unique = [
    ...new Set(
      contactIds.filter((id) => typeof id === "string" && CONTACT_ID_RE.test(id))
    ),
  ].slice(0, 2500);
  const byId = new Map<string, OwnedContact>();
  if (!unique.length) return byId;

  const { data, error } = await selectContactsWithOptionalPhone<{
    id: string;
    full_name: string;
    business_name: string | null;
    job_title: string | null;
    email: string | null;
    phone: string | null;
    linkedin_url: string | null;
    linkedin_provider_id: string | null;
    instagram_url: string | null;
    facebook_url: string | null;
  }>(
    async (columns) =>
      supabaseAdmin
        .from("contacts")
        .select(columns)
        .eq("coach_id", coachId)
        .in("id", unique),
    "id, full_name, business_name, job_title, email, linkedin_url",
    ["linkedin_provider_id", "instagram_url", "facebook_url"]
  );
  if (error) throw new Error(error.message ?? "Unable to load prospects.");

  for (const row of data) {
    byId.set(row.id, {
      id: row.id,
      full_name: row.full_name ?? "",
      business_name: row.business_name ?? null,
      job_title: row.job_title ?? null,
      email: row.email ?? null,
      phone: row.phone ?? null,
      linkedin_url: row.linkedin_url ?? null,
      linkedin_provider_id: row.linkedin_provider_id ?? null,
      instagram_url: row.instagram_url ?? null,
      facebook_url: row.facebook_url ?? null,
    });
  }
  return byId;
}

export async function addCampaignLeadsFromContacts(
  coachId: string,
  campaignId: string,
  contactIds: unknown[]
) {
  const ids = contactIds
    .filter((id): id is string => typeof id === "string" && CONTACT_ID_RE.test(id))
    .slice(0, 2500);
  if (!ids.length) return { added: 0, skipped: 0 };

  const owned = await loadOwnedContactsForImport(coachId, ids);
  const rows: LeadImportRow[] = [];
  let skipped = 0;
  for (const id of ids) {
    const contact = owned.get(id);
    if (!contact) {
      skipped += 1;
      continue;
    }
    const { first_name, last_name } = splitFullName(contact.full_name);
    rows.push({
      contact_id: contact.id,
      linkedin_url: contact.linkedin_url,
      linkedin_provider_id: contact.linkedin_provider_id,
      email: contact.email,
      phone: contact.phone,
      instagram_url: contact.instagram_url,
      facebook_url: contact.facebook_url,
      first_name,
      last_name,
      company: contact.business_name,
      title: contact.job_title,
    });
  }

  const result = await addCampaignLeads(coachId, campaignId, rows);
  return {
    added: result.added,
    skipped: result.skipped + skipped,
    blacklisted: result.blacklisted,
    badFit: result.badFit,
    bcaMembers: result.bcaMembers,
  };
}

type LeadInsertRow = {
  campaign_id: string;
  coach_id: string;
  contact_id: string | null;
  linkedin_url: string | null;
  linkedin_provider_id: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  open_profile: boolean | null;
  status: "queued";
  current_step_position: number;
  next_action_at: string;
  metadata: Record<string, unknown>;
};

type PreparedLead = {
  insert: LeadInsertRow;
  email: string | null;
  phone?: string | null;
  needsContact: boolean;
};

/**
 * Enroll leads into a campaign basket. Fast path only: normalize what we
 * already have, dedupe in memory, batch-insert. No Unipile calls — the send
 * worker resolves provider IDs / vanity URLs lazily when a lead is due.
 */
export async function addCampaignLeads(
  coachId: string,
  campaignId: string,
  rows: LeadImportRow[]
) {
  const { data: campaign } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, channel, status, daily_invite_limit, timezone, send_rules, source_playbook_id")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (!campaign) throw new Error("Campaign not found.");

  const campaignChannel = campaignChannelFrom(
    campaign.channel as string | undefined
  );

  const ownedContacts = await loadOwnedContactsForImport(
    coachId,
    rows
      .map((row) => row.contact_id)
      .filter((id): id is string => typeof id === "string")
  );

  const { loadBlacklistedEmails, loadBlacklistedLinkedInUrls } = await import(
    "@/lib/leadLists/audienceLists"
  );

  // Match pool import ceiling — never silently drop half a list.
  const limited = rows.slice(0, 2500);

  // Collect identity keys from the incoming batch so we only fetch matching
  // existing leads (not the whole campaign).
  const incomingUrls: string[] = [];
  const incomingProviders: string[] = [];
  const incomingContactIds: string[] = [];
  for (const row of limited) {
    const owned = row.contact_id ? ownedContacts.get(row.contact_id) : null;
    if (owned?.id) incomingContactIds.push(owned.id);
    const url = normalizeLinkedInProfileUrl(
      row.linkedin_url || owned?.linkedin_url || ""
    );
    if (url) incomingUrls.push(url);
    const provider =
      row.linkedin_provider_id || owned?.linkedin_provider_id || null;
    if (provider) incomingProviders.push(provider);
  }

  const uniqueUrls = [...new Set(incomingUrls)];
  const uniqueProviders = [...new Set(incomingProviders)];
  const uniqueContactIds = [...new Set(incomingContactIds)];

  const { loadBadFitLinkedInUrls } = await import("@/lib/pool/fitCheck");
  const [bca, blacklistedUrls, blacklistedEmails, badFitUrls, existingByUrl, existingByProvider, existingByContact] =
    await Promise.all([
      loadBcaMembers(coachId),
      loadBlacklistedLinkedInUrls(coachId),
      loadBlacklistedEmails(coachId),
      // Bad fit (job 278): the coach or Ava said they're not a fit, so they're never messaged.
      loadBadFitLinkedInUrls(coachId),
      selectRowsWhereIn<{ linkedin_url: string | null }>(uniqueUrls, (chunk) =>
        supabaseAdmin
          .from("linkedin_campaign_leads")
          .select("linkedin_url")
          .eq("campaign_id", campaignId)
          .in("linkedin_url", chunk)
      ),
      selectRowsWhereIn<{ linkedin_provider_id: string | null }>(
        uniqueProviders,
        (chunk) =>
          supabaseAdmin
            .from("linkedin_campaign_leads")
            .select("linkedin_provider_id")
            .eq("campaign_id", campaignId)
            .in("linkedin_provider_id", chunk)
      ),
      selectRowsWhereIn<{ contact_id: string | null }>(
        uniqueContactIds,
        (chunk) =>
          supabaseAdmin
            .from("linkedin_campaign_leads")
            .select("contact_id")
            .eq("campaign_id", campaignId)
            .in("contact_id", chunk)
      ),
    ]);

  const existingUrls = new Set<string>();
  const existingProviders = new Set<string>();
  const existingContactIds = new Set<string>();
  for (const row of existingByUrl) {
    const url = normalizeLinkedInProfileUrl(String(row.linkedin_url ?? ""));
    if (url) existingUrls.add(url);
  }
  for (const row of existingByProvider) {
    if (row.linkedin_provider_id) {
      existingProviders.add(String(row.linkedin_provider_id));
    }
  }
  for (const row of existingByContact) {
    if (row.contact_id) existingContactIds.add(String(row.contact_id));
  }

  const nowIso = new Date().toISOString();
  const prepared: PreparedLead[] = [];
  let skipped = 0;
  let blacklisted = 0;
  let badFit = 0;
  let bcaMembers = 0;

  for (const row of limited) {
    const owned = row.contact_id ? ownedContacts.get(row.contact_id) : null;
    if (row.contact_id && !owned) {
      skipped += 1;
      continue;
    }
    if (owned && existingContactIds.has(owned.id)) {
      skipped += 1;
      continue;
    }
    // Other BCA coaches never go in a coach's campaign.
    if (
      bca.campaignsSkip &&
      bca.isMember(
        row.linkedin_url || owned?.linkedin_url,
        row.linkedin_provider_id || owned?.linkedin_provider_id
      )
    ) {
      skipped += 1;
      bcaMembers += 1;
      continue;
    }

    const email = normalizePoolEmail(row.email || owned?.email || "");
    const phone = normalizePoolPhone(row.phone || owned?.phone || "");
    const socials = mergeSocialUrls(
      {
        instagram_url: normalizeInstagramProfileUrl(
          row.instagram_url || owned?.instagram_url
        ),
        facebook_url: normalizeFacebookProfileUrl(
          row.facebook_url || owned?.facebook_url
        ),
      },
      socialUrlsFromUnknown(row.raw)
    );

    if (campaignChannel === "email") {
      if (!email) {
        skipped += 1;
        continue;
      }
      if (blacklistedEmails.has(email)) {
        skipped += 1;
        blacklisted += 1;
        continue;
      }

      const url = normalizeLinkedInProfileUrl(
        row.linkedin_url || owned?.linkedin_url || ""
      );
      if (url && blacklistedUrls.has(url)) {
        skipped += 1;
        blacklisted += 1;
        continue;
      }
      if (url && badFitUrls.has(url)) {
        skipped += 1;
        badFit += 1;
        continue;
      }
      if (url && existingUrls.has(url)) {
        skipped += 1;
        continue;
      }
      if (url) existingUrls.add(url);

      const providerId =
        row.linkedin_provider_id || owned?.linkedin_provider_id || null;
      if (providerId && existingProviders.has(providerId)) {
        skipped += 1;
        continue;
      }
      if (providerId) existingProviders.add(providerId);

      prepared.push({
        email,
        phone,
        needsContact: !owned?.id,
        insert: {
          campaign_id: campaignId,
          coach_id: coachId,
          contact_id: owned?.id ?? null,
          linkedin_url: url,
          linkedin_provider_id: providerId,
          first_name: row.first_name ?? null,
          last_name: row.last_name ?? null,
          company: row.company ?? null,
          title: row.title ?? null,
          open_profile: openProfileFromImport(row),
          status: "queued",
          current_step_position: 0,
          next_action_at: nowIso,
          metadata: {
            email,
            ...(phone ? { phone } : {}),
            ...(socials.instagram_url
              ? { instagram_url: socials.instagram_url }
              : {}),
            ...(socials.facebook_url
              ? { facebook_url: socials.facebook_url }
              : {}),
          },
        },
      });
      continue;
    }

    if (campaignChannel === "whatsapp") {
      if (!phone) {
        skipped += 1;
        continue;
      }
      const url = normalizeLinkedInProfileUrl(
        row.linkedin_url || owned?.linkedin_url || ""
      );
      if (url && badFitUrls.has(url)) {
        skipped += 1;
        badFit += 1;
        continue;
      }
      prepared.push({
        email,
        phone,
        needsContact: !owned?.id,
        insert: {
          campaign_id: campaignId,
          coach_id: coachId,
          contact_id: owned?.id ?? null,
          linkedin_url: url,
          linkedin_provider_id:
            row.linkedin_provider_id || owned?.linkedin_provider_id || null,
          first_name: row.first_name ?? null,
          last_name: row.last_name ?? null,
          company: row.company ?? null,
          title: row.title ?? null,
          open_profile: openProfileFromImport(row),
          status: "queued",
          current_step_position: 0,
          next_action_at: nowIso,
          metadata: {
            phone,
            ...(email ? { email } : {}),
          },
        },
      });
      continue;
    }

    const url = normalizeLinkedInProfileUrl(
      row.linkedin_url || owned?.linkedin_url || ""
    );
    const incomingProvider =
      row.linkedin_provider_id || owned?.linkedin_provider_id || null;
    const pair = parseLinkedInIdentity({
      linkedinUrl: url,
      providerId: incomingProvider,
    });
    const providerId = pair.providerId || incomingProvider || null;
    const resolvedUrl = pair.linkedinUrl || url || null;
    if (!resolvedUrl && !providerId) {
      skipped += 1;
      continue;
    }

    if (resolvedUrl) {
      const blockedUrl =
        normalizeLinkedInProfileUrl(resolvedUrl) || resolvedUrl;
      if (blacklistedUrls.has(blockedUrl)) {
        skipped += 1;
        blacklisted += 1;
        continue;
      }
      if (badFitUrls.has(blockedUrl)) {
        skipped += 1;
        badFit += 1;
        continue;
      }
      if (existingUrls.has(resolvedUrl)) {
        skipped += 1;
        continue;
      }
    }
    if (providerId && existingProviders.has(providerId)) {
      skipped += 1;
      continue;
    }

    if (resolvedUrl) existingUrls.add(resolvedUrl);
    if (providerId) existingProviders.add(providerId);

    const providerHint =
      pair.publicIdentifier ||
      (resolvedUrl ? linkedInPublicIdentifier(resolvedUrl) : null);

    prepared.push({
      email,
      // Link existing CRM rows when we already have an email; create only for
      // email-channel campaigns. Hybrid LinkedIn→email can attach contacts later.
      needsContact: false,
      insert: {
        campaign_id: campaignId,
        coach_id: coachId,
        contact_id: owned?.id ?? null,
        linkedin_url: resolvedUrl,
        linkedin_provider_id: providerId,
        first_name: row.first_name ?? null,
        last_name: row.last_name ?? null,
        company: row.company ?? null,
        title: row.title ?? null,
        open_profile: openProfileFromImport(row),
        status: "queued",
        current_step_position: 0,
        next_action_at: nowIso,
        metadata: {
          ...(providerHint ? { public_identifier: providerHint } : {}),
          ...(email ? { email } : {}),
          ...(socials.instagram_url
            ? { instagram_url: socials.instagram_url }
            : {}),
          ...(socials.facebook_url
            ? { facebook_url: socials.facebook_url }
            : {}),
        },
      },
    });
  }

  // Attach existing contacts by email (one query). Create missing contacts only
  // for email campaigns — LinkedIn basket enrollment should not block on CRM.
  const emailsNeedingContact = [
    ...new Set(
      prepared
        .filter((row) => row.needsContact && row.email && !row.insert.contact_id)
        .map((row) => row.email as string)
    ),
  ];
  const emailsToLink = [
    ...new Set(
      prepared
        .filter((row) => !row.insert.contact_id && row.email)
        .map((row) => row.email as string)
    ),
  ];

  const contactByEmail = new Map<string, string>();
  if (emailsToLink.length) {
    const existingContacts = await selectRowsWhereIn<{
      id: string;
      email: string | null;
    }>(emailsToLink, (chunk) =>
      supabaseAdmin
        .from("contacts")
        .select("id, email")
        .eq("coach_id", coachId)
        .in("email", chunk)
    );
    for (const contact of existingContacts) {
      const normalized = normalizePoolEmail(
        typeof contact.email === "string" ? contact.email : null
      );
      if (normalized && contact.id) contactByEmail.set(normalized, contact.id);
    }
  }

  const toCreate = emailsNeedingContact.filter(
    (email) => !contactByEmail.has(email)
  );
  if (toCreate.length) {
    const byEmail = new Map<string, PreparedLead>();
    for (const row of prepared) {
      if (row.email && toCreate.includes(row.email) && !byEmail.has(row.email)) {
        byEmail.set(row.email, row);
      }
    }
    const payloads = [...byEmail.entries()].map(([email, row]) => ({
      coach_id: coachId,
      type: "prospect" as const,
      prospect_source: "campaign_import",
      prospect_status: "leads",
      email,
      phone: row.phone ?? null,
      full_name:
        [row.insert.first_name, row.insert.last_name].filter(Boolean).join(" ") ||
        email,
      first_name: row.insert.first_name,
      last_name: row.insert.last_name,
      business_name: row.insert.company,
      job_title: row.insert.title,
      linkedin_url: row.insert.linkedin_url,
      linkedin_provider_id: row.insert.linkedin_provider_id,
    }));

    for (let i = 0; i < payloads.length; i += 100) {
      const chunk = payloads.slice(i, i + 100);
      const { data: created, error: createError } = await supabaseAdmin
        .from("contacts")
        .insert(chunk)
        .select("id, email");
      if (createError) {
        // Fall back to per-row insert so one bad row doesn't block the batch.
        for (const payload of chunk) {
          const { data: one, error: oneError } = await supabaseAdmin
            .from("contacts")
            .insert(payload)
            .select("id, email")
            .maybeSingle();
          if (oneError || !one?.id) continue;
          const normalized = normalizePoolEmail(
            typeof one.email === "string" ? one.email : payload.email
          );
          if (normalized) contactByEmail.set(normalized, one.id);
        }
        continue;
      }
      for (const contact of created ?? []) {
        const normalized = normalizePoolEmail(
          typeof contact.email === "string" ? contact.email : null
        );
        if (normalized && contact.id) contactByEmail.set(normalized, contact.id);
      }
    }
  }

  const contactByPhone = new Map<string, string>();
  if (campaignChannel === "whatsapp") {
    const phonesNeeded = [
      ...new Set(
        prepared
          .filter((row) => row.needsContact && row.phone && !row.insert.contact_id)
          .map((row) => row.phone as string)
      ),
    ];
    if (phonesNeeded.length) {
      const existingByPhone = await selectRowsWhereIn<{
        id: string;
        phone: string | null;
      }>(phonesNeeded, (chunk) =>
        supabaseAdmin
          .from("contacts")
          .select("id, phone")
          .eq("coach_id", coachId)
          .in("phone", chunk)
      );
      for (const contact of existingByPhone) {
        const key = normalizePoolPhone(
          typeof contact.phone === "string" ? contact.phone : null
        );
        if (key && contact.id && !contactByPhone.has(key)) {
          contactByPhone.set(key, contact.id);
        }
      }
      const missing = phonesNeeded.filter((phone) => !contactByPhone.has(phone));
      for (const phone of missing) {
        const row = prepared.find((item) => item.phone === phone);
        if (!row) continue;
        const { data: created, error: createError } = await supabaseAdmin
          .from("contacts")
          .insert({
            coach_id: coachId,
            type: "prospect",
            prospect_source: "campaign_import",
            prospect_status: "leads",
            phone,
            email: row.email,
            full_name:
              [row.insert.first_name, row.insert.last_name]
                .filter(Boolean)
                .join(" ") || phone,
            first_name: row.insert.first_name,
            last_name: row.insert.last_name,
            business_name: row.insert.company,
            job_title: row.insert.title,
            linkedin_url: row.insert.linkedin_url,
          })
          .select("id")
          .maybeSingle();
        if (createError || !created?.id) continue;
        contactByPhone.set(phone, created.id);
      }
    }
  }

  const inserts: LeadInsertRow[] = [];
  for (const row of prepared) {
    if (!row.insert.contact_id && row.email) {
      const linked = contactByEmail.get(row.email);
      if (linked) {
        if (existingContactIds.has(linked)) {
          skipped += 1;
          continue;
        }
        row.insert.contact_id = linked;
        existingContactIds.add(linked);
      }
    }
    if (!row.insert.contact_id && row.phone) {
      const linked = contactByPhone.get(row.phone);
      if (linked) {
        if (existingContactIds.has(linked)) {
          skipped += 1;
          continue;
        }
        row.insert.contact_id = linked;
        existingContactIds.add(linked);
      }
    }
    if (
      (campaignChannel === "email" || campaignChannel === "whatsapp") &&
      !row.insert.contact_id
    ) {
      skipped += 1;
      continue;
    }
    inserts.push(row.insert);
  }

  // A results sequence sends straight away: no pacing into send hours.
  if (inserts.length && !sendsAtAnyHour(campaign.source_playbook_id, 0)) {
    const { count: queuedBefore, error: queuedCountError } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .eq("coach_id", coachId)
      .eq("status", "queued");
    if (queuedCountError) throw new Error(queuedCountError.message);
    const alreadyQueued = queuedBefore ?? 0;
    const paced = staggerInviteActionTimes({
      count: alreadyQueued + inserts.length,
      dailyLimit:
        typeof campaign.daily_invite_limit === "number"
          ? campaign.daily_invite_limit
          : 20,
      timezone: (campaign.timezone as string | null) ?? null,
      sendRules: campaign.send_rules,
    });
    for (let i = 0; i < inserts.length; i += 1) {
      const at = paced[alreadyQueued + i];
      if (at) inserts[i]!.next_action_at = at.toISOString();
    }
  }

  let added = 0;
  const addedIds: string[] = [];
  for (let i = 0; i < inserts.length; i += 100) {
    const chunk = inserts.slice(i, i + 100);
    const { data, error } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .insert(chunk)
      .select("id");
    if (error) {
      // Unique races / partial failures: try one-by-one so good rows still land.
      for (const lead of chunk) {
        const { data: one, error: oneError } = await supabaseAdmin
          .from("linkedin_campaign_leads")
          .insert(lead)
          .select("id")
          .maybeSingle();
        if (oneError || !one?.id) skipped += 1;
        else {
          added += 1;
          addedIds.push(one.id);
        }
      }
      continue;
    }
    added += data?.length ?? chunk.length;
    for (const row of data ?? []) {
      if (row.id) addedIds.push(row.id);
    }
  }

  if (campaign.status === "running" && addedIds.length > 0) {
    await enqueuePendingJobsForCampaign(coachId, campaignId, addedIds);
  }

  // Campaign people also live in the Pool, so Lead Lists can find them.
  if (added > 0) {
    try {
      const { addCampaignPeopleToPool } = await import(
        "@/lib/leadLists/audienceLists"
      );
      await addCampaignPeopleToPool(coachId, inserts);
    } catch (error) {
      console.warn("campaign people to Pool:", error);
    }
  }

  return { added, skipped, blacklisted, badFit, bcaMembers };
}

/**
 * Assign next_action_at for all queued leads using the campaign daily limit
 * (Mon–Fri send window). Keeps the prospects table / sequence hopper honest.
 */
async function restaggerQueuedLeadTimes(
  coachId: string,
  campaignId: string,
  opts: {
    dailyInviteLimit: number;
    timezone: string | null;
    sendRules: unknown;
  }
) {
  const { data: queued, error } = await fetchAllSupabasePages<{ id: string }>(
    async (from, to) =>
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select("id")
        .eq("campaign_id", campaignId)
        .eq("coach_id", coachId)
        .eq("status", "queued")
        .order("created_at", { ascending: true })
        // Same-batch rows share created_at: active (Open Profile) people first,
        // then keep the order they were paced in.
        .order("open_profile", { ascending: false, nullsFirst: false })
        .order("next_action_at", { ascending: true, nullsFirst: false })
        .range(from, to)
  );
  if (error) throw new Error(error.message ?? "Unable to load queued leads.");
  if (!queued.length) return;

  const times = staggerInviteActionTimes({
    count: queued.length,
    dailyLimit: opts.dailyInviteLimit,
    timezone: opts.timezone,
    sendRules: opts.sendRules,
    usedToday: 0,
  });

  for (let i = 0; i < queued.length; i += 50) {
    const slice = queued.slice(i, i + 50);
    await Promise.all(
      slice.map((lead, offset) => {
        const at = times[i + offset];
        if (!lead.id || !at) return Promise.resolve();
        return supabaseAdmin
          .from("linkedin_campaign_leads")
          .update({ next_action_at: at.toISOString() })
          .eq("id", lead.id)
          .eq("campaign_id", campaignId);
      })
    );
  }
}

export async function deleteCampaignLead(
  coachId: string,
  campaignId: string,
  leadId: string
) {
  const { error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .delete()
    .eq("id", leadId)
    .eq("campaign_id", campaignId)
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);
}

const BCA_MEMBER_NOT_ADDED = "They're a BCA member, so campaigns leave them out. You can still message them yourself.";

/**
 * Put a contact on a campaign. Someone already active is left as they are.
 * A past enrollment is started again from the first step.
 */
export async function enrollContactInCampaign(
  coachId: string,
  campaignId: string,
  contactId: string
) {
  if (!CONTACT_ID_RE.test(contactId) || !CONTACT_ID_RE.test(campaignId)) {
    throw new Error("Invalid id.");
  }
  const { data: existing, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, status, linkedin_url, linkedin_provider_id")
    .eq("coach_id", coachId)
    .eq("campaign_id", campaignId)
    .eq("contact_id", contactId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (existing && isOpenLeadStatus(String(existing.status || ""))) {
    return { added: 0, already: true as const };
  }

  if (existing?.id) {
    const bca = await loadBcaMembers(coachId);
    if (bca.campaignsSkip && bca.isMember(existing.linkedin_url, existing.linkedin_provider_id)) {
      throw new Error(BCA_MEMBER_NOT_ADDED);
    }
    const { error: updateError } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({
        status: "queued",
        current_step_position: 0,
        next_action_at: new Date().toISOString(),
        last_error: null,
      })
      .eq("id", existing.id)
      .eq("coach_id", coachId)
      .eq("campaign_id", campaignId);
    if (updateError) throw new Error(updateError.message);

    const { data: campaign } = await supabaseAdmin
      .from("linkedin_campaigns")
      .select("status")
      .eq("id", campaignId)
      .eq("coach_id", coachId)
      .maybeSingle();
    if (!campaign) throw new Error("Campaign not found.");
    if (campaign.status === "running") {
      await enqueuePendingJobsForCampaign(coachId, campaignId, [existing.id]);
    }
    return { added: 1, already: false as const };
  }

  const result = await addCampaignLeadsFromContacts(coachId, campaignId, [
    contactId,
  ]);
  if (result.added === 0) {
    throw new Error(
      result.blacklisted
        ? "They're on the block list."
        : result.bcaMembers
          ? BCA_MEMBER_NOT_ADDED
          : result.badFit
          ? "They're marked Bad fit. Change their fit in the Pool to add them."
          : "Couldn't add them. This campaign needs a LinkedIn profile or email on the contact."
    );
  }
  return { added: result.added, already: false as const };
}

/** Take someone off an active campaign and keep the row as a past enrollment. */
export async function removeContactFromCampaign(
  coachId: string,
  campaignId: string,
  contactId: string
) {
  if (!CONTACT_ID_RE.test(contactId) || !CONTACT_ID_RE.test(campaignId)) {
    throw new Error("Invalid id.");
  }
  const { data: existing, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, status")
    .eq("coach_id", coachId)
    .eq("campaign_id", campaignId)
    .eq("contact_id", contactId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!existing) throw new Error("They are not in this campaign.");
  if (!isOpenLeadStatus(String(existing.status || ""))) {
    throw new Error("They are not active in this campaign.");
  }

  const { error: jobError } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ status: "cancelled", last_error: "Removed from campaign" })
    .eq("lead_id", existing.id)
    .eq("coach_id", coachId)
    .in("status", ["pending", "awaiting_coach", "running"]);
  if (jobError) throw new Error(jobError.message);

  const { error: updateError } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .update({ status: "skipped", next_action_at: null })
    .eq("id", existing.id)
    .eq("coach_id", coachId)
    .eq("campaign_id", campaignId);
  if (updateError) throw new Error(updateError.message);
}

const PAUSABLE_LEAD_STATUSES = new Set([
  "queued",
  "invited",
  "connected",
  "in_sequence",
]);

const MAX_LEAD_BATCH = 100;

function asLeadIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !CONTACT_ID_RE.test(item)) continue;
    if (!ids.includes(item)) ids.push(item);
    if (ids.length >= MAX_LEAD_BATCH) break;
  }
  return ids;
}

function appendLeadFunnelEvent(
  existing: unknown,
  event: { type: string; meta?: Record<string, unknown> }
) {
  const list = Array.isArray(existing) ? [...existing] : [];
  list.push({
    type: event.type,
    at: new Date().toISOString(),
    ...(event.meta ? { meta: event.meta } : {}),
  });
  return list.slice(-40);
}

function pausedFromStatus(events: unknown): string | null {
  if (!Array.isArray(events)) return null;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (!event || typeof event !== "object") continue;
    const row = event as { type?: unknown; meta?: { from?: unknown } };
    if (row.type !== "sequence_paused") continue;
    return typeof row.meta?.from === "string" ? row.meta.from : null;
  }
  return null;
}

export async function deleteCampaignLeads(
  coachId: string,
  campaignId: string,
  leadIds: unknown
) {
  const ids = asLeadIds(leadIds);
  if (!ids.length) return { deleted: 0 };
  const { error, count } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .delete({ count: "exact" })
    .in("id", ids)
    .eq("campaign_id", campaignId)
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);
  return { deleted: count ?? ids.length };
}

export async function pauseCampaignLeads(
  coachId: string,
  campaignId: string,
  leadIds: unknown
) {
  const ids = asLeadIds(leadIds);
  if (!ids.length) return { updated: 0 };
  const { data: leads, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, status, funnel_events")
    .in("id", ids)
    .eq("campaign_id", campaignId)
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);

  const { cancelOpenSendJobs } = await import("@/lib/unipile/remindQueue");
  let updated = 0;
  for (const lead of leads ?? []) {
    const status = String(lead.status || "");
    if (!PAUSABLE_LEAD_STATUSES.has(status)) continue;
    const { error: upErr } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({
        status: "paused",
        funnel_events: appendLeadFunnelEvent(lead.funnel_events, {
          type: "sequence_paused",
          meta: { from: status },
        }),
      })
      .eq("id", lead.id);
    if (upErr) throw new Error(upErr.message);
    await cancelOpenSendJobs(lead.id as string, "Lead paused");
    updated += 1;
  }
  return { updated };
}

export async function resumeCampaignLeads(
  coachId: string,
  campaignId: string,
  leadIds: unknown
) {
  const ids = asLeadIds(leadIds);
  if (!ids.length) return { updated: 0 };
  const { data: leads, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, status, current_step_position, funnel_events")
    .in("id", ids)
    .eq("campaign_id", campaignId)
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);

  let updated = 0;
  for (const lead of leads ?? []) {
    if (String(lead.status || "") !== "paused") continue;
    const from = pausedFromStatus(lead.funnel_events);
    const nextStatus =
      from && PAUSABLE_LEAD_STATUSES.has(from)
        ? from
        : Number(lead.current_step_position ?? 0) > 0
          ? "in_sequence"
          : "queued";
    const { error: upErr } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({
        status: nextStatus,
        funnel_events: appendLeadFunnelEvent(lead.funnel_events, {
          type: "sequence_resumed",
          meta: { to: nextStatus },
        }),
      })
      .eq("id", lead.id);
    if (upErr) throw new Error(upErr.message);
    updated += 1;
  }
  if (updated > 0) {
    const { data: campaign } = await supabaseAdmin
      .from("linkedin_campaigns")
      .select("status")
      .eq("id", campaignId)
      .eq("coach_id", coachId)
      .maybeSingle();
    if (campaign?.status === "running") {
      await enqueuePendingJobsForCampaign(coachId, campaignId);
    }
  }
  return { updated };
}

export async function moveCampaignLeads(
  coachId: string,
  campaignId: string,
  leadIds: unknown,
  targetCampaignId: string
) {
  if (!CONTACT_ID_RE.test(targetCampaignId) || targetCampaignId === campaignId) {
    throw new Error("Pick a different campaign.");
  }
  const ids = asLeadIds(leadIds);
  if (!ids.length) return { moved: 0 };
  const { data: leads, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select(
      "id, contact_id, linkedin_url, linkedin_provider_id, first_name, last_name, company, title"
    )
    .in("id", ids)
    .eq("campaign_id", campaignId)
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);

  const { enrollLeadInOtherCampaign } = await import(
    "@/lib/unipile/sequenceAdvance"
  );
  let moved = 0;
  for (const lead of leads ?? []) {
    await enrollLeadInOtherCampaign({
      coachId,
      sourceCampaignId: campaignId,
      targetCampaignId,
      lead,
    });
    await deleteCampaignLead(coachId, campaignId, lead.id as string);
    moved += 1;
  }
  return { moved };
}

/**
 * Hard-delete. AuthZ is coach_id on the row (same as update/archive). Missing
 * or foreign campaigns return false so the route can 404 without an existence
 * oracle. Steps, leads, and send jobs cascade in the DB; conversations and
 * contacts are not campaign-owned and stay. Cancel open jobs first so the
 * worker cannot pick a row mid-delete.
 *
 * Starter playbooks (Connector, etc.) are remembered as dismissed so
 * listCampaigns → ensureDefaultCampaigns does not recreate them.
 */
export async function deleteCampaign(coachId: string, campaignId: string) {
  const { data: owned, error: ownedError } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, source_playbook_id")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (ownedError) throw new Error(ownedError.message);
  if (!owned) return false;

  const playbookId =
    typeof owned.source_playbook_id === "string" &&
    owned.source_playbook_id.trim()
      ? owned.source_playbook_id.trim()
      : null;
  if (playbookId) {
    await dismissCampaignPlaybook(coachId, playbookId);
  }

  const { cancelOpenSendJobsForCampaign } = await import(
    "@/lib/unipile/remindQueue"
  );
  await cancelOpenSendJobsForCampaign(coachId, campaignId, "Campaign deleted");

  const { error, count } = await supabaseAdmin
    .from("linkedin_campaigns")
    .delete({ count: "exact" })
    .eq("id", campaignId)
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

async function dismissCampaignPlaybook(coachId: string, playbookId: string) {
  const { data: coach, error } = await supabaseAdmin
    .from("coaches")
    .select("dismissed_campaign_playbooks")
    .eq("id", coachId)
    .maybeSingle();
  if (error) {
    // Column may not exist yet on older DBs — don't block delete.
    console.error("dismissCampaignPlaybook load:", error);
    return;
  }
  const existing = Array.isArray(coach?.dismissed_campaign_playbooks)
    ? (coach.dismissed_campaign_playbooks as unknown[]).filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0
      )
    : [];
  if (existing.includes(playbookId)) return;
  const { error: updateError } = await supabaseAdmin
    .from("coaches")
    .update({
      dismissed_campaign_playbooks: [...existing, playbookId],
    })
    .eq("id", coachId);
  if (updateError) {
    console.error("dismissCampaignPlaybook save:", updateError);
  }
}

export async function setCampaignStatus(
  coachId: string,
  campaignId: string,
  status: CampaignStatus
) {
  // LinkedIn campaigns must use a LinkedIn Unipile account — Gmail/Outlook
  // rows make every invite fail with "Could not resolve LinkedIn provider id."
  if (status === "running") {
    const { data: row } = await supabaseAdmin
      .from("linkedin_campaigns")
      .select("channel, outreach_account_id, hidden_from_coach")
      .eq("id", campaignId)
      .eq("coach_id", coachId)
      .maybeSingle();
    if (row?.hidden_from_coach) throw new Error("BCA is still checking this campaign. Press Good on it first.");
    const channel = (row?.channel as string | null) || "linkedin";
    if (channel !== "email") {
      const { loadCoachLinkedInSendSettings, loadAccountSendSettings } =
        await import("@/lib/unipile/accountSendPlan");
      const { normalizeUnipileProvider } = await import(
        "@/lib/unipile/providers"
      );
      let accountId = (row?.outreach_account_id as string | null) ?? null;
      if (accountId) {
        const existing = await loadAccountSendSettings(accountId);
        if (
          !existing ||
          normalizeUnipileProvider(existing.provider) !== "LINKEDIN"
        ) {
          accountId = null;
        }
      }
      if (!accountId) {
        const linkedIn = await loadCoachLinkedInSendSettings(coachId);
        if (linkedIn) accountId = linkedIn.id;
      }
      if (accountId && accountId !== row?.outreach_account_id) {
        await updateCampaign(coachId, campaignId, {
          outreach_account_id: accountId,
        });
      }
    }
  }

  const data = await updateCampaign(coachId, campaignId, { status });
  if (!data) throw new Error("Campaign not found.");

  // Do not await enqueue here — large campaigns (1000+ leads) would hang the
  // On toggle for tens of seconds. Callers schedule enqueuePendingJobsForCampaign
  // after the HTTP response (e.g. next/server `after`).
  if (status === "paused" || status === "archived") {
    const { cancelOpenSendJobsForCampaign } = await import(
      "@/lib/unipile/remindQueue"
    );
    await cancelOpenSendJobsForCampaign(
      coachId,
      campaignId,
      status === "archived" ? "Campaign archived" : "Campaign paused"
    );
  }
  return data;
}

export async function enqueuePendingJobsForCampaign(
  coachId: string,
  campaignId: string,
  /** When set, only enqueue for these leads (e.g. freshly added). */
  leadIds?: string[]
) {
  const { data: campaign } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("timezone, send_rules, daily_invite_limit, source_playbook_id, event_at")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  const event = campaignEventFrom(campaign);

  const { jobStatusForStep } = await import("@/lib/unipile/remindQueue");
  const { data: steps } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("position", { ascending: true });
  if (!steps?.length) return { enqueued: 0 };

  const sendRules = parseCampaignSendRules(campaign?.send_rules);
  const timezone =
    (campaign?.timezone as string | null)?.trim() || "Europe/London";

  type EnqueueLead = {
    id: string;
    status: string | null;
    current_step_position: number | null;
    next_action_at: string | null;
    created_at?: string | null;
  };
  const openLeadStatuses = ["queued", "invited", "connected", "in_sequence"];
  let leads: EnqueueLead[];
  if (leadIds?.length) {
    leads = await selectRowsWhereIn<EnqueueLead>(leadIds, (chunk) =>
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select(
          "id, status, current_step_position, next_action_at, created_at"
        )
        .eq("campaign_id", campaignId)
        .eq("coach_id", coachId)
        .in("status", openLeadStatuses)
        .in("id", chunk)
    );
    leads.sort((a, b) =>
      String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""))
    );
  } else {
    const page = await fetchAllSupabasePages<EnqueueLead>(async (from, to) =>
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select("id, status, current_step_position, next_action_at")
        .eq("campaign_id", campaignId)
        .eq("coach_id", coachId)
        .in("status", openLeadStatuses)
        .order("created_at", { ascending: true })
        .range(from, to)
    );
    if (page.error) {
      throw new Error(page.error.message ?? "Unable to load leads.");
    }
    leads = page.data;
  }
  if (!leads.length) return { enqueued: 0 };

  const { data: existingJobs } = await fetchAllSupabasePages<{
    lead_id: string;
    step_id: string;
  }>(async (from, to) =>
    supabaseAdmin
      .from("linkedin_send_jobs")
      .select("lead_id, step_id")
      .eq("campaign_id", campaignId)
      .in("status", ["pending", "running", "awaiting_coach"])
      .order("created_at", { ascending: true })
      .range(from, to)
  );
  const openJobKeys = new Set(
    (existingJobs ?? []).map((j) => `${j.lead_id}:${j.step_id}`)
  );

  const { consumeNonOutboundSteps } = await import(
    "@/lib/unipile/sequenceAdvance"
  );

  type JobInsert = {
    coach_id: string;
    campaign_id: string;
    lead_id: string;
    step_id: string;
    scheduled_for: string;
    status: string;
  };
  const toInsert: JobInsert[] = [];

  for (const lead of leads) {
    let position = Number(lead.current_step_position ?? 0);
    let desired =
      lead.next_action_at && new Date(lead.next_action_at) > new Date()
        ? new Date(lead.next_action_at)
        : new Date();
    let step = steps.find((s) => s.position === position);
    if (!step) continue;
    // Invite already sent (by us or Sales Robot): wait for the accept, never invite twice.
    if (lead.status === "invited" && step.step_type === "invite") continue;

    // Waiting for a reminder: its time comes from the date, and may have gone.
    const forReminder = isReminderStep(steps, position);
    if (forReminder && openJobKeys.has(`${lead.id}:${step.id}`)) continue;

    if (forReminder || !campaignStepCreatesJob(String(step.step_type), step.config)) {
      const consumed = await consumeNonOutboundSteps({
        steps: steps as Array<{
          id?: string;
          position: number;
          step_type: string;
          wait_hours?: number | null;
          config?: unknown;
        }>,
        lead,
        campaignId,
        coachId,
        startPosition: position,
        event,
        alreadyWaiting: forReminder,
      });
      await supabaseAdmin
        .from("linkedin_campaign_leads")
        .update({
          current_step_position: consumed.position,
          next_action_at: consumed.completed
            ? null
            : consumed.nextAction?.toISOString() ?? null,
          ...(consumed.completed ? { status: "completed" } : {}),
        })
        .eq("id", lead.id);
      if (consumed.completed || !consumed.nextAction) continue;
      position = consumed.position;
      desired = consumed.nextAction;
      step = steps.find((s) => s.position === position);
      if (
        !step ||
        !campaignStepCreatesJob(String(step.step_type), step.config)
      )
        continue;
    }

    if (openJobKeys.has(`${lead.id}:${step.id}`)) continue;

    const scheduled = (
      sendsAtAnyHour(campaign?.source_playbook_id, step.position) ||
      isReminderStep(steps, step.position)
        ? desired
        : nextCampaignSendAt({ now: desired, timezone, rules: sendRules })
    ).toISOString();

    const status = jobStatusForStep(
      step.step_type === "message" ? (step.send_mode as string | null) : "auto",
      String(step.step_type)
    );

    toInsert.push({
      coach_id: coachId,
      campaign_id: campaignId,
      lead_id: lead.id,
      step_id: step.id,
      scheduled_for: scheduled,
      status,
    });
    openJobKeys.add(`${lead.id}:${step.id}`);
  }

  let enqueued = 0;
  for (let i = 0; i < toInsert.length; i += 100) {
    const chunk = toInsert.slice(i, i + 100);
    const { data, error } = await supabaseAdmin
      .from("linkedin_send_jobs")
      .insert(chunk)
      .select("id");
    if (error) {
      for (const row of chunk) {
        const { error: oneError } = await supabaseAdmin
          .from("linkedin_send_jobs")
          .insert(row);
        if (!oneError) enqueued += 1;
      }
      continue;
    }
    enqueued += data?.length ?? chunk.length;
  }
  return { enqueued };
}

export function buildMessageBody(
  template: string,
  lead: OutreachLeadFields,
  extras?: Record<string, string | null | undefined>
) {
  // The last check before LinkedIn: no em dashes, no dash on its own.
  return noDashes(renderOutreachTemplate(template, outreachTemplateVars(lead, extras)));
}

export async function applyCampaignPlaybook(
  coachId: string,
  campaignId: string,
  playbookId: string
) {
  const { getPlaybook } = await import("@/lib/unipile/playbooks");
  const playbook = getPlaybook(playbookId);
  if (!playbook) throw new Error("Playbook not found.");
  const { data: campaign } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id")
    .eq("id", campaignId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (!campaign) throw new Error("Campaign not found.");
  await supabaseAdmin
    .from("linkedin_campaigns")
    .update({
      channel: playbook.channel,
      ...(playbook.dailyInviteLimit
        ? { daily_invite_limit: playbook.dailyInviteLimit }
        : {}),
    })
    .eq("id", campaignId)
    .eq("coach_id", coachId);
  const steps = await replaceCampaignSteps(
    campaignId,
    playbook.steps.map((s, i) => ({ ...s, position: i }))
  );
  return { playbook: { id: playbook.id, name: playbook.name }, steps };
}
