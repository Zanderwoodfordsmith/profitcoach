import { NextResponse } from "next/server";

import { loadLaunchList } from "@/lib/gettingLive";
import { loadBoardCoaches } from "@/lib/practiceKnowledge/boardData";
import { salesNavigatorFor } from "@/lib/unipile/linkedinSetupState";
import { requireAdmin } from "@/lib/requireAdmin";

export const runtime = "nodejs";

export type { BoardCoach } from "@/lib/practiceKnowledge/boardData";

/**
 * Admin → Coaches → Launches (3 Nov): every coach with a Blueprint, each
 * page in the column for whose move it is, with Ava's open work and unread
 * chat messages for BCA.
 */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.error === "Server error." ? 500 : 401 });

  try {
    const launchList = loadLaunchList().catch(() => null);
    // Sales Navigator is only known by asking Unipile (21 Nov): ask for the coaches we're launching as soon as we
    // know who they are, alongside the Blueprints rather than after them (23 Nov). Those who have it are remembered (7 Dec).
    const salesNavLoad = launchList
      .then((list) => salesNavigatorFor([...(list?.keys() ?? [])]))
      .catch((err) => {
        console.error("admin blueprints, Sales Navigator:", err instanceof Error ? err.message : "failed");
        return new Map<string, boolean | null>();
      });
    const [{ coaches, pages }, salesNav] = await Promise.all([loadBoardCoaches({ launchList }), salesNavLoad]);
    const withSalesNav = coaches.map((coach) => {
      if (!coach.launching || !coach.linkedin_connected) return { ...coach, sales_navigator: null };
      return { ...coach, sales_navigator: salesNav.get(coach.coach_id) ?? null };
    });
    return NextResponse.json({ coaches: withSalesNav, pages: pages.map((p) => ({ slug: p.slug, title: p.title })) });
  } catch (err) {
    console.error("admin blueprints:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "Could not load the Blueprints." }, { status: 500 });
  }
}
