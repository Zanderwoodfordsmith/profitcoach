import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { reviewCallName } from "@/lib/scorecardFollowUp";

export const runtime = "nodejs";

async function coachId(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) return { error: auth.error ?? "Unauthorized" };
  return { id: auth.userId };
}

async function emailAccountLabel(id: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("linkedin_outreach_accounts")
    .select("provider, status, display_name")
    .eq("coach_id", id)
    .in("provider", ["GOOGLE", "OUTLOOK", "MAIL", "EXCHANGE"]);
  const ok = (data ?? []).find((row) => String(row.status || "").toUpperCase() === "OK");
  if (!ok) return null;
  return (ok.display_name as string | null)?.trim() || "your email";
}

async function state(id: string) {
  const [emailAccount, callName] = await Promise.all([emailAccountLabel(id), reviewCallName(id)]);
  return { emailAccount, callName };
}

export async function GET(request: Request) {
  const who = await coachId(request);
  if (!who.id) return NextResponse.json({ error: who.error }, { status: 401 });
  return NextResponse.json(await state(who.id));
}
