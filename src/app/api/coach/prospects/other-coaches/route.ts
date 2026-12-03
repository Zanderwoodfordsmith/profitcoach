import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { OtherCoachContact } from "@/lib/otherCoaches";

const MAX_SLUGS = 1000;

/**
 * POST { slugs: string[] } (LinkedIn handles, the part after /in/) → { bySlug: { [slug]: OtherCoachContact } }
 * Only people connected to another BCA coach are returned. Coaches get a
 * count; admins also get the other coaches' names.
 */
export async function POST(request: Request) {
  const authCheck = await requireCoachRequest(request, { allowAdminSelf: true });
  if (authCheck.error || !authCheck.userId) {
    const status = authCheck.error === "Invalid access token." ? 401 : 403;
    return NextResponse.json(
      { error: authCheck.error ?? "Unauthorized" },
      { status }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    slugs?: unknown;
  } | null;
  const slugs = [
    ...new Set(
      (Array.isArray(body?.slugs) ? body.slugs : [])
        .slice(0, MAX_SLUGS)
        .filter((s): s is string => typeof s === "string" && s.trim() !== "")
        .map((s) => s.trim().toLowerCase())
    ),
  ];
  if (!slugs.length) return NextResponse.json({ bySlug: {} });

  const { data, error } = await supabaseAdmin.rpc("other_coach_contacts", {
    p_coach_id: authCheck.userId,
    p_slugs: slugs,
  });
  if (error) {
    return NextResponse.json(
      { error: "Couldn't check other coaches." },
      { status: 500 }
    );
  }

  const rows = (data ?? []) as Array<{
    slug: string;
    coach_id: string;
    last_message_at: string | null;
    replied: boolean;
  }>;

  const names = new Map<string, string>();
  if (authCheck.callerIsAdmin && rows.length) {
    const ids = [...new Set(rows.map((r) => r.coach_id))];
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name")
      .in("id", ids);
    for (const p of profiles ?? []) {
      if (p.full_name) names.set(p.id as string, p.full_name as string);
    }
  }

  const bySlug: Record<string, OtherCoachContact & { coachIds: Set<string> }> =
    {};
  for (const r of rows) {
    const entry =
      bySlug[r.slug] ??
      (bySlug[r.slug] = {
        coaches: 0,
        lastMessageAt: null,
        replied: false,
        coachIds: new Set(),
        ...(authCheck.callerIsAdmin ? { names: [] } : {}),
      });
    if (!entry.coachIds.has(r.coach_id)) {
      entry.coachIds.add(r.coach_id);
      entry.coaches += 1;
      const name = names.get(r.coach_id);
      if (name) entry.names?.push(name);
    }
    if (r.replied) entry.replied = true;
    if (
      r.last_message_at &&
      (!entry.lastMessageAt ||
        Date.parse(r.last_message_at) > Date.parse(entry.lastMessageAt))
    ) {
      entry.lastMessageAt = r.last_message_at;
    }
  }

  const out: Record<string, OtherCoachContact> = {};
  for (const [slug, { coachIds: _ids, ...rest }] of Object.entries(bySlug)) {
    out[slug] = rest;
  }
  return NextResponse.json({ bySlug: out });
}
