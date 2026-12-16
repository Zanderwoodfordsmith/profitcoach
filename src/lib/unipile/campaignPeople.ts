/**
 * Campaign prospects as Contacts people (job 444): fit, tags and the lists
 * they're on, matched by LinkedIn address (or email). There is one record per
 * person, so a change here shows on Contacts too. Blacklist from a campaign.
 */

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { selectRowsWhereIn } from "@/lib/supabase/inFilterChunks";
import { normalizeLinkedInProfileUrl } from "@/lib/unipile/linkedinUrl";
import { normalizePoolEmail } from "@/lib/pool/identity";
import { asFitLabel, type FitLabel } from "@/lib/pool/fit";
import { normalizeProspectTags } from "@/lib/prospects/tagNormalize";
import {
  ensureCoachBlacklist,
  insertPeopleOnList,
  mapAudiencePeopleInput,
  recountLeadListItems,
} from "@/lib/leadLists/audienceLists";
import { OPEN_CAMPAIGN_LEAD_STATUSES } from "@/lib/unipile/campaignLeadActivity";

export type CampaignPerson = {
  /** One of their Contacts rows. Fit and tag changes go through it to every list they're on. */
  item_id: string | null;
  list_id: string | null;
  fit: FitLabel | null;
  fit_why: string | null;
  fit_by: "ava" | "person" | null;
  tags: string[];
  /** Named lists only: not Contacts itself, not the Blacklist. */
  lists: { id: string; name: string }[];
  blacklisted: boolean;
};

type LeadKeyRow = { id: string; linkedin_url: string | null; email: string | null };
type ItemRow = {
  id: string;
  list_id: string;
  identity_key: string | null;
  fit: string | null;
  fit_why: string | null;
  fit_by: string | null;
  tags: unknown;
};

function identityKeyFor(lead: LeadKeyRow): string | null {
  const url = normalizeLinkedInProfileUrl(lead.linkedin_url ?? "");
  if (url) return `li:${url}`;
  const email = normalizePoolEmail(lead.email);
  return email ? `em:${email}` : null;
}

/** Fit, tags and lists for every prospect in one campaign, by lead id. */
export async function loadCampaignPeople(
  coachId: string,
  campaignId: string
): Promise<Record<string, CampaignPerson>> {
  const { data: leads, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, linkedin_url, email:metadata->>email")
    .eq("coach_id", coachId)
    .eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);

  const keyByLead = new Map<string, string>();
  for (const lead of (leads ?? []) as LeadKeyRow[]) {
    const key = identityKeyFor(lead);
    if (key) keyByLead.set(lead.id, key);
  }
  if (!keyByLead.size) return {};

  const [items, listsRes] = await Promise.all([
    selectRowsWhereIn<ItemRow>([...keyByLead.values()], (chunk) =>
      supabaseAdmin
        .from("coach_lead_list_items")
        .select("id, list_id, identity_key, fit, fit_why, fit_by, tags")
        .eq("coach_id", coachId)
        .in("identity_key", chunk)
    ),
    supabaseAdmin.from("coach_lead_lists").select("id, name, kind").eq("coach_id", coachId),
  ]);
  if (listsRes.error) throw new Error(listsRes.error.message);
  const listById = new Map(
    (listsRes.data ?? []).map((list) => [
      list.id as string,
      { name: String(list.name ?? "List"), kind: String(list.kind ?? "") },
    ])
  );

  const itemsByKey = new Map<string, ItemRow[]>();
  for (const item of items) {
    if (!item.identity_key) continue;
    const rows = itemsByKey.get(item.identity_key) ?? [];
    rows.push(item);
    itemsByKey.set(item.identity_key, rows);
  }

  const out: Record<string, CampaignPerson> = {};
  for (const [leadId, key] of keyByLead) {
    const rows = itemsByKey.get(key) ?? [];
    const kindOf = (row: ItemRow) => listById.get(row.list_id)?.kind ?? "";
    const blacklisted = rows.some((row) => kindOf(row) === "blacklist");
    // Fit and tags are kept the same on every row of a person, so any non-Blacklist row will do.
    const main = rows.find((row) => kindOf(row) !== "blacklist") ?? null;
    const lists = rows
      .filter((row) => kindOf(row) === "audience")
      .map((row) => ({ id: row.list_id, name: listById.get(row.list_id)?.name ?? "List" }))
      .filter((list, i, all) => all.findIndex((other) => other.id === list.id) === i)
      .sort((a, b) => a.name.localeCompare(b.name));
    out[leadId] = {
      item_id: main?.id ?? null,
      list_id: main?.list_id ?? null,
      fit: asFitLabel(main?.fit),
      fit_why: main?.fit_why || null,
      fit_by: main?.fit_by === "person" ? "person" : main?.fit_by === "ava" ? "ava" : null,
      tags: normalizeProspectTags(main?.tags),
      lists,
      blacklisted,
    };
  }
  return out;
}

