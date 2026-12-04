/**
 * Sets profiles.linkedin_url from each coach's connected LinkedIn (Unipile),
 * replacing a typed link. Prints old → new so a change can be undone.
 *
 * Dry-run:  npx tsx scripts/backfill-coach-linkedin-url-from-connection.ts --dry-run
 * Run:      npx tsx scripts/backfill-coach-linkedin-url-from-connection.ts
 */

import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const dryRun = process.argv.includes("--dry-run");

async function main() {
  const { supabaseAdmin } = await import("../src/lib/supabaseAdmin");
  const { connectedLinkedInUrl } = await import("../src/lib/unipile/coachOwnLinkedInUrl");

  const { data: accounts, error } = await supabaseAdmin
    .from("linkedin_outreach_accounts")
    .select("coach_id")
    .eq("status", "OK")
    .ilike("provider", "linkedin");
  if (error) throw error;
  const coachIds = [...new Set((accounts ?? []).map((a) => a.coach_id as string))];

  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, linkedin_url")
    .in("id", coachIds);
  const byId = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  let changed = 0;
  let same = 0;
  let missing = 0;
  for (const coachId of coachIds) {
    const p = byId.get(coachId);
    const url = await connectedLinkedInUrl(coachId);
    if (!url) {
      missing++;
      console.log(`?  ${p?.full_name ?? coachId}: could not read from connection (kept ${p?.linkedin_url ?? "none"})`);
      continue;
    }
    const old = (p?.linkedin_url as string | null) ?? null;
    if (old === url) {
      same++;
      continue;
    }
    changed++;
    console.log(`${dryRun ? "would set" : "set"}  ${p?.full_name ?? coachId}: ${old ?? "none"} → ${url}`);
    if (!dryRun) {
      const { error: upErr } = await supabaseAdmin.from("profiles").update({ linkedin_url: url }).eq("id", coachId);
      if (upErr) console.log(`   failed: ${upErr.message}`);
    }
  }
  console.log(`\n${coachIds.length} connected · ${changed} ${dryRun ? "to change" : "changed"} · ${same} already right · ${missing} unreadable`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
