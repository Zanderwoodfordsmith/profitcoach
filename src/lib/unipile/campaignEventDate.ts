import { fetchAllSupabasePages } from "@/lib/contactsSchemaSafeSelect";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { campaignStepCreatesJob } from "@/lib/unipile/campaignStepTypes";
import {
  campaignEventFrom,
  dueAgainstEvent,
  hasEventWait,
  isAfterReminder,
  isHeldByDate,
  isOnTime,
  isReminderStep,
  reminderDeadline,
  sendsAtAnyHourNow,
  type CampaignEvent,
  type TimedStep,
} from "@/lib/unipile/eventWait";

/** A campaign's date (a webinar) and the people waiting on it. The rules are in eventWait.ts. */

type Step = TimedStep & { id: string };
type Job = Record<string, unknown>;

const STEP_SELECT = "id, position, step_type, wait_hours, config";
/** People who can be waiting at a step. "invited" are waiting on LinkedIn, not on the date. */
const WAITING_STATUSES = ["queued", "connected", "in_sequence", "paused"];
const BOOKED_STATUSES = ["pending", "awaiting_coach"];
const MISSED_NOTE = "Skipped: its time had passed.";

export async function loadTimedSteps(campaignId: string): Promise<Step[]> {
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select(STEP_SELECT)
    .eq("campaign_id", campaignId)
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Step[];
}

export async function campaignCountsBack(campaignId: string): Promise<boolean> {
  return hasEventWait(await loadTimedSteps(campaignId));
}

