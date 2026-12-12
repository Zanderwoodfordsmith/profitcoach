/**
 * Coach-send ("remind") campaign steps: due queue, manual send/skip/snooze, fallback auto.
 */

import {
  clearedOpenProfileSend,
  leadGotOpenProfileMessage,
} from "@/lib/unipile/openProfileInvite";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { bookingLinkForCoachLead } from "@/lib/booking/leadLink";
import { buildMessageBody } from "@/lib/unipile/campaigns";
import {
  CHAT_STOP_MESSAGES,
  chatStopReasonBeforeSend,
  sendCampaignLinkedInMessage,
} from "@/lib/unipile/campaignLinkedInSend";
import { advanceLeadAfterStep } from "@/lib/unipile/worker";
import {
  checkOutreachSendSafety,
  recordSuccessfulOutreachSend,
} from "@/lib/unipile/outreachSendSafety";
import { loadAccountSendSettings } from "@/lib/unipile/accountSendPlan";
import {
  resolveStepBodyForLead,
  buildLeadAssessmentUrl,
  buildLeadAssessmentProUrl,
} from "@/lib/unipile/interest";
import { callWaitFrom, inviteNoConnectFrom, messageMediaFrom, messageSendConfigFrom } from "@/lib/unipile/campaignStepTypes";

export type RemindQueueItem = {
  job_id: string;
  campaign_id: string;
  campaign_name: string;
  lead_id: string;
  step_id: string;
  step_type: string;
  step_position: number;
  scheduled_for: string;
  draft_body: string | null;
  preview_body: string;
  fallback_hours: number | null;
  fallback_at: string | null;
  state: "upcoming" | "due" | "overdue";
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  linkedin_url: string | null;
  contact_id: string | null;
  call_wait: boolean;
};

function jobStatusForStep(
  sendMode: string | null | undefined,
  stepType?: string | null
): "pending" | "awaiting_coach" {
  if (stepType === "call") return "awaiting_coach";
  return sendMode === "remind" ? "awaiting_coach" : "pending";
}

export { jobStatusForStep };

export async function cancelOpenSendJobs(leadId: string, reason: string) {
  await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ status: "cancelled", last_error: reason })
    .eq("lead_id", leadId)
    .in("status", ["pending", "awaiting_coach", "running"]);
}

export async function cancelOpenSendJobsForCampaign(
  coachId: string,
  campaignId: string,
  reason: string
) {
  await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ status: "cancelled", last_error: reason })
    .eq("coach_id", coachId)
    .eq("campaign_id", campaignId)
    .in("status", ["pending", "awaiting_coach"]);
}

