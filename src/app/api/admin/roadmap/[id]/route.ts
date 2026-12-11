import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import {
  deleteRoadmapJob,
  updateRoadmapJob,
  type UpdateRoadmapJobInput,
  getRoadmapJob,
} from "@/lib/roadmap/core";
import { canSeePersonal, jobHiddenFrom, personalProjectNames } from "@/lib/roadmap/personal";

/** Personal jobs (and moving a job into a Personal project) are Zander's alone. */
async function refused(userId: string, id: string, intoProject?: unknown): Promise<boolean> {
  const personal = await canSeePersonal(userId);
  if (personal) return false;
  if (await jobHiddenFrom(await getRoadmapJob(id), false)) return true;
  return typeof intoProject === "string" && (await personalProjectNames()).has(intoProject.trim());
}

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }
  const { id } = await params;
  let body: UpdateRoadmapJobInput;
  try {
    body = (await request.json()) as UpdateRoadmapJobInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (await refused(auth.userId, id, (body as { project?: unknown })?.project)) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  try {
    const job = await updateRoadmapJob(id, body);
    return NextResponse.json({ job });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not update job.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }
  const { id } = await params;
  if (await refused(auth.userId, id)) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  try {
    await deleteRoadmapJob(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not delete job.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
