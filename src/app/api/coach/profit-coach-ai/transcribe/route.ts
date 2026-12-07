import { NextResponse } from "next/server";

import { transcribeSpeech } from "@/lib/speech/transcribe";

import { requireCoachEffectiveId } from "../_auth";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Vercel refuses bodies over 4.5 MB before this runs, so this is the real limit. */
const MAX_AUDIO_BASE64_CHARS = 4_400_000;

/**
 * Speech-to-text for the microphones in the app. The browser's built-in
 * recognition is Chrome/Safari-only (Arc and Brave ship without Google's
 * speech backend), so it happens on the server.
 */
export async function POST(request: Request) {
  const auth = await requireCoachEffectiveId(request);
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { audio_base64?: string } | null;
  const audio = typeof body?.audio_base64 === "string" ? body.audio_base64.trim() : "";
  if (!audio) return NextResponse.json({ error: "audio_base64 required" }, { status: 400 });
  if (audio.length > MAX_AUDIO_BASE64_CHARS) {
    return NextResponse.json({ error: "That recording is too long. Keep it under a few minutes." }, { status: 413 });
  }

  try {
    return NextResponse.json({ text: await transcribeSpeech(Buffer.from(audio, "base64")) });
  } catch (err) {
    console.error("transcribe:", err instanceof Error ? err.message : "failed");
    return NextResponse.json({ error: "The microphone isn't working right now. Please type instead." }, { status: 502 });
  }
}
