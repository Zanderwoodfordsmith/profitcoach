/** Speech providers take far more; a few minutes of voice is well under this. */
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

/**
 * Speech to text, for every microphone and voice note in the app. ElevenLabs,
 * the same key as the call simulators, so it works wherever they do. (It was
 * Cloudflare until 7 Dec 2026, whose keys were never on the live site: the
 * microphone worked on localhost and failed for every coach.)
 * Empty when nobody spoke. Throws when the service can't do it.
 */
export async function transcribeSpeech(bytes: Uint8Array): Promise<string> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set.");
  if (!bytes.byteLength) return "";
  if (bytes.byteLength > MAX_AUDIO_BYTES) throw new Error("Recording too long.");

  const form = new FormData();
  form.append("model_id", "scribe_v1");
  form.append("tag_audio_events", "false");
  form.append("timestamps_granularity", "none");
  form.append("file", new Blob([new Uint8Array(bytes)]), "speech");
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": key },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`Speech to text ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
  const data = (await res.json()) as { text?: string };
  return data.text?.trim() ?? "";
}
