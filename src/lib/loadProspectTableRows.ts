import type { SupabaseClient } from "@supabase/supabase-js";
import { loadProspectNextActionsForContacts } from "./actionPlans/prospectFollowUp";
import {
  loadLatestPremiumDiagnosticByContactId,
  loadLatestScorecardByContactId,
  loadPremiumSessionScoresByContactId,
} from "./prospectAssessmentSummary";
import {
  loadFallbackPhonesByContactId,
  loadLatestPastCallsByContactId,
  loadNextCallsByContactId,
} from "./prospectNextCall";
import { latestProspectAssessmentAt, type ProspectRow } from "./prospectRow";
import { resolveProspectStatus } from "./prospectStatus";
import { OPEN_CAMPAIGN_LEAD_STATUSES } from "./unipile/campaignLeadActivity";
import { chunkArray, SUPABASE_IN_FILTER_CHUNK } from "./chunkArray";

type ContactRecord = {
  id: string;
  full_name: string;
  job_title?: string | null;
  prospect_status?: string | null;
  email: string | null;
  business_name: string | null;
  linkedin_url?: string | null;
  company_website?: string | null;
  phone?: string | null;
  type: string;
  coach_id?: string | null;
  coach_name?: string | null;
  coach_business_name?: string | null;
  crm_contact_id?: string | null;
  crm_location_id?: string | null;
  created_at?: string | null;
  prospect_funnel?: string | null;
  prospect_source?: string | null;
  /** The tag on the link they first came in on (Toolkit link maker). */
  traffic_source?: string | null;
  prospect_tags?: string[] | null;
  whatsapp_on?: boolean | null;
};

/** Unenriched prospect rows for fast list paint; enrich later by id. */
export function toLiteProspectRows(contacts: ContactRecord[]): ProspectRow[] {
  return contacts.map((contact) => {
    const prospect_status = contact.prospect_status ?? null;
    return {
      id: contact.id,
      full_name: contact.full_name,
      job_title: contact.job_title ?? null,
      email: contact.email ?? null,
      business_name: contact.business_name ?? null,
      linkedin_url: contact.linkedin_url ?? null,
      company_website: contact.company_website ?? null,
      phone: contact.phone ?? null,
      type: contact.type,
      prospect_status,
      status: resolveProspectStatus({
        prospect_status,
        last_completed_at: null,
        next_call: null,
        last_past_call_status: null,
        next_action: null,
        prospect_source: contact.prospect_source ?? null,
        prospect_funnel: contact.prospect_funnel ?? null,
      }),
      coach_id: contact.coach_id ?? undefined,
      coach_name: contact.coach_name ?? null,
      coach_business_name: contact.coach_business_name ?? null,
      boss_score: null,
      boss_score_at: null,
      boss_score_report_token: null,
      boss_score_premium: null,
      boss_score_premium_at: null,
      boss_score_premium_source: null,
      last_assessed_at: null,
      revenue: null,
      team_size: null,
      years_in_business: null,
      outcome: null,
      obstacles: null,
      preferred_support: null,
      boss_level: null,
      next_call: null,
      next_action: null,
      crm_contact_id: contact.crm_contact_id ?? null,
      crm_location_id: contact.crm_location_id ?? null,
      created_at: contact.created_at ?? null,
      prospect_funnel: contact.prospect_funnel ?? null,
      prospect_source: contact.prospect_source ?? null,
        traffic_source: contact.traffic_source ?? null,
      in_outreach: false,
      tags: Array.isArray(contact.prospect_tags) ? contact.prospect_tags : [],
      has_whatsapp: contact.whatsapp_on === true,
      whatsapp_on: contact.whatsapp_on ?? null,
    };
  });
}

