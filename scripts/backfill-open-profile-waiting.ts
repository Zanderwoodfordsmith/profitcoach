/**
 * Puts people who got an Open Profile message back to waiting (status
 * "invited" on the first step) instead of Finished or In sequence. Closes
 * follow-ups that were queued or refused. Sends nothing.
 *
 * Left alone: anyone who connected, pressed Accept or wrote back.
 * Run it again after a deploy to catch anyone the old code finished.
 *
 *   npx tsx scripts/backfill-open-profile-waiting.ts           (dry run)
 *   npx tsx scripts/backfill-open-profile-waiting.ts --apply --backup=<file>
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = fs.readFileSync(".env.local", "utf8");
const key = (name: string) =>
  (env.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1] ?? "").replace(/^"|"$/g, "");
const db = createClient(key("NEXT_PUBLIC_SUPABASE_URL"), key("SUPABASE_SERVICE_ROLE_KEY"));
const apply = process.argv.includes("--apply");
const backup = process.argv.find((a) => a.startsWith("--backup="))?.slice("--backup=".length);

type Lead = {
  id: string;
  coach_id: string;
  campaign_id: string;
  status: string;
  current_step_position: number | null;
  invited_at: string | null;
  created_at: string;
  unipile_chat_id: string | null;
  metadata: Record<string, unknown>;
};

async function main() {
  if (apply && !backup) throw new Error("Give --backup=<file> with --apply.");
  const { data, error } = await db
    .from("linkedin_campaign_leads")
    .select("*")
    .eq("metadata->>open_profile_sent", "true")
    .in("status", ["completed", "in_sequence"])
    .is("replied_at", null)
    .is("connected_at", null)
    .limit(1000);
  if (error) throw error;
  const leads = data as Lead[];
  const saved: unknown[] = [];
  const tally = { waiting: 0, connected: 0, answered: 0, noInviteStep: 0, changedMeanwhile: 0, followUpsClosed: 0 };

  for (const lead of leads) {
    const { data: steps, error: stepError } = await db
      .from("linkedin_campaign_steps")
      .select("id, position")
      .eq("campaign_id", lead.campaign_id)
      .eq("step_type", "invite")
      .order("position")
      .limit(1);
    if (stepError) throw stepError;
    const invite = steps[0];
    if (!invite) {
      tally.noInviteStep += 1;
      continue;
    }

    const { data: jobs, error: jobError } = await db
      .from("linkedin_send_jobs")
      .select("*")
      .eq("lead_id", lead.id);
    if (jobError) throw jobError;
    const first = jobs.find((j) => String(j.provider_ref ?? "").startsWith("open_profile:"));

    const slug = typeof lead.metadata.public_identifier === "string" ? lead.metadata.public_identifier : null;
    if (slug) {
      const { data: network, error: networkError } = await db
        .from("coach_network_connections")
        .select("connected_at")
        .eq("coach_id", lead.coach_id)
        .in("public_identifier", [...new Set([slug, slug.toLowerCase()])])
        .limit(1);
      if (networkError) throw networkError;
      if (network.length) {
        tally.connected += 1;
        if (apply && network[0].connected_at) {
          saved.push({ lead, jobs: [] });
          const { error: e } = await db
            .from("linkedin_campaign_leads")
            .update({ connected_at: network[0].connected_at })
            .eq("id", lead.id)
            .is("connected_at", null);
          if (e) throw e;
        }
        continue;
      }
    }

    let firstOut: string | null = null;
    if (lead.unipile_chat_id) {
      const { data: chats, error: chatError } = await db
        .from("messaging_conversations")
        .select("id")
        .eq("coach_id", lead.coach_id)
        .eq("unipile_chat_id", lead.unipile_chat_id)
        .limit(1);
      if (chatError) throw chatError;
      if (chats.length) {
        const { data: messages, error: messageError } = await db
          .from("messaging_messages")
          .select("direction, created_at")
          .eq("conversation_id", chats[0].id)
          .order("created_at");
        if (messageError) throw messageError;
        if (messages.some((m) => m.direction === "inbound")) {
          tally.answered += 1;
          continue;
        }
        firstOut = messages[0]?.created_at ?? null;
      }
    }

    const toClose = jobs.filter(
      (j) =>
        j.step_id !== invite.id &&
        (["pending", "awaiting_coach", "failed"].includes(j.status) ||
          (j.status === "cancelled" && j.last_error))
    );
    tally.waiting += 1;
    tally.followUpsClosed += toClose.length;
    if (!apply) continue;

    saved.push({ lead, jobs: toClose });
    if (toClose.length) {
      const { error: e } = await db
        .from("linkedin_send_jobs")
        .update({ status: "cancelled", last_error: null })
        .in("id", toClose.map((j) => j.id))
        .in("status", ["pending", "awaiting_coach", "failed", "cancelled"]);
      if (e) throw e;
    }
    const { data: moved, error: e } = await db
      .from("linkedin_campaign_leads")
      .update({
        status: "invited",
        current_step_position: invite.position,
        next_action_at: null,
        last_error: null,
        invited_at: lead.invited_at ?? first?.updated_at ?? firstOut ?? lead.created_at,
        metadata: {
          ...lead.metadata,
          ...(lead.unipile_chat_id ? { open_profile_chat_id: lead.unipile_chat_id } : {}),
        },
      })
      .eq("id", lead.id)
      .eq("status", lead.status)
      .select("id");
    if (e) throw e;
    if (!moved.length) tally.changedMeanwhile += 1;
    fs.writeFileSync(backup as string, JSON.stringify(saved));
  }
  console.log(apply ? "Applied" : "Dry run", { found: leads.length, ...tally });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
