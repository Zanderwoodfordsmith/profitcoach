import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * What Ava is working on right now (Launch Jobs, job 172). A run is open from
 * the moment BCA replies or Ava starts by herself until she's finished, so the
 * card shows Working wherever BCA is looking. Two cards can share a page's
 * draft: `job_id` says which one she is on, null the whole page.
 */
export type LaunchRun = { id: string; coach_id: string; job_key: string; job_id: string | null; label: string; started_at: string; error: string | null };

/** Longer than a request can live (5 minutes): the server stopped before Ava finished. */
const STALE_MS = 6 * 60_000;
export const STOPPED = "Ava stopped before she finished. Try again.";

const SELECT = "id, coach_id, job_key, job_id, label, started_at, error";

async function closeStale(): Promise<void> {
  await supabaseAdmin
    .from("launch_job_runs")
    .update({ finished_at: new Date().toISOString(), error: STOPPED })
    .is("finished_at", null)
    .lt("started_at", new Date(Date.now() - STALE_MS).toISOString());
}

/** Null when Ava is already on this job. */
export async function startRun(coachId: string, jobKey: string, label: string, userId: string | null, jobId: string | null = null): Promise<string | null> {
  await closeStale();
  const open = await supabaseAdmin.from("launch_job_runs").select("job_id").eq("coach_id", coachId).eq("job_key", jobKey).is("finished_at", null);
  if (open.error) throw new Error(open.error.message);
  // The whole page and one card on it can't run together; two different cards can.
  if ((open.data ?? []).some((r) => !jobId || !r.job_id || r.job_id === jobId)) return null;
  const { data, error } = await supabaseAdmin
    .from("launch_job_runs")
    .insert({ coach_id: coachId, job_key: jobKey, job_id: jobId, label, started_by: userId })
    .select("id")
    .single();
  if (error?.code === "23505") return null;
  if (error || !data) throw new Error(error?.message ?? "Could not start Ava.");
  return data.id as string;
}

export async function finishRun(id: string, error: string | null = null): Promise<void> {
  const { error: failed } = await supabaseAdmin.from("launch_job_runs").update({ finished_at: new Date().toISOString(), error }).eq("id", id);
  if (failed) console.error("finish launch run:", failed.message);
}

/** Do the work under an open run, and close it whatever happens. */
export async function underRun<T>(id: string, work: () => Promise<T>): Promise<T> {
  try {
    const result = await work();
    await finishRun(id);
    return result;
  } catch (err) {
    await finishRun(id, err instanceof Error ? err.message : "Something went wrong.");
    throw err;
  }
}

/** Ava starting a job by herself. Throws when she's already on it. */
export async function trackedRun<T>(coachId: string, jobKey: string, label: string, userId: string | null, work: () => Promise<T>): Promise<T> {
  const id = await startRun(coachId, jobKey, label, userId);
  if (!id) throw new Error("Ava is already working on this one.");
  return underRun(id, work);
}

/** Open runs, and jobs whose last run (in the past week) failed. */
export async function loadRuns(): Promise<{ working: LaunchRun[]; failed: LaunchRun[] }> {
  await closeStale();
  const { data, error } = await supabaseAdmin
    .from("launch_job_runs")
    .select(`${SELECT}, finished_at`)
    .gte("started_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
    .order("started_at", { ascending: false })
    .limit(1_000);
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  const working: LaunchRun[] = [];
  const failed: LaunchRun[] = [];
  for (const run of (data ?? []) as (LaunchRun & { finished_at: string | null })[]) {
    const page = `${run.coach_id}:${run.job_key}`;
    const card = `${page}:${run.job_id ?? ""}`;
    // Newest first: a later run of the same card, or of its whole page, is the one that counts.
    if (seen.has(card) || seen.has(`${page}:`) || (!run.job_id && seen.has(page))) continue;
    seen.add(card);
    seen.add(page);
    if (!run.finished_at) working.push(run);
    else if (run.error) failed.push(run);
  }
  return { working, failed };
}
