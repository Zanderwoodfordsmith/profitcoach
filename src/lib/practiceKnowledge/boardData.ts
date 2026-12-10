import "server-only";

import { getAlertsWhatsAppAccount } from "@/lib/ava/alertsWhatsApp";
import { launchViewStep, loadLaunchList, type GettingLiveStep, type LaunchListCoach } from "@/lib/gettingLive";
import { openForCoaches } from "@/lib/launch/jobActivity";
import type { LaunchCallMarks } from "@/lib/launch/launchCallMarks";
import type { LaunchMove } from "@/lib/launch/launchGroup";
import { LAUNCH_CONTENT_DAYS } from "@/lib/launch/launchProgress";
import { normalizeOptimizerDraft } from "@/lib/linkedinProfileOptimizer/draft";
import { linkedInProfileState, type LinkedInProfileState } from "@/lib/linkedinProfileOptimizer/profileState";
import { pageScope } from "@/lib/launch/avaWork";
import type { BlueprintLink } from "@/lib/practiceKnowledge/blueprint";
import { recentCoachEdits } from "@/lib/practiceKnowledge/coachEdits";
import { boardCard, boardPages, type BoardCard } from "@/lib/practiceKnowledge/blueprintBoard";
import { issueHeading, newsletterTitle } from "@/lib/practiceKnowledge/newsletters";
import { commentPage } from "@/lib/practiceKnowledge/pageChat";
import { summariseThreads } from "@/lib/practiceKnowledge/sectionCommentTypes";
import { commentHeadsForCoaches } from "@/lib/practiceKnowledge/sectionComments";
import { mapKnowledgeRow } from "@/lib/practiceKnowledge/store";
import type { PracticeKnowledgeRow } from "@/lib/practiceKnowledge/types";
import { resolveCoachJoinedAt } from "@/lib/primaryCoach";
import { OWNER_TITLES } from "@/lib/pool/smartListRules";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type BoardCoach = {
  coach_id: string;
  name: string;
  avatar_url: string | null;
  slug: string | null;
  /** When they joined, as on their admin page. */
  joined_at: string | null;
  /** Their LinkedIn is connected (an outreach account that's OK), as on Getting live. */
  linkedin_connected: boolean;
  /** Has Sales Navigator on their LinkedIn: asked live for launching, connected coaches; null when not asked (21 Nov). */
  sales_navigator?: boolean | null;
  /** Their LinkedIn SSI (0-100), as last loaded when they opened it in the app, and when that was; null if never loaded (23 Nov). */
  ssi: number | null;
  ssi_checked_at: string | null;
  /** On the Getting live list: launching now. */
  launching: boolean;
  /** The launch steps that aren't Blueprint pages, from Getting live; null when not launching. */
  launch: Record<LaunchStepKey, LaunchStep> | null;
  /** Each page's card, by page slug. */
  cards: Record<string, BoardCard & { unread: number; check_on?: string }>;
  /** BCA's next step for this coach, and where they come in Zander's working order (Launch view, 28 Nov). */
  launch_note: string | null;
  launch_order: number | null;
  /** Whose move BCA set, the day it comes back to us, and whether their Connect campaign is on with people in it (7 Dec). */
  launch_move: LaunchMove | null;
  launch_check_on: string | null;
  connect_live: boolean;
  /** When they first finished About You (7 Dec). */
  about_you_done_at: string | null;
  /** What's live of the agreed outputs (the Outputs columns on the Launch view, 28 Nov). */
  outputs: CoachOutputFacts;
  /** The Voice guide (BCA's, filed under About You): Ava's draft waiting, released, or not written (4 Dec). */
  voice: "check" | "released" | "none";
  /** The three launch calls, as BCA marked them: the Calls columns on the Launch view (9 Dec). */
  calls: LaunchCallMarks;
};

