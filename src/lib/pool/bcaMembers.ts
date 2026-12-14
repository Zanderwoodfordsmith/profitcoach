import { fetchAllSupabasePages } from "@/lib/contactsSchemaSafeSelect";
import { linkedInSlugFromUrl } from "@/lib/pool/outreachStatus";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * BCA members in a coach's contacts: the other coaches and BCA's own team.
 * Contacts shows a "BCA member" pill on them and campaigns leave them out.
 * Read from our own coach list, so a new coach counts without anyone touching
 * a blacklist.
 */

/** People who have left. They're treated like anyone else. */
const LEFT_TIERS = ["do_not_contact", "early_exit"];
/** The list barely changes, so one read serves every request for ten minutes. */
const KEEP_MS = 10 * 60 * 1000;
const SLUGS_AT_ONCE = 200;

/**
 * LinkedIn's own number for a person, from a coded id or link (ACoAA…, ACwAA…).
 * Sales Navigator links use a different code from a normal profile's for the
 * same person, but both carry this number.
 */
export function linkedInMemberNumber(idOrUrl: string | null | undefined): number | null {
  const code = idOrUrl?.match(/(?:^|[/:])(AC[a-z0-9]AA[\w-]{7})[\w-]{5,}/i)?.[1];
  if (!code) return null;
  const bytes = Buffer.from(code, "base64url");
  return bytes.length >= 8 ? bytes.readUInt32BE(4) || null : null;
}

type MemberIndex = {
  /** Profile name in the LinkedIn link → whose it is. */
  bySlug: Map<string, string>;
  byNumber: Map<number, string>;
  staffIds: Set<string>;
};

export function isBcaMember(
  index: Pick<MemberIndex, "bySlug" | "byNumber">,
  coachId: string,
  linkedinUrl: string | null | undefined,
  providerId?: string | null
): boolean {
  const slug = linkedInSlugFromUrl(linkedinUrl);
  const number = linkedInMemberNumber(linkedinUrl) ?? linkedInMemberNumber(providerId);
  const who =
    (slug ? index.bySlug.get(slug) : undefined) ??
    (number ? index.byNumber.get(number) : undefined);
  // Your own profile in your own contacts isn't another member.
  return Boolean(who && who !== coachId);
}

async function readMemberIndex(): Promise<MemberIndex> {
  const [coaches, profiles] = await Promise.all([
    fetchAllSupabasePages<{ id: string; access_tier: string | null; linked_in_url: string | null }>((from, to) =>
      supabaseAdmin.from("coaches").select("id, access_tier, linked_in_url").order("id").range(from, to)
    ),
    fetchAllSupabasePages<{ id: string; role: string | null; linkedin_url: string | null }>((from, to) =>
      supabaseAdmin
        .from("profiles")
        .select("id, role, linkedin_url")
        .in("role", ["coach", "admin"])
        .order("id")
        .range(from, to)
    ),
  ]);
  const failed = coaches.error ?? profiles.error;
  if (failed) throw new Error(failed.message || "Could not load BCA members.");

  const staffIds = new Set(profiles.data.filter((row) => row.role === "admin").map((row) => row.id));
  const left = new Set(
    coaches.data.filter((row) => LEFT_TIERS.includes(row.access_tier ?? "")).map((row) => row.id)
  );
  const bySlug = new Map<string, string>();
  const add = (id: string, url: string | null) => {
    const slug = linkedInSlugFromUrl(url);
    if (slug && !left.has(id)) bySlug.set(slug, id);
  };
  for (const row of coaches.data) add(row.id, row.linked_in_url);
  for (const row of profiles.data) add(row.id, row.linkedin_url);

  // Their LinkedIn numbers, from anyone at BCA who is connected to them.
  const byNumber = new Map<number, string>();
  const slugs = [...bySlug.keys()];
  for (let i = 0; i < slugs.length; i += SLUGS_AT_ONCE) {
    const chunk = slugs.slice(i, i + SLUGS_AT_ONCE);
    const connections = await fetchAllSupabasePages<{ public_identifier: string; member_id: string | null }>(
      (from, to) =>
        supabaseAdmin
          .from("coach_network_connections")
          .select("public_identifier, member_id")
          .in("public_identifier", chunk)
          .not("member_id", "is", null)
          .order("coach_id")
          .order("public_identifier")
          .range(from, to)
    );
    if (connections.error) throw new Error(connections.error.message || "Could not load BCA members.");
    for (const row of connections.data) {
      const id = bySlug.get(row.public_identifier.toLowerCase());
      const number = linkedInMemberNumber(row.member_id);
      if (id && number) byNumber.set(number, id);
    }
  }
  return { bySlug, byNumber, staffIds };
}

let kept: { at: number; index: Promise<MemberIndex> } | null = null;

export async function loadBcaMembers(coachId: string): Promise<{
  isMember: (linkedinUrl: string | null | undefined, providerId?: string | null) => boolean;
  /** Campaigns leave members out, except for BCA's own team, who do message coaches. */
  campaignsSkip: boolean;
}> {
  if (!kept || Date.now() - kept.at > KEEP_MS) {
    const index = readMemberIndex();
    const mine = { at: Date.now(), index };
    kept = mine;
    index.catch(() => {
      if (kept === mine) kept = null;
    });
  }
  const index = await kept.index;
  return {
    isMember: (linkedinUrl, providerId) => isBcaMember(index, coachId, linkedinUrl, providerId),
    campaignsSkip: !index.staffIds.has(coachId),
  };
}
