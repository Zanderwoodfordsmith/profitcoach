import { chunkArray, SUPABASE_IN_FILTER_CHUNK } from "@/lib/chunkArray";
import {
  fetchAllSupabasePages,
  selectContactsWithOptionalPhone,
} from "@/lib/contactsSchemaSafeSelect";
import { normalizeCoachingPlan } from "@/lib/clientCoaching/normalize";
import { enrichProspectRows } from "@/lib/loadProspectTableRows";
import type { ProspectRow } from "@/lib/prospectRow";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type RosterContact = {
  id: string;
  coach_id: string | null;
  full_name: string;
  email: string | null;
  business_name: string | null;
  phone: string | null;
  job_title: string | null;
  linkedin_url: string | null;
  photo_url: string | null;
  headline: string | null;
  location: string | null;
  type: string;
  created_at: string;
  client_joined_on: string | null;
  client_fee_amount: number | string | null;
  client_problem_notes: string | null;
  client_sector?: string | null;
  client_revenue_band?: string | null;
  client_team_size?: string | null;
  client_source?: string | null;
  client_result?: string | null;
  client_fit?: number | null;
  coaching_plan?: unknown;
};

export type RosterClientRow = ProspectRow & {
  photo_url: string | null;
  headline: string | null;
  location: string | null;
  client_joined_on: string | null;
  client_fee_amount: number | null;
  client_problem_notes: string | null;
  client_sector: string | null;
  client_revenue_band: string | null;
  client_team_size: string | null;
  client_source: string | null;
  client_result: string | null;
  client_fit: number | null;
  last_session_at: string | null;
  next_session_at: string | null;
  /** This quarter's 90-day actions; null until there's at least one. */
  plan: { done: number; total: number; focus: string | null } | null;
};

function readPlan(raw: unknown): RosterClientRow["plan"] {
  if (!raw) return null;
  const plan = normalizeCoachingPlan(raw);
  const actions = (plan.ninetyDayByQuarter[plan.currentQuarterKey] ?? []).filter((item) => item.title.trim());
  if (!actions.length) return null;
  return {
    done: actions.filter((item) => item.status === "done").length,
    total: actions.length,
    focus: plan.quarters.find((quarter) => quarter.key === plan.currentQuarterKey)?.focus.trim() || null,
  };
}

