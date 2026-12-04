import { normalizeLinkedInProfileUrl } from "@/lib/linkedin/normalizeProfileUrl";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getUnipileOwnProfile } from "@/lib/unipile/client";
import { hrefFromUnipileLinkedIn } from "@/lib/unipile/linkedinUrl";
import { resolveUnipileAccountIdForUser } from "@/lib/unipile/publishing";

/** The coach's own LinkedIn address, read from their connected LinkedIn. Null when not connected. */
export async function connectedLinkedInUrl(coachId: string): Promise<string | null> {
  const accountId = await resolveUnipileAccountIdForUser(coachId).catch(() => null);
  if (!accountId) return null;
  const me = await getUnipileOwnProfile(accountId).catch(() => null);
  const data = me?.ok ? me.data : null;
  if (!data) return null;
  const href = hrefFromUnipileLinkedIn(
    typeof data.profile_url === "string" ? data.profile_url : null,
    typeof data.public_identifier === "string" ? data.public_identifier : null
  );
  return href ? normalizeLinkedInProfileUrl(href) : null;
}

/**
 * Sets profiles.linkedin_url from the connected LinkedIn, so the community
 * hover cards, directory and coach site link to the right profile.
 * Returns the address saved, or null when there was nothing to save.
 */
export async function syncCoachLinkedInUrlFromConnection(coachId: string): Promise<string | null> {
  const url = await connectedLinkedInUrl(coachId);
  if (!url) return null;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("linkedin_url")
    .eq("id", coachId)
    .maybeSingle();
  if ((profile?.linkedin_url as string | null) === url) return url;
  const { error } = await supabaseAdmin.from("profiles").update({ linkedin_url: url }).eq("id", coachId);
  return error ? null : url;
}
