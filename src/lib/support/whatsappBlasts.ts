/**
 * Blasts (7 Dec): Pam sends "today's call" to every coach one by one from her
 * phone. That's an announcement, not a conversation, so it must not move 60
 * chats to Needs coach or hide a coach's message BCA hasn't answered.
 *
 * A blast is the same words from one phone to BLAST_MIN_COACHES or more
 * coaches. It stays in each chat (so a reply makes sense), marked `broadcast`
 * so Support folds it to one line, but doesn't count: the chat keeps the status
 * it had, and a chat with nothing else in it is Done.
 */
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const BLAST_MIN_COACHES = 5;
/** Shorter than this ("Thanks!", "Sent a voice note") is never a blast. */
const BLAST_MIN_CHARS = 40;
const LOOK_BACK_MS = 14 * 24 * 60 * 60 * 1000;
/** BCA wrote last and it's been quiet this long: Done. */
const QUIET_MS = 3 * 24 * 60 * 60 * 1000;

const norm = (text: unknown) => String(text || "").replace(/\s+/g, " ").trim();

export function couldBeBlast(text: string): boolean {
  return norm(text).length >= BLAST_MIN_CHARS;
}

/** replyId is null when the message opened its chat. */
type SentText = { reportId: string; replyId: string | null; coachId: string; text: string };
type Blasts = Map<string, SentText[]>;

/** This phone's blasts in the last two weeks: words → every message with them. */
async function recentBlasts(adminId: string): Promise<Blasts> {
  const since = new Date(Date.now() - LOOK_BACK_MS).toISOString();
  const sent: SentText[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("community_feedback_replies")
      .select("id, report_id, body, report:community_feedback_reports!inner(created_by)")
      .eq("created_by", adminId)
      .eq("via_whatsapp", true)
      .gte("created_at", since)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const report = (Array.isArray(row.report) ? row.report[0] : row.report) as { created_by: string } | null;
      if (report) {
        sent.push({ reportId: row.report_id as string, replyId: row.id as string, coachId: report.created_by, text: norm(row.body) });
      }
    }
    if (!data || data.length < 1000) break;
  }
  const { data: openings, error } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id, created_by, details")
    .eq("source", "whatsapp")
    .eq("created_by_admin", adminId)
    .gte("created_at", since);
  if (error) throw new Error(error.message);
  for (const row of openings ?? []) {
    sent.push({ reportId: row.id as string, replyId: null, coachId: row.created_by as string, text: norm(row.details) });
  }

  const byText: Blasts = new Map();
  for (const s of sent) {
    if (s.text.length >= BLAST_MIN_CHARS) byText.set(s.text, [...(byText.get(s.text) ?? []), s]);
  }
  return new Map(
    [...byText].filter(([, all]) => new Set(all.map((s) => s.coachId)).size >= BLAST_MIN_COACHES)
  );
}

/** Put a chat a blast landed in back to the status its real messages give it. */
async function settleChat(reportId: string, blasts: Blasts): Promise<void> {
  const [{ data: report }, { data: replies }] = await Promise.all([
    supabaseAdmin
      .from("community_feedback_reports")
      .select("status, source, created_by, created_by_admin, details, created_at, opening_seen_at")
      .eq("id", reportId)
      .maybeSingle(),
    supabaseAdmin
      .from("community_feedback_replies")
      .select("body, created_by, created_at, seen_at")
      .eq("report_id", reportId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (!report || report.status !== "waiting_reply") return;
  const messages = [
    ...(replies ?? []).map((r) => ({
      text: norm(r.body),
      fromCoach: r.created_by === report.created_by,
      at: String(r.created_at),
      seen: Boolean(r.seen_at),
    })),
    {
      text: norm(report.details),
      fromCoach: report.source !== "admin_created" && !report.created_by_admin,
      at: String(report.created_at),
      seen: Boolean(report.opening_seen_at),
    },
  ];
  const isBlast = (m: (typeof messages)[number]) => !m.fromCoach && blasts.has(m.text);
  if (!isBlast(messages[0]!)) return; // the conversation has moved on since
  const last = messages.find((m) => !isBlast(m));
  let status = "resolved";
  if (last?.fromCoach && !last.seen) status = "in_progress";
  else if (last && Date.now() - Date.parse(last.at) < QUIET_MS) return; // BCA asked recently: still Needs coach
  await supabaseAdmin.from("community_feedback_reports").update({ status }).eq("id", reportId);
}

/**
 * After storing a message BCA sent from a phone: if it's a blast, undo what it
 * did to the chat. `statusBefore` is the chat's status before it landed, null
 * when the blast started the chat.
 */
export async function undoBlastStatus(input: {
  adminId: string;
  reportId: string;
  text: string;
  statusBefore: string | null;
}): Promise<void> {
  if (!couldBeBlast(input.text)) return;
  const blasts = await recentBlasts(input.adminId);
  const sent = blasts.get(norm(input.text));
  if (!sent) return;
  // The first few went in before anyone could tell it was a blast: put those right too.
  const early = sent.length <= BLAST_MIN_COACHES * 2;
  await markBroadcast(early ? sent : sent.filter((s) => s.reportId === input.reportId));

  if (input.statusBefore !== "waiting_reply") {
    // "open" with BCA's message last reads as Needs coach in the inbox, so a waiting coach is In progress.
    const status =
      input.statusBefore === null ? "resolved" : input.statusBefore === "open" ? "in_progress" : input.statusBefore;
    await supabaseAdmin.from("community_feedback_reports").update({ status }).eq("id", input.reportId);
  }
  if (early) {
    for (const id of new Set(sent.map((s) => s.reportId))) {
      if (id !== input.reportId) await settleChat(id, blasts);
    }
  }
}

async function markBroadcast(sent: SentText[]): Promise<void> {
  const replyIds = sent.flatMap((s) => (s.replyId ? [s.replyId] : []));
  const openingIds = sent.flatMap((s) => (s.replyId ? [] : [s.reportId]));
  for (let i = 0; i < replyIds.length; i += 100) {
    const { error } = await supabaseAdmin
      .from("community_feedback_replies")
      .update({ broadcast: true })
      .in("id", replyIds.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
  for (let i = 0; i < openingIds.length; i += 100) {
    const { error } = await supabaseAdmin
      .from("community_feedback_reports")
      .update({ opening_broadcast: true })
      .in("id", openingIds.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
}

/** One-off (scripts/split-whatsapp-chats.ts): mark the blasts already stored. Leaves statuses alone. */
export async function markStoredBroadcasts(adminId: string, dryRun: boolean): Promise<Array<{ text: string; count: number }>> {
  const blasts = await recentBlasts(adminId);
  if (!dryRun) for (const sent of blasts.values()) await markBroadcast(sent);
  return [...blasts].map(([text, sent]) => ({ text, count: sent.length }));
}