function check(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

async function inBatches<T>(rows: T[], size: number, run: (batch: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await run(rows.slice(i, i + size));
}

/** People at a step whose send is still ahead of them. */
async function waitingAhead(campaignId: string, position: number, now: Date) {
  const { data, error } = await fetchAllSupabasePages<{ id: string; next_action_at: string }>(
    async (from, to) =>
      supabaseAdmin
        .from("linkedin_campaign_leads")
        .select("id, next_action_at")
        .eq("campaign_id", campaignId)
        .eq("current_step_position", position)
        .in("status", WAITING_STATUSES)
        .gt("next_action_at", now.toISOString())
        .order("id", { ascending: true })
        .range(from, to)
  );
  if (error) throw new Error(error.message ?? "Unable to load people.");
  return data;
}

/**
 * Put everyone waiting for a dated step on its time from the date. A reminder
 * whose time has now gone loses its booking, and the next booking run moves
 * those people on to the one after. Safe to run again.
 */
export async function syncReminderTimes(campaignId: string, now = new Date()): Promise<void> {
  const { data: campaign, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("event_at, timezone")
    .eq("id", campaignId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const event = campaignEventFrom(campaign);
  if (!event) return;
  const steps = await loadTimedSteps(campaignId);

  for (const step of steps) {
    if (step.step_type === "wait" || !isHeldByDate(steps, step.position)) continue;
    const due = dueAgainstEvent(steps, step.position, event)!;
    const booked = () => supabaseAdmin.from("linkedin_send_jobs");

    if (due > now) {
      check(
        await supabaseAdmin
          .from("linkedin_campaign_leads")
          .update({ next_action_at: due.toISOString() })
          .eq("campaign_id", campaignId)
          .eq("current_step_position", step.position)
          .in("status", WAITING_STATUSES)
      );
      check(
        await booked()
          .update({ scheduled_for: due.toISOString() })
          .eq("step_id", step.id)
          .in("status", BOOKED_STATUSES)
      );
      continue;
    }

    // A "call them" reminder is booked as people go past it, so go by its own time.
    if (!campaignStepCreatesJob(step.step_type, step.config)) {
      check(
        await booked()
          .update({ status: "cancelled", last_error: MISSED_NOTE })
          .eq("step_id", step.id)
          .in("status", BOOKED_STATUSES)
          .gt("scheduled_for", now.toISOString())
      );
      continue;
    }

    // Anyone already due is mid-send or held by a limit: leave them to finish.
    const missed = await waitingAhead(campaignId, step.position, now);
    await inBatches(missed, 100, async (batch) => {
      const ids = batch.map((lead) => lead.id);
      check(
        await booked()
          .update({ status: "cancelled", last_error: MISSED_NOTE })
          .eq("step_id", step.id)
          .in("lead_id", ids)
          .in("status", BOOKED_STATUSES)
      );
      check(
        await supabaseAdmin
          .from("linkedin_campaign_leads")
          .update({ next_action_at: due.toISOString() })
          .in("id", ids)
      );
    });
  }
}

/** The date moved: steps an ordinary wait after a dated one ("wait 1 day") move by as much. */
async function shiftFollowUps(campaignId: string, from: Date, to: Date, now: Date): Promise<void> {
  const moved = to.getTime() - from.getTime();
  const steps = await loadTimedSteps(campaignId);
  for (const step of steps) {
    if (step.step_type === "wait" || !isAfterReminder(steps, step.position)) continue;
    const people = await waitingAhead(campaignId, step.position, now);
    await inBatches(people, 25, (batch) =>
      Promise.all(
        batch.map(async (lead) => {
          const at = new Date(
            Math.max(now.getTime(), new Date(lead.next_action_at).getTime() + moved)
          ).toISOString();
          check(
            await supabaseAdmin
              .from("linkedin_campaign_leads")
              .update({ next_action_at: at })
              .eq("id", lead.id)
          );
          check(
            await supabaseAdmin
              .from("linkedin_send_jobs")
              .update({ scheduled_for: at })
              .eq("lead_id", lead.id)
              .eq("step_id", step.id)
              .in("status", BOOKED_STATUSES)
          );
        })
      )
    );
  }
}

/** Call after saving a new date. Moves everyone still waiting; nobody goes back a step. */
export async function moveCampaignEvent(campaignId: string, from: Date | null, to: Date): Promise<void> {
  const now = new Date();
  if (from) await shiftFollowUps(campaignId, from, to, now);
  await syncReminderTimes(campaignId, now);
}

type EventCampaign = { id: string; coachId: string; event: CampaignEvent; steps: Step[] };

async function runningEventCampaigns(): Promise<EventCampaign[]> {
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, coach_id, event_at, timezone")
    .eq("status", "running")
    .not("event_at", "is", null);
  if (error) throw new Error(error.message);
  const rows = await Promise.all(
    (data ?? []).map(async (row) => {
      const event = campaignEventFrom(row);
      const steps = await loadTimedSteps(row.id as string);
      return event && hasEventWait(steps)
        ? { id: row.id as string, coachId: row.coach_id as string, event, steps }
        : null;
    })
  );
  return rows.filter((r): r is EventCampaign => r != null);
}

const MISSED_PER_RUN = 300;

/**
 * Reminders that didn't get out in time (a sending limit, or one the coach
 * sends by hand and hasn't): take them off the queue and move those people on
 * to the next reminder. Runs before each send run.
 */
export async function skipMissedReminders(now = new Date()): Promise<number> {
  const { advanceLeadAfterStep } = await import("@/lib/unipile/worker");
  let skipped = 0;
  for (const campaign of await runningEventCampaigns()) {
    const late = campaign.steps.filter((step) => {
      if (step.step_type === "wait") return false;
      const deadline = reminderDeadline(campaign.steps, step.position, campaign.event);
      return deadline != null && deadline <= now;
    });
    if (!late.length) continue;
    const { data: jobs, error } = await supabaseAdmin
      .from("linkedin_send_jobs")
      .select("id, step_id, linkedin_campaign_leads(*)")
      .in("step_id", late.map((step) => step.id))
      .in("status", BOOKED_STATUSES)
      .limit(MISSED_PER_RUN);
    if (error) throw new Error(error.message);
    await inBatches(jobs ?? [], 20, (batch) =>
      Promise.all(
        batch.map(async (job) => {
          const { data: taken } = await supabaseAdmin
            .from("linkedin_send_jobs")
            .update({ status: "cancelled", last_error: MISSED_NOTE })
            .eq("id", job.id)
            .in("status", BOOKED_STATUSES)
            .select("id")
            .maybeSingle();
          if (!taken) return;
          skipped += 1;
          const lead = job.linkedin_campaign_leads as unknown as Record<string, unknown> | null;
          const step = late.find((s) => s.id === job.step_id)!;
          if (!lead || lead.current_step_position !== step.position) return;
          if (!["queued", "connected", "in_sequence"].includes(String(lead.status))) return;
          await advanceLeadAfterStep({
            lead,
            campaignId: campaign.id,
            coachId: campaign.coachId,
            nextPosition: step.position,
            alreadyWaiting: true,
          });
        })
      )
    );
  }
  return skipped;
}

const EMAILS_PER_CAMPAIGN = 20;

/**
 * Reminders due now. Emails come back in a batch: one per coach every five
 * minutes would get "starts in an hour" to twelve people. Anything on LinkedIn
 * or WhatsApp keeps to one at a time, but goes ahead of the coach's other sends.
 */
export async function loadDueReminders(now = new Date()): Promise<{ emails: Job[]; first: Job[] }> {
  const emails: Job[] = [];
  const first: Job[] = [];
  for (const { steps, event } of await runningEventCampaigns()) {
    for (const step of steps) {
      if (step.step_type === "wait" || !isReminderStep(steps, step.position)) continue;
      const due = dueAgainstEvent(steps, step.position, event)!;
      const deadline = reminderDeadline(steps, step.position, event);
      if (due > now || (deadline && deadline <= now)) continue;
      const email = step.step_type === "email";
      // A last follow-up can go at any time: once late, it takes its turn.
      if (!email && !deadline && !isOnTime(due, now)) continue;
      let query = supabaseAdmin
        .from("linkedin_send_jobs")
        .select("*")
        .eq("step_id", step.id)
        .eq("status", "pending")
        .order("scheduled_for", { ascending: true })
        .limit(email ? EMAILS_PER_CAMPAIGN : 1);
      // LinkedIn pacing puts back everything the coach has booked; emails don't need it.
      if (!email) query = query.lte("scheduled_for", now.toISOString());
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      (email ? emails : first).push(...((data ?? []) as Job[]));
    }
  }
  return { emails, first };
}

/** For one step about to send: its time from the date, or null if it isn't timed from it. */
export async function reminderTiming(
  campaign: Record<string, unknown>,
  position: number
): Promise<{ due: Date; anyHour: boolean } | null> {
  const event = campaignEventFrom(campaign);
  if (!event) return null;
  const steps = await loadTimedSteps(String(campaign.id));
  if (!isReminderStep(steps, position)) return null;
  const due = dueAgainstEvent(steps, position, event)!;
  return { due, anyHour: sendsAtAnyHourNow(due, reminderDeadline(steps, position, event), new Date()) };
}

/** Reminder steps of a campaign. A hold on its other sends must not move these. */
export async function reminderStepIds(campaignId: string): Promise<string[]> {
  const steps = await loadTimedSteps(campaignId);
  return steps
    .filter((step) => step.step_type !== "wait" && isReminderStep(steps, step.position))
    .map((step) => step.id);
}