export async function renderPreviewForJob(input: {
  coachId: string;
  lead: Record<string, unknown>;
  step: Record<string, unknown>;
  draftBody?: string | null;
  useFallback?: boolean;
}): Promise<string> {
  const { data: coachRow } = await supabaseAdmin
    .from("profiles")
    .select("full_name, first_name")
    .eq("id", input.coachId)
    .maybeSingle();
  const coachName =
    (coachRow?.full_name as string) ||
    (coachRow?.first_name as string) ||
    "";
  const assessmentUrl = await buildLeadAssessmentUrl({
    coachId: input.coachId,
    contactId: (input.lead.contact_id as string | null) ?? null,
    firstName: input.lead.first_name as string | null,
    lastName: input.lead.last_name as string | null,
    company: input.lead.company as string | null,
  });
  const assessmentProUrl = await buildLeadAssessmentProUrl({
    coachId: input.coachId,
    contactId: (input.lead.contact_id as string | null) ?? null,
    firstName: input.lead.first_name as string | null,
    lastName: input.lead.last_name as string | null,
    company: input.lead.company as string | null,
  });
  const { loadScorecardOutreachVars } = await import(
    "@/lib/unipile/scorecardVars"
  );
  const scorecardVars = await loadScorecardOutreachVars({
    coachId: input.coachId,
    contactId: (input.lead.contact_id as string | null) ?? null,
  });
  const { usesTheirBusiness, theirBusinessForLead } = await import("@/lib/campaigns/theirBusiness");
  const leadId = (input.lead.id as string | null) ?? null;
  const anyBody = [input.draftBody, input.step.body, input.step.fallback_body, JSON.stringify(input.step.variants ?? null)]
    .map((b) => (typeof b === "string" ? b : ""))
    .join("\n");
  const extras = {
    their_business: leadId && usesTheirBusiness(anyBody) ? await theirBusinessForLead(leadId) : "",
    booking_link: await bookingLinkForCoachLead(input.coachId, leadId),
    assessment_url: assessmentUrl,
    scorecard_url: assessmentUrl,
    scorecard_link: assessmentUrl,
    assessment_pro_url: assessmentProUrl,
    coach_name: coachName,
    review_name: "Business Clarity Review",
    ...(scorecardVars ?? {}),
    boss_score_report_link:
      scorecardVars?.boss_score_report_link || assessmentUrl || "",
  };

  if (input.step.step_type === "call") {
    const notes = (input.draftBody || (input.step.body as string) || "").trim();
    return notes || "Call them";
  }

  if (input.draftBody?.trim()) {
    return buildMessageBody(input.draftBody, input.lead as never, extras);
  }

  const template = input.useFallback
    ? ((input.step.fallback_body as string) ||
        (input.step.body as string) ||
        "")
    : ((input.step.body as string) || "");

  if (input.useFallback) {
    return buildMessageBody(template, input.lead as never, extras);
  }

  const picked = await resolveStepBodyForLead({
    leadId: input.lead.id as string,
    stepId: input.step.id as string,
    body: template,
    variants: input.step.variants,
    abAssignments: input.lead.ab_assignments,
    preferredVariantKey: scorecardVars?.business_level_number || null,
  });
  return buildMessageBody(picked.body, input.lead as never, extras);
}

function classifyState(
  scheduledFor: string,
  now = Date.now()
): "upcoming" | "due" | "overdue" {
  const dueAt = new Date(scheduledFor).getTime();
  if (dueAt > now) return "upcoming";
  const overdueAfterMs = 24 * 3600 * 1000;
  if (now - dueAt >= overdueAfterMs) return "overdue";
  return "due";
}

export async function countRemindDue(coachId: string): Promise<{
  due: number;
  overdue: number;
  upcoming: number;
}> {
  const { data: jobs } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select("id, scheduled_for, campaign_id")
    .eq("coach_id", coachId)
    .eq("status", "awaiting_coach");

  if (!jobs?.length) return { due: 0, overdue: 0, upcoming: 0 };

  const campaignIds = [...new Set(jobs.map((j) => j.campaign_id as string))];
  const { data: campaigns } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, status")
    .in("id", campaignIds)
    .eq("coach_id", coachId);

  const running = new Set(
    (campaigns ?? [])
      .filter((c) => c.status === "running")
      .map((c) => c.id as string)
  );

  let due = 0;
  let overdue = 0;
  let upcoming = 0;
  for (const job of jobs) {
    if (!running.has(job.campaign_id as string)) continue;
    const state = classifyState(job.scheduled_for as string);
    if (state === "upcoming") upcoming += 1;
    else if (state === "overdue") overdue += 1;
    else due += 1;
  }
  return { due, overdue, upcoming };
}

