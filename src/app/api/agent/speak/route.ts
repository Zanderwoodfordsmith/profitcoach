import { NextResponse } from "next/server";

import { resolveAgentActor } from "@/lib/agent/auth";
import { AVA_FEEDBACK_SPEED, AVA_FEEDBACK_VOICE } from "@/lib/simulator/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const TEXT_MAX = 900;

/**
 * Ava reads out a piece of her own reply while you're talking to her. The voice
 * she uses for feedback in the simulators, on the fast model: about half a
 * second a sentence.
 */
export async function POST(request: Request) {
  const auth = await resolveAgentActor(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, TEXT_MAX) : "";
  if (!text) return NextResponse.json({ error: "Nothing to say." }, { status: 400 });
  if (!key) return NextResponse.json({ error: "Ava's voice isn't working right now." }, { status: 503 });

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${AVA_FEEDBACK_VOICE}/stream?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_flash_v2_5", voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: AVA_FEEDBACK_SPEED } }),
    signal: AbortSignal.timeout(20_000),
  }).catch((err) => {
    console.error("ava speak:", err instanceof Error ? err.message : "failed");
    return null;
  });
  if (!res?.ok || !res.body) {
    if (res) console.error("ava speak:", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return NextResponse.json({ error: "Ava's voice isn't working right now." }, { status: 502 });
  }
  return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
