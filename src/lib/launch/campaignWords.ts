import { campaignPlan, handoffForSection } from "@/lib/practiceKnowledge/campaignHandoff";
import type { BlueprintBlock } from "@/lib/practiceKnowledge/types";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { CampaignStepInput } from "@/lib/unipile/campaigns";

import { unfilledGaps, wordsIntoSteps } from "./jobs";

/**
 * The Connect campaign has one copy of its words: the campaign in Get Calls
 * (job 342, 7 Dec). Ava's waiting draft only points at it (payload.campaign),
 * and whoever reads the draft is given the campaign's words. One Ava starts
 * from nothing is hidden from the coach until BCA presses Good.
 */

export const CONNECT_KEY = "campaigns:messaging";

type Words = { label: string; body: string; note?: string };
type Section = { key: string; title: string; blocks: BlueprintBlock[]; drafted_at: string };
type StepRow = { campaign_id: string; step_type: string; body: string | null; wait_hours: number | null; variants: { key: string; body: string }[] | null };
type Message = Extract<BlueprintBlock, { type: "message" }>;

export const isRequest = (label?: string) => /^connection request/i.test(label ?? "");

function waitText(hours: number): string {
  if (hours < 24) return hours <= 1 ? "Soon after the one before" : `${hours} hours after the one before`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} after the one before`;
}

/** A campaign's steps as the messages people get. {{first_name}} shows as {first_name}, like Ava's drafts. */
export function stepMessages(steps: StepRow[]): Words[] {
  const out: Words[] = [];
  const plain = (text: string) => text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, "{$1}");
  let wait = 0;
  let n = 0;
  for (const step of steps) {
    if (step.step_type === "wait") {
      wait += step.wait_hours ?? 0;
      continue;
    }
    if (step.step_type === "invite") {
      out.push({ label: "Connection request", body: plain(step.body ?? "") || "Sent without a note." });
      const b = (step.variants ?? []).find((v) => v.key?.toUpperCase() === "B");
      if (b?.body) out.push({ label: "Connection request B", body: plain(b.body) });
    } else if (step.body?.trim()) {
      n += 1;
      out.push({ label: `Message ${n}`, body: plain(step.body), note: wait ? `${waitText(wait)}.` : undefined });
    }
    wait = 0;
  }
  return out;
}

/** The written section with the campaign's own words in it. */
export function withCampaignWords(blocks: BlueprintBlock[], messages: { label: string; body: string }[]): BlueprintBlock[] {
  if (!messages.length) return blocks;
  const follow = messages.filter((m) => !isRequest(m.label));
  const written = blocks.filter((b): b is Message => b.type === "message" && !isRequest(b.label));
  const requests = blocks.filter((b) => b.type === "message" && isRequest(b.label)).length;
  if (written.length !== follow.length || requests !== messages.length - follow.length) {
    const b = messages.find((m) => /^connection request b$/i.test(m.label));
    const asBlock = (m: { label: string; body: string }): BlueprintBlock => ({ type: "message", label: m.label, body: m.body });
    return [{ type: "heading", text: "The sequence" }, ...messages.filter((m) => m !== b).map(asBlock), ...(b ? [{ type: "heading" as const, text: "Connection request B" }, asBlock(b)] : [])];
  }
  let n = 0;
  return blocks.map((block) => {
    if (block.type !== "message") return block;
    const now = isRequest(block.label) ? messages.find((m) => m.label.toLowerCase() === block.label?.toLowerCase()) : follow[n++];
    return now ? { ...block, body: now.body } : block;
  });
}

type Readable = { kind: string; status?: string | null; payload: { sections?: { key: string; blocks: unknown[] }[]; campaign?: string } };
const pointsAt = (i: Readable) => (i.kind === "draft" && (i.status ?? "open") === "open" && (i.payload?.sections ?? []).some((s) => s.key === CONNECT_KEY) ? i.payload.campaign : undefined);

/** Waiting drafts with the words that are in their campaign now, edited by hand or not. */
export async function withRealWords<T extends Readable>(items: T[]): Promise<T[]> {
  const ids = [...new Set(items.flatMap((i) => pointsAt(i) ?? []))];
  if (!ids.length) return items;
  const { data, error } = await supabaseAdmin.from("linkedin_campaign_steps").select("campaign_id, step_type, body, wait_hours, variants").in("campaign_id", ids).order("position");
  if (error) throw new Error(error.message);
  const steps = (data ?? []) as StepRow[];
  return items.map((item) => {
    const id = pointsAt(item);
    const messages = id ? stepMessages(steps.filter((s) => s.campaign_id === id)) : [];
    if (!messages.length) return item;
    return { ...item, payload: { ...item.payload, sections: item.payload.sections!.map((s) => (s.key === CONNECT_KEY ? { ...s, blocks: withCampaignWords(s.blocks as BlueprintBlock[], messages) } : s)) } };
  });
}

type CampaignRow = { id: string; name: string | null; status: string; hidden_from_coach: boolean };

async function campaignRow(coachId: string, id: string): Promise<CampaignRow | null> {
  const { data, error } = await supabaseAdmin.from("linkedin_campaigns").select("id, name, status, hidden_from_coach").eq("id", id).eq("coach_id", coachId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as CampaignRow | null;
}

/** Put a section's words into a campaign that's never been on, keeping its waits and settings. Returns the steps as they were. */
export async function writeInto(coachId: string, id: string, section: Pick<Section, "key" | "blocks">): Promise<{ name: string; before: unknown[] }> {
  const campaign = await campaignRow(coachId, id);
  if (!campaign) throw new Error("That campaign has gone. Pick another.");
  if (campaign.status !== "draft") throw new Error(`${campaign.name} has been switched on, so its words weren't changed. Pick another campaign.`);
  const plan = campaignPlan(handoffForSection(section.key)!, { blocks: section.blocks, generated_at: "", model: "", edited_at: null });
  if (!plan) throw new Error("There are no messages in this yet.");
  const { data: steps, error } = await supabaseAdmin
    .from("linkedin_campaign_steps")
    .select("id, position, step_type, body, wait_hours, variants, send_mode, fallback_hours, fallback_body, config")
    .eq("campaign_id", id)
    .order("position");
  if (error) throw new Error(error.message);
  const { replaceCampaignSteps } = await import("@/lib/unipile/campaigns");
  await replaceCampaignSteps(id, wordsIntoSteps((steps ?? []) as CampaignStepInput[], plan.steps) as CampaignStepInput[]);
  return { name: campaign.name ?? plan.name, before: steps ?? [] };
}

