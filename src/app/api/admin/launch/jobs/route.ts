import { after, NextResponse } from "next/server";

import { parseCoachIdHeader } from "@/lib/coachId";
import { advanceCoach } from "@/lib/launch/avaAuto";
import { launchJobSpec } from "@/lib/launch/jobs";
import { approveJob, loadJob, loadLaunchFacts, loadLaunchJobs, replyToJob, startJob } from "@/lib/launch/jobsServer";
import { loadRuns, startRun, underRun } from "@/lib/launch/runs";
import { requireAdmin } from "@/lib/requireAdmin";

export const runtime = "nodejs";
// Ava works in the background after the answer goes back: a draft takes a minute or two.
export const maxDuration = 300;

const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/**
 * Launch Jobs (job 172), BCA only. No query: every launching coach's jobs.
 * ?runs=1: only what Ava is on, cheap enough to ask every few seconds.
 * ?coachId&job: one job's history and its campaigns in Get Calls.
 * ?coachId&facts=1: what we know about the coach.
 */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return fail(auth.error, auth.error === "Server error." ? 500 : 401);
  const url = new URL(request.url);
  try {
    if (url.searchParams.get("runs")) {
      const { working } = await loadRuns();
      return NextResponse.json({ working: working.map((r) => r.id) });
    }
    const coach = url.searchParams.get("coachId");
    if (!coach) return NextResponse.json({ coaches: await loadLaunchJobs() });
    const coachId = parseCoachIdHeader(coach);
    if (coachId && url.searchParams.get("facts")) return NextResponse.json(await loadLaunchFacts(coachId));
    const spec = launchJobSpec(url.searchParams.get("job") ?? "");
    if (!coachId || !spec) return fail("Unknown coach or job.");
    return NextResponse.json(await loadJob(coachId, spec));
  } catch (err) {
    console.error("launch jobs:", err instanceof Error ? err.message : "failed");
    return fail("Could not load the jobs.", 500);
  }
}

type Body = {
  action?: "reply" | "start" | "good";
  coachId?: string;
  job?: string;
  text?: string;
  campaignId?: string | null;
  picks?: { id: string; on: boolean }[];
  seen?: string[];
};

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return fail(auth.error, auth.error === "Server error." ? 500 : 401);
  const body = (await request.json().catch(() => null)) as Body | null;
  const coachId = parseCoachIdHeader(body?.coachId ?? "");
  const spec = launchJobSpec(body?.job ?? "");
  if (!body?.action || !coachId || !spec?.scope) return fail("Unknown coach or job.");
  const userId = auth.userId;
  const text = (body.text ?? "").trim();
  if (body.action === "reply" && !text) return fail("Write something first.");

  try {
    const label = body.action === "good" ? "Saving it" : body.action === "start" ? "Ava is on it" : `"${text.length > 70 ? `${text.slice(0, 70)}…` : text}"`;
    // Starting writes the whole page; a comment or Good is only about this card.
    const run = await startRun(coachId, spec.scope, label, userId, body.action === "start" ? null : spec.id);
    if (!run) return fail("Ava is still working on this one.", 409);

    // Anything released or changed can unlock or change what comes after it.
    const advance = () =>
      advanceCoach(coachId, userId).catch((err) => console.error("advance after launch job:", err instanceof Error ? err.message : "failed"));

    if (body.action === "good") {
      await underRun(run, () => approveJob({ coachId, jobId: spec.id, userId, campaignId: body.campaignId, picks: body.picks, seen: body.seen }));
      after(advance);
      return NextResponse.json({ ok: true });
    }
    after(async () => {
      try {
        await underRun(run, () => (body.action === "start" ? startJob(coachId, spec.id, userId) : replyToJob(coachId, spec.id, userId, text, body.campaignId ?? null)));
      } catch (err) {
        console.error(`launch job ${body.action}:`, err instanceof Error ? err.message : "failed");
        return;
      }
      await advance();
    });
    return NextResponse.json({ ok: true, working: true }, { status: 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    console.error(`launch job ${body.action}:`, message);
    return fail(message, 500);
  }
}