export async function listRemindQueue(
  coachId: string,
  opts?: { includeUpcoming?: boolean }
): Promise<RemindQueueItem[]> {
  const includeUpcoming = opts?.includeUpcoming !== false;
  const { data: jobs, error } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select(
      "id, campaign_id, lead_id, step_id, scheduled_for, draft_body, coach_id"
    )
    .eq("coach_id", coachId)
    .eq("status", "awaiting_coach")
    .order("scheduled_for", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  if (!jobs?.length) return [];

  const campaignIds = [...new Set(jobs.map((j) => j.campaign_id as string))];
  const leadIds = [...new Set(jobs.map((j) => j.lead_id as string))];
  const stepIds = [...new Set(jobs.map((j) => j.step_id as string))];

  const [{ data: campaigns }, { data: leads }, { data: steps }] =
    await Promise.all([
      supabaseAdmin
        .from("linkedin_campaigns")
        .select("id, name, status")
        .in("id", campaignIds)
        .eq("coach_id", coachId),
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select(
          "id, first_name, last_name, company, linkedin_url, contact_id, ab_assignments"
        )
        .in("id", leadIds),
      supabaseAdmin
        .from("linkedin_campaign_steps")
        .select(
          "id, position, body, fallback_body, fallback_hours, variants, send_mode, step_type, config"
        )
        .in("id", stepIds),
    ]);

  const campaignById = new Map((campaigns ?? []).map((c) => [c.id as string, c]));
  const leadById = new Map((leads ?? []).map((l) => [l.id as string, l]));
  const stepById = new Map((steps ?? []).map((s) => [s.id as string, s]));

  const items: RemindQueueItem[] = [];
  for (const job of jobs) {
    const campaign = campaignById.get(job.campaign_id as string);
    const lead = leadById.get(job.lead_id as string);
    const step = stepById.get(job.step_id as string);
    if (!campaign || campaign.status !== "running" || !lead || !step) continue;

    const state = classifyState(job.scheduled_for as string);
    if (!includeUpcoming && state === "upcoming") continue;

    const fallbackHours =
      step.fallback_hours != null ? Number(step.fallback_hours) : null;
    const fallbackAt =
      fallbackHours != null && Number.isFinite(fallbackHours)
        ? new Date(
            new Date(job.scheduled_for as string).getTime() +
              fallbackHours * 3600 * 1000
          ).toISOString()
        : null;

    const preview = await renderPreviewForJob({
      coachId,
      lead: lead as Record<string, unknown>,
      step: step as Record<string, unknown>,
      draftBody: job.draft_body as string | null,
    });

    items.push({
      job_id: job.id as string,
      campaign_id: job.campaign_id as string,
      campaign_name: (campaign.name as string) || "Campaign",
      lead_id: job.lead_id as string,
      step_id: job.step_id as string,
      step_type: String(step.step_type || "message"),
      step_position: Number(step.position ?? 0),
      scheduled_for: job.scheduled_for as string,
      draft_body: (job.draft_body as string | null) ?? null,
      preview_body: preview,
      fallback_hours: fallbackHours,
      fallback_at: fallbackAt,
      state,
      first_name: (lead.first_name as string | null) ?? null,
      last_name: (lead.last_name as string | null) ?? null,
      company: (lead.company as string | null) ?? null,
      linkedin_url: (lead.linkedin_url as string | null) ?? null,
      contact_id: (lead.contact_id as string | null) ?? null,
      call_wait: callWaitFrom(step.config),
    });
  }

  return items;
}

async function loadAwaitingJob(coachId: string, jobId: string) {
  const { data: job, error } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("coach_id", coachId)
    .eq("status", "awaiting_coach")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!job) throw new Error("Remind job not found or already handled.");

  const { data: campaign } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("*, linkedin_outreach_accounts(unipile_account_id, status)")
    .eq("id", job.campaign_id)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (!campaign || campaign.status !== "running") {
    throw new Error("Campaign is not running.");
  }

  const { data: step } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select("*")
    .eq("id", job.step_id)
    .maybeSingle();
  const { data: lead } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("*")
    .eq("id", job.lead_id)
    .maybeSingle();
  if (!step || !lead) throw new Error("Step or lead missing.");

  return { job, campaign, step, lead };
}

function leadIsStillOnStep(
  lead: Record<string, unknown>,
  step: Record<string, unknown>
): boolean {
  return Number(lead.current_step_position ?? 0) === Number(step.position);
}

