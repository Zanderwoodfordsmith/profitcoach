/**
 * One Support chat per BCA phone and coach (7 Dec 2026). Marks whose phone each
 * WhatsApp chat is on and moves the other phone's messages into their own chat.
 * Safe to run again: run it once more after the code ships, for anything the
 * old live code put in the wrong chat.
 *
 * npx tsx scripts/split-whatsapp-chats.ts        (shows what it would do)
 * npx tsx scripts/split-whatsapp-chats.ts go
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const envFile = readFileSync(".env.local", "utf8");
const env = (k: string) => (envFile.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
const db = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const go = process.argv[2] === "go";
/* eslint-disable @typescript-eslint/no-explicit-any */
async function must(q: PromiseLike<{ data: any; error: any }>): Promise<any> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

async function main() {
  const lines = await must(db.from("support_whatsapp_lines").select("id, admin_id, unipile_account_id"));
  const admins = await must(db.from("profiles").select("id, full_name").in("id", lines.map((l: any) => l.admin_id)));
  const nameOf = (id: string) => String(admins.find((a: any) => a.id === id)?.full_name || "").split(/\s+/)[0];
  const dsn = env("UNIPILE_DSN").replace(/\/+$/, "");
  const base = dsn.startsWith("http") ? dsn : `https://${dsn}`;
  const chats = await must(db.from("support_whatsapp_chats").select("*"));
  const reports = await must(db.from("community_feedback_reports").select("*").eq("source", "whatsapp").order("created_at"));
  const coaches = await must(db.from("profiles").select("id, full_name").in("id", reports.map((r: any) => r.created_by)));
  const coachName = (id: string) => coaches.find((c: any) => c.id === id)?.full_name;
  const replies: any[] = [];
  for (const r of reports) {
    replies.push(...(await must(db.from("community_feedback_replies").select("*").eq("report_id", r.id).order("created_at"))));
  }
  if (go) {
    const file = `../profit-coach-archive/support-whatsapp-split-backup-${Date.now()}.json`;
    writeFileSync(file, JSON.stringify({ reports, replies, chats }, null, 1));
    console.log("backup:", file);
  }

  // Whose phone each chat is on: the phone its first message was on.
  for (const r of reports) {
    if (r.whatsapp_admin_id) continue;
    let owner: string | null = r.created_by_admin;
    if (!owner) {
      const res = await fetch(`${base}/api/v1/messages/${encodeURIComponent(r.whatsapp_message_id)}`, {
        headers: { "X-API-KEY": env("UNIPILE_API_KEY") },
      }).catch(() => null);
      const msg = res?.ok ? await res.json() : null;
      owner = lines.find((l: any) => l.unipile_account_id === msg?.account_id)?.admin_id ?? null;
    }
    if (!owner) {
      const on = lines.filter((l: any) => chats.some((c: any) => c.line_id === l.id && c.coach_id === r.created_by));
      if (on.length === 1) owner = on[0].admin_id;
    }
    if (!owner) {
      console.log("CAN'T TELL whose phone:", r.ticket_number, coachName(r.created_by));
      continue;
    }
    r.whatsapp_admin_id = owner;
    if (r.title === "WhatsApp") r.title = `WhatsApp with ${nameOf(owner)}`;
    if (go) {
      await must(db.from("community_feedback_reports").update({ whatsapp_admin_id: owner, title: r.title }).eq("id", r.id).select("id"));
    }
  }
  for (const l of lines) {
    console.log(nameOf(l.admin_id), "chats:", reports.filter((r: any) => r.whatsapp_admin_id === l.admin_id).length);
  }

  for (const r of [...reports]) {
    for (const l of lines) {
      if (!r.whatsapp_admin_id || l.admin_id === r.whatsapp_admin_id) continue;
      const who = nameOf(l.admin_id);
      const move = replies.filter((m) => m.report_id === r.id && m.whatsapp_with === who);
      if (!move.length) continue;
      let target = reports.find((t: any) => t.created_by === r.created_by && t.whatsapp_admin_id === l.admin_id);
      console.log(`#${r.ticket_number} ${coachName(r.created_by)} (${r.status}): ${move.length} of ${who}'s →`, target ? `#${target.ticket_number} (${target.status})` : "new chat");
      if (!go) continue;
      let rest = move;
      if (!target) {
        const first = move[0];
        const fromBca = first.created_by !== r.created_by;
        target = await must(
          db
            .from("community_feedback_reports")
            .insert({
              created_by: r.created_by,
              created_by_admin: fromBca ? l.admin_id : null,
              source: "whatsapp",
              whatsapp_admin_id: l.admin_id,
              assigned_to: r.assigned_to,
              type: "question",
              title: `WhatsApp with ${who}`,
              details: first.body,
              media: first.media,
              status: "resolved",
              whatsapp_message_id: first.whatsapp_message_id,
              opening_seen_at: first.seen_at,
              opening_seen_by: first.seen_by,
              opening_seen_reaction: first.seen_reaction,
              coach_last_read_at: r.coach_last_read_at,
              created_at: first.created_at,
            })
            .select("*")
            .single()
        );
        reports.push(target);
        await must(db.from("community_feedback_replies").delete().eq("id", first.id).select("id"));
        rest = move.slice(1);
        // Already read in the old chat: not unread again in this one.
        const reads = await must(db.from("support_admin_ticket_reads").select("admin_id, last_read_at").eq("report_id", r.id));
        if (reads.length) {
          await must(
            db.from("support_admin_ticket_reads").upsert(reads.map((x: any) => ({ ...x, report_id: target.id }))).select("report_id")
          );
        }
      }
      if (rest.length) {
        const moved = await must(
          db.from("community_feedback_replies").update({ report_id: target.id }).in("id", rest.map((m) => m.id)).select("id")
        );
        if (moved.length !== rest.length) throw new Error(`moved ${moved.length} of ${rest.length}`);
      }
      console.log(`   now in #${target.ticket_number}`);
    }
  }

  // "Where the next message goes" must not point at the other phone's chat.
  for (const c of chats) {
    const last = reports.find((r: any) => r.id === c.last_report_id);
    const admin = lines.find((l: any) => l.id === c.line_id)?.admin_id;
    if (!last?.whatsapp_admin_id || last.whatsapp_admin_id === admin) continue;
    console.log("pointer fixed:", coachName(c.coach_id), nameOf(admin));
    if (go) await must(db.from("support_whatsapp_chats").update({ last_report_id: null, last_sent_at: null }).eq("id", c.id).select("id"));
  }

  // Fold the broadcasts already stored.
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) process.env[k] = env(k);
  const { markStoredBroadcasts } = await import("../src/lib/support/whatsappBlasts");
  for (const l of lines) {
    for (const b of await markStoredBroadcasts(l.admin_id, !go)) {
      console.log(`broadcast from ${nameOf(l.admin_id)}, ${b.count} chats:`, b.text.slice(0, 70));
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
