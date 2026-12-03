import { NextResponse } from "next/server";

import { campaignKind } from "@/lib/practiceKnowledge/boardData";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

async function countTagged(coachId: string, tag: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id", { count: "exact", head: true })
    .eq("coach_id", coachId)
    .contains("tags", [tag]);
  return count ?? 0;
}

/**
 * The Blueprint's Campaigns page (job 331): each of the four campaigns with
 * whether it is on, plus the VIP and Introducer tags they send to.
 */
export async function GET(request: Request) {
  const check = await requireCoachRequest(request);
  if (check.error || !check.userId) return NextResponse.json({ error: check.error ?? "Unauthorized" }, { status: 401 });
  const coachId = check.userId;

  const [campaigns, coach, vipTagged, introducersTagged] = await Promise.all([
    supabaseAdmin.from("linkedin_campaigns").select("id, name, status, source_playbook_id").eq("coach_id", coachId).neq("status", "archived"),
    supabaseAdmin.from("coaches").select("referral_off").eq("id", coachId).maybeSingle(),
    countTagged(coachId, "VIP"),
    countTagged(coachId, "Introducer"),
  ]);
  if (campaigns.error) return NextResponse.json({ error: "Could not load the campaigns." }, { status: 500 });

  const kinds: Record<string, { running: number; paused: number; draft: number }> = {};
  for (const row of campaigns.data ?? []) {
    const kind = campaignKind({ name: (row.name as string | null) ?? null, source_playbook_id: (row.source_playbook_id as string | null) ?? null });
    const entry = (kinds[kind] ??= { running: 0, paused: 0, draft: 0 });
    if (row.status === "running") entry.running += 1;
    else if (row.status === "paused") entry.paused += 1;
    else entry.draft += 1;
  }

  return NextResponse.json({
    kinds,
    vipTagged,
    introducersTagged,
    referralOff: Boolean(coach.data?.referral_off),
  });
}
