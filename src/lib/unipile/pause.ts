/**
 * Holds sends and syncs while accounts are moved between Unipile versions, so
 * nothing is half way through on the old id. It always runs out by itself: a
 * pause nobody lifted must never leave coaches' campaigns stopped.
 */

import { supabaseAdmin } from "@/lib/supabaseAdmin";

const KEY = "unipile_pause";
export const MAX_PAUSE_MINUTES = 60;

export function isPausedNow(value: unknown, now = Date.now()): boolean {
  const until = Date.parse(String((value as { until?: unknown } | null)?.until ?? ""));
  return until > now && until <= now + MAX_PAUSE_MINUTES * 60_000;
}

export async function isUnipilePaused(): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("app_runtime_flags")
    .select("value")
    .eq("key", KEY)
    .maybeSingle();
  return isPausedNow(data?.value);
}

/** Zero minutes lifts it. */
export async function pauseUnipile(minutes: number): Promise<void> {
  const until = new Date(Date.now() + Math.min(minutes, MAX_PAUSE_MINUTES - 1) * 60_000);
  const { error } = await supabaseAdmin
    .from("app_runtime_flags")
    .upsert(
      { key: KEY, value: { until: until.toISOString() }, updated_at: new Date().toISOString() },
      { onConflict: "key" }
    );
  if (error) throw new Error(`pause: ${error.message}`);
}
