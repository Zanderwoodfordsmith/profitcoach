import { launchJobSpec, type LaunchJobId } from "@/lib/launch/jobs";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { loadAgentCoach } from "./coaches";
import type { AgentCoach } from "./types";
import { isUuid } from "./tools/util";

/**
 * The launch card BCA has open: a coach's Launch tab, /admin/coaches/<slug>?tab=getting-live&job=<id>, or for
 * Connect the real campaign in the coach's account, /coach/campaigns/<id> (job 342).
 */

export function launchCardFromPath(screenPath: string | null): { coachRef: string; job: LaunchJobId | null } | null {
  const match = screenPath?.match(/^\/admin\/coaches\/([^/?#]+)\/?\?([^#]*)/);
  if (!match) return null;
  const params = new URLSearchParams(match[2]);
  if (params.get("tab") !== "getting-live") return null;
  return { coachRef: decodeURIComponent(match[1]), job: launchJobSpec(params.get("job") ?? "")?.id ?? null };
}

/** Where one card lives. The same address the Launch Jobs board opens. */
export function launchCardHref(coach: { coach_id: string; slug: string | null }, job: LaunchJobId): string {
  return `/admin/coaches/${encodeURIComponent(coach.slug ?? coach.coach_id)}?tab=getting-live&job=${job}&from=jobs`;
}

export function campaignFromPath(screenPath: string | null): string | null {
  const id = screenPath?.match(/^\/coach\/campaigns\/([^/?#]+)\/?(?:[?#]|$)/)?.[1];
  return id && isUuid(id) ? id : null;
}

/** Connect's card, when the campaign open is the one its words are in. Another of their campaigns isn't the card. */
async function connectOnScreen(campaignId: string): Promise<{ coach: AgentCoach; job: LaunchJobId } | null> {
  const { data: campaign } = await supabaseAdmin.from("linkedin_campaigns").select("coach_id, name, channel, source_playbook_id").eq("id", campaignId).maybeSingle();
  // boardData is server-only, so it's loaded here (the tests read this file).
  const { campaignKind } = await import("@/lib/practiceKnowledge/boardData");
  if (!campaign || campaign.channel !== "linkedin" || campaignKind(campaign) !== "connect") return null;
  const [{ data: drafts, error }, coach] = await Promise.all([
    supabaseAdmin.from("launch_job_activity").select("payload").eq("coach_id", campaign.coach_id).eq("job_key", "page:campaigns").eq("kind", "draft").eq("status", "open"),
    loadAgentCoach(campaign.coach_id as string),
  ]);
  if (error || !coach) return null;
  const waiting = (drafts ?? []).map((d) => d.payload as { campaign?: string; sections?: { key: string }[] }).find((p) => p.sections?.some((s) => s.key === "campaigns:messaging"));
  return !waiting || waiting.campaign === campaignId ? { coach, job: "connect" } : null;
}

export async function launchCardOnScreen(screenPath: string | null): Promise<{ coach: AgentCoach; job: LaunchJobId | null } | null> {
  const campaignId = campaignFromPath(screenPath);
  if (campaignId) return connectOnScreen(campaignId);
  const card = launchCardFromPath(screenPath);
  if (!card) return null;
  let id: string | null = isUuid(card.coachRef) ? card.coachRef : null;
  if (!id) {
    const { data } = await supabaseAdmin.from("coaches").select("id").eq("slug", card.coachRef).maybeSingle();
    id = (data?.id as string | undefined) ?? null;
  }
  const coach = id ? await loadAgentCoach(id) : null;
  return coach ? { coach, job: card.job } : null;
}

/** Lines for Ava's working state, so "this", "that message" and "good" mean the card BCA is reading. */
export async function launchScreenLines(screenPath: string | null): Promise<string[]> {
  const card = await launchCardOnScreen(screenPath).catch(() => null);
  if (!card) return [];
  const title = card.job ? launchJobSpec(card.job)?.title : null;
  return [
    `Launch card on screen: ${card.coach.name}${title ? `, ${title} (job ${card.job})` : ", their launch page"}, coach_id ${card.coach.id}. "This", "that message", "change it" and "good" are about this card. Use the launches capability.`,
  ];
}
