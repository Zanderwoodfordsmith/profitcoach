import { NextResponse } from "next/server";

import { resolveAgentActor } from "@/lib/agent/auth";

export const runtime = "nodejs";

/** A one-use pass for the browser to stream its microphone to ElevenLabs, so the key stays here. */
export async function POST(request: Request) {
  const auth = await resolveAgentActor(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  const res = key
    ? await fetch("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe", {
        method: "POST",
        headers: { "xi-api-key": key },
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null)
    : null;
  const token = res?.ok ? ((await res.json().catch(() => null)) as { token?: string } | null)?.token : null;
  if (!token) {
    console.error("ava listen:", key ? (res?.status ?? "no answer") : "ELEVENLABS_API_KEY is not set");
    return NextResponse.json({ error: "Talking isn't working right now. Please type instead." }, { status: 502 });
  }
  return NextResponse.json({ token });
}
