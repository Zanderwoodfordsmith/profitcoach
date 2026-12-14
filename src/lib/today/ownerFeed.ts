import { normalizeProspectTags } from "@/lib/prospects/tags";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { listUnipileUserPosts, resolveUnipileUser } from "@/lib/unipile/client";
import { linkedInPublicIdentifier } from "@/lib/unipile/linkedinUrl";
import { getOkLinkedInAccount } from "@/lib/unipile/outreachAccounts";
import { MAX_POST_AGE_DAYS, postRows } from "@/lib/today/vipPosts";

/**
 * The posts feed on the Connected owners dashboard: recent posts by the people
 * asked about, a few at a time, saved beside the VIPs' posts so Today's Like,
 * Comment and Ava's suggestion all work on them. Reading only: nothing is sent.
 */

const DAY = 86_400_000;
/** People read from LinkedIn a day. Each is one call, and LinkedIn notices heavy reading. */
export const FEED_PEOPLE_PER_DAY = 60;
/** People in one go. */
export const FEED_BATCH = 8;

export type OwnerPost = {
  id: string;
  itemId: string;
  name: string;
  headline: string | null;
  personUrl: string | null;
  avatar: string | null;
  text: string;
  postUrl: string | null;
  postedAt: string | null;
  likedAt: string | null;
  /** Ava's comment, when she has already written one. */
  suggestion: string | null;
};

type Item = {
  id: string;
  identity_key: string | null;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  company: string | null;
  linkedin_url: string | null;
  tags: unknown;
  vip_posts_checked_at: string | null;
};

const isVip = (item: Item) => normalizeProspectTags(item.tags).some((tag) => tag.toLowerCase() === "vip");

/** People already read in the last day, each counted once however many lists they're on. */
async function peopleReadToday(coachId: string, since: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("identity_key")
    .eq("coach_id", coachId)
    .gte("vip_posts_checked_at", since)
    .limit(1000);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.identity_key)).size;
}

async function memberIds(coachId: string, slugs: string[]): Promise<Map<string, string>> {
  const { data } = await supabaseAdmin
    .from("coach_network_connections")
    .select("public_identifier, member_id")
    .eq("coach_id", coachId)
    .in("public_identifier", [...new Set(slugs.flatMap((s) => [s, s.toLowerCase(), encodeURIComponent(s), encodeURIComponent(s).toLowerCase()]))]);
  const out = new Map<string, string>();
  for (const row of data ?? []) {
    const slug = linkedInPublicIdentifier(`https://www.linkedin.com/in/${row.public_identifier as string}`)?.toLowerCase();
    if (slug && row.member_id) out.set(slug, row.member_id as string);
  }
  return out;
}

export async function loadOwnerFeed(coachId: string, itemIds: string[]): Promise<{ posts: OwnerPost[]; limited: boolean }> {
  const { data, error } = await supabaseAdmin
    .from("coach_lead_list_items")
    .select("id, identity_key, full_name, first_name, last_name, job_title, company, linkedin_url, tags, vip_posts_checked_at")
    .eq("coach_id", coachId)
    .in("id", itemIds.slice(0, FEED_BATCH))
    .not("linkedin_url", "is", null);
  if (error) throw new Error(error.message);
  const items = (data ?? []) as Item[];
  if (!items.length) return { posts: [], limited: false };

  const since = new Date(Date.now() - DAY).toISOString();
  const cutoff = Date.now() - MAX_POST_AGE_DAYS * DAY;
  const due = items.filter((i) => !i.vip_posts_checked_at || i.vip_posts_checked_at < since);
  const room = due.length ? Math.max(0, FEED_PEOPLE_PER_DAY - (await peopleReadToday(coachId, since))) : 0;
  const reading = due.slice(0, room);

  if (reading.length) {
    const account = await getOkLinkedInAccount(coachId).catch(() => null);
    const accountId = account?.unipile_account_id?.trim();
    if (!accountId) throw new Error("Connect LinkedIn first.");
    const slugOf = new Map(reading.map((i) => [i.id, linkedInPublicIdentifier(String(i.linkedin_url))]));
    const known = await memberIds(coachId, [...slugOf.values()].filter((s): s is string => Boolean(s)));
    let failed = 0;
    // One at a time, as a person would look.
    for (const item of reading) {
      const slug = slugOf.get(item.id);
      if (!slug) continue;
      let identifier = known.get(slug.toLowerCase()) ?? null;
      if (!identifier) {
        const profile = await resolveUnipileUser(slug, accountId).catch(() => null);
        const id = profile?.ok ? (profile.data as { provider_id?: unknown } | null)?.provider_id : null;
        identifier = typeof id === "string" && id ? id : null;
      }
      const res = identifier ? await listUnipileUserPosts({ identifier, account_id: accountId, limit: 5 }).catch(() => null) : null;
      if (!res?.ok) {
        failed += 1;
        continue;
      }
      const rows = postRows(coachId, item, res.data?.items ?? [], { cutoff, fromVip: isVip(item) });
      if (rows.length) {
        const { error: saveError } = await supabaseAdmin
          .from("coach_vip_posts")
          .upsert(rows, { onConflict: "coach_id,post_id", ignoreDuplicates: true });
        if (saveError) throw new Error(saveError.message);
      }
      const stamp = supabaseAdmin.from("coach_lead_list_items").update({ vip_posts_checked_at: new Date().toISOString() }).eq("coach_id", coachId);
      await (item.identity_key ? stamp.eq("identity_key", item.identity_key) : stamp.eq("id", item.id));
    }
    if (failed === reading.length) throw new Error("LinkedIn didn't answer. Try again in a few minutes.");
  }

  const itemByUrl = new Map(items.map((i) => [i.linkedin_url!, i.id]));
  const { data: saved, error: readError } = await supabaseAdmin
    .from("coach_vip_posts")
    .select("id, person_name, person_headline, person_url, avatar_url, post_text, post_url, posted_at, liked_at, suggested_comment")
    .eq("coach_id", coachId)
    .in("person_url", [...itemByUrl.keys()])
    .is("done_at", null)
    .is("commented_at", null)
    .gte("posted_at", new Date(cutoff).toISOString())
    .order("posted_at", { ascending: false });
  if (readError) throw new Error(readError.message);

  return {
    posts: (saved ?? []).map((r) => ({
      id: r.id as string,
      itemId: itemByUrl.get(r.person_url as string)!,
      name: (r.person_name as string | null) ?? "",
      headline: (r.person_headline as string | null) ?? null,
      personUrl: (r.person_url as string | null) ?? null,
      avatar: (r.avatar_url as string | null) ?? null,
      text: (r.post_text as string | null) ?? "",
      postUrl: (r.post_url as string | null) ?? null,
      postedAt: (r.posted_at as string | null) ?? null,
      likedAt: (r.liked_at as string | null) ?? null,
      suggestion: (r.suggested_comment as string | null) ?? null,
    })),
    limited: reading.length < due.length,
  };
}
