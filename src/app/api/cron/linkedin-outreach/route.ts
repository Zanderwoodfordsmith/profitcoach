import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cronAuth";
import { requireAdmin } from "@/lib/requireAdmin";
import { isUnipilePaused } from "@/lib/unipile/pause";
import { processOutreachJobsTick } from "@/lib/unipile/worker";
import { raiseOutreachAlert } from "@/lib/unipile/outreachAlerts";
import { startScheduledCampaigns } from "@/lib/unipile/scheduledCampaignStart";

export const maxDuration = 60;

export async function GET(request: Request) {
  const cron = isCronRequest(request);
  if (!cron) {
    const admin = await requireAdmin(request);
    if (admin.error) {
      return NextResponse.json({ error: admin.error }, { status: 401 });
    }
  } else if (await isUnipilePaused()) {
    return NextResponse.json({ ok: true, paused: true });
  }
  // Campaigns scheduled to start: turned On first, so their people queue in this run. Fenced off from sends.
  let scheduled = { started: 0, failed: 0 };
  try {
    scheduled = await startScheduledCampaigns();
  } catch (err) {
    if (cron) {
      await raiseOutreachAlert({
        title: "Campaigns: scheduled starts failed",
        details: `Campaigns set to turn on at a time were not turned on.\n\nError: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  try {
    const result = await processOutreachJobsTick();
    return NextResponse.json({ ok: true, scheduled, ...result });
  } catch (err) {
    if (cron) {
      await raiseOutreachAlert({
        title: "Campaigns stopped: the send run failed",
        details: `The 5-minute send run crashed, so no coach's campaigns are sending until it's fixed.\n\nError: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Worker failed." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