function readFee(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** When each client was last seen and is next booked, from logged sessions and both calendars. */
async function loadSessionTimes(contactIds: string[]) {
  const last = new Map<string, string>();
  const next = new Map<string, string>();
  const now = Date.now();

  const add = (contactId: string | null, at: string | null) => {
    if (!contactId || !at) return;
    const time = new Date(at).getTime();
    if (Number.isNaN(time)) return;
    if (time <= now) {
      const seen = last.get(contactId);
      if (!seen || time > new Date(seen).getTime()) last.set(contactId, at);
    } else {
      const booked = next.get(contactId);
      if (!booked || time < new Date(booked).getTime()) next.set(contactId, at);
    }
  };

  for (const ids of chunkArray(contactIds, SUPABASE_IN_FILTER_CHUNK)) {
    const [logged, bookings, ghl] = await Promise.all([
      supabaseAdmin
        .from("client_coaching_sessions")
        .select("contact_id, starts_at")
        .eq("source", "manual")
        .in("contact_id", ids),
      supabaseAdmin
        .from("bookings")
        .select("contact_id, starts_at")
        .neq("status", "cancelled")
        .in("contact_id", ids),
      supabaseAdmin
        .from("ghl_appointments")
        .select("contact_id, start_time, status_normalized")
        .in("contact_id", ids),
    ]);
    for (const row of logged.data ?? []) add(row.contact_id, row.starts_at);
    for (const row of bookings.data ?? []) add(row.contact_id, row.starts_at);
    for (const row of ghl.data ?? []) {
      if (row.status_normalized === "cancelled" || row.status_normalized === "noshow") continue;
      add(row.contact_id, row.start_time);
    }
  }
  return { last, next };
}

/**
 * Clients with their scores, details and session dates. `coachId` keeps it to
 * one coach's clients, `contactId` to one person.
 */
export async function loadRosterClients(
  scope: { coachId: string; contactId?: string } | { coachId?: string; contactId: string }
): Promise<{ clients: RosterClientRow[]; error: unknown }> {
  const { data: contacts, error } =
    await selectContactsWithOptionalPhone<RosterContact>(
      async (columns) =>
        fetchAllSupabasePages(async (from, to) => {
          let query = supabaseAdmin
            .from("contacts")
            .select(columns)
            .eq("type", "client")
            .order("created_at", { ascending: false })
            .range(from, to);
          if (scope.coachId) query = query.eq("coach_id", scope.coachId);
          if (scope.contactId) query = query.eq("id", scope.contactId);
          return query;
        }),
      "id, coach_id, full_name, email, business_name, job_title, linkedin_url, type, created_at",
      [
        "photo_url",
        "headline",
        "location",
        "client_joined_on",
        "client_fee_amount",
        "client_problem_notes",
        "client_sector",
        "client_revenue_band",
        "client_team_size",
        "client_source",
        "client_result",
        "client_fit",
        "coaching_plan",
      ]
    );
  if (error) return { clients: [], error };

  const [enriched, sessions] = await Promise.all([
    enrichProspectRows(
      supabaseAdmin,
      contacts.map((contact) => ({
        id: contact.id,
        coach_id: contact.coach_id,
        full_name: contact.full_name,
        email: contact.email ?? null,
        business_name: contact.business_name ?? null,
        phone: contact.phone ?? null,
        job_title: contact.job_title ?? null,
        linkedin_url: contact.linkedin_url ?? null,
        type: contact.type ?? "client",
      }))
    ),
    loadSessionTimes(contacts.map((contact) => contact.id)),
  ]);

  const byId = new Map(contacts.map((contact) => [contact.id, contact]));
  const clients = enriched.map((row) => {
    const extra = byId.get(row.id);
    return {
      ...row,
      photo_url: extra?.photo_url ?? null,
      headline: extra?.headline ?? null,
      location: extra?.location ?? null,
      client_joined_on: extra?.client_joined_on ?? null,
      client_fee_amount: readFee(extra?.client_fee_amount),
      client_problem_notes: extra?.client_problem_notes ?? null,
      client_sector: extra?.client_sector ?? null,
      client_revenue_band: extra?.client_revenue_band ?? null,
      client_team_size: extra?.client_team_size ?? null,
      client_source: extra?.client_source ?? null,
      client_result: extra?.client_result ?? null,
      client_fit: extra?.client_fit ?? null,
      last_session_at: sessions.last.get(row.id) ?? null,
      next_session_at: sessions.next.get(row.id) ?? null,
      plan: readPlan(extra?.coaching_plan),
    };
  });
  return { clients, error: null };
}

export type RosterCoach = {
  id: string;
  name: string;
  avatarUrl: string | null;
  slug: string | null;
};

/** The coaches these clients belong to, for the admin views. */
export async function loadRosterCoaches(coachIds: string[]): Promise<RosterCoach[]> {
  const ids = [...new Set(coachIds)];
  if (!ids.length) return [];
  const [{ data: profiles }, { data: coaches }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, coach_business_name, avatar_url")
      .in("id", ids),
    supabaseAdmin.from("coaches").select("id, slug").in("id", ids),
  ]);
  const slugById = new Map((coaches ?? []).map((row) => [row.id as string, row.slug as string | null]));
  return (profiles ?? []).map((row) => ({
    id: row.id as string,
    name:
      (row.full_name as string | null)?.trim() ||
      (row.coach_business_name as string | null)?.trim() ||
      "Coach",
    avatarUrl: (row.avatar_url as string | null) ?? null,
    slug: slugById.get(row.id as string) ?? null,
  }));
}
