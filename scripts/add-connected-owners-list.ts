/**
 * 14 Dec: every account that has Contacts gets the Connected owners list, and
 * it moves to the front of their tabs. Coaches with LinkedIn connected who have
 * never opened Contacts get it too. Dry run unless --apply.
 *   npx tsx scripts/add-connected-owners-list.ts [--apply]
 */
import { readFileSync, writeFileSync } from "node:fs";

const env = readFileSync(".env.local", "utf8");
for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
  process.env[key] = (env.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
}
const apply = process.argv.includes("--apply");

async function main() {
  const { supabaseAdmin } = await import("@/lib/supabaseAdmin");
  const server = await import("@/lib/pool/poolTableViewsServer");
  const { templateListSettings } = await import("@/lib/pool/templateListSettings");
  const { FIRST_POOL_LIST_TEMPLATE } = await import("@/lib/pool/poolTableViews");

  const rows = async <T,>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as T[];
  };
  const views = await rows<{ id: string; owner_id: string; name: string; settings: { smartTemplate?: string } | null }>(
    supabaseAdmin.from("prospect_table_views").select("id, owner_id, name, settings").eq("surface", "pool").order("created_at")
  );
  const prefs = await rows<{ user_id: string; view_order: string[] | null }>(
    supabaseAdmin.from("prospect_table_view_preferences").select("*").eq("surface", "pool")
  );
  const linkedIn = await rows<{ coach_id: string }>(
    supabaseAdmin.from("linkedin_outreach_accounts").select("coach_id").eq("provider", "LINKEDIN").not("unipile_account_id", "is", null)
  );
  if (views.length >= 1000) throw new Error("More than 1,000 tabs: page the read first.");
  const owners = [...new Set([...views.map((v) => v.owner_id), ...linkedIn.map((a) => a.coach_id)])];
  const people = await rows<{ id: string; full_name: string | null }>(supabaseAdmin.from("profiles").select("id, full_name").in("id", owners));
  const name = (id: string) => people.find((p) => p.id === id)?.full_name ?? id;
  if (apply) writeFileSync("scripts/backups/pool-tab-order-before-2026-12-14.json", JSON.stringify({ prefs, viewIds: views.map((v) => v.id) }, null, 1));

  for (const ownerId of owners) {
    const isList = (v: (typeof views)[number]) => v.owner_id === ownerId && v.settings?.smartTemplate === FIRST_POOL_LIST_TEMPLATE;
    const opened = views.some((v) => v.owner_id === ownerId);
    const existing = views.find(isList);
    const order = prefs.find((p) => p.user_id === ownerId)?.view_order ?? [];
    const steps = [existing ? "" : "add", !order.length || order[0] === existing?.id ? "" : "move to front"].filter(Boolean);
    if (!steps.length) continue;
    if (!apply) {
      console.log(name(ownerId), "|", steps.join(", "), opened ? "" : "(never opened Contacts)");
      continue;
    }
    if (!existing && opened) {
      const list = templateListSettings(FIRST_POOL_LIST_TEMPLATE);
      await server.createPoolTableViewForOwner({ ownerId, name: list.name, settings: list.settings });
    }
    let payload = await server.listPoolTableViewsForOwner({ ownerId });
    const listId = existing?.id ?? payload.views.find((v) => v.settings.smartTemplate === FIRST_POOL_LIST_TEMPLATE)?.id;
    if (listId && order.length) {
      payload = await server.updatePoolTableViewPreferencesForOwner({
        ownerId,
        viewOrder: [listId, ...payload.viewOrder.filter((id) => id !== listId)],
      });
    }
    console.log(name(ownerId), "|", steps.join(", "), "| now:", payload.views.map((v) => v.name).join(" > "));
  }
}
void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
