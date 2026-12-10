import { NextResponse } from "next/server";

import { isCronRequest } from "@/lib/cronAuth";
import { sendDueMessages } from "@/lib/launch/jobActivity";
import { requireAdmin } from "@/lib/requireAdmin";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Cron, every minute: Ava's messages to coaches whose 15 minutes are up go
 * into the page's chat and by email (9 Dec). Auth: Vercel cron / CRON_SECRET,
 * or an admin session (local testing).
 */
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    const admin = await requireAdmin(request);
    if (admin.error) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, ...(await sendDueMessages()) });
  } catch (err) {
    console.error("launch messages cron:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "Could not send the due messages." }, { status: 500 });
  }
}
