import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { DEPARTMENTS, PERSONAL_DEPARTMENT, isDepartment, type RoadmapArea } from "@/lib/roadmap/projectTypes";
import { canSeePersonal } from "@/lib/roadmap/personal";

export const runtime = "nodejs";

/** Each area's page (11 Dec): its write-up. Personal is Zander's alone. */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const personal = await canSeePersonal(auth.userId);
  const { data, error } = await supabaseAdmin
    .from("roadmap_areas")
    .select("name, brief, updated_at, score, weight, score_updated_at");
  if (error) {
    console.error("roadmap areas GET:", error.message);
    return NextResponse.json({ error: "Could not load areas." }, { status: 500 });
  }
  const byName = new Map(((data ?? []) as RoadmapArea[]).map((a) => [a.name, a]));
  const areas: RoadmapArea[] = DEPARTMENTS.filter((d) => personal || d !== PERSONAL_DEPARTMENT).map((d) => {
    const a = byName.get(d);
    return {
      name: d,
      brief: a?.brief ?? null,
      updated_at: a?.updated_at ?? null,
      score: a?.score ?? null,
      weight: a?.weight == null ? null : Number(a.weight),
      score_updated_at: a?.score_updated_at ?? null,
    };
  });
  return NextResponse.json({ areas, personal });
}

/** Save an area's write-up: { name, brief }. */
export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { name?: unknown; brief?: unknown } | null;
  const name = body?.name;
  if (!isDepartment(name) || (name === PERSONAL_DEPARTMENT && !(await canSeePersonal(auth.userId)))) {
    return NextResponse.json({ error: "There's no area with that name." }, { status: 404 });
  }
  const brief = typeof body?.brief === "string" ? body.brief.slice(0, 50_000) || null : null;
  const { data, error } = await supabaseAdmin
    .from("roadmap_areas")
    .upsert({ name, brief, updated_at: new Date().toISOString() })
    .select("name, brief, updated_at")
    .single();
  if (error) {
    console.error("roadmap areas PATCH:", error.message);
    return NextResponse.json({ error: "Could not save the area." }, { status: 500 });
  }
  return NextResponse.json({ area: data });
}

/**
 * Area scores (16 Dec): { scores: { [area]: 0–10 } } saves the scores,
 * { weights: { [area]: % } } saves each area's share of the wheel.
 */
export async function PUT(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const personal = await canSeePersonal(auth.userId);
  const body = (await request.json().catch(() => null)) as {
    scores?: Record<string, unknown>;
    weights?: Record<string, unknown>;
  } | null;
  const now = new Date().toISOString();
  const rows: Array<{ name: string; score?: number; weight?: number; score_updated_at?: string }> = [];
  const allowed = (name: string) => isDepartment(name) && (personal || name !== PERSONAL_DEPARTMENT);
  for (const [name, v] of Object.entries(body?.scores ?? {})) {
    if (!allowed(name) || typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 10) continue;
    rows.push({ name, score: v, score_updated_at: now });
  }
  for (const [name, v] of Object.entries(body?.weights ?? {})) {
    if (!allowed(name) || typeof v !== "number" || !(v > 0) || v > 100) continue;
    rows.push({ name, weight: Math.round(v * 10) / 10 });
  }
  if (!rows.length) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  for (const { name, ...patch } of rows) {
    const { error } = await supabaseAdmin.from("roadmap_areas").upsert({ name, ...patch });
    if (error) {
      console.error("roadmap areas PUT:", error.message);
      return NextResponse.json({ error: "Could not save the scores." }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true, saved_at: now });
}
