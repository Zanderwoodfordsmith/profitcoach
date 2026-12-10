import { NextResponse } from "next/server";
import { callRange, loadClientCalls } from "@/lib/clientRoster/loadCalls";
import { requireCoachRequest } from "@/lib/requireCoachRequest";

/** GET ?from&to — this coach's client calls that were planned here or booked. */
export async function GET(request: Request) {
  const auth = await requireCoachRequest(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const range = callRange(request);
  if (!range) return NextResponse.json({ error: "Pick a start and an end." }, { status: 400 });
  try {
    return NextResponse.json({ calls: await loadClientCalls(auth.userId, range) });
  } catch (err) {
    console.error("coach/clients/calls GET:", err);
    return NextResponse.json({ error: "Your calls didn't load. Refresh to try again." }, { status: 500 });
  }
}