export async function newCampaign(coachId: string, section: Pick<Section, "key" | "blocks">, hidden: boolean): Promise<{ id: string; name: string }> {
  const plan = campaignPlan(handoffForSection(section.key)!, { blocks: section.blocks, generated_at: "", model: "", edited_at: null });
  if (!plan) throw new Error("There are no messages in this yet.");
  const { createCampaign, replaceCampaignSteps } = await import("@/lib/unipile/campaigns");
  const campaign = await createCampaign(coachId, { name: plan.name, channel: "linkedin", hidden });
  const id = campaign.id as string;
  await replaceCampaignSteps(id, plan.steps);
  return { id, name: plan.name };
}

/** The campaign BCA's agreed words last went into. */
export async function agreedCampaign(coachId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("launch_job_activity")
    .select("payload")
    .eq("coach_id", coachId)
    .eq("job_key", "page:campaigns")
    .eq("kind", "event")
    .not("payload->>campaign", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0]?.payload as { campaign?: string } | undefined)?.campaign ?? null;
}

/**
 * Local dev shares the live database. Until the live site knows about hidden
 * campaigns it would show them to the coach, so only Zander Demo gets one here.
 */
const DEMO_COACH = "5cb89c87-88a9-4cfc-9f95-9591f74f8529";
const mayHide = (coachId: string) => process.env.NODE_ENV === "production" || coachId === DEMO_COACH;

/**
 * Ava wrote or changed the Connect words: into the campaign they belong in.
 * That's the one this draft already points at, or the one BCA's agreed words
 * went into, or a new hidden one. Never one the coach wrote themselves, and
 * never one that's been switched on. Returns the campaign, or undefined when
 * the words have to wait in the draft.
 */
export async function placeConnect(coachId: string, sections: Section[], linked?: string): Promise<string | undefined> {
  const section = sections.find((s) => s.key === CONNECT_KEY);
  if (!section || !section.blocks.some((b) => b.type === "message")) return undefined;
  const gaps = section.blocks.some((b) => b.type === "message" && unfilledGaps(b.body).length);
  for (const id of [linked, await agreedCampaign(coachId)]) {
    const campaign = id ? await campaignRow(coachId, id) : null;
    if (campaign?.status !== "draft") continue;
    // The coach can see this one: a [blank] never goes in.
    if (gaps && !campaign.hidden_from_coach) return undefined;
    const { name, before } = await writeInto(coachId, campaign.id, section);
    if (!linked) {
      // The steps as they were, in case they're wanted back.
      const { error } = await supabaseAdmin.from("launch_job_activity").insert({
        coach_id: coachId,
        job_key: "page:campaigns",
        kind: "event",
        body: `Ava's words are in "${name}" in Get Calls. It's still switched off.`,
        payload: { campaign: campaign.id, previousSteps: before },
      });
      if (error) console.error("campaign steps before:", error.message);
    }
    return campaign.id;
  }
  return mayHide(coachId) ? (await newCampaign(coachId, section, true)).id : undefined;
}

/** Good: the coach can see it now. Still switched off. */
export async function showToCoach(coachId: string, id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("linkedin_campaigns").update({ hidden_from_coach: false }).eq("id", id).eq("coach_id", coachId);
  if (error) throw new Error(error.message);
}

/** A hidden campaign nobody will use: the words went elsewhere, or BCA dropped them. Never one with people in it. */
export async function dropHidden(coachId: string, id: string): Promise<void> {
  const campaign = await campaignRow(coachId, id);
  if (!campaign?.hidden_from_coach || campaign.status !== "draft") return;
  const { count, error } = await supabaseAdmin.from("linkedin_campaign_leads").select("id", { count: "exact", head: true }).eq("campaign_id", id);
  if (error || count) return;
  const { deleteCampaign } = await import("@/lib/unipile/campaigns");
  await deleteCampaign(coachId, id);
}