async function advanceIfStillOnStep(input: {
  coachId: string;
  campaignId: string;
  lead: Record<string, unknown>;
  step: Record<string, unknown>;
}) {
  if (!leadIsStillOnStep(input.lead, input.step)) return;
  await advanceLeadAfterStep({
    lead: input.lead,
    campaignId: input.campaignId,
    coachId: input.coachId,
    nextPosition: Number(input.step.position) + 1,
    patch: { status: "in_sequence" },
  });
}

async function resolveAccountAndProvider(input: {
  campaign: Record<string, unknown>;
  lead: Record<string, unknown>;
}) {
  const accountRel = input.campaign.linkedin_outreach_accounts as
    | { unipile_account_id?: string; status?: string }
    | { unipile_account_id?: string; status?: string }[]
    | null;
  const account = Array.isArray(accountRel) ? accountRel[0] : accountRel;
  const accountId = account?.unipile_account_id;
  if (!accountId || account?.status === "CREDENTIALS") {
    throw new Error("LinkedIn account missing or disconnected.");
  }

  let providerId = input.lead.linkedin_provider_id as string | null;
  if (!providerId) {
    const { resolveUnipileUser } = await import("@/lib/unipile/client");
    const { linkedInPublicIdentifier } = await import(
      "@/lib/unipile/linkedinUrl"
    );
    const meta = (input.lead.metadata || {}) as Record<string, unknown>;
    const pub =
      (meta.public_identifier as string | undefined) ||
      (input.lead.linkedin_url
        ? linkedInPublicIdentifier(input.lead.linkedin_url as string)
        : null);
    if (!pub) throw new Error("Could not resolve LinkedIn provider id.");
    const resolved = await resolveUnipileUser(pub, accountId);
    if (!resolved.ok || !resolved.data) {
      throw new Error("Could not resolve LinkedIn provider id.");
    }
    const data = resolved.data as Record<string, unknown>;
    providerId =
      (data.provider_id as string | undefined) ||
      (data.id as string | undefined) ||
      null;
    if (!providerId) throw new Error("Could not resolve LinkedIn provider id.");
    await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({ linkedin_provider_id: providerId })
      .eq("id", input.lead.id);
  }

  return { accountId, providerId };
}

/**
 * Coach sends a connection request by hand. The person then waits on this step
 * until they accept, the same as an automatic one. Already connected: straight
 * on to the first message.
 */
