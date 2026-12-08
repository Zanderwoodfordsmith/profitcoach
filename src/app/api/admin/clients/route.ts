import { NextResponse } from "next/server";
import { loadRosterClients, loadRosterCoaches } from "@/lib/clientRoster/load";
import { requireAdmin } from "@/lib/requireAdmin";

/** GET — every coach's clients, and the coaches they belong to. */
export async function GET(request: Request) {
  const authCheck = await requireAdmin(request);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: 401 });
  }

  const { clients, error } = await loadRosterClients({});
  if (error) {
    console.error("admin/clients GET:", error);
    return NextResponse.json({ error: "Could not load clients." }, { status: 500 });
  }
  const coaches = await loadRosterCoaches(
    clients.map((client) => client.coach_id).filter((id): id is string => Boolean(id))
  );
  return NextResponse.json({ clients, coaches });
}
