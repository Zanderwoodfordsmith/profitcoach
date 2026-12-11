import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import {
  createRoadmapJob,
  isRoadmapStatus,
  listRoadmapJobs,
  type CreateRoadmapJobInput,
} from "@/lib/roadmap/core";
import { canSeePersonal, jobsForViewer, personalProjectNames } from "@/lib/roadmap/personal";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }
  const url = new URL(request.url);
  const area = url.searchParams.get("area");
  const statusRaw = url.searchParams.get("status");
  const status = statusRaw && isRoadmapStatus(statusRaw) ? statusRaw : null;
  try {
    const personal = await canSeePersonal(auth.userId);
    const jobs = await jobsForViewer(await listRoadmapJobs({ area, status }), personal);
    return NextResponse.json({ jobs, personal });
  } catch (e) {
    console.error("roadmap GET:", e);
    return NextResponse.json({ error: "Could not load jobs." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }
  let body: CreateRoadmapJobInput;
  try {
    body = (await request.json()) as CreateRoadmapJobInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  // A Personal project's name is Zander's alone: nobody else can add jobs to it.
  if (typeof body?.project === "string" && !(await canSeePersonal(auth.userId)) && (await personalProjectNames()).has(body.project.trim())) {
    return NextResponse.json({ error: "There's no project with that name." }, { status: 400 });
  }
  try {
    const job = await createRoadmapJob(body);
    return NextResponse.json({ job }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not create job.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