async function sendRemindInvite(input: {
  coachId: string;
  body?: string | null;
  loaded: Awaited<ReturnType<typeof loadAwaitingJob>>;
}) {
  const { job, campaign, step, lead } = input.loaded;
  // An emptied box means "no note", not "use the template".
  const note =
    input.body != null && !input.body.trim()
      ? ""
      : await renderPreviewForJob({
          coachId: input.coachId,
          lead: lead as Record<string, unknown>,
          step: step as Record<string, unknown>,
          draftBody: input.body ?? (job.draft_body as string | null),
        });
  if (note.length > 300) {
    throw new Error(`LinkedIn allows 300 characters in a connection note. This one is ${note.length}.`);
  }

  const { data: claimed } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ status: "running", attempts: (job.attempts ?? 0) + 1 })
    .eq("id", job.id)
    .eq("status", "awaiting_coach")
    .select("id")
    .maybeSingle();
  if (!claimed) throw new Error("Remind job not found or already handled.");

  try {
    const { accountId, providerId } = await resolveAccountAndProvider({
      campaign: campaign as Record<string, unknown>,
      lead: lead as Record<string, unknown>,
    });
    const { sendUnipileInvitation } = await import("@/lib/unipile/client");
    const res = await sendUnipileInvitation({
      account_id: accountId,
      provider_id: providerId,
      message: note || undefined,
    });
    const connected =
      !res.ok &&
      (String(res.error || "").includes("already_connected") ||
        (res.raw as { type?: string })?.type === "errors/already_connected");
    if (!res.ok && !connected) throw new Error(res.error || "Invite failed");

    if (connected) {
      await advanceLeadAfterStep({
        lead,
        campaignId: job.campaign_id as string,
        coachId: input.coachId,
        nextPosition: (step.position as number) + 1,
        patch: { status: "connected" },
      });
    } else {
      const noConnect = inviteNoConnectFrom(step.config);
      await supabaseAdmin
        .from("linkedin_campaign_leads")
        .update({
          status: "invited",
          invitation_id: res.data?.invitation_id ?? null,
          last_error: null,
          ...clearedOpenProfileSend((lead as { metadata?: unknown }).metadata),
          next_action_at:
            noConnect.on_no_connect === "other_campaign" && noConnect.no_connect_wait_hours
              ? new Date(Date.now() + noConnect.no_connect_wait_hours * 3600 * 1000).toISOString()
              : null,
        })
        .eq("id", lead.id);
    }

    await supabaseAdmin
      .from("linkedin_send_jobs")
      .update({
        status: "succeeded",
        provider_ref: connected ? "already_connected" : res.data?.invitation_id ?? null,
        draft_body: input.body ?? job.draft_body,
        sent_by: "coach",
        last_error: null,
      })
      .eq("id", job.id);

    if (!connected) {
      const outreachAccountId = (campaign.outreach_account_id as string | null) ?? null;
      try {
        await recordSuccessfulOutreachSend({
          coachId: input.coachId,
          jobId: job.id as string,
          outreachAccountId,
          sendAccount: outreachAccountId ? await loadAccountSendSettings(outreachAccountId) : null,
          kind: "invite",
          delaySeed: String(job.id),
        });
      } catch {
        /* LinkedIn already sent — do not revert the job. */
      }
    }
    return { ok: true as const };
  } catch (err) {
    await supabaseAdmin
      .from("linkedin_send_jobs")
      .update({
        status: "awaiting_coach",
        last_error: err instanceof Error ? err.message : "Send failed",
      })
      .eq("id", job.id);
    throw err;
  }
}

/** Coach sends (optional edited body) and advances the lead. */
export async function sendRemindJob(input: {
  coachId: string;
  jobId: string;
  body?: string | null;
}) {
  const loaded = await loadAwaitingJob(input.coachId, input.jobId);
  const { job, campaign, step, lead } = loaded;
  if (step.step_type === "invite") {
    return sendRemindInvite({ coachId: input.coachId, body: input.body, loaded });
  }
  if (step.step_type !== "message") {
    throw new Error("Only messages and connection requests can be coach-sent.");
  }

  const { data: claimed } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ status: "running", attempts: (job.attempts ?? 0) + 1 })
    .eq("id", job.id)
    .eq("status", "awaiting_coach")
    .select("id")
    .maybeSingle();
  if (!claimed) throw new Error("Remind job not found or already handled.");

  try {
    const text = await renderPreviewForJob({
      coachId: input.coachId,
      lead: lead as Record<string, unknown>,
      step: step as Record<string, unknown>,
      draftBody: input.body ?? (job.draft_body as string | null),
    });
    const { accountId, providerId } = await resolveAccountAndProvider({
      campaign: campaign as Record<string, unknown>,
      lead: lead as Record<string, unknown>,
    });
    const sent = await sendCampaignLinkedInMessage({
      coachId: input.coachId,
      campaignId: job.campaign_id as string,
      accountId,
      providerId,
      lead: lead as Record<string, unknown>,
      text,
      stepConfig: messageSendConfigFrom(
        step.config,
        (
          await resolveStepBodyForLead({
            leadId: lead.id as string,
            stepId: step.id as string,
            body: (step.body as string) || "",
            variants: step.variants,
            abAssignments: (lead as { ab_assignments?: unknown }).ab_assignments,
          })
        ).variant
      ),
    });

    await advanceLeadAfterStep({
      lead,
      campaignId: job.campaign_id as string,
      coachId: input.coachId,
      nextPosition: (step.position as number) + 1,
      patch: { status: "in_sequence" },
    });

    await supabaseAdmin
      .from("linkedin_send_jobs")
      .update({
        status: "succeeded",
        provider_ref: sent.messageId,
        draft_body: input.body ?? job.draft_body,
        sent_by: "coach",
        last_error: null,
      })
      .eq("id", job.id);

    const outreachAccountId =
      (campaign.outreach_account_id as string | null) ?? null;
    const sendAccount = outreachAccountId
      ? await loadAccountSendSettings(outreachAccountId)
      : null;
    try {
      await recordSuccessfulOutreachSend({
        coachId: input.coachId,
        jobId: job.id as string,
        outreachAccountId,
        sendAccount,
        kind: "message",
        delaySeed: String(job.id),
      });
    } catch {
      /* LinkedIn already sent — do not revert the job. */
    }

    return { ok: true as const };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Send failed";
    await supabaseAdmin
      .from("linkedin_send_jobs")
      .update({
        status: "awaiting_coach",
        last_error: message,
      })
      .eq("id", job.id);
    throw err;
  }
}

