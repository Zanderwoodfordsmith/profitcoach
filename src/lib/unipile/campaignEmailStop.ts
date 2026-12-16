/**
 * The email version of chatStopReasonBeforeSend (SUP-0877, 16 Dec). Checked
 * right before a campaign email goes out. Stops the send when:
 * - "lead_wrote": the person has emailed the coach since joining this campaign,
 * - "lead_wrote_before": they emailed the coach only before joining it, or
 * - "coach_wrote": since joining, the coach has emailed them by hand.
 * An email counts as the robot's when it went out within a few minutes of one
 * of this person's campaign sends, or it matches the wording of one of the
 * coach's campaign emails. Out-of-office, bounce and calendar Accepted or
 * Declined messages don't count as the person writing. A coach testing on
 * their own address is never stopped (their own sends land in their inbox).
 * Reads the emails the app has stored (Conversations).
 */
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { ChatStopReason } from "@/lib/unipile/campaignLinkedInSend";
import { matchesCampaignWording } from "@/lib/unipile/campaignWordingMatch";
import { unpackEmailBody } from "@/lib/unipile/playbookSteps";

/** A campaign email is stored when its webhook lands, seconds after the send. */
const ROBOT_SEND_MS = 5 * 60_000;

const AUTO_REPLY =
  /^\s*(automatic reply|auto[- ]?reply|autoreply|out of (the )?office|undeliverable|delivery status notification|mail delivery (failed|subsystem)|accepted:|declined:|tentative(ly accepted)?:|updated invitation|invitation:)/i;

/** The coach's own login and connected mailboxes. */
async function coachOwnAddresses(coachId: string): Promise<Set<string>> {
  const [{ data: authUser }, { data: accounts }] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(coachId),
    supabaseAdmin
      .from("linkedin_outreach_accounts")
      .select("display_name")
      .eq("coach_id", coachId),
  ]);
  const own = [authUser.user?.email, ...(accounts ?? []).map((a) => a.display_name as string | null)];
  return new Set(own.map((e) => String(e ?? "").trim().toLowerCase()).filter((e) => e.includes("@")));
}

export const EMAIL_STOP_MESSAGES: Record<ChatStopReason, string> = {
  lead_wrote: "Not sent: this person has replied by email.",
  lead_wrote_before:
    "Not sent: this person emailed the coach before this campaign.",
  coach_wrote:
    "Not sent: the coach has emailed this person by hand, so the campaign stopped for them.",
};

export async function emailStopReasonBeforeSend(input: {
  coachId: string;
  contactId: string | null;
  leadJoinedAt: string | null;
}): Promise<ChatStopReason | null> {
  const { coachId, contactId } = input;
  if (!contactId) return null;
  const fail = () => new Error("Could not check the email thread before sending.");

  const { data: contact, error: contactError } = await supabaseAdmin
    .from("contacts")
    .select("email")
    .eq("id", contactId)
    .eq("coach_id", coachId)
    .maybeSingle();
  if (contactError) throw fail();
  const email = String(contact?.email ?? "").trim().toLowerCase();
  if (email && (await coachOwnAddresses(coachId)).has(email)) return null;

  const [byContact, byEmail] = await Promise.all([
    supabaseAdmin
      .from("messaging_conversations")
      .select("id")
      .eq("coach_id", coachId)
      .eq("contact_id", contactId),
    email
      ? supabaseAdmin
          .from("messaging_conversations")
          .select("id")
          .eq("coach_id", coachId)
          .eq("prospect_email", email)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (byContact.error || byEmail.error) throw fail();
  const conversationIds = [
    ...new Set([...(byContact.data ?? []), ...(byEmail.data ?? [])].map((c) => String(c.id))),
  ];
  if (!conversationIds.length) return null;

  const { data: messages, error: messagesError } = await supabaseAdmin
    .from("messaging_messages")
    .select("direction, created_at, subject, body_text")
    .eq("coach_id", coachId)
    .eq("channel", "email")
    .in("conversation_id", conversationIds);
  if (messagesError) throw fail();
  const real = (messages ?? []).map((m) => ({
    mine: m.direction === "outbound",
    at: Date.parse(String(m.created_at ?? "")),
    subject: String(m.subject ?? ""),
    text: String(m.body_text ?? ""),
  }));

  const joinedAt = input.leadJoinedAt ? Date.parse(input.leadJoinedAt) : NaN;
  const theirs = real.filter(
    (m) => !m.mine && !AUTO_REPLY.test(m.subject) && !AUTO_REPLY.test(m.text)
  );
  if (theirs.length) {
    return theirs.some((m) => !(m.at < joinedAt)) ? "lead_wrote" : "lead_wrote_before";
  }

  if (!Number.isFinite(joinedAt)) return null;
  const mineSinceJoining = real.filter((m) => m.mine && Number.isFinite(m.at) && m.at > joinedAt);
  if (!mineSinceJoining.length) return null;

  // This person's campaign sends, in any of the coach's campaigns.
  const { data: leads, error: leadsError } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id")
    .eq("coach_id", coachId)
    .eq("contact_id", contactId);
  if (leadsError) throw fail();
  const leadIds = (leads ?? []).map((l) => String(l.id));
  let robotTimes: number[] = [];
  if (leadIds.length) {
    const { data: jobs, error: jobsError } = await supabaseAdmin
      .from("linkedin_send_jobs")
      .select("updated_at")
      .in("lead_id", leadIds)
      .eq("status", "succeeded");
    if (jobsError) throw fail();
    robotTimes = (jobs ?? []).map((j) => Date.parse(String(j.updated_at ?? ""))).filter(Number.isFinite);
  }
  const maybeByHand = mineSinceJoining.filter(
    (m) => !robotTimes.some((t) => Math.abs(t - m.at) <= ROBOT_SEND_MS)
  );
  if (!maybeByHand.length) return null;

  const wording = await coachEmailWording(coachId);
  const byHand = maybeByHand.filter(
    (m) => !wording.some((template) => matchesCampaignWording(template, `${m.subject}\n${m.text}`))
  );
  return byHand.length ? "coach_wrote" : null;
}

/** Subject and body of every email step across the coach's campaigns. */
async function coachEmailWording(coachId: string): Promise<string[]> {
  const { data: campaigns, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id")
    .eq("coach_id", coachId);
  if (error) throw new Error("Could not check the email thread before sending.");
  const ids = (campaigns ?? []).map((c) => String(c.id));
  if (!ids.length) return [];
  const { data: steps, error: stepsError } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select("body, variants")
    .in("campaign_id", ids)
    .eq("step_type", "email");
  if (stepsError) throw new Error("Could not check the email thread before sending.");
  const packed: string[] = [];
  for (const step of steps ?? []) {
    packed.push(String(step.body ?? ""));
    const variants = Array.isArray(step.variants) ? step.variants : [];
    for (const v of variants) packed.push(String((v as { body?: unknown })?.body ?? ""));
  }
  return packed
    .filter((p) => p.trim())
    .map((p) => {
      const { subject, body } = unpackEmailBody(p);
      return `${subject}\n${body}`;
    });
}
