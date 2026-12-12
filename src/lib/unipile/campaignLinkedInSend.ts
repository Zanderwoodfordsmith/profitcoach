import { isAcceptButtonText } from "@/lib/unipile/acceptButtonText";
import {
  listUnipileChatMessages,
  sendUnipileChatMessage,
  startUnipileChat,
  unipileFetch,
} from "@/lib/unipile/client";
import {
  isUnipileReactionEvent,
  parseUnipileMessageFlags,
} from "@/lib/messaging/messageReactions";
import {
  downloadCampaignStepMedia,
  isOwnedCampaignStepMediaPath,
} from "@/lib/unipile/campaignStepMedia";
import { messageMediaFrom } from "@/lib/unipile/campaignStepTypes";
import { followUpChatId } from "@/lib/unipile/openProfileInvite";
import { matchesCampaignWording } from "@/lib/unipile/campaignWordingMatch";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type ChatStopReason = "lead_wrote" | "lead_wrote_before" | "coach_wrote";

/** Robot messages sent this close to another message are its pair (voice/video + text). */
const ROBOT_PAIR_MS = 3 * 60_000;

/** LinkedIn's longest connection note. */
const NOTE_MAX_CHARS = 300;

/**
 * Checks the person's one-to-one LinkedIn chat right before a campaign
 * message goes out. Stops the send when:
 * - "lead_wrote": the person has written since joining this campaign, or
 * - "lead_wrote_before": they wrote to the coach only before joining it. Still
 *   no cold message, but it isn't a reply to the campaign (SUP-0759), or
 * - "coach_wrote": since joining this campaign, the coach has written to them
 *   by hand. A message counts as the robot's when its id is a campaign send,
 *   it sits right next to one, it matches the wording of any of the coach's
 *   campaign steps, or it is the first message in the chat and short enough
 *   to be a connection note (catches notes edited since they went out).
 * With no saved chat, the chat is looked up by the person's LinkedIn id, since
 * a send would reuse it. Throws when the chat can't be read, so nothing goes
 * out unchecked.
 */
export async function chatStopReasonBeforeSend(input: {
  chatId: string | null;
  providerId: string | null;
  accountId: string;
  coachId: string;
  leadJoinedAt: string | null;
  /** The chat opened with the campaign's own Open Profile message, however long. */
  firstMessageIsCampaigns?: boolean;
}): Promise<ChatStopReason | null> {
  let chatId = input.chatId;
  if (!chatId && input.providerId) {
    const found = await unipileFetch<{ items?: Array<Record<string, unknown>> }>(
      "GET",
      `/api/v1/chat_attendees/${encodeURIComponent(input.providerId)}/chats?account_id=${encodeURIComponent(input.accountId)}&limit=10`
    );
    if (!found.ok && found.status !== 404) {
      throw new Error(found.error || "Could not check the LinkedIn chat before sending.");
    }
    const oneToOne = (found.data?.items ?? []).find((c) => Number(c.type) === 0 && c.id);
    chatId = oneToOne ? String(oneToOne.id) : null;
  }
  if (!chatId) return null;
  const res = await listUnipileChatMessages({ chat_id: chatId, limit: 100 });
  if (!res.ok) {
    throw new Error(res.error || "Could not check the LinkedIn chat before sending.");
  }
  const items = res.data?.items ?? [];
  const real = items.flatMap((m) => {
    const flags = parseUnipileMessageFlags(m);
    if (flags.isEvent || flags.hidden || isUnipileReactionEvent(flags)) return [];
    const files = Array.isArray(m.attachments) ? m.attachments.length : 0;
    if (!flags.text && files === 0) return [];
    return [
      {
        id: String(m.id ?? ""),
        mine: Boolean(m.is_sender),
        at: Date.parse(String(m.timestamp ?? "")),
        text: flags.text ?? "",
      },
    ];
  });
  const joinedAt = input.leadJoinedAt ? Date.parse(input.leadJoinedAt) : NaN;
  // Pressing Accept sends a set message in their name: not them writing.
  const theirs = real.filter((m) => !m.mine && !isAcceptButtonText(m.text));
  if (theirs.length) {
    return theirs.some((m) => !(m.at < joinedAt)) ? "lead_wrote" : "lead_wrote_before";
  }

  if (!Number.isFinite(joinedAt)) return null;
  const mineSinceJoining = real.filter(
    (m) => m.mine && m.id && Number.isFinite(m.at) && m.at > joinedAt
  );
  if (!mineSinceJoining.length) return null;

  const { data: robotJobs, error: jobsError } = await supabaseAdmin
    .from("linkedin_send_jobs")
    .select("provider_ref")
    .eq("coach_id", input.coachId)
    .in("provider_ref", mineSinceJoining.map((m) => m.id));
  if (jobsError) throw new Error("Could not check the LinkedIn chat before sending.");
  const robotIds = new Set((robotJobs ?? []).map((j) => String(j.provider_ref)));
  const robotTimes = mineSinceJoining.filter((m) => robotIds.has(m.id)).map((m) => m.at);
  const maybeByHand = mineSinceJoining.filter(
    (m) =>
      !robotIds.has(m.id) &&
      !robotTimes.some((t) => Math.abs(t - m.at) <= ROBOT_PAIR_MS)
  );
  if (!maybeByHand.length) return null;

  const firstMine = real
    .filter((m) => m.mine && Number.isFinite(m.at))
    .sort((a, b) => a.at - b.at)[0];
  const wording = await coachCampaignWording(input.coachId);
  const byHand = maybeByHand.filter(
    (m) =>
      !(
        m.id === firstMine?.id &&
        (input.firstMessageIsCampaigns || m.text.length <= NOTE_MAX_CHARS)
      ) &&
      !wording.some((template) => matchesCampaignWording(template, m.text))
  );
  return byHand.length ? "coach_wrote" : null;
}

