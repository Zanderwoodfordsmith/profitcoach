import { launchJobSpec, type LaunchJobId } from "@/lib/launch/jobs";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { loadAgentCoach } from "./coaches";
import type { AgentCoach } from "./types";
import { isUuid } from "./tools/util";

/** The launch card BCA has open: a coach's Launch tab, /admin/coaches/<slug>?tab=getting-live&job=<id>. */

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

export async function launchCardOnScreen(screenPath: string | null): Promise<{ coach: AgentCoach; job: LaunchJobId | null } | null> {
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
