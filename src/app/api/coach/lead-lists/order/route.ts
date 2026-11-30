import { NextResponse } from "next/server";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isLeadListUuid } from "@/lib/leadLists/audienceLists";

/** Saves the order of the coach's list tabs on Contacts (dragged by the coach). Body: { ids: string[] } in tab order. */
export async function PUT(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string" && isLeadListUuid(id))
    : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "No lists to order." }, { status: 400 });
  }

  const { data: rows, error } = await supabaseAdmin
    .from("coach_lead_lists")
    .select("id, filters")
    .eq("coach_id", auth.userId)
    .in("id", ids);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await Promise.all(
    (rows ?? []).map((row) => {
      const filters =
        row.filters && typeof row.filters === "object" && !Array.isArray(row.filters)
          ? { ...(row.filters as Record<string, unknown>) }
          : {};
      filters.tab_order = ids.indexOf(row.id as string);
      return supabaseAdmin
        .from("coach_lead_lists")
        .update({ filters })
        .eq("id", row.id)
        .eq("coach_id", auth.userId);
    })
  );

  return NextResponse.json({ ok: true });
}
