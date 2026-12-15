/**
 * Job 430: give every coach with Blueprint page messages their Blueprint chat
 * in Support, with those messages copied in (practice_section_comments is
 * kept). Run once, right after the job ships, so messages nobody answered
 * (Jack Gallon's Ideal Client one) show in the Support inbox. Safe to run
 * again: a coach who already has the chat is left as it is.
 *
 *   npx tsx scripts/blueprint-chats-to-support.ts          # list who would get one
 *   npx tsx scripts/blueprint-chats-to-support.ts --apply  # make them
 */
import { readFileSync } from "node:fs";

const env = readFileSync(".env.local", "utf8");
for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
  process.env[key] = (env.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
}

async function main() {
  const apply = process.argv.includes("--apply");
  const { supabaseAdmin } = await import("@/lib/supabaseAdmin");
  const { blueprintChatId, ensureBlueprintChat } = await import("@/lib/practiceKnowledge/sectionComments");

  const { data, error } = await supabaseAdmin.from("practice_section_comments").select("coach_id").limit(20000);
  if (error) throw new Error(error.message);
  const coachIds = [...new Set((data ?? []).map((r) => String(r.coach_id)))];
  const { data: people } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", coachIds);
  const name = new Map((people ?? []).map((p) => [String(p.id), String(p.full_name ?? p.id)]));

  for (const coachId of coachIds) {
    const had = await blueprintChatId(coachId);
    if (had) {
      console.log(`has one     ${name.get(coachId)}`);
      continue;
    }
    if (!apply) {
      console.log(`would make  ${name.get(coachId)}`);
      continue;
    }
    const chatId = await ensureBlueprintChat(coachId, { force: true });
    const { data: chat } = await supabaseAdmin
      .from("community_feedback_reports")
      .select("ticket_number, status")
      .eq("id", chatId!)
      .single();
    console.log(`made        ${name.get(coachId)}: SUP-${String(chat?.ticket_number).padStart(4, "0")} (${chat?.status})`);
  }
  if (!apply) console.log("\nNothing changed. Add --apply to make them.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
