/**
 * Asks Unipile v2 to send again any update that didn't get through (job 282):
 * ones it couldn't deliver, and ones we took in but failed to work on.
 * Shows them. Add --go to have them sent again. An update already handled is
 * dropped when it arrives twice, so this is safe to repeat.
 *
 *   npx tsx scripts/unipile-replay.ts --since 2026-12-29T09:00 [--go]
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const argv = process.argv.slice(2);
const since = new Date(argv[argv.indexOf("--since") + 1] ?? "");
const go = argv.includes("--go");

async function main() {
  if (!argv.includes("--since") || Number.isNaN(since.getTime())) {
    throw new Error("Say from when: --since 2026-12-29T09:00");
  }
  const { PUBLIC_APP_ORIGIN } = await import("../src/lib/appBaseUrl");
  const { supabaseAdmin } = await import("../src/lib/supabaseAdmin");
  const { unipileV2Fetch, v2Query } = await import("../src/lib/unipile/v2/http");

  const listed = await unipileV2Fetch<{ data?: Array<{ id: string; url: string }> }>("GET", "/webhooks/endpoints/");
  if (!listed.ok) throw new Error(`webhook list: ${listed.error}`);
  const endpoint = listed.data?.data?.find((e) => e.url === `${PUBLIC_APP_ORIGIN}/api/unipile/v2/webhooks`);
  if (!endpoint) throw new Error("The live app has no v2 webhook yet.");

  const missed = new Map<string, string>();
  for (let offset = 0; ; offset += 100) {
    const page = await unipileV2Fetch<{
      data?: Array<{ event_id: string; event_type: string; http_status: number | null }>;
      has_more?: boolean;
    }>(
      "GET",
      `/webhooks/conversations/${v2Query({
        endpoint_id: endpoint.id,
        status: "failed",
        created_after: since.toISOString(),
        offset: offset || undefined,
        limit: 100,
      })}`
    );
    if (!page.ok) throw new Error(`deliveries: ${page.error}`);
    for (const d of page.data?.data ?? []) missed.set(d.event_id, `${d.event_type}, not delivered (${d.http_status ?? "no answer"})`);
    if (!page.data?.has_more) break;
  }

  // A try that failed can have got through on the next one.
  const { data: ours, error } = await supabaseAdmin
    .from("unipile_webhook_events")
    .select("id, type, status, detail, created_at")
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  const stuckBefore = Date.now() - 5 * 60_000;
  for (const e of ours ?? []) {
    if (e.status === "done") missed.delete(e.id);
    else if (e.status === "failed" || Date.parse(e.created_at) < stuckBefore) {
      missed.set(e.id, `${e.type}, ${e.detail ?? "never finished"}`);
    }
  }

  let sent = 0;
  for (const [id, why] of missed) {
    console.log(`${id}  ${why}`);
    if (!go) continue;
    const res = await unipileV2Fetch("POST", `/webhooks/events/${encodeURIComponent(id)}/replay${v2Query({ endpoint_id: endpoint.id })}`);
    if (res.ok) sent += 1;
    else console.log(`    could not be sent again: ${res.error}`);
  }
  console.log(`\n${missed.size} missed since ${since.toISOString()}${go ? `, ${sent} sent again` : ". Add --go to have them sent again."}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
