/** The browser side of every microphone: record small, send it, and say plainly what went wrong. */

/** Clear for speech and about 14 minutes inside the upload limit; browsers' own default is four times bigger. */
export const SPEECH_RECORDING: MediaRecorderOptions = { audioBitsPerSecond: 32_000 };

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** What was said, or null when nothing was heard. Throws with words to show when it couldn't listen. */
export async function transcribeBlob(blob: Blob, headers: Record<string, string>): Promise<string | null> {
  const res = await fetch("/api/coach/profit-coach-ai/transcribe", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ audio_base64: toBase64(await blob.arrayBuffer()) }),
  }).catch(() => null);
  if (!res) throw new Error("No connection. Check your internet and try again.");
  const data = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
  if (!res.ok) throw new Error(data?.error || "The microphone isn't working right now. Please type instead.");
  return data?.text?.trim() || null;
}

export function microphoneProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError") return "Your browser is blocking the microphone. Allow it for this site, then try again.";
  if (name === "NotFoundError") return "No microphone found. Plug one in, or type instead.";
  if (name === "NotReadableError") return "Another app is using your microphone. Close it, then try again.";
  return "Could not use the microphone. Type instead.";
}
