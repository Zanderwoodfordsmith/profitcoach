import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { addProjectUpdate, latestProjectUpdates, listProjectUpdates } from "@/lib/roadmap/projects";
import { canSeePersonal, personalProjectNames } from "@/lib/roadmap/personal";

/** Personal projects' names, unless the viewer is Zander (then nothing is hidden). */
async function hiddenNames(userId: string): Promise<Set<string>> {
  return (await canSeePersonal(userId)) ? new Set() : personalProjectNames();
}

export const runtime = "nodejs";

/** ?project=Name (repeat for several): their updates, newest first. No project: every project's latest (health dots). */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const projects = new URL(request.url).searchParams.getAll("project").filter(Boolean);
  try {
    const hidden = await hiddenNames(auth.userId);
    const updates = (projects.length ? await listProjectUpdates(projects) : await latestProjectUpdates()).filter((u) => !hidden.has(u.project));
    return NextResponse.json({ updates });
  } catch (e) {
    console.error("roadmap project updates GET:", e);
    return NextResponse.json({ error: "Could not load updates." }, { status: 500 });
  }
}

/** Post one: { project, health: on_track | at_risk | off_track, body? }. */
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const project = typeof body?.project === "string" ? body.project.trim() : "";
  if (!project) return NextResponse.json({ error: "Which project?" }, { status: 400 });
  if ((await hiddenNames(auth.userId)).has(project)) return NextResponse.json({ error: "There's no project with that name." }, { status: 404 });
  try {
    return NextResponse.json({ update: await addProjectUpdate(project, body!, auth.userId) }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not post the update.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
