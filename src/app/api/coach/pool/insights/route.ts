import { NextResponse } from "next/server";
import { fetchAllSupabasePagesParallel } from "@/lib/contactsSchemaSafeSelect";
import { locatePlace } from "@/lib/geo/locatePlace";
import { displayListPersonName } from "@/lib/leadLists/audienceLists";
import { linkedInSlugFromUrl } from "@/lib/pool/outreachStatus";
import { ownersInsights, type InsightRow } from "@/lib/pool/ownersInsights";
import { requireCoachRequest } from "@/lib/requireCoachRequest";
import { canonicalLinkedInProfileUrl } from "@/lib/salesNavigator/linkedinUrl";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * The Connected owners dashboard: counts for the people the list is showing.
 * Reads only what we already hold; nothing is looked up or sent.
 */

const MAX_PEOPLE = 15_000;
const ENGAGED_DAYS = 90;
/** What someone did, the most telling first. */
const ENGAGED: Record<string, string> = { post_comment: "Commented", post_reaction: "Liked", follow: "Followed you" };

type Position = { company?: string | null; role?: string | null; industry?: string[] | null };
type Lead = {
  linkedin_url: string | null;
  industry: string | null;
  team_size: string | null;
  location: string | null;
  company: string | null;
  positions: Position[] | null;
  posts: number | null;
  posts_at: string | null;
};
type Item = {
  id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  company: string | null;
  linkedin_url: string | null;
  team_size: string | null;
  industry: string | null;
  location: string | null;
};

/** Run one query per chunk, a few at a time. */
async function inChunks<T>(values: string[], size: number, read: (part: string[]) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const parts: string[][] = [];
  for (let i = 0; i < values.length; i += size) parts.push(values.slice(i, i + size));
  const out: T[] = [];
  for (let i = 0; i < parts.length; i += 10) {
    for (const { data, error } of await Promise.all(parts.slice(i, i + 10).map(read))) {
      if (error) throw new Error(error.message);
      out.push(...((data ?? []) as T[]));
    }
  }
  return out;
}

const OWNER_ROLE = /owner|founder|managing director|\bmd\b|\bceo\b|chief exec|managing partner|proprietor|director/i;

/** The industry of the business they run: the job at their listed company, else the one they own. */
function industryOf(item: Item, lead: Lead | undefined): string | null {
  const jobs = (lead?.positions ?? []).filter((p) => p.industry?.[0]);
  const company = (item.company ?? lead?.company ?? "").trim().toLowerCase();
  const job =
    (company ? jobs.find((p) => p.company?.trim().toLowerCase() === company) : undefined) ??
    jobs.find((p) => OWNER_ROLE.test(p.role ?? "")) ??
    jobs[0];
  return job?.industry?.[0] ?? item.industry ?? lead?.industry ?? null;
}

