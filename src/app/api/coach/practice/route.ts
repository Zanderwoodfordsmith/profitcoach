import { NextResponse } from "next/server";

import { normalizeOptimizerDraft } from "@/lib/linkedinProfileOptimizer/draft";
import { linkedInProfileState } from "@/lib/linkedinProfileOptimizer/profileState";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import {
  COACH_WRITABLE_STATUSES,
  sanitizePayloadPatch,
  sanitizeStatus,
} from "@/lib/practiceKnowledge/sanitize";
import { hydratePracticeFromProfile } from "@/lib/practiceKnowledge/hydrate";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  getLatestDecisionRecord,
  listIntakeAssets,
  patchPracticeKnowledge,
  syncPracticeToBrain,
} from "@/lib/practiceKnowledge/store";
import { verifyAccessToken } from "@/lib/auth/verifyAccessToken";

/** BCA sign-off is stored on the payload, and only an admin may move it. */
async function callerIsAdmin(request: Request): Promise<boolean> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : null;
  if (!token) return false;
  const user = await verifyAccessToken(token);
  if (!user) return false;
  const { data } = await supabaseAdmin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return data?.role === "admin";
}

async function auth(request: Request) {
  const check = await requireCoachRequest(request, { allowAdminSelf: true });
  if (check.error || !check.userId) {
    return { error: NextResponse.json({ error: check.error ?? "Unauthorized" }, { status: 401 }) };
  }
  return { coachId: check.userId, callerId: check.callerId };
}

export async function GET(request: Request) {
  const a = await auth(request);
  if ("error" in a) return a.error;
  try {
    const [knowledge, assets, decision, profile, caller, firstPaid, coachRow, liProfile, live] = await Promise.all([
      hydratePracticeFromProfile(a.coachId),
      listIntakeAssets(a.coachId),
      getLatestDecisionRecord(a.coachId),
      supabaseAdmin.from("profiles").select("full_name, avatar_url, created_at").eq("id", a.coachId).maybeSingle(),
      supabaseAdmin.from("profiles").select("full_name").eq("id", a.callerId).maybeSingle(),
      supabaseAdmin
        .from("coach_payments")
        .select("paid_at")
        .eq("coach_id", a.coachId)
        .eq("status", "succeeded")
        .not("paid_at", "is", null)
        .order("paid_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin.from("coaches").select("membership_started_at").eq("id", a.coachId).maybeSingle(),
      supabaseAdmin.from("coach_linkedin_profiles").select("optimizer_draft").eq("coach_id", a.coachId).maybeSingle(),
      supabaseAdmin.from("coach_getting_live").select("ticks").eq("coach_id", a.coachId).maybeSingle(),
    ]);
    // When they joined: the earliest we know of (first payment, membership start, account).
    const coach_joined_at =
      [firstPaid.data?.paid_at, coachRow.data?.membership_started_at, profile.data?.created_at]
        .filter((d): d is string => typeof d === "string" && Boolean(d))
        .sort()[0] ?? null;
    const coach_name = (profile.data?.full_name as string | null)?.trim() || "";
    const coach_avatar_url = (profile.data?.avatar_url as string | null)?.trim() || null;
    const viewer_name = (caller.data?.full_name as string | null)?.trim() || "";
    return NextResponse.json({
      knowledge,
      assets,
      decision,
      coach_name,
      coach_avatar_url,
      coach_joined_at,
      viewer_id: a.callerId,
      viewer_name,
      linkedin_profile: linkedInProfileState(
        normalizeOptimizerDraft(liProfile.data?.optimizer_draft),
        Boolean((live.data?.ticks as Record<string, { at?: string } | undefined> | null)?.linkedin_updated?.at)
      ),
    });
  } catch (err) {
    console.error("practice GET:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "Could not load practice knowledge." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const a = await auth(request);
  if ("error" in a) return a.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const rec = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const payloadPatch = sanitizePayloadPatch(rec.payload, "coach_edit");
  if (payloadPatch?.review && !(await callerIsAdmin(request))) {
    delete (payloadPatch.review as { bca_approved_sections?: unknown }).bca_approved_sections;
  }
  const status = sanitizeStatus(rec.status);
  if (status && !COACH_WRITABLE_STATUSES.includes(status)) {
    return NextResponse.json({ error: "That status is admin-only." }, { status: 403 });
  }

  try {
    const knowledge = await patchPracticeKnowledge({
      coachId: a.coachId,
      payloadPatch,
      status: status ?? undefined,
      formCompleted: rec.form_completed === true,
      coachReviewed: rec.coach_reviewed === true || status === "coach_reviewed",
      byCoach: a.callerId === a.coachId,
    });
    if (rec.sync_brain === true || status === "coach_reviewed") {
      await syncPracticeToBrain(a.coachId);
    }
    return NextResponse.json({ knowledge });
  } catch (err) {
    console.error("practice PATCH:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "Could not save practice knowledge." }, { status: 500 });
  }
}
