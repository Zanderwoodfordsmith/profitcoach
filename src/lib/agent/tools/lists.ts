import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  createCoachAudienceList,
  insertPeopleOnList,
  isLeadListUuid,
  loadOwnedLeadList,
  mapAudiencePeopleInput,
  MAX_LIST_ITEMS_PER_REQUEST,
  recountLeadListItems,
} from "@/lib/leadLists/audienceLists";

import { ASKED_FIT_MAX, checkPeopleAsAsked, NO_FIT_BRIEF } from "@/lib/pool/fitCheck";
import { normalizeProspectTag } from "@/lib/prospects/tagNormalize";
import { fetchAllSupabasePages } from "@/lib/contactsSchemaSafeSelect";

import { searchPeople } from "../search/people";
import { AGENT_PEOPLE_MAX, type AgentToolContext, type AgentToolDef, type AgentToolInput } from "../types";
import { AgentToolError, bool, coachOf, num, personName, str } from "./util";

/** Who to check: the people picked on Contacts, or everyone on a named list. */
async function peopleToCheck(coachId: string, input: AgentToolInput, ctx: AgentToolContext): Promise<string[]> {
  const listId = str(input, "list_id");
  if (!listId) {
    if (ctx.people?.itemIds.length) return ctx.people.itemIds;
    throw new AgentToolError("Nobody is picked. Ask which list, and pass its list_id from list_lists. Or they can tick people on Contacts and press Check fit, Ask Ava.");
  }
  if (!isLeadListUuid(listId)) throw new AgentToolError("Use a list id from list_lists.");
  if (!(await loadOwnedLeadList(coachId, listId))) throw new AgentToolError("List not found for this coach.");
  const page = await fetchAllSupabasePages<{ id: string }>((from, to) =>
    supabaseAdmin
      .from("coach_lead_list_items")
      .select("id")
      .eq("coach_id", coachId)
      .eq("list_id", listId)
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (page.error) throw new Error(page.error.message || "Could not load the list.");
  return page.data.map((row) => row.id).slice(0, AGENT_PEOPLE_MAX);
}

/** The tags the coach asked for, each with who gets it. */
function tagRules(value: unknown): { tag: string; who: string }[] {
  if (!Array.isArray(value)) return [];
  const rules = value.flatMap((item) => {
    const v = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const tag = typeof v.tag === "string" ? normalizeProspectTag(v.tag) : null;
    const who = typeof v.who === "string" ? v.who.trim().slice(0, 400) : "";
    return tag && who ? [{ tag, who }] : [];
  });
  return rules.slice(0, 5);
}

/** The coach's lists: overview, people on a list, new lists, pasted people. */

export const listTools: AgentToolDef[] = [
  {
    name: "list_lists",
    label: "Looking at lists",
    needsCoach: true,
    description:
      "The active coach's lists, newest first: name, number of people, source (sales_nav, google_maps, manual…) and kind (audience, pool, blacklist).",
    input_schema: {
      type: "object",
      properties: {
        include_pool_and_blacklist: { type: "boolean", description: "Default false" },
      },
    },
    run: async (input, ctx) => {
      const coach = coachOf(ctx);
      let query = supabaseAdmin
        .from("coach_lead_lists")
        .select("id, name, kind, source, item_count, created_at")
        .eq("coach_id", coach.id)
        .order("created_at", { ascending: false })
        .limit(60);
      if (input.include_pool_and_blacklist !== true) query = query.eq("kind", "audience");
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return {
        lists: (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          kind: row.kind,
          source: row.source,
          people: row.item_count ?? 0,
          created: String(row.created_at).slice(0, 10),
        })),
      };
    },
  },
  {
    name: "get_list_people",
    label: "Looking inside the list",
    needsCoach: true,
    description:
      "People on one list, with item ids (for adding some of them to a campaign). Search by name, company or title. Also returns totals and how many have a LinkedIn profile.",
    input_schema: {
      type: "object",
      properties: {
        list_id: { type: "string" },
        search: { type: "string", description: "Name, company or job title. Each word counts on its own; short names and near spellings match." },
        limit: { type: "number", description: "Default 20, max 100" },
      },
      required: ["list_id"],
    },
    run: async (input, ctx) => {
      const coach = coachOf(ctx);
      const listId = str(input, "list_id");
      if (!isLeadListUuid(listId)) throw new AgentToolError("Use a list id from list_lists.");
      const list = await loadOwnedLeadList(coach.id, listId);
      if (!list) throw new AgentToolError("List not found for this coach.");
      const limit = Math.min(100, Math.max(1, num(input, "limit") ?? 20));
      const search = str(input, "search");
      // A search ranks matches in Postgres (each word, short names, near spellings); best first.
      const matchedIds = search
        ? (await searchPeople(coach.id, search, { listId, limit })).map((row) => row.id)
        : null;

      let query = supabaseAdmin
        .from("coach_lead_list_items")
        .select("id, full_name, first_name, last_name, job_title, company, linkedin_url, email, location")
        .eq("coach_id", coach.id)
        .eq("list_id", listId)
        .order("created_at", { ascending: true })
        .limit(limit);
      if (matchedIds) query = query.in("id", matchedIds);
      const noMatches = matchedIds !== null && !matchedIds.length;
      const [{ data: rows, error }, total, withLinkedIn] = await Promise.all([
        noMatches ? { data: [], error: null } : query,
        supabaseAdmin
          .from("coach_lead_list_items")
          .select("id", { count: "exact", head: true })
          .eq("list_id", listId)
          .eq("coach_id", coach.id),
        supabaseAdmin
          .from("coach_lead_list_items")
          .select("id", { count: "exact", head: true })
          .eq("list_id", listId)
          .eq("coach_id", coach.id)
          .not("linkedin_url", "is", null),
      ]);
      if (error) throw new Error(error.message);
      const order = new Map((matchedIds ?? []).map((id, i) => [id, i]));
      const data = matchedIds
        ? [...(rows ?? [])].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
        : rows;
      return {
        list: { id: list.id, name: list.name, kind: list.kind },
        total: total.count ?? 0,
        with_linkedin: withLinkedIn.count ?? 0,
        showing: (data ?? []).map((row) => ({
          item_id: row.id,
          name: personName(row),
          title: row.job_title,
          company: row.company,
          location: row.location,
          linkedin: Boolean(row.linkedin_url),
          email: Boolean(row.email),
        })),
      };
    },
  },
  {
    // Not "check_...": pages reload after a tool that isn't only a look (avaPageLink).
    name: "mark_people_fit",
    label: "Checking who fits",
    needsCoach: true,
    description:
      "Check the people picked on Contacts (or a whole list) against the coach's own rules, mark each Good, OK or Bad, and add tags. Leave good, bad and titles out to use their Ideal Client. What they say wins; the usual rules cover anyone they didn't mention. People the coach marked by hand keep their mark. Does up to 400 at a time: when next_from comes back, call again with start_from set to it and the same rules.",
    input_schema: {
      type: "object",
      properties: {
        list_id: { type: "string", description: "Only when nobody is picked on the page" },
        good: { type: "string", description: "Who is a good fit, in plain words, e.g. 'manufacturing and engineering firms'" },
        bad: { type: "string", description: "Who is not a fit, e.g. 'print, printing, signage, labels and packaging firms'" },
        titles: { type: "string", description: "Job titles to look for, only if they named some. Otherwise owners, founders, MDs and CEOs." },
        tags: {
          type: "array",
          description: "Tags they asked for or agreed to, max 5",
          items: {
            type: "object",
            properties: {
              tag: { type: "string", description: "The tag, up to 32 characters" },
              who: { type: "string", description: "Who gets it" },
            },
            required: ["tag", "who"],
          },
        },
        mark_fit: { type: "boolean", description: "Default true. False adds tags only and leaves Good, OK and Bad alone." },
        start_from: { type: "number", description: "next_from from the last call" },
      },
    },
    run: async (input, ctx) => {
      const coach = coachOf(ctx);
      const tags = tagRules(input.tags);
      const markFit = bool(input, "mark_fit") ?? true;
      if (!markFit && !tags.length) throw new AgentToolError("Nothing to do: pass tags, or leave mark_fit on.");
      const ids = await peopleToCheck(coach.id, input, ctx);
      const from = Math.max(0, Math.floor(num(input, "start_from") ?? 0));
      const part = ids.slice(from, from + ASKED_FIT_MAX);
      if (!part.length) throw new AgentToolError(from ? "Everyone has been checked." : "There is nobody on that list.");
      const result = await checkPeopleAsAsked(coach.id, part, {
        markFit,
        ask: {
          good: str(input, "good").slice(0, 600),
          bad: str(input, "bad").slice(0, 600),
          titles: str(input, "titles").slice(0, 300),
          tags,
        },
      }).catch((err) => {
        if (err instanceof Error && err.message === NO_FIT_BRIEF) {
          throw new AgentToolError("Their Ideal Client isn't filled in on the Blueprint, so there's nothing to check against. Ask who is a good fit and who isn't, then pass that.");
        }
        throw err;
      });
      const next = from + part.length;
      return {
        people: ids.length,
        checked: result.checked,
        ...(markFit
          ? {
              good: result.good,
              ok: result.ok,
              bad: result.bad,
              bad_examples: result.badExamples,
              kept_the_coachs_own_mark: result.kept,
              bad_in_campaigns: result.badInCampaigns,
            }
          : {}),
        tagged: result.tagged,
        ...(result.unanswered ? { not_checked: result.unanswered } : {}),
        ...(next < ids.length ? { next_from: next } : {}),
      };
    },
  },
  {
    name: "create_list",
    label: "Creating the list",
    needsCoach: true,
    description: "Create a new, empty named list for the active coach.",
    input_schema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
    },
    run: async (input, ctx) => {
      const coach = coachOf(ctx);
      const name = str(input, "name");
      if (!name) throw new AgentToolError("Give the list a name.");
      const list = await createCoachAudienceList({ coachId: coach.id, name, source: "manual" });
      return { list_id: list.id, name: list.name };
    },
  },
  {
    name: "rename_list",
    label: "Renaming the list",
    needsCoach: true,
    description: "Rename one of the active coach's named lists.",
    input_schema: {
      type: "object",
      properties: { list_id: { type: "string" }, name: { type: "string" } },
      required: ["list_id", "name"],
    },
    run: async (input, ctx) => {
      const coach = coachOf(ctx);
      const listId = str(input, "list_id");
      const name = str(input, "name").slice(0, 120);
      if (!isLeadListUuid(listId) || !name) throw new AgentToolError("Pass a list id and a new name.");
      const list = await loadOwnedLeadList(coach.id, listId);
      if (!list) throw new AgentToolError("List not found for this coach.");
      if (list.kind !== "audience") throw new AgentToolError("The Pool and Blacklist keep their names.");
      const { error } = await supabaseAdmin
        .from("coach_lead_lists")
        .update({ name, updated_at: new Date().toISOString() })
        .eq("id", listId)
        .eq("coach_id", coach.id);
      if (error) throw new Error(error.message);
      return { list_id: listId, old_name: list.name, name };
    },
  },
  {
    name: "add_people_to_list",
    label: "Adding people to the list",
    needsCoach: true,
    description:
      "Add people to a list by LinkedIn profile URL (max 250 at a time). Names, company and title are optional. People without a valid LinkedIn profile URL are skipped.",
    input_schema: {
      type: "object",
      properties: {
        list_id: { type: "string" },
        people: {
          type: "array",
          items: {
            type: "object",
            properties: {
              linkedin_url: { type: "string" },
              full_name: { type: "string" },
              company: { type: "string" },
              title: { type: "string" },
            },
            required: ["linkedin_url"],
          },
        },
      },
      required: ["list_id", "people"],
    },
    run: async (input, ctx) => {
      const coach = coachOf(ctx);
      const listId = str(input, "list_id");
      if (!isLeadListUuid(listId)) throw new AgentToolError("Use a list id from list_lists.");
      const list = await loadOwnedLeadList(coach.id, listId);
      if (!list) throw new AgentToolError("List not found for this coach.");
      if (list.kind !== "audience") {
        throw new AgentToolError("Add people to a named list, not the Pool or Blacklist.");
      }
      const people = mapAudiencePeopleInput(input.people, "manual", MAX_LIST_ITEMS_PER_REQUEST);
      if (!people.length) throw new AgentToolError("None of those had a valid LinkedIn profile URL.");
      const result = await insertPeopleOnList({ coachId: coach.id, listId, kind: list.kind, people });
      const itemCount = await recountLeadListItems(listId);
      return { ...result, list_size: itemCount };
    },
  },
];