export async function POST(request: Request) {
  const auth = await requireCoachRequest(request, { allowAdminSelf: true });
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error ?? "Unauthorized" }, { status: 401 });
  }
  const coachId = auth.userId;

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))].slice(0, MAX_PEOPLE)
    : [];

  try {
    const items = await inChunks<Item>(ids, 150, (part) =>
      supabaseAdmin
        .from("coach_lead_list_items")
        .select("id, full_name, first_name, last_name, job_title, company, linkedin_url, team_size, industry, location")
        .eq("coach_id", coachId)
        .in("id", part)
    );
    const urls = [...new Set(items.map((i) => canonicalLinkedInProfileUrl(i.linkedin_url)).filter((u): u is string => Boolean(u)))];

    const [leads, network, chats, signals] = await Promise.all([
      inChunks<Lead>(urls, 80, (part) =>
        supabaseAdmin
          .from("leadrocks_leads")
          .select(
            "linkedin_url, industry, team_size, location, company, positions:raw->sales_nav->current_positions, posts:raw->sales_nav->recent_posts_count, posts_at:raw->>last_sales_nav_scrape_at"
          )
          .in("linkedin_url", part)
      ),
      fetchAllSupabasePagesParallel<{ public_identifier: string | null; member_id: string | null; connected_at: string | null }>(async (from, to) =>
        supabaseAdmin
          .from("coach_network_connections")
          .select("public_identifier, member_id, connected_at")
          .eq("coach_id", coachId)
          .order("public_identifier", { ascending: true })
          .range(from, to)
      ),
      fetchAllSupabasePagesParallel<{ id: string; prospect_linkedin_provider_id: string | null; last_message_at: string | null; today_done_at: string | null }>(
        async (from, to) =>
          supabaseAdmin
            .from("messaging_conversations")
            .select("id, prospect_linkedin_provider_id, last_message_at, today_done_at")
            .eq("coach_id", coachId)
            .eq("last_channel", "linkedin")
            .eq("last_direction", "inbound")
            .is("hidden_at", null)
            .not("prospect_linkedin_provider_id", "is", null)
            .order("id", { ascending: true })
            .range(from, to)
      ),
      supabaseAdmin
        .from("coach_intent_signals")
        .select("kind, provider_id, profile_url, signal_at")
        .eq("coach_id", coachId)
        .in("kind", Object.keys(ENGAGED))
        .gte("signal_at", new Date(Date.now() - ENGAGED_DAYS * 86_400_000).toISOString())
        .order("signal_at", { ascending: false })
        .limit(1000),
    ]);
    const failed = network.error ?? chats.error ?? signals.error;
    if (failed) throw new Error(failed.message ?? "Read failed.");

    const leadByUrl = new Map<string, Lead>();
    for (const lead of leads) {
      const key = canonicalLinkedInProfileUrl(lead.linkedin_url);
      if (key && !leadByUrl.has(key)) leadByUrl.set(key, lead);
    }
    const connection = new Map<string, { memberId: string | null; at: string | null }>();
    for (const row of network.data) {
      const slug = row.public_identifier?.trim().toLowerCase();
      if (slug) connection.set(slug, { memberId: row.member_id, at: row.connected_at });
    }
    // "Done" on Today, or Dismiss here, means no reply is needed, until they write again.
    const waiting = new Map<string, { at: string; chats: string[] }>();
    for (const chat of chats.data) {
      if (!chat.last_message_at || (chat.today_done_at && chat.today_done_at >= chat.last_message_at)) continue;
      const person = chat.prospect_linkedin_provider_id!;
      const before = waiting.get(person);
      waiting.set(person, {
        at: before && before.at > chat.last_message_at ? before.at : chat.last_message_at,
        chats: [...(before?.chats ?? []), chat.id],
      });
    }
    const engaged = new Map<string, { kind: string; at: string }>();
    for (const s of signals.data ?? []) {
      for (const key of [s.provider_id as string | null, linkedInSlugFromUrl(s.profile_url as string | null)]) {
        // A comment says more than a like, and a like more than a follow.
        const rank = (kind: string) => Object.keys(ENGAGED).indexOf(kind);
        if (key && (!engaged.has(key) || rank(s.kind as string) < rank(engaged.get(key)!.kind))) {
          engaged.set(key, { kind: s.kind as string, at: s.signal_at as string });
        }
      }
    }

    const indexOf = new Map(ids.map((id, i) => [id, i]));
    const rows: InsightRow[] = items.map((item) => {
      const lead = leadByUrl.get(canonicalLinkedInProfileUrl(item.linkedin_url) ?? "");
      const slug = linkedInSlugFromUrl(item.linkedin_url);
      const link = slug ? connection.get(slug) : undefined;
      const unanswered = link?.memberId ? waiting.get(link.memberId) : undefined;
      const signal = (link?.memberId && engaged.get(link.memberId)) || (slug ? engaged.get(slug) : undefined);
      return {
        index: indexOf.get(item.id)!,
        person: {
          id: item.id,
          name: displayListPersonName(item),
          detail: item.company || lead?.company || item.job_title,
          url: item.linkedin_url,
          note: null,
          chats: unanswered?.chats,
        },
        place: locatePlace(item.location ?? lead?.location),
        teamSize: item.team_size ?? lead?.team_size ?? null,
        industry: industryOf(item, lead),
        connectedAt: link?.at ?? null,
        posts: Number(lead?.posts) || 0,
        postsCheckedAt: lead?.posts_at ?? null,
        engaged: signal ? ENGAGED[signal.kind] : null,
        engagedAt: signal?.at ?? null,
        waitingSince: unanswered?.at ?? null,
      };
    });
    return NextResponse.json(ownersInsights(rows));
  } catch (err) {
    console.error("pool insights:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not load the dashboard." }, { status: 500 });
  }
}
