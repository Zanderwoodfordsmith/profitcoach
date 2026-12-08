import { NextResponse } from "next/server";
import { parseClientRosterCreate } from "@/lib/clientRoster/fields";
import { loadRosterClients } from "@/lib/clientRoster/load";
import { ClientSaveError, saveRosterClient } from "@/lib/clientRoster/save";
import { requireCoachRequest } from "@/lib/requireCoachRequest";

function authStatus(error: string | null | undefined): number {
  if (error === "Admin must pass x-impersonate-coach-id for this resource.") {
    return 400;
  }
  if (error === "Invalid access token.") return 401;
  return 403;
}

export async function GET(request: Request) {
  const authCheck = await requireCoachRequest(request, { allowAdminSelf: true });
  if (authCheck.error || !authCheck.userId) {
    return NextResponse.json(
      { error: authCheck.error ?? "Unauthorized" },
      { status: 401 }
    );
  }

  const coachId = authCheck.userId;

  const { clients, error } = await loadRosterClients({ coachId });
  if (error) {
    console.error("coach/clients GET contacts:", error);
    return NextResponse.json(
      { error: "Could not load clients." },
      { status: 500 }
    );
  }

  return NextResponse.json({ clients });
}

export async function POST(request: Request) {
  const authCheck = await requireCoachRequest(request);
  if (authCheck.error || !authCheck.userId) {
    return NextResponse.json(
      { error: authCheck.error ?? "Unauthorized" },
      { status: authStatus(authCheck.error) }
    );
  }

  const coachId = authCheck.userId;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  let fields: ReturnType<typeof parseClientRosterCreate>;
  try {
    fields = parseClientRosterCreate(body);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid client.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const saved = await saveRosterClient(coachId, fields);
    return NextResponse.json(
      { ok: true, contactId: saved.contactId, created: saved.created },
      { status: saved.created ? 201 : 200 }
    );
  } catch (err) {
    if (err instanceof ClientSaveError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("coach/clients POST", err);
    const message = err instanceof Error ? err.message : "Unable to save client.";
    const safe = message.startsWith("Unable") ? message : "Unable to save client.";
    return NextResponse.json({ error: safe }, { status: 400 });
  }
}
