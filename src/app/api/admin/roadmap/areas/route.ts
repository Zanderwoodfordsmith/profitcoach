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
  const { data, error } = await supabaseAdmin.from("roadmap_areas").select("name, brief, updated_at");
  if (error) {
    console.error("roadmap areas GET:", error.message);
    return NextResponse.json({ error: "Could not load areas." }, { status: 500 });
  }
  const byName = new Map(((data ?? []) as RoadmapArea[]).map((a) => [a.name, a]));
  const areas = DEPARTMENTS.filter((d) => personal || d !== PERSONAL_DEPARTMENT).map(
    (d) => byName.get(d) ?? { name: d, brief: null, updated_at: null },
  );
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