/** Coach marks a call reminder done. Sequence only advances if it was waiting. */
export async function completeCallJob(input: {
  coachId: string;
  jobId: string;
}) {
  const { job, step, lead } = await loadAwaitingJob(input.coachId, input.jobId);
  if (step.step_type !== "call") {
    throw new Error("Only phone-call steps can be marked called.");
  }

  const { data: claimed } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ status: "running", attempts: (job.attempts ?? 0) + 1 })
    .eq("id", job.id)
    .eq("status", "awaiting_coach")
    .select("id")
    .maybeSingle();
  if (!claimed) throw new Error("Call job not found or already handled.");

  await advanceIfStillOnStep({
    coachId: input.coachId,
    campaignId: job.campaign_id as string,
    lead,
    step,
  });

  await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({
      status: "succeeded",
      sent_by: "coach",
      last_error: null,
    })
    .eq("id", job.id);

  return { ok: true as const };
}

export async function skipRemindJob(input: {
  coachId: string;
  jobId: string;
}) {
  const { job, step, lead } = await loadAwaitingJob(input.coachId, input.jobId);

  await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({
      status: "cancelled",
      last_error: "Skipped by coach",
      sent_by: null,
    })
    .eq("id", job.id)
    .eq("status", "awaiting_coach");

  // No request means no way to message them: they leave the campaign.
  if (step.step_type === "invite") {
    await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({ status: "skipped", next_action_at: null, last_error: "Skipped by coach" })
      .eq("id", lead.id);
    return { ok: true as const };
  }

  await advanceIfStillOnStep({
    coachId: input.coachId,
    campaignId: job.campaign_id as string,
    lead,
    step,
  });

  return { ok: true as const };
}

export async function snoozeRemindJob(input: {
  coachId: string;
  jobId: string;
  hours?: number;
  draftBody?: string | null;
}) {
  const { job } = await loadAwaitingJob(input.coachId, input.jobId);
  const hours = Math.max(1, Math.min(168, Number(input.hours ?? 24)));
  const scheduled = new Date(Date.now() + hours * 3600 * 1000).toISOString();
  const patch: Record<string, unknown> = {
    scheduled_for: scheduled,
    last_error: null,
  };
  if (input.draftBody !== undefined) {
    patch.draft_body = input.draftBody;
  }
  const { error } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update(patch)
    .eq("id", job.id)
    .eq("status", "awaiting_coach");
  if (error) throw new Error(error.message);
  return { ok: true as const, scheduled_for: scheduled };
}