/** Every step's wording across the coach's campaigns, connection notes included. */
async function coachCampaignWording(coachId: string): Promise<string[]> {
  const { data: campaigns, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id")
    .eq("coach_id", coachId);
  if (error) throw new Error("Could not check the LinkedIn chat before sending.");
  const ids = (campaigns ?? []).map((c) => String(c.id));
  if (!ids.length) return [];
  const { data: steps, error: stepsError } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select("body, variants, fallback_body, config")
    .in("campaign_id", ids);
  if (stepsError) throw new Error("Could not check the LinkedIn chat before sending.");
  const notes: string[] = [];
  for (const step of steps ?? []) {
    notes.push(String(step.body ?? ""), String(step.fallback_body ?? ""));
    const variants = Array.isArray(step.variants) ? step.variants : [];
    for (const v of variants) notes.push(String((v as { body?: unknown })?.body ?? ""));
    const config = (step.config ?? {}) as Record<string, unknown>;
    notes.push(String(config.open_profile_message ?? ""));
  }
  return notes.filter((n) => n.trim());
}

export const CHAT_STOP_MESSAGES: Record<ChatStopReason, string> = {
  lead_wrote: "Not sent: this person has replied on LinkedIn.",
  lead_wrote_before:
    "Not sent: this person wrote to the coach on LinkedIn before this campaign.",
  coach_wrote:
    "Not sent: the coach has written to this person by hand on LinkedIn, so the campaign stopped for them.",
};

export async function sendCampaignLinkedInMessage(input: {
  coachId: string;
  campaignId: string;
  accountId: string;
  providerId: string;
  lead: Record<string, unknown>;
  text: string;
  stepConfig?: unknown;
}): Promise<{ chatId: string | null; messageId: string | null }> {
  const media = messageMediaFrom(input.stepConfig);
  if (
    media &&
    !isOwnedCampaignStepMediaPath(input.coachId, input.campaignId, media.path)
  ) {
    throw new Error("Voice or video file is missing.");
  }
  const text = input.text.trim();
  if (!text && !media) throw new Error("Empty message body.");

  let chatId = followUpChatId(input.lead);
  let startedWithText = false;

  if (!chatId) {
    const startText = text || " ";
    const res = await startUnipileChat({
      account_id: input.accountId,
      attendees_ids: [input.providerId],
      text: startText,
    });
    if (!res.ok) throw new Error(res.error || "Start chat failed");
    chatId = res.data?.chat_id ?? null;
    startedWithText = Boolean(text);
    if (chatId) {
      await supabaseAdmin
        .from("linkedin_campaign_leads")
        .update({ unipile_chat_id: chatId })
        .eq("id", input.lead.id);
    }
    if (!media) {
      return { chatId, messageId: res.data?.message_id ?? null };
    }
  }

  if (!chatId) throw new Error("Start chat failed");

  if (!media) {
    const res = await sendUnipileChatMessage({
      chat_id: chatId,
      text,
      account_id: input.accountId,
    });
    if (!res.ok) throw new Error(res.error || "Send message failed");
    return { chatId, messageId: res.data?.message_id ?? null };
  }

  const file = await downloadCampaignStepMedia(media);
  const payload =
    media.kind === "voice"
      ? { voice_message: file }
      : { video_message: file };
  const res = await sendUnipileChatMessage({
    chat_id: chatId,
    text: startedWithText ? undefined : text || undefined,
    account_id: input.accountId,
    ...payload,
  });
  if (!res.ok) throw new Error(res.error || "Send message failed");
  return { chatId, messageId: res.data?.message_id ?? null };
}