export type CampaignKind = "connect" | "vip" | "referral" | "interested" | "nurture";
export type CampaignFact = { id: string; name: string; status: string };
export type CoachOutputFacts = {
  /** Their LinkedIn campaigns by kind (running, paused or draft), matched by playbook and name. */
  campaigns: Record<CampaignKind, CampaignFact[]>;
  /** Newsletter issues published in the last 120 days. */
  newsletters_published: number;
  posts_30d: number;
  /** Written for the 12 weeks of content, out or waiting to go out; launching coaches only (7 Dec). */
  content: { newsletters: number; posts: number };
  /** Ava tells them about replies, by phone alert or WhatsApp; launching coaches only (7 Dec). */
  reply_alerts: boolean;
  /** They can't market themselves openly yet, so content isn't part of their launch. */
  discreet: boolean;
  booking_pages: number;
  /** A Google or Outlook calendar connected (Settings → Integrations), and WhatsApp connected (3 Dec). */
  calendar_connected: boolean;
  whatsapp_connected: boolean;
  /** People tagged VIP and Referral in Prospects, and whether referrals are off for now (28 Nov). */
  tagged: { vip: number; referral: number };
  referral_off: boolean;
  /** When their LinkedIn connections were brought into Prospects (once, at launch). */
  connections_imported_at: string | null;
  /** Prospects: everyone imported, their lists, and Ava's list plan (the Lists hover card). */
  lists: {
    pool: number;
    lists: { name: string; count: number; source: string }[];
    plan: { status: "open" | "saved"; planned: { label: string; size: number | null; imported: number | null }[] } | null;
    connections: number | null;
    /** People on their ideal client lists (imports, not brought-in connections) by fit, each person once; launching coaches only (3 Dec). */
    fit: { good: number; ok: number; bad: number; unchecked: number } | null;
    /** Their brought-in connections with an owner title (the Connected owners list), by fit; launching coaches only (3 Dec). */
    owners: { good: number; ok: number; bad: number; unchecked: number } | null;
  };
};

/**
 * Which of the four campaigns (or nurture) a LinkedIn campaign is. Campaigns
 * don't store their template, so this goes by playbook key and name: Connector
 * playbooks and anything unnamed count as Connect.
 */
export function campaignKind(c: { name: string | null; source_playbook_id: string | null }): CampaignKind {
  const name = (c.name ?? "").toLowerCase();
  const pb = c.source_playbook_id ?? "";
  if (pb === "reply-interested" || pb.startsWith("scorecard") || /reply interested|positive repl|interested|scorecard/.test(name)) return "interested";
  if (pb === "vip-nurture" || /nurture|reactivat/.test(name)) return "nurture";
  if (/referr|existing connection|warm network|introduc/.test(name)) return "referral";
  if (/\bvip\b/.test(name)) return "vip";
  return "connect";
}

/**
 * Every coach with a Blueprint, each page in the column for whose move it is,
 * with Ava's open work and unread chat messages for BCA. Admin → Coaches →
 * Launches draws it; the daily progress snapshot saves it.
 */
/** The launch steps Launches shows beside the pages: the Blueprint call, the prospect list and the campaign going on. */
export const LAUNCH_EXTRA_STEPS = ["blueprint_call", "leads_found", "campaign_live"] as const;
export type LaunchStepKey = (typeof LAUNCH_EXTRA_STEPS)[number];
export type LaunchStep = Pick<GettingLiveStep, "done" | "source" | "detail">;

/** Who's launching, already started by the caller (the Launch view asks about Sales Navigator from it), or started here. */
type LaunchListLoad = Promise<Map<string, LaunchListCoach> | null>;

