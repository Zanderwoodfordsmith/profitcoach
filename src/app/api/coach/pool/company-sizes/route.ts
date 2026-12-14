import { NextResponse } from "next/server";
import { lookAgainFrom, SIZE_IMPORT_NAME, type SizeLookup } from "@/lib/pool/companySizes";
import { importConnectionSizes } from "@/lib/pool/prospectsSetup";
import { listActiveSalesNavImports } from "@/lib/salesNavigator/listActiveImports";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireOutreachCoach } from "@/lib/unipile/requireOutreachCoach";

/**
 * Company sizes for connected owners: whether a look-up is going, when the last
 * one ended, and starting one. It reads the coach's own connections on their
 * own Sales Navigator, one size at a time. Nothing is sent.
 */

export const maxDuration = 60;

async function sizeLookup(coachId: string): Promise<SizeLookup> {
  const [active, ended] = await Promise.all([
    listActiveSalesNavImports(coachId),
    supabaseAdmin
      .from("sales_nav_import_runs")
      .select("status, finished_at, error_message")
      .eq("coach_id", coachId)
      .eq("name", SIZE_IMPORT_NAME)
      .in("status", ["succeeded", "failed"])
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (ended.error) throw new Error(ended.error.message);
  const last = ended.data;
  return {
    running: active.find((view) => view.name === SIZE_IMPORT_NAME) ?? null,
    last: last
      ? {
          at: last.finished_at as string,
          result: last.status === "succeeded" ? "done" : /not been subscribed/i.test(String(last.error_message ?? "")) ? "no_sales_nav" : "stopped",
        }
      : null,
  };
}

export async function GET(request: Request) {
  const auth = await requireOutreachCoach(request);
  if (auth.error || !auth.coachId) return NextResponse.json({ error: auth.error }, { status: 401 });
  try {
    return NextResponse.json(await sizeLookup(auth.coachId));
  } catch (err) {
    console.error("company sizes:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not check your company sizes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireOutreachCoach(request);
  if (auth.error || !auth.coachId) return NextResponse.json({ error: auth.error }, { status: 401 });
  try {
    const now = await sizeLookup(auth.coachId);
    if (now.running || lookAgainFrom(now.last)) return NextResponse.json(now);
    if (!(await importConnectionSizes(auth.coachId))) {
      return NextResponse.json(
        { error: "This needs your LinkedIn connected, with Sales Navigator on it. Connect it in Settings, then try again." },
        { status: 400 }
      );
    }
    return NextResponse.json(await sizeLookup(auth.coachId));
  } catch (err) {
    console.error("company sizes:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "That didn't start. Please try again." }, { status: 500 });
  }
}
