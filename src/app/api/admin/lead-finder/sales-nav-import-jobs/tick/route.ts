import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cronAuth";
import { continueListImports } from "@/lib/launch/avaAuto";
import { labelNewPeopleFit } from "@/lib/pool/fitCheck";
import { syncAllRunningSalesNavImportJobs } from "@/lib/salesNavigator/importJob";
import { isUnipilePaused } from "@/lib/unipile/pause";
import { saveCancelledImports } from "@/lib/unipile/salesNavImportJob";

export const maxDuration = 300;

/** Finalize / progress-sync background Sales Nav imports (Apify .start()). */
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (await isUnipilePaused()) return NextResponse.json({ ok: true, paused: true });

  try {
    const result = await syncAllRunningSalesNavImportJobs(20);
    // Ava's plans import one list at a time: start the next once the last has finished.
    const nextLists = await continueListImports().catch(() => 0);
    await saveCancelledImports().catch((err) => {
      console.error("save cancelled imports:", err instanceof Error ? err.message : err);
    });
    // Ava labels new people Good, OK or Bad, 100 a minute (job 278).
    const fitLabelled = await labelNewPeopleFit(100).catch((err) => {
      console.error("label new people fit:", err instanceof Error ? err.message : err);
      return 0;
    });
    return NextResponse.json({ ok: true, ...result, nextLists, fitLabelled });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Import job tick failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