export async function enrichProspectRows(
  supabase: SupabaseClient,
  contacts: ContactRecord[]
): Promise<ProspectRow[]> {
  const contactIds = contacts.map((contact) => contact.id);

  const [
    scorecardByContact,
    diagnosticByContact,
    sessionByContact,
    nextCallByContact,
    pastCallByContact,
    nextActionByContact,
    fallbackPhonesByContact,
    whatsappContactIds,
    outreachContactIds,
    lastReplyByContact,
  ] = await Promise.all([
    loadLatestScorecardByContactId(supabase, contactIds),
    loadLatestPremiumDiagnosticByContactId(supabase, contactIds),
    loadPremiumSessionScoresByContactId(supabase, contactIds),
    loadNextCallsByContactId(supabase, contactIds),
    loadLatestPastCallsByContactId(supabase, contactIds),
    loadProspectNextActionsForContacts(supabase, contacts),
    loadFallbackPhonesByContactId(supabase, contacts),
    loadWhatsAppContactIds(supabase, contactIds),
    loadOpenCampaignContactIds(supabase, contactIds),
    loadLastReplyByContactId(supabase, contactIds),
  ]);

  return contacts.map((contact) => {
    const scorecard = scorecardByContact[contact.id];
    const diagnostic = diagnosticByContact[contact.id];
    const session = sessionByContact[contact.id];
    const summary = scorecard?.summary ?? null;
    const next_call = nextCallByContact[contact.id] ?? null;
    const next_action = nextActionByContact[contact.id] ?? null;
    const prospect_status = contact.prospect_status ?? null;

    const boss_score = scorecard?.total_score ?? null;
    const boss_score_at = scorecard?.completed_at ?? null;
    const boss_score_report_token = scorecard?.report_token ?? null;

    let boss_score_premium: number | null = null;
    let boss_score_premium_at: string | null = null;
    let boss_score_premium_source: ProspectRow["boss_score_premium_source"] = null;

    if (session) {
      boss_score_premium = session.total_score;
      boss_score_premium_at = session.updated_at ?? diagnostic?.completed_at ?? null;
      boss_score_premium_source = "coach_review";
    } else if (diagnostic) {
      boss_score_premium = diagnostic.total_score;
      boss_score_premium_at = diagnostic.completed_at;
      boss_score_premium_source = "diagnostic";
    }

    const last_assessed_at = latestProspectAssessmentAt(
      boss_score_at,
      boss_score_premium_at
    );

    return {
      id: contact.id,
      full_name: contact.full_name,
      job_title: contact.job_title ?? null,
      email: contact.email ?? null,
      business_name: contact.business_name ?? null,
      linkedin_url: contact.linkedin_url ?? null,
      company_website: contact.company_website ?? null,
      phone: contact.phone ?? fallbackPhonesByContact[contact.id] ?? null,
      type: contact.type,
      prospect_status,
      status: resolveProspectStatus({
        prospect_status,
        last_completed_at: last_assessed_at,
        next_call,
        last_past_call_status: pastCallByContact[contact.id] ?? null,
        next_action,
        prospect_source: contact.prospect_source ?? null,
        prospect_funnel: contact.prospect_funnel ?? null,
      }),
      coach_id: contact.coach_id ?? undefined,
      coach_name: contact.coach_name ?? null,
      coach_business_name: contact.coach_business_name ?? null,
      boss_score,
      boss_score_at,
      boss_score_report_token,
      boss_score_premium,
      boss_score_premium_at,
      boss_score_premium_source,
      last_assessed_at,
      last_reply_at: lastReplyByContact.get(contact.id) ?? null,
      revenue: summary?.revenue ?? null,
      team_size: summary?.team_size ?? null,
      years_in_business: summary?.years_in_business ?? null,
      outcome: summary?.outcome ?? null,
      obstacles: summary?.obstacles ?? null,
      preferred_support: summary?.preferred_support ?? null,
      boss_level: summary?.boss_level ?? null,
      next_call: nextCallByContact[contact.id] ?? null,
      next_action: nextActionByContact[contact.id] ?? null,
      crm_contact_id: contact.crm_contact_id ?? null,
      crm_location_id: contact.crm_location_id ?? null,
      created_at: contact.created_at ?? null,
      prospect_funnel: contact.prospect_funnel ?? null,
      prospect_source: contact.prospect_source ?? null,
        traffic_source: contact.traffic_source ?? null,
      in_outreach: outreachContactIds.has(contact.id),
      tags: Array.isArray(contact.prospect_tags) ? contact.prospect_tags : [],
      has_whatsapp:
        contact.whatsapp_on === true || whatsappContactIds.has(contact.id),
      whatsapp_on:
        contact.whatsapp_on === true || whatsappContactIds.has(contact.id)
          ? true
          : (contact.whatsapp_on ?? null),
    };
  });
}

async function loadWhatsAppContactIds(
  supabase: SupabaseClient,
  contactIds: string[]
): Promise<Set<string>> {
  const ids = new Set<string>();
  if (!contactIds.length) return ids;
  const { data } = await supabase
    .from("messaging_conversations")
    .select("contact_id")
    .in("contact_id", contactIds)
    .eq("last_channel", "whatsapp");
  for (const row of data ?? []) {
    const id = row.contact_id as string | null;
    if (id) ids.add(id);
  }
  return ids;
}

async function loadOpenCampaignContactIds(
  supabase: SupabaseClient,
  contactIds: string[]
): Promise<Set<string>> {
  const ids = new Set<string>();
  if (!contactIds.length) return ids;
  const statuses = [...OPEN_CAMPAIGN_LEAD_STATUSES];
  for (const idChunk of chunkArray(contactIds, SUPABASE_IN_FILTER_CHUNK)) {
    const { data, error } = await supabase
      .from("linkedin_campaign_leads")
      .select("contact_id")
      .in("contact_id", idChunk)
      .in("status", statuses);
    if (error) {
      console.warn("loadOpenCampaignContactIds:", error.message);
      return ids;
    }
    for (const row of data ?? []) {
      const id = row.contact_id as string | null;
      if (id) ids.add(id);
    }
  }
  return ids;
}

/** Latest real message from each person (a 👍 reaction isn't a reply). */
async function loadLastReplyByContactId(
  supabase: SupabaseClient,
  contactIds: string[]
): Promise<Map<string, string>> {
  const latest = new Map<string, string>();
  for (const idChunk of chunkArray(contactIds, SUPABASE_IN_FILTER_CHUNK)) {
    const { data, error } = await supabase
      .from("messaging_conversations")
      .select("contact_id, messaging_messages(created_at)")
      .in("contact_id", idChunk)
      .eq("has_inbound", true)
      .eq("messaging_messages.direction", "inbound")
      .is("messaging_messages.metadata->>kind", null)
      .order("created_at", { referencedTable: "messaging_messages", ascending: false })
      .limit(1, { referencedTable: "messaging_messages" });
    if (error) {
      console.warn("loadLastReplyByContactId:", error.message);
      return latest;
    }
    for (const row of data ?? []) {
      const id = row.contact_id as string | null;
      const at = (row.messaging_messages as Array<{ created_at: string }>)[0]?.created_at;
      if (!id || !at) continue;
      const prev = latest.get(id);
      if (!prev || Date.parse(at) > Date.parse(prev)) latest.set(id, at);
    }
  }
  return latest;
}