export async function saveRemindDraft(input: {
  coachId: string;
  jobId: string;
  draftBody: string;
}) {
  const { job } = await loadAwaitingJob(input.coachId, input.jobId);
  const { error } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .update({ draft_body: input.draftBody.slice(0, 8000) })
    .eq("id", job.id)
    .eq("status", "awaiting_coach");
  if (error) throw new Error(error.message);
  return { ok: true as const };
}

/** Auto-send fallback for remind jobs past their fallback window. */
export async function processRemindFallbacks(): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
  errors: string[];
}> {
  const now = Date.now();
  // Only reminders that can fall back to an auto-send. Reminders the coach
  // handles by hand (no fallback, or a call) used to sit in this window and,
  // once there were 20, hid every fallback behind them.
  const { data: jobs, error } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select("*, linkedin_campaign_steps!inner(id)")
    .eq("status", "awaiting_coach")
    .lte("scheduled_for", new Date().toISOString())
    .eq("linkedin_campaign_steps.step_type", "message")
    .eq("linkedin_campaign_steps.send_mode", "remind")
    .gt("linkedin_campaign_steps.fallback_hours", 0)
    .order("scheduled_for", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  const errors: string[] = [];
  const sentAccounts = new Set<string>();
  // An account that can't send now (limit, hours) is checked once per tick.
  const blockedAccounts = new Set<string>();

  for (const job of jobs ?? []) {
    const { data: step } = await supabaseAdmin
      .from("linkedin_campaign_steps")
      .select("*")
      .eq("id", job.step_id)
      .maybeSingle();
    if (!step || step.step_type === "call") continue;
    if (step.send_mode !== "remind") continue;
    if (step.fallback_hours == null) continue;
    const fallbackHours = Number(step.fallback_hours);
    if (!Number.isFinite(fallbackHours) || fallbackHours <= 0) continue;

    const dueAt = new Date(job.scheduled_for as string).getTime();
    const fallbackAt = dueAt + fallbackHours * 3600 * 1000;
    if (now < fallbackAt) continue;

    if (step.step_type !== "message") continue;

    const { data: campaign } = await supabaseAdmin
      .from("linkedin_campaigns")
      .select("*, linkedin_outreach_accounts(unipile_account_id, status)")
      .eq("id", job.campaign_id)
      .maybeSingle();
    if (!campaign || campaign.status !== "running") {
      await supabaseAdmin
        .from("linkedin_send_jobs")
        .update({
          status: "cancelled",
          last_error: "Campaign not running",
        })
        .eq("id", job.id);
      continue;
    }

    const { data: lead } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .select("*")
      .eq("id", job.lead_id)
      .maybeSingle();
    if (!lead) {
      await supabaseAdmin
        .from("linkedin_send_jobs")
        .update({ last_error: "Lead missing." })
        .eq("id", job.id)
        .eq("status", "awaiting_coach");
      continue;
    }

    if (
      [
        "replied",
        "interested",
        "assessment_sent",
        "assessment_done",
        "call_offered",
        "paused",
        "failed",
        "completed",
        "skipped",
      ].includes(lead.status as string)
    ) {
      await supabaseAdmin
        .from("linkedin_send_jobs")
        .update({
          status: "cancelled",
          last_error: `Lead status ${lead.status}`,
        })
        .eq("id", job.id);
      continue;
    }

    const outreachAccountId =
      (campaign.outreach_account_id as string | null) ?? null;
    const accountKey = outreachAccountId || `coach:${String(job.coach_id)}`;
    if (sentAccounts.has(accountKey) || blockedAccounts.has(accountKey)) continue;

    const sendAccount = outreachAccountId
      ? await loadAccountSendSettings(outreachAccountId)
      : null;
    const safety = await checkOutreachSendSafety({
      coachId: String(job.coach_id),
      campaign: {
        id: String(campaign.id),
        timezone: campaign.timezone as string | null,
        send_rules: campaign.send_rules,
        daily_invite_limit: campaign.daily_invite_limit as number | null,
        daily_message_limit: campaign.daily_message_limit as number | null,
        outreach_account_id: outreachAccountId,
      },
      kind: "message",
      sendAccount,
    });
    if (!safety.result.ok) {
      blockedAccounts.add(accountKey);
      // Do not move scheduled_for — fallbackAt is derived from it.
      await supabaseAdmin
        .from("linkedin_send_jobs")
        .update({ last_error: safety.result.reason })
        .eq("id", job.id)
        .eq("status", "awaiting_coach");
      continue;
    }

    processed += 1;
    const { data: claimed } = await supabaseAdmin
      .from("linkedin_send_jobs")
      .update({ status: "running", attempts: (job.attempts ?? 0) + 1 })
      .eq("id", job.id)
      .eq("status", "awaiting_coach")
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    try {
      const picked = await resolveStepBodyForLead({
        leadId: lead.id as string,
        stepId: step.id as string,
        body: (step.body as string) || "",
        variants: step.variants,
        abAssignments: (lead as { ab_assignments?: unknown }).ab_assignments,
      });
      const text = await renderPreviewForJob({
        coachId: job.coach_id as string,
        lead: lead as Record<string, unknown>,
        step: step as Record<string, unknown>,
        useFallback: true,
      });
      const sendConfig = messageSendConfigFrom(step.config, picked.variant);
      if (!text.trim() && !messageMediaFrom(sendConfig)) {
        throw new Error("Empty fallback body.");
      }

      const { accountId, providerId } = await resolveAccountAndProvider({
        campaign: campaign as Record<string, unknown>,
        lead: lead as Record<string, unknown>,
      });

      // The coach didn't send this step themselves, so check the chat first,
      // the same way the robot does before its own sends.
      const stopReason = await chatStopReasonBeforeSend({
        chatId: (lead.unipile_chat_id as string | null) ?? null,
        providerId,
        accountId,
        coachId: job.coach_id as string,
        leadJoinedAt: (lead.created_at as string | null) ?? null,
        firstMessageIsCampaigns: leadGotOpenProfileMessage(
          (lead as { metadata?: unknown }).metadata
        ),
      });
      if (stopReason) {
        await supabaseAdmin
          .from("linkedin_campaign_leads")
          .update({
            status: stopReason === "lead_wrote" ? "replied" : "skipped",
            next_action_at: null,
          })
          .eq("id", lead.id);
        await cancelOpenSendJobs(String(lead.id), CHAT_STOP_MESSAGES[stopReason]);
        continue;
      }

      const sent = await sendCampaignLinkedInMessage({
        coachId: job.coach_id as string,
        campaignId: job.campaign_id as string,
        accountId,
        providerId,
        lead: lead as Record<string, unknown>,
        text,
        stepConfig: sendConfig,
      });

      await advanceLeadAfterStep({
        lead,
        campaignId: job.campaign_id as string,
        coachId: job.coach_id as string,
        nextPosition: (step.position as number) + 1,
        patch: { status: "in_sequence" },
      });

      await supabaseAdmin
        .from("linkedin_send_jobs")
        .update({
          status: "succeeded",
          provider_ref: sent.messageId,
          sent_by: "fallback",
          last_error: null,
        })
        .eq("id", job.id);

      try {
        await recordSuccessfulOutreachSend({
          coachId: String(job.coach_id),
          jobId: String(job.id),
          outreachAccountId,
          sendAccount: safety.sendAccount,
          kind: "message",
          delaySeed: String(job.id),
        });
      } catch {
        /* LinkedIn already sent — do not revert the job. */
      }
      sentAccounts.add(accountKey);
      succeeded += 1;
    } catch (err) {
      failed += 1;
      const message = err instanceof Error ? err.message : "Fallback failed";
      errors.push(message);
      await supabaseAdmin
        .from("linkedin_send_jobs")
        .update({
          status: "awaiting_coach",
          last_error: `Fallback failed: ${message}`,
        })
        .eq("id", job.id);
    }
  }

  return { processed, succeeded, failed, errors };
}
