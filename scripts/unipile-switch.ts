/**
 * Moves connected accounts between Unipile v1 and v2 (job 282).
 * Shows what it would do. Add --go to do it.
 *
 *   npx tsx scripts/unipile-switch.ts                          who is on which version
 *   npx tsx scripts/unipile-switch.ts --account <v1 id>        one account
 *   npx tsx scripts/unipile-switch.ts --all-except-whatsapp    everyone but WhatsApp
 *   npx tsx scripts/unipile-switch.ts --account <v1 id> --to <v2 id>   a WhatsApp scanned again on v2
 *   npx tsx scripts/unipile-switch.ts --back <v2 id>           back to v1 (or --back all)
 *   npx tsx scripts/unipile-switch.ts --webhook --go           set up v2's updates to the live app, once
 *
 * With --go, sends and syncs are held while it runs and start again after.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const argv = process.argv.slice(2);
const has = (flag: string) => argv.includes(flag);
const arg = (flag: string) => (has(flag) ? argv[argv.indexOf(flag) + 1] ?? null : null);
const go = has("--go");
const wait = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000));

async function setUpWebhook(url: string) {
  const { unipileV2Fetch } = await import("../src/lib/unipile/v2/http");
  const { V2_EVENTS } = await import("../src/lib/unipile/v2/events");
  type Endpoint = { id?: string; url?: string; secret?: string };
  const listed = await unipileV2Fetch<{ data?: Endpoint[] }>("GET", "/webhooks/endpoints/");
  if (!listed.ok) throw new Error(`webhook list: ${listed.error}`);
  let endpoint = listed.data?.data?.find((e) => e.url === url);
  if (!go) {
    console.log(endpoint ? "Already set up." : `Would send ${V2_EVENTS.length} kinds of update to ${url}`);
    return;
  }
  if (!endpoint) {
    const made = await unipileV2Fetch<Endpoint>("POST", "/webhooks/endpoints/", {
      url,
      trigger_events: V2_EVENTS,
      description: "Profit Coach app",
    });
    if (!made.ok) throw new Error(`webhook: ${made.error}`);
    endpoint = made.data;
  }
  if (!endpoint?.secret) throw new Error("webhook: no secret came back");
  const held = readFileSync(".env.local", "utf8");
  if (!/^UNIPILE_V2_WEBHOOK_SECRET=./m.test(held)) {
    appendFileSync(".env.local", `${held.endsWith("\n") ? "" : "\n"}UNIPILE_V2_WEBHOOK_SECRET=${endpoint.secret}\n`);
  }
  console.log("Set up. UNIPILE_V2_WEBHOOK_SECRET is saved in .env.local: add it to Vercel too, then redeploy.");
}

async function main() {
  const { PUBLIC_APP_ORIGIN } = await import("../src/lib/appBaseUrl");
  const { listUnipileAccounts } = await import("../src/lib/unipile/client");
  const { pauseUnipile } = await import("../src/lib/unipile/pause");
  const { v2ListAccounts } = await import("../src/lib/unipile/v2/api");
  const { isUnipileV2AccountId, isUnipileV2Configured } = await import("../src/lib/unipile/v2/http");
  const { accountsInUse, applySwitch, planSwitch } = await import("../src/lib/unipile/v2/switchAccount");
  type Plan = Awaited<ReturnType<typeof planSwitch>>;

  if (!isUnipileV2Configured()) throw new Error("UNIPILE_V2_API_KEY is not in .env.local yet.");
  const webhookUrl = `${PUBLIC_APP_ORIGIN}/api/unipile/v2/webhooks`;
  if (has("--webhook")) return setUpWebhook(webhookUrl);

  const [accounts, v1, v2] = await Promise.all([accountsInUse(), listUnipileAccounts(), v2ListAccounts()]);
  if (!v1.ok) throw new Error(`v1 accounts: ${v1.error}`);
  if (!v2.ok) throw new Error(`v2 accounts: ${v2.error}`);
  const copyOf = new Map<string, string>();
  for (const a of v2.data?.items ?? []) {
    const from = (a.metadata as { v1_account_id?: string } | undefined)?.v1_account_id;
    if (from) copyOf.set(from, a.id);
  }
  const originalOf = new Map([...copyOf].map(([from, to]) => [to, from]));

  const one = arg("--account");
  const back = arg("--back");
  const jobs: Array<{ account: (typeof accounts)[number]; to: string }> = [];
  const skipped: string[] = [];
  for (const account of accounts) {
    const onV2 = isUnipileV2AccountId(account.accountId);
    const wanted = one
      ? account.accountId === one
      : back
        ? onV2 && (back === "all" || account.accountId === back)
        : has("--all-except-whatsapp") && !onV2 && account.provider !== "WHATSAPP";
    if (!wanted) continue;
    const to = back
      ? originalOf.get(account.accountId)
      : (arg("--to") ?? copyOf.get(account.accountId));
    if (to) jobs.push({ account, to });
    else skipped.push(`${account.owner}, ${account.provider} (${account.status}): no ${back ? "v1 original" : "v2 copy"}`);
  }

  if (!one && !back && !has("--all-except-whatsapp")) {
    for (const a of accounts) {
      const where = isUnipileV2AccountId(a.accountId) ? "on v2" : copyOf.has(a.accountId) ? "on v1, copied" : "on v1, no copy";
      console.log(`${where.padEnd(15)} ${a.provider.padEnd(10)} ${a.status.padEnd(12)} ${a.accountId}  ${a.owner}`);
    }
    return;
  }
  for (const line of skipped) console.log(`SKIP  ${line}`);
  if (!jobs.length) return console.log("Nothing to switch.");

  if (go) {
    const live = await fetch(webhookUrl).then((r) => r.json()).catch(() => null);
    if (!back && live?.ready !== true) {
      throw new Error("The live app isn't ready for v2: ship the code and add both v2 keys in Vercel first.");
    }
    await pauseUnipile(30);
    // Let runs that started before the pause finish. Inbox runs start on the hour and take longest.
    const seconds = new Date().getMinutes() < 5 ? 250 : 75;
    console.log(`Sends and syncs are held. Waiting ${seconds} seconds for any that are running…`);
    await wait(seconds);
  }

  const done: Array<{ plan: Plan; at: string }> = [];
  let stopped = 0;
  try {
    for (const { account, to } of jobs) {
      if (go) await pauseUnipile(30);
      const name = `${account.owner}, ${account.provider}`;
      try {
        const plan = await planSwitch(account, to);
        const size = (["chats", "emails", "messages", "invites"] as const)
          .map((k) => [k, Object.keys(plan[k]).length] as const)
          .filter(([, n]) => n)
          .map(([k, n]) => `${n} ${k}`)
          .join(", ");
        for (const why of plan.stop) console.log(`STOP  ${name}: ${why}`);
        if (plan.stop.length) {
          stopped += 1;
          continue;
        }
        if (go) {
          const at = new Date().toISOString();
          await applySwitch(plan, at);
          done.push({ plan, at });
        }
        console.log(`${go ? "DONE " : "READY"} ${name}: ${account.accountId} to ${to}${size ? ` (${size})` : ""}`);
        for (const note of plan.notes) console.log(`      ${note}`);
      } catch (err) {
        stopped += 1;
        console.log(`STOP  ${name}: ${err instanceof Error ? err.message : err}`);
      }
    }
    if (done.length) {
      // Anything written on the old id while its account was moving.
      await wait(10);
      for (const { plan, at } of done) await applySwitch(plan, at);
    }
  } finally {
    if (go) {
      await pauseUnipile(0);
      console.log("Sends and syncs are running again.");
    }
  }
  console.log(
    `\n${go ? `${done.length} switched` : `${jobs.length - stopped} ready`}, ${stopped} stopped, ${skipped.length} skipped.`
  );
  if (!go) console.log("Nothing was changed. Add --go to do it.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
