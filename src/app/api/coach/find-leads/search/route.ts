import { NextResponse } from "next/server";
import { requireFindLeadsAccess, findLeadsErrorResponse } from "@/lib/aleads/access";
import { hasAnyFilter, normalizeFindLeadsFilters } from "@/lib/aleads/filters";
import { searchFindLeads } from "@/lib/aleads/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const access = await requireFindLeadsAccess(request);
  if (!access.ok) return access.response;

  const body = (await request.json().catch(() => ({}))) as { filters?: unknown; page?: unknown };
  const filters = normalizeFindLeadsFilters(body.filters);
  if (!hasAnyFilter(filters)) {
    return NextResponse.json(
      { error: "Add a job title, an industry or a keyword so the search isn't everyone." },
      { status: 400 }
    );
  }
  const page = Math.max(0, Math.min(200, Math.floor(Number(body.page) || 0)));

  try {
    const result = await searchFindLeads({
      coachId: access.coachId,
      actorId: access.actorId,
      filters,
      page,
    });
    return NextResponse.json(result);
  } catch (e) {
    return findLeadsErrorResponse(e, "The search didn't work.");
  }
}