export async function loadBoardCoaches(
  opts: { launchList?: LaunchListLoad } = {}
): Promise<{ coaches: BoardCoach[]; pages: BlueprintLink[] }> {
  // Who's launching doesn't need the Blueprint rows: start it first. Only the
  // three launch steps, not all of Getting live (23 Nov).
  const launchLoad = opts.launchList ?? loadLaunchList().catch(() => null);
  const { data: rows, error } = await supabaseAdmin
    .from("coach_practice_knowledge")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  const ids = (rows ?? []).map((r) => String((r as { coach_id: string }).coach_id));

  // These only need the coach ids too, so they run alongside the counts below (7 Dec).
  const peopleLoad = Promise.all([
    ids.length
      ? supabaseAdmin.from("profiles").select("id, full_name, first_name, last_name, avatar_url, access_removed_at, created_at, disco_community_joined_on").in("id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? supabaseAdmin.from("coaches").select("id, slug, launch_note, launch_order, launch_move, launch_check_on, referral_off, connections_imported_at").in("id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    commentHeadsForCoaches(ids),
    openForCoaches(ids),
    launchLoad,
    ids.length
      ? supabaseAdmin.from("linkedin_outreach_accounts").select("coach_id, provider, status, ssi_score, ssi_fetched_at").in("coach_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    // The LinkedIn profile lives in the LinkedIn editor, not in Blueprint sections: a release goes there (4 Dec).
    ids.length
      ? supabaseAdmin.from("coach_linkedin_profiles").select("coach_id, optimizer_draft").in("coach_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    // "I've done it" on the coach's checklist, or BCA's Getting live tick: the new profile is on LinkedIn (7 Dec).
    ids.length
      ? supabaseAdmin.from("coach_getting_live").select("coach_id, ticks, about_you_done_at").in("coach_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    recentCoachEdits(ids),
  ]);
  peopleLoad.catch(() => {}); // Awaited below; this only stops a stray warning if the counts fail first.

  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [campaignRows, issueRows, postRows, calendarRows, listRows, planRows, networkRows, callRows] = await Promise.all([
    ids.length
      ? supabaseAdmin.from("linkedin_campaigns").select("id, coach_id, name, status, source_playbook_id").in("coach_id", ids).in("status", ["running", "paused", "draft"])
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? supabaseAdmin
          .from("linkedin_newsletter_issues")
          .select("user_id")
          .in("user_id", ids)
          .gte("published_at", new Date(Date.now() - 120 * 86_400_000).toISOString())
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? supabaseAdmin.from("linkedin_post_history").select("user_id").in("user_id", ids).gte("posted_at", since30)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? supabaseAdmin.from("coach_calendars").select("coach_id").in("coach_id", ids).eq("is_enabled", true)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? supabaseAdmin.from("coach_lead_lists").select("id, coach_id, name, kind, source, item_count").in("coach_id", ids).in("kind", ["pool", "audience"])
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ids.length
      ? supabaseAdmin
          .from("launch_job_activity")
          .select("coach_id, status, payload, created_at")
          .in("coach_id", ids)
          .eq("job_key", "lead-list")
          .eq("kind", "searches")
          .in("status", ["open", "saved"])
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    // Synced connections, and people tagged VIP and Referral, counted in the database in one call (7 Dec).
    ids.length ? supabaseAdmin.rpc("launch_network_counts", { p_coach_ids: ids }) : Promise.resolve({ data: [], error: null }),
    // Kick-off, Launch and Check-in, as BCA marked them (9 Dec).
    ids.length
      ? supabaseAdmin.from("coach_launch_calls").select("coach_id, call, state, held_on, link, note").in("coach_id", ids)
      : Promise.resolve({ data: [] as Record<string, unknown>[], error: null }),
  ]);
  if (callRows.error) console.error("launch calls:", callRows.error.message);
  const callsOf = new Map<string, LaunchCallMarks>();
  for (const r of (callRows.data ?? []) as Record<string, unknown>[]) {
    const id = String(r.coach_id);
    const marks = callsOf.get(id) ?? {};
    marks[r.call as keyof LaunchCallMarks] = {
      state: r.state as "held" | "partly" | "booked",
      on: (r.held_on as string | null) ?? null,
      link: (r.link as string | null) ?? null,
      note: (r.note as string | null) ?? null,
    };
    callsOf.set(id, marks);
  }
  if (networkRows.error) console.error("launch network counts:", networkRows.error.message);
  const network = (networkRows.data ?? []) as { coach_id: string; connections: number; vip: number; referral: number }[];
  const taggedOf = new Map(network.map((r) => [r.coach_id, { vip: r.vip, referral: r.referral }]));
  const connectionsOf = new Map(network.map((r) => [r.coach_id, r.connections]));
  const listsOf = new Map<string, CoachOutputFacts["lists"]>();
  const countOfList = new Map<string, number>();
  for (const r of (listRows.data ?? []) as Record<string, unknown>[]) {
    const id = String(r.coach_id);
    const entry = listsOf.get(id) ?? { pool: 0, lists: [], plan: null, connections: null, fit: null, owners: null };
    const count = Number(r.item_count) || 0;
    countOfList.set(String(r.id), count);
    if (r.kind === "pool") entry.pool += count;
    else entry.lists.push({ name: String(r.name ?? "List"), count, source: String(r.source ?? "") });
    listsOf.set(id, entry);
  }
  // The newest open plan wins (it's what BCA checks next), else the newest released one.
  const planOf = new Map<string, Record<string, unknown>>();
  for (const r of (planRows.data ?? []) as Record<string, unknown>[]) {
    const id = String(r.coach_id);
    const cur = planOf.get(id);
    if (!cur || (cur.status !== "open" && r.status === "open")) planOf.set(id, r);
  }
  const listFacts = (coachId: string): CoachOutputFacts["lists"] => {
    const entry = listsOf.get(coachId) ?? { pool: 0, lists: [], plan: null, connections: null, fit: null, owners: null };
    const row = planOf.get(coachId);
    const payload = (row?.payload ?? {}) as {
      searches?: { label?: string; on?: boolean; size?: number | null; roughSize?: number | null }[];
      imported?: { label?: string; list?: string }[];
    };
    const importedBy = new Map((payload.imported ?? []).map((i) => [String(i.label ?? ""), i.list ? countOfList.get(String(i.list)) ?? 0 : null]));
    return {
      pool: entry.pool,
      fit: entry.fit,
      owners: entry.owners,
      lists: [...entry.lists].sort((a, b) => b.count - a.count),
      plan: row
        ? {
            status: row.status === "open" ? "open" : "saved",
            planned: (payload.searches ?? [])
              .filter((sr) => sr.on !== false)
              .map((sr) => ({
                label: String(sr.label ?? "List"),
                size: sr.size ?? sr.roughSize ?? null,
                imported: importedBy.has(String(sr.label ?? "")) ? (importedBy.get(String(sr.label ?? "")) ?? null) : null,
              })),
          }
        : null,
      // Their imported connections live as a list (source "connections", or named 1st-degree); the sync table is a fallback.
      connections: (() => {
        const fromLists = Math.max(
          0,
          ...entry.lists.filter((l) => l.source === "connections" || /1st.degree|all connections/i.test(l.name)).map((l) => l.count)
        );
        const synced = connectionsOf.get(coachId) ?? 0;
        const best = Math.max(fromLists, synced);
        return best > 0 ? best : null;
      })(),
    };
  };
  const countBy = (rows: Record<string, unknown>[] | null, key: string) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(String(r[key]), (m.get(String(r[key])) ?? 0) + 1);
    return m;
  };
  const issuesOf = countBy((issueRows.data ?? []) as Record<string, unknown>[], "user_id");
  const postsOf = countBy((postRows.data ?? []) as Record<string, unknown>[], "user_id");
  const calendarsOf = countBy((calendarRows.data ?? []) as Record<string, unknown>[], "coach_id");
  const campaignsOf = new Map<string, CoachOutputFacts["campaigns"]>();
  for (const r of (campaignRows.data ?? []) as Record<string, unknown>[]) {
    const id = String(r.coach_id);
    const entry = campaignsOf.get(id) ?? { connect: [], vip: [], referral: [], interested: [], nurture: [] };
    entry[campaignKind({ name: (r.name as string | null) ?? null, source_playbook_id: (r.source_playbook_id as string | null) ?? null })].push({
      id: String(r.id),
      name: String(r.name ?? "Campaign"),
      status: String(r.status),
    });
    campaignsOf.set(id, entry);
  }

  const [profiles, slugs, heads, open, launchList, accounts, liProfiles, liveTicks, coachEdits] = await peopleLoad;
  const aboutDoneOf = new Map(((liveTicks.data ?? []) as Record<string, unknown>[]).map((r) => [String(r.coach_id), (r.about_you_done_at as string | null) ?? null]));
  const profileUp = new Set(
    ((liveTicks.data ?? []) as { coach_id: string; ticks: Record<string, { at?: string } | undefined> | null }[])
      .filter((r) => r.ticks?.linkedin_updated?.at)
      .map((r) => r.coach_id)
  );
  const profileOf = new Map<string, LinkedInProfileState | null>();
  for (const r of (liProfiles.data ?? []) as { coach_id: string; optimizer_draft: unknown }[]) {
    profileOf.set(r.coach_id, linkedInProfileState(normalizeOptimizerDraft(r.optimizer_draft), profileUp.has(r.coach_id)));
  }
  const okAccounts = ((accounts.data ?? []) as Record<string, unknown>[]).filter((a) => a.provider === "LINKEDIN" && a.status === "OK");
  const connected = new Set(okAccounts.map((a) => String(a.coach_id)));
  const okOf = (providers: string[]) =>
    new Set(
      ((accounts.data ?? []) as Record<string, unknown>[])
        .filter((a) => providers.includes(String(a.provider)) && a.status === "OK")
        .map((a) => String(a.coach_id))
    );
  const calendarOk = okOf(["GOOGLE", "OUTLOOK"]);
  const whatsappOk = okOf(["WHATSAPP"]);
  const ssiOf = new Map<string, { score: number; at: string | null }>();
  for (const a of okAccounts) {
    const score = a.ssi_score == null ? NaN : Number(a.ssi_score);
    if (Number.isFinite(score)) ssiOf.set(String(a.coach_id), { score, at: (a.ssi_fetched_at as string | null) ?? null });
  }
  const people = new Map(((profiles.data ?? []) as Record<string, unknown>[]).map((p) => [String(p.id), p]));
  const slugOf = new Map(((slugs.data ?? []) as Record<string, unknown>[]).map((c) => [String(c.id), (c.slug as string | null) ?? null]));
  const noteOf = new Map(
    ((slugs.data ?? []) as Record<string, unknown>[]).map((c) => [
      String(c.id),
      {
        note: (c.launch_note as string | null) ?? null,
        order: c.launch_order == null ? null : Number(c.launch_order),
        move: (c.launch_move as LaunchMove | null) ?? null,
        checkOn: (c.launch_check_on as string | null) ?? null,
        referralOff: Boolean(c.referral_off),
        connectionsImportedAt: (c.connections_imported_at as string | null) ?? null,
      },
    ])
  );
  const pages = boardPages();
  const contentLoad = loadLaunchContent([...(launchList?.keys() ?? [])]);

  // Ideal client people by fit (3 Dec): counted on the Pool, which holds each person
  // once and keeps where they came from, leaving out brought-in connections. Connected
  // owners are brought-in connections whose title holds an owner word, as the smart list
  // matches them. One count in the database for every coach we're launching (7 Dec).
  const poolOf = new Map<string, string>();
  for (const r of (listRows.data ?? []) as Record<string, unknown>[]) {
    if (r.kind === "pool" && launchList?.has(String(r.coach_id))) poolOf.set(String(r.coach_id), String(r.id));
  }
  const poolCountsLoad = async () => {
    if (!poolOf.size) return;
    const { data, error: countError } = await supabaseAdmin.rpc("launch_pool_counts", {
      p_list_ids: [...poolOf.values()],
      p_owner_titles: OWNER_TITLES.map((t) => `%${t}%`),
    });
    if (countError) {
      console.error("launch pool counts:", countError.message);
      return;
    }
    const counts = (data ?? []) as { list_id: string; fit: string | null; people: number; owners: number }[];
    for (const [id, poolId] of poolOf) {
      const entry = listsOf.get(id);
      if (!entry) continue;
      const of = (key: "people" | "owners", fit: string | null) => counts.find((c) => c.list_id === poolId && c.fit === fit)?.[key] ?? 0;
      const byFit = (key: "people" | "owners") => ({ good: of(key, "good"), ok: of(key, "ok"), bad: of(key, "bad"), unchecked: of(key, null) });
      entry.fit = byFit("people");
      entry.owners = byFit("owners");
    }
  };

  // Sending means a running Connect campaign with people in it (7 Dec): one was on with nobody in it. Launching coaches only.
  const connectLive = new Set<string>();
  await Promise.all([
    poolCountsLoad(),
    ...[...campaignsOf].map(async ([id, kinds]) => {
      const running = kinds.connect.filter((c) => c.status === "running").map((c) => c.id);
      if (!running.length || !launchList?.has(id)) return;
      const { data } = await supabaseAdmin.from("linkedin_campaign_leads").select("id").in("campaign_id", running).limit(1);
      if (data?.length) connectLive.add(id);
    }),
  ]);

  const launchContent = await contentLoad;
  const coaches: BoardCoach[] = [];
  for (const raw of rows ?? []) {
    const mapped = mapKnowledgeRow(raw as Record<string, unknown>);
    const row = { ...mapped, linkedin_profile: profileOf.get(mapped.coach_id) ?? null };
    const person = people.get(row.coach_id) as
      | {
          full_name?: string | null;
          first_name?: string | null;
          last_name?: string | null;
          avatar_url?: string | null;
          access_removed_at?: string | null;
          created_at?: string | null;
          disco_community_joined_on?: string | null;
        }
      | undefined;
    // People who have left keep their profile, but are not worked on.
    if (!person || person.access_removed_at) continue;

    const reads = Object.fromEntries(heads.reads.filter((r) => r.coach_id === row.coach_id).map((r) => [r.section_key, r.read_at]));
    const threads = summariseThreads(
      heads.comments.filter((c) => c.coach_id === row.coach_id),
      "bca",
      reads
    );
    const unread: Record<string, number> = {};
    for (const [key, thread] of Object.entries(threads)) {
      const slug = commentPage(key);
      if (slug && thread.unread) unread[slug] = (unread[slug] ?? 0) + thread.unread;
    }

    // Ava's items on About You are the Voice guide: BCA's work, filed there but hidden. Since 4 Dec it has
    // its own Voice column, so About You shows only the coach's part and Ideal client only its own work.
    const opened = open[row.coach_id] ?? {};
    const aboutOpen = opened[pageScope("about")] ?? 0;
    const openOn = (slug: string) => (slug === "about" ? 0 : (opened[pageScope(slug)] ?? 0));
    const cards: BoardCoach["cards"] = {};
    for (const page of pages) {
      cards[page.slug] = { ...boardCard(page, row, openOn(page.slug)), unread: unread[page.slug] ?? 0 };
    }
    for (const page of pages) {
      const edit = coachEdits.get(`${row.coach_id}:${pageScope(page.slug)}`);
      if (!edit || cards[page.slug].column !== "done") continue;
      const day = new Date(edit.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      const changed = `Coach changed ${edit.what.join(", ")}, ${day}`;
      cards[page.slug] = { ...cards[page.slug], changed, note: changed };
    }
    coaches.push({
      coach_id: row.coach_id,
      name: person.full_name?.trim() || [person.first_name, person.last_name].filter(Boolean).join(" ").trim() || "Coach",
      avatar_url: person.avatar_url?.trim() || null,
      slug: slugOf.get(row.coach_id) ?? null,
      joined_at: resolveCoachJoinedAt(slugOf.get(row.coach_id) ?? null, {
        discoCommunityJoinedOn: person.disco_community_joined_on ?? null,
        profileCreatedAt: person.created_at ?? null,
      }),
      linkedin_connected: connected.has(row.coach_id),
      ssi: ssiOf.get(row.coach_id)?.score ?? null,
      ssi_checked_at: ssiOf.get(row.coach_id)?.at ?? null,
      launching: Boolean(launchList?.has(row.coach_id)),
      launch: launchSteps(launchList?.get(row.coach_id), row),
      cards,
      launch_note: noteOf.get(row.coach_id)?.note ?? null,
      launch_order: noteOf.get(row.coach_id)?.order ?? null,
      launch_move: noteOf.get(row.coach_id)?.move ?? null,
      launch_check_on: noteOf.get(row.coach_id)?.checkOn ?? null,
      connect_live: connectLive.has(row.coach_id),
      about_you_done_at: aboutDoneOf.get(row.coach_id) ?? null,
      calls: callsOf.get(row.coach_id) ?? {},
      outputs: {
        campaigns: campaignsOf.get(row.coach_id) ?? { connect: [], vip: [], referral: [], interested: [], nurture: [] },
        newsletters_published: issuesOf.get(row.coach_id) ?? 0,
        posts_30d: postsOf.get(row.coach_id) ?? 0,
        content: {
          newsletters: newslettersWritten(row, launchContent.issues.get(row.coach_id) ?? []),
          posts: launchContent.posts.get(row.coach_id) ?? 0,
        },
        reply_alerts: launchContent.alerts.has(row.coach_id),
        discreet: row.payload.identity.linkedin_visibility?.value === "discreet",
        booking_pages: calendarsOf.get(row.coach_id) ?? 0,
        calendar_connected: calendarOk.has(row.coach_id),
        whatsapp_connected: whatsappOk.has(row.coach_id),
        lists: listFacts(row.coach_id),
        tagged: taggedOf.get(row.coach_id) ?? { vip: 0, referral: 0 },
        referral_off: noteOf.get(row.coach_id)?.referralOff ?? false,
        connections_imported_at: noteOf.get(row.coach_id)?.connectionsImportedAt ?? null,
      },
      voice: aboutOpen ? "check" : row.built_sections["voice:sound"] ? "released" : "none",
    });
  }

  return { coaches, pages };
}

/** Posts, newsletters and reply alerts for the coaches we're launching (7 Dec). */
async function loadLaunchContent(ids: string[]): Promise<{ posts: Map<string, number>; issues: Map<string, string[]>; alerts: Set<string> }> {
  const posts = new Map<string, number>();
  const issues = new Map<string, string[]>();
  const alerts = new Set<string>();
  if (!ids.length) return { posts, issues, alerts };
  const since = new Date(Date.now() - LAUNCH_CONTENT_DAYS * 86_400_000).toISOString();
  // More than 1,000 rows come back in pages.
  const history = async () => {
    const all: { user_id: string }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabaseAdmin.from("linkedin_post_history").select("user_id").in("user_id", ids).gte("posted_at", since).order("id").range(from, from + 999);
      all.push(...((data ?? []) as { user_id: string }[]));
      if ((data?.length ?? 0) < 1000) return all;
    }
  };
  const [posted, waiting, published, subs, settings, phones, wa] = await Promise.all([
    history(),
    supabaseAdmin.from("linkedin_scheduled_posts").select("user_id").in("user_id", ids).in("status", ["draft", "scheduled"]),
    supabaseAdmin.from("linkedin_newsletter_issues").select("user_id, title").in("user_id", ids).gte("published_at", since),
    supabaseAdmin.from("web_push_subscriptions").select("user_id").in("user_id", ids),
    supabaseAdmin.from("coach_ava_settings").select("coach_id, reply_mode, notify_push, notify_whatsapp").in("coach_id", ids),
    supabaseAdmin.from("profiles").select("id, phone").in("id", ids),
    getAlertsWhatsAppAccount(),
  ]);
  for (const r of [...posted, ...((waiting.data ?? []) as { user_id: string }[])]) posts.set(r.user_id, (posts.get(r.user_id) ?? 0) + 1);
  for (const r of (published.data ?? []) as { user_id: string; title: string | null }[]) issues.set(r.user_id, [...(issues.get(r.user_id) ?? []), r.title ?? ""]);
  // The same test as "Turn on reply alerts" on the coach's checklist. No settings saved means the defaults: on.
  const pushed = new Set(((subs.data ?? []) as { user_id: string }[]).map((r) => r.user_id));
  const phoned = new Set(((phones.data ?? []) as { id: string; phone: string | null }[]).filter((r) => r.phone?.trim()).map((r) => r.id));
  const settingsOf = new Map(((settings.data ?? []) as { coach_id: string; reply_mode: string; notify_push: boolean; notify_whatsapp: boolean }[]).map((r) => [r.coach_id, r]));
  for (const id of ids) {
    const s = settingsOf.get(id);
    if (s?.reply_mode === "off") continue;
    if ((s?.notify_push !== false && pushed.has(id)) || (s?.notify_whatsapp !== false && phoned.has(id) && wa?.status === "OK")) alerts.add(id);
  }
  return { posts, issues, alerts };
}

const plainTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Issues out in the last 12 weeks, plus the ones written and still to go out (a draft already published counts once). */
function newslettersWritten(row: PracticeKnowledgeRow, published: string[]): number {
  const out = new Set(published.map(plainTitle));
  const drafts = Object.entries(row.built_sections).filter(
    ([key, s]) =>
      (key === "content:newsletter" || /^content:nl-[a-z0-9]{6,12}$/.test(key)) &&
      s.publish?.status !== "published" &&
      s.blocks.length > 1 && // "New issue" starts as one line
      !out.has(plainTitle(newsletterTitle(s.blocks, ""))) &&
      !out.has(plainTitle(issueHeading(s.blocks, "")))
  );
  return published.length + drafts.length;
}

function launchSteps(coach: LaunchListCoach | undefined, row: PracticeKnowledgeRow): BoardCoach["launch"] {
  if (!coach) return null;
  const out = {} as Record<LaunchStepKey, LaunchStep>;
  for (const key of LAUNCH_EXTRA_STEPS) out[key] = launchViewStep(key, coach, row);
  return out;
}
