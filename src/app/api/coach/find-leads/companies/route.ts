import { NextResponse } from "next/server";
import { requireFindLeadsAccess, findLeadsErrorResponse } from "@/lib/aleads/access";
import { hasAnyCompanyFilter, normalizeFindLeadsFilters } from "@/lib/aleads/filters";
import { searchFindLeadsCompanies } from "@/lib/aleads/server";

export const maxDuration = 60;

/** Company search, or companies like one (`similar_to`: an A-Leads company id). */
export async function POST(request: Request) {
  const access = await requireFindLeadsAccess(request);
  if (!access.ok) return access.response;

  const body = (await request.json().catch(() => ({}))) as {
    filters?: unknown;
    page?: unknown;
    similar_to?: unknown;
  };
  const filters = normalizeFindLeadsFilters(body.filters);
  const similarTo = typeof body.similar_to === "string" ? body.similar_to.trim() : null;
  if (!similarTo && !hasAnyCompanyFilter(filters)) {
    return NextResponse.json(
      { error: "Add an industry, a keyword or a company type so the search isn't every firm." },
      { status: 400 }
    );
  }
  const page = Math.max(0, Math.min(200, Math.floor(Number(body.page) || 0)));

  try {
    return NextResponse.json(
      await searchFindLeadsCompanies({
        coachId: access.coachId,
        actorId: access.actorId,
        filters,
        page,
        similarTo,
      })
    );
  } catch (e) {
    return findLeadsErrorResponse(e, "The company search didn't work.");
  }
}
