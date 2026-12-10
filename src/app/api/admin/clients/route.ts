import { NextResponse } from "next/server";
import { fetchAllSupabasePages } from "@/lib/contactsSchemaSafeSelect";
import { loadRosterCoaches } from "@/lib/clientRoster/load";
import { requireAdmin } from "@/lib/requireAdmin";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/** GET — the coaches who have clients and how many, most first, for picking whose to look at. */
export async function GET(request: Request) {
  const authCheck = await requireAdmin(request);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: 401 });
  }

  const { data, error } = await fetchAllSupabasePages<{ coach_id: string }>((from, to) =>
    supabaseAdmin
      .from("contacts")
      .select("coach_id")
      .eq("type", "client")
      .not("coach_id", "is", null)
      .order("id")
      .range(from, to)
  );
  if (error) {
    console.error("admin/clients GET:", error);
    return NextResponse.json({ error: "Could not load coaches." }, { status: 500 });
  }
  const counts = new Map<string, number>();
  for (const { coach_id } of data) counts.set(coach_id, (counts.get(coach_id) ?? 0) + 1);
  const coaches = (await loadRosterCoaches([...counts.keys()]))
    .map((coach) => ({ ...coach, clients: counts.get(coach.id) ?? 0 }))
    .sort((a, b) => b.clients - a.clients || a.name.localeCompare(b.name, "en-GB"));
  return NextResponse.json({ coaches });
}
