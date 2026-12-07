import { NextResponse } from "next/server";

import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { listCustomClients } from "@/lib/simulator/custom";
import {
  ASSESSMENT_LEVEL,
  MONTHLY_MINUTES,
  PASS_MARK,
  assessmentSessions,
  latestAssessment,
  listSessions,
  minutesThisMonth,
  simulatorConfigured,
  submitAssessmentIfDone,
  weakSpot,
} from "@/lib/simulator/server";

/** The simulator home: past sessions and the latest certification attempt. */
export async function GET(request: Request) {
  const check = await requireCoachRequest(request, { allowAdminSelf: true });
  if (check.error || !check.userId) {
    return NextResponse.json({ error: check.error ?? "Unauthorized" }, { status: 401 });
  }
  try {
    const [sessions, latest, customClients, weak, minutes] = await Promise.all([
      listSessions(check.userId),
      latestAssessment(check.userId),
      listCustomClients(check.userId),
      weakSpot(check.userId),
      minutesThisMonth(check.userId),
    ]);
    // An attempt begun when certification took three sessions may already have its one.
    let assessment = latest;
    if (latest?.status === "in_progress") {
      await submitAssessmentIfDone(latest.id);
      assessment = await latestAssessment(check.userId);
    }
    return NextResponse.json({
      configured: simulatorConfigured(),
      sessions,
      customClients,
      weakSpot: weak,
      minutes: { used: minutes, limit: check.callerIsAdmin ? null : MONTHLY_MINUTES },
      assessment: assessment ? { ...assessment, sessions: await assessmentSessions(assessment.id) } : null,
      passMark: PASS_MARK,
      assessmentLevel: ASSESSMENT_LEVEL,
    });
  } catch (err) {
    console.error("simulator GET:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "Could not load the simulator." }, { status: 500 });
  }
}
