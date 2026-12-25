import { after, NextResponse } from "next/server";
import type { V2Event } from "@/lib/unipile/v2/events";
import { isUnipileV2Configured } from "@/lib/unipile/v2/http";
import { claimV2Event, finishV2Event, receiveV2Event } from "@/lib/unipile/v2/receive";
import { isSignedByUnipile } from "@/lib/unipile/v2/signature";

export const maxDuration = 60;

/** The switch script asks this first: no account moves until live can serve v2. */
export async function GET() {
  const ready = isUnipileV2Configured() && Boolean(process.env.UNIPILE_V2_WEBHOOK_SECRET?.trim());
  return NextResponse.json({ ready });
}

/**
 * Unipile v2 → us. It waits five seconds for an answer and tries three times,
 * so the event is noted, answered, and only then worked on.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signed = isSignedByUnipile({
    header: request.headers.get("unipile-signature"),
    rawBody,
    secret: process.env.UNIPILE_V2_WEBHOOK_SECRET?.trim() ?? "",
  });
  if (!signed) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let event: V2Event;
  try {
    event = JSON.parse(rawBody) as V2Event;
  } catch {
    return NextResponse.json({ error: "Not JSON" }, { status: 400 });
  }
  if (!event.id || !event.type || !event.account_id) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    if (!(await claimV2Event(event))) return NextResponse.json({ ok: true, repeat: true });
  } catch (err) {
    // Not noted, so ask for it again.
    console.error("unipile v2 webhook:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }

  after(async () => {
    try {
      await finishV2Event(event.id, "done", await receiveV2Event(event, request));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("unipile v2 webhook failed:", event.type, event.id, message);
      await finishV2Event(event.id, "failed", message);
    }
  });
  return NextResponse.json({ ok: true });
}