type BlacklistLeadRow = {
  id: string;
  linkedin_url: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  status: string;
  invited_at: string | null;
  replied_at: string | null;
  current_step_position: number | null;
  open_profile_sent: unknown;
};

const BLACKLIST_LEAD_SELECT =
  "id, linkedin_url, first_name, last_name, company, title, status, invited_at, replied_at, current_step_position, open_profile_sent:metadata->open_profile_sent";

/** Nothing has gone to them yet, so there's no history to keep. */
function nothingSent(lead: BlacklistLeadRow): boolean {
  return (
    lead.status === "queued" &&
    !lead.invited_at &&
    !lead.replied_at &&
    !(lead.current_step_position && lead.current_step_position > 0) &&
    lead.open_profile_sent !== true &&
    lead.open_profile_sent !== "true"
  );
}

/**
 * Put campaign prospects on the coach's Blacklist and stop them in every
 * campaign. Anyone with nothing sent yet comes out; anyone already contacted
 * stays as Skipped so their history and the campaign's numbers are kept.
 */
export async function blacklistCampaignLeads(
  coachId: string,
  campaignId: string,
  leadIds: string[]
): Promise<{ blacklisted: number; removed: number; stopped: number }> {
  if (!leadIds.length) return { blacklisted: 0, removed: 0, stopped: 0 };
  const { data: picked, error } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select(BLACKLIST_LEAD_SELECT)
    .eq("coach_id", coachId)
    .eq("campaign_id", campaignId)
    .in("id", leadIds);
  if (error) throw new Error(error.message);
  const chosen = (picked ?? []) as BlacklistLeadRow[];
  if (!chosen.length) return { blacklisted: 0, removed: 0, stopped: 0 };

  const people = mapAudiencePeopleInput(
    chosen.map((lead) => ({
      linkedin_url: lead.linkedin_url,
      first_name: lead.first_name,
      last_name: lead.last_name,
      company: lead.company,
      title: lead.title,
    })),
    "manual"
  );
  if (people.length) {
    const blacklist = await ensureCoachBlacklist(coachId);
    await insertPeopleOnList({ coachId, listId: blacklist.id, kind: "blacklist", people });
    await recountLeadListItems(blacklist.id);
  }

  // The same people in the coach's other campaigns, still waiting to be messaged.
  const urls = chosen.map((lead) => lead.linkedin_url).filter((url): url is string => Boolean(url));
  const elsewhere = await selectRowsWhereIn<BlacklistLeadRow>(urls, (chunk) =>
    supabaseAdmin
      .from("linkedin_campaign_leads")
      .select(BLACKLIST_LEAD_SELECT)
      .eq("coach_id", coachId)
      .neq("campaign_id", campaignId)
      .in("status", [...OPEN_CAMPAIGN_LEAD_STATUSES])
      .in("linkedin_url", chunk)
  );

  const all = [...chosen, ...elsewhere];
  const toDelete = all.filter(nothingSent).map((lead) => lead.id);
  const toStop = all.filter((lead) => !nothingSent(lead)).map((lead) => lead.id);

  for (let i = 0; i < toStop.length; i += 100) {
    const ids = toStop.slice(i, i + 100);
    const { error: jobError } = await supabaseAdmin
      .from("linkedin_send_jobs")
      .update({ status: "cancelled", last_error: "Blacklisted" })
      .eq("coach_id", coachId)
      .in("lead_id", ids)
      .in("status", ["pending", "awaiting_coach", "running"]);
    if (jobError) throw new Error(jobError.message);
    const { error: leadError } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({ status: "skipped", next_action_at: null })
      .eq("coach_id", coachId)
      .in("id", ids)
      .in("status", [...OPEN_CAMPAIGN_LEAD_STATUSES]);
    if (leadError) throw new Error(leadError.message);
  }
  for (let i = 0; i < toDelete.length; i += 100) {
    const { error: deleteError } = await supabaseAdmin
      .from("linkedin_campaign_leads")
      .delete()
      .eq("coach_id", coachId)
      .in("id", toDelete.slice(i, i + 100));
    if (deleteError) throw new Error(deleteError.message);
  }

  return { blacklisted: people.length, removed: toDelete.length, stopped: toStop.length };
}
