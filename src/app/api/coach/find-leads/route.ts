import { NextResponse } from "next/server";
import { requireFindLeadsAccess, findLeadsErrorResponse } from "@/lib/aleads/access";
import { aleadsConfigured } from "@/lib/aleads/client";
import { loadFindLeadsUsage } from "@/lib/aleads/server";

/** The coach's credits this week and month, and whether A-Leads is connected. */
export async function GET(request: Request) {
  const access = await requireFindLeadsAccess(request);
  if (!access.ok) return access.response;
  try {
    const usage = await loadFindLeadsUsage(access.coachId, access.isAdmin);
    return NextResponse.json({ connected: aleadsConfigured(), usage });
  } catch (e) {
    return findLeadsErrorResponse(e, "Couldn't load your credits.");
  }
}
