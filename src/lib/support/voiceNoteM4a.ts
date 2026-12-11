import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ffmpegPath from "ffmpeg-static";

const run = promisify(execFile);

/**
 * WhatsApp (through Unipile) plays voice notes only as a standard AAC .m4a.
 * Chrome records Opus inside an .m4a with no length, which arrives as
 * "no longer available", so every voice note is re-saved before it goes.
 * Null if it can't be converted.
 */
export async function voiceNoteAsM4a(file: {
  blob: Blob;
  filename: string;
}): Promise<{ blob: Blob; filename: string } | null> {
  if (!ffmpegPath) return null;
  const dir = await mkdtemp(path.join(tmpdir(), "voice-"));
  try {
    const input = path.join(dir, "in");
    const output = path.join(dir, "out.m4a");
    await writeFile(input, Buffer.from(await file.blob.arrayBuffer()));
    await run(
      ffmpegPath,
      ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-vn", "-ac", "1",
        "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", output],
      { timeout: 60_000 }
    );
    const bytes = await readFile(output);
    const base = file.filename.replace(/\.[^.]+$/, "") || "voice-note";
    return { blob: new Blob([bytes], { type: "audio/mp4" }), filename: `${base}.m4a` };
  } catch (err) {
    console.error("voiceNoteAsM4a failed", err);
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
