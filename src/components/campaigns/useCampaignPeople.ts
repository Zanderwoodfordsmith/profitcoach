"use client";

import { useCallback, useEffect, useState } from "react";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { normalizeProspectTags } from "@/lib/prospects/tagNormalize";
import type { FitPick } from "@/components/campaigns/PoolFitMenu";
import type { CampaignPerson } from "@/lib/unipile/campaignPeople";

/**
 * A campaign's prospects as Contacts people (job 444): fit, tags and lists.
 * Changes go through the Contacts endpoints, so both pages show the same.
 */
export function useCampaignPeople(
  campaignId: string | null,
  impersonatingCoachId: string | null,
  /** Reload when people are added or removed. */
  leadCount: number
) {
  const [people, setPeople] = useState<Record<string, CampaignPerson>>({});
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!campaignId) return;
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) return;
    const res = await fetch(
      `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}?part=people`,
      { headers }
    );
    if (!res.ok) return;
    const body = (await res.json().catch(() => ({}))) as { people?: Record<string, CampaignPerson> };
    setPeople(body.people ?? {});
  }, [campaignId, impersonatingCoachId]);

  useEffect(() => {
    void reload();
  }, [reload, leadCount]);

  async function postItems(listId: string, payload: Record<string, unknown>) {
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) throw new Error("Sign in required.");
    const res = await fetch(`/api/coach/lead-lists/${encodeURIComponent(listId)}/items`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(body.error || "Could not save that.");
    return body;
  }

  /** Good, OK, Bad, clear or ask Ava. Blacklist is handled by the campaign. */
  async function setFit(leadId: string, pick: Exclude<FitPick, "blacklist">) {
    const person = people[leadId];
    if (!person?.item_id || !person.list_id) return;
    setBusy(true);
    try {
      if (pick === "check") {
        await postItems(person.list_id, { action: "check_fit", item_ids: [person.item_id] });
        await reload();
        return;
      }
      const fit = pick === "clear" ? null : pick;
      await postItems(person.list_id, { action: "set_fit", item_ids: [person.item_id], fit });
      setPeople((prev) => ({
        ...prev,
        [leadId]: { ...person, fit, fit_by: fit ? "person" : null, fit_why: null },
      }));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not change their fit.");
    } finally {
      setBusy(false);
    }
  }

  async function setTags(leadId: string, nextTags: string[]) {
    const person = people[leadId];
    if (!person?.item_id || !person.list_id) return;
    const prev = normalizeProspectTags(person.tags);
    const next = normalizeProspectTags(nextTags);
    const prevKeys = new Set(prev.map((tag) => tag.toLowerCase()));
    const nextKeys = new Set(next.map((tag) => tag.toLowerCase()));
    const add = next.filter((tag) => !prevKeys.has(tag.toLowerCase()));
    const remove = prev.filter((tag) => !nextKeys.has(tag.toLowerCase()));
    if (!add.length && !remove.length) return;
    setBusy(true);
    try {
      await postItems(person.list_id, { action: "update_tags", item_ids: [person.item_id], add, remove });
      setPeople((all) => ({ ...all, [leadId]: { ...person, tags: next } }));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not update tags.");
    } finally {
      setBusy(false);
    }
  }

  return { people, busy, reload, setFit, setTags };
}
