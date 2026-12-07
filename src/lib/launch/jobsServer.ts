import "server-only";

import { loadLaunchList } from "@/lib/gettingLive";
import { BLUEPRINT_GROUPS, sectionByKey } from "@/lib/practiceKnowledge/blueprint";
import { loadBoardCoaches } from "@/lib/practiceKnowledge/boardData";
import { campaignPlan, handoffForSection } from "@/lib/practiceKnowledge/campaignHandoff";
import { sectionWorkflow } from "@/lib/practiceKnowledge/sectionWorkflow";
import { ensurePracticeKnowledge, mapKnowledgeRow, saveBuiltSection } from "@/lib/practiceKnowledge/store";
import type { PracticeKnowledgeRow } from "@/lib/practiceKnowledge/types";
import { WRITING_MODEL } from "@/lib/anthropicModel";
import type { LinkedInProfileSnapshot } from "@/lib/apify/linkedinProfileTypes";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { createCampaign, replaceCampaignSteps, type CampaignStepInput } from "@/lib/unipile/campaigns";
import { salesNavigatorFor } from "@/lib/unipile/linkedinSetupState";

import { chainState, draftLinkedInProfile, draftPageAnswers, draftProspectSearches, importSearches, releaseDraft } from "./avaAuto";
import { campaignProblem, changeWords } from "./changeWords";
import { inputPrint, withOpenDrafts } from "./drafts";
import { add, dismiss, listActivity, openOf, queueWhatNext, runAva, saveAnswers, talkToAva, type ActivityItem, type DraftSection } from "./jobActivity";
import { LAUNCH_JOBS, launchJobsFor, launchJobSpec, unfilledGaps, wordsIntoSteps, type LaunchJobCoach, type LaunchJobId, type LaunchJobSpec, type OpenWork } from "./jobs";
import { dayString } from "./launchGroup";
import { loadRuns } from "./runs";

/** The Launch Jobs board's server half (job 172): loading every coach's jobs, and doing what BCA asks on one. */

const ABOUT_PAGES = BLUEPRINT_GROUPS.filter((g) => g.yours).flatMap((g) => g.pages.map((p) => p.slug));

/** Blanks in what would be used: the messages of a campaign, the text of a LinkedIn profile. Elsewhere brackets are notes. */
function blanksIn(section: DraftSection): number {
  const texts = section.blocks.flatMap((b) =>
    b.type === "message" ? [b.body] : section.key === "linkedin:rewrite" && b.type === "paragraph" ? [b.text] : []
  );
  return new Set(texts.flatMap(unfilledGaps)).size;
}

function writtenState(key: string, row: PracticeKnowledgeRow): "todo" | "coach" | "done" {
  const ref = sectionByKey(key);
  if (!ref) return "todo";
  const work = sectionWorkflow(ref, row);
  // The coach signed it off and BCA has read it here already: agreed.
  if (work.status === "done" || (work.status === "review" && work.owner === "bca")) return "done";
  return work.status === "review" || work.askedCoach ? "coach" : "todo";
}

type TalkRow = Pick<ActivityItem, "coach_id" | "job_key" | "kind" | "payload" | "created_at">;

/** For each job BCA commented on: did the words change, or did Ava only answer? `talk` is newest first. */
function whatCameOf(talk: TalkRow[], open: TalkRow[]): Partial<Record<LaunchJobId, "changed" | "answered">> {
  const out: Partial<Record<LaunchJobId, "changed" | "answered">> = {};
  for (const spec of LAUNCH_JOBS) {
    // One said outside the board belongs to the first job on its page.
    const first = LAUNCH_JOBS.find((j) => j.scope === spec.scope)?.id;
    const mine = talk.filter((i) => i.job_key === spec.scope && (i.payload.job ?? first) === spec.id);
    const note = mine.find((i) => i.kind === "note");
    if (!note) continue;
    const answer = mine.find((i) => i.kind === "ava" && i.created_at > note.created_at);
    // Lists and LinkedIn are written again as a new draft, with no answer of Ava's.
    if (answer?.payload.changed || open.some((i) => i.job_key === spec.scope && i.created_at > note.created_at)) out[spec.id] = "changed";
    else if (answer) out[spec.id] = "answered";
  }
  return out;
}

export async function loadLaunchJobs(): Promise<LaunchJobCoach[]> {
  const launchList = loadLaunchList();
  const ids = [...(await launchList).keys()];
  if (!ids.length) return [];
  const [{ coaches }, salesNav, openRows, talkRows, releasedRows, knowledge, runs, chains] = await Promise.all([
    loadBoardCoaches({ launchList }),
    salesNavigatorFor(ids).catch(() => new Map<string, boolean | null>()),
    supabaseAdmin
      .from("launch_job_activity")
      .select("coach_id, job_key, kind, payload, created_at")
      .in("coach_id", ids)
      .eq("status", "open")
      .in("kind", ["draft", "answers", "searches", "message"]),
    // Comments and answers, newest first: what came of BCA's last one.
    supabaseAdmin
      .from("launch_job_activity")
      .select("coach_id, job_key, kind, payload, created_at")
      .in("coach_id", ids)
      .in("kind", ["note", "ava"])
      .gte("created_at", new Date(Date.now() - 14 * 86_400_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(1_000),
    supabaseAdmin
      .from("launch_job_activity")
      .select("coach_id, job_key")
      .in("coach_id", ids)
      .eq("status", "saved")
      .in("kind", ["draft", "answers"])
      .in("job_key", LAUNCH_JOBS.flatMap((j) => (j.extra && j.scope ? [j.scope] : []))),
    supabaseAdmin.from("coach_practice_knowledge").select("*").in("coach_id", ids),
    loadRuns(),
    Promise.all(ids.map(async (id) => [id, await chainState(id).catch(() => [])] as const)),
  ]);
  if (openRows.error) throw new Error(openRows.error.message);
  if (talkRows.error) throw new Error(talkRows.error.message);
  if (releasedRows.error) throw new Error(releasedRows.error.message);
  if (knowledge.error) throw new Error(knowledge.error.message);
  const rowOf = new Map(((knowledge.data ?? []) as Record<string, unknown>[]).map((r) => [String(r.coach_id), mapKnowledgeRow(r)]));
  const chainOf = new Map(chains);
  const today = dayString(new Date());

  return coaches
    .filter((c) => c.launching && c.launch_move !== "later")
    .sort((a, b) => Number(a.connect_live) - Number(b.connect_live) || (a.launch_order ?? 10_000) - (b.launch_order ?? 10_000) || a.name.localeCompare(b.name))
    .map((c) => {
      const row = rowOf.get(c.coach_id);
      const open: OpenWork[] = ((openRows.data ?? []) as Pick<ActivityItem, "coach_id" | "job_key" | "kind" | "payload">[])
        .filter((i) => i.coach_id === c.coach_id)
        .map((i) => ({
          job_key: i.job_key,
          kind: i.kind,
          sections: (i.payload?.sections ?? []).map((s) => s.key),
          blanks: Object.fromEntries((i.payload?.sections ?? []).map((s) => [s.key, blanksIn(s)])),
        }));
      const byScope = (list: typeof runs.working, pick: (r: (typeof runs.working)[number]) => string) =>
        Object.fromEntries(list.filter((r) => r.coach_id === c.coach_id).map((r) => [r.job_id ?? r.job_key, pick(r)]));
      const back = whatCameOf(
        ((talkRows.data ?? []) as TalkRow[]).filter((r) => r.coach_id === c.coach_id),
        ((openRows.data ?? []) as TalkRow[]).filter((r) => r.coach_id === c.coach_id && r.kind !== "message")
      );
      return {
        coach_id: c.coach_id,
        name: c.name,
        avatar_url: c.avatar_url,
        slug: c.slug,
        sending: c.connect_live,
        jobs: launchJobsFor(
          {
            connect_live: c.connect_live,
            launch_move: c.launch_move,
            launch_check_on: c.launch_check_on,
            linkedin_connected: c.linkedin_connected,
            sales_navigator: salesNav.get(c.coach_id) ?? null,
            good_people: c.outputs.lists.fit?.good ?? null,
            about_done: ABOUT_PAGES.every((slug) => c.cards[slug]?.column !== "needs_coach"),
            chain: Object.fromEntries((chainOf.get(c.coach_id) ?? []).map((s) => [s.id, { state: s.state, note: s.note }])),
            pages: Object.fromEntries(Object.entries(c.cards).map(([slug, card]) => [slug, card.column])),
            sections: row
              ? { "campaigns:messaging": writtenState("campaigns:messaging", row), "campaigns:conversation": writtenState("campaigns:conversation", row) }
              : {},
            released: (releasedRows.data ?? []).filter((r) => r.coach_id === c.coach_id).map((r) => String(r.job_key)),
            open,
            working: byScope(runs.working, (r) => r.label || "Ava is on it"),
            failed: byScope(runs.failed, (r) => r.error ?? ""),
            back,
          },
          today
        ),
      };
    });
}

export type JobCampaign = {
  id: string;
  name: string;
  /** draft = never switched on, so agreed words can go into it. */
  status: string;
  people: number;
  /** What it sends, in order. */
  messages: { label: string; body: string; note?: string }[];
};

type CampaignStepRow = { campaign_id: string; step_type: string; body: string | null; wait_hours: number | null; variants: { key: string; body: string }[] | null };

function waitText(hours: number): string {
  if (hours < 24) return hours <= 1 ? "Soon after the one before" : `${hours} hours after the one before`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} after the one before`;
}

/** A campaign's steps as the messages people get. {{first_name}} shows as {first_name}, like Ava's drafts. */
function campaignMessages(steps: CampaignStepRow[]): JobCampaign["messages"] {
  const out: JobCampaign["messages"] = [];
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

/** Their campaigns for this job: the one the agreed words went into, then any that's sending, then the newest. */
async function jobCampaigns(coachId: string, spec: LaunchJobSpec): Promise<JobCampaign[]> {
  if (spec.id !== "connect" && spec.id !== "existing" && spec.id !== "go-live") return [];
  const { campaignKind } = await import("@/lib/practiceKnowledge/boardData");
  const { data, error } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, name, status, source_playbook_id")
    .eq("coach_id", coachId)
    .eq("channel", "linkedin")
    .neq("status", "archived")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const kind = spec.id === "existing" ? "referral" : "connect";
  const mine = ((data ?? []) as { id: string; name: string | null; status: string; source_playbook_id: string | null }[]).filter((c) => campaignKind(c) === kind);
  if (!mine.length) return [];
  const [put, steps, ...counts] = await Promise.all([
    supabaseAdmin
      .from("launch_job_activity")
      .select("payload")
      .eq("coach_id", coachId)
      .eq("job_key", "page:campaigns")
      .eq("kind", "event")
      .not("payload->>campaign", "is", null)
      .order("created_at", { ascending: false })
      .limit(1),
    supabaseAdmin
      .from("linkedin_campaign_steps")
      .select("campaign_id, step_type, body, wait_hours, variants")
      .in("campaign_id", mine.map((c) => c.id))
      .order("position"),
    ...mine.map((c) => supabaseAdmin.from("linkedin_campaign_leads").select("id", { count: "exact", head: true }).eq("campaign_id", c.id)),
  ]);
  if (steps.error) throw new Error(steps.error.message);
  const wordsIn = (put.data?.[0]?.payload as { campaign?: string } | undefined)?.campaign;
  const rank = (c: { id: string; status: string }) => (c.id === wordsIn ? 0 : c.status === "running" ? 1 : 2);
  const found = mine.map((c, i) => ({
    id: c.id,
    name: c.name ?? "Campaign",
    status: c.status,
    people: counts[i].count ?? 0,
    messages: campaignMessages(((steps.data ?? []) as CampaignStepRow[]).filter((s) => s.campaign_id === c.id)),
  }));
  return found.sort((a, b) => rank(a) - rank(b));
}

export type JobDetail = { items: ActivityItem[]; campaigns: JobCampaign[] };

/** One job's history, oldest first, and its campaigns in Get Calls. */
export async function loadJob(coachId: string, spec: LaunchJobSpec): Promise<JobDetail> {
  const [items, campaigns] = await Promise.all([spec.scope ? listActivity(coachId, spec.scope) : Promise.resolve([]), jobCampaigns(coachId, spec)]);
  // What was said on the other card sharing this page stays there.
  return { items: items.filter((i) => !i.payload.job || i.payload.job === spec.id), campaigns };
}

export type LaunchFacts = {
  /** BCA's next-step note on them (the Launch table's). */
  note: string;
  /** Not public about coaching yet: LinkedIn and messages mustn't give them away. */
  discreet: boolean;
  /** Their results, in their own words. */
  results: { who: string; change: string; how: string }[];
  /** What they told us about themselves. */
  said: { label: string; text: string }[];
  headline: string;
  roles: { title: string; company: string; when: string; text: string }[];
  comments: { id: string; by: string | null; at: string; body: string }[];
};

/** What the coach told us and what's on their LinkedIn, beside the words Ava wrote from it. Nothing here is ours. */
export async function loadLaunchFacts(coachId: string): Promise<LaunchFacts> {
  const [coach, knowledge, linkedin, live] = await Promise.all([
    supabaseAdmin.from("coaches").select("launch_note").eq("id", coachId).maybeSingle(),
    supabaseAdmin.from("coach_practice_knowledge").select("*").eq("coach_id", coachId).maybeSingle(),
    supabaseAdmin.from("coach_linkedin_profiles").select("snapshot").eq("coach_id", coachId).maybeSingle(),
    supabaseAdmin.from("coach_getting_live").select("comments").eq("coach_id", coachId).maybeSingle(),
  ]);
  const failed = coach.error ?? knowledge.error ?? linkedin.error ?? live.error;
  if (failed) throw new Error(failed.message);
  const payload = knowledge.data ? mapKnowledgeRow(knowledge.data as Record<string, unknown>).payload : null;
  const snapshot = (linkedin.data?.snapshot as LinkedInProfileSnapshot | null) ?? null;
  const text = (v: unknown) => (Array.isArray(v) ? v.filter(Boolean).join("\n") : typeof v === "string" ? v : "").trim();
  const results = (payload?.proof.career_results?.value ?? [])
    .map((r) => ({
      who: [r.role, r.company].filter(Boolean).join(", "),
      change: [[r.metric_from, r.metric_to].filter(Boolean).join(" → "), r.timeframe].filter(Boolean).join(", ") || (r.summary ?? ""),
      how: r.mechanism ?? "",
    }))
    .filter((r) => r.change || r.how)
    .concat((payload?.proof.client_results?.value ?? []).map((r) => ({ who: r.title, change: r.story, how: "" })));
  return {
    note: (coach.data?.launch_note as string | null) ?? "",
    discreet: payload?.identity.linkedin_visibility?.value === "discreet",
    results,
    said: [
      { label: "What owners come to them for", text: text(payload?.proof.superpowers?.value) },
      { label: "Problems they solve", text: text(payload?.proof.problems_asked?.value) },
      { label: "What makes them different", text: text(payload?.proof.uniqueness?.value) },
      { label: "Proudest of", text: text(payload?.proof.proudest?.value) },
    ].filter((s) => s.text),
    headline: snapshot?.headline ?? "",
    roles: (snapshot?.experiences ?? []).slice(0, 8).map((e) => ({
      title: e.title ?? "",
      company: e.company ?? "",
      when: [e.start, e.end].filter(Boolean).join(" to "),
      text: e.description ?? "",
    })),
    comments: ((live.data?.comments as { id: string; by_name: string | null; at: string; body: string }[] | null) ?? []).map((c) => ({ id: c.id, by: c.by_name, at: c.at, body: c.body })),
  };
}

/** BCA's reply on a card: Ava changes what's there, or answers. Run in the background. */
export async function replyToJob(coachId: string, jobId: string, userId: string | null, text: string, campaignId: string | null = null): Promise<void> {
  const spec = launchJobSpec(jobId);
  const note = text.trim().slice(0, 4_000);
  if (!spec?.scope) throw new Error("Ava doesn't work on this one.");
  if (!note) throw new Error("Write something first.");
  if (spec.id === "lists" || spec.id === "linkedin") {
    // These have their own writers. The note is kept first, so the card shows what was asked even if Ava fails.
    await add({ coachId, jobKey: spec.scope, kind: "note", body: note, createdBy: userId });
    if (spec.id === "lists") await draftProspectSearches(coachId, userId, note);
    else await draftLinkedInProfile(coachId, userId, note);
    return;
  }
  if (spec.id === "connect" || spec.id === "existing") {
    // Agreed words for Connect go into Get Calls, so with no draft waiting that's what BCA is reading and changing.
    const campaigns = spec.id === "connect" ? await jobCampaigns(coachId, spec) : [];
    const onScreen = (campaigns.find((c) => c.id === campaignId) ?? campaigns[0])?.messages ?? [];
    await changeWords({ coachId, spec, userId, note, onScreen });
    return;
  }
  await talkToAva(coachId, spec.scope, userId, note, spec.sections, spec.id);
}

/** "Start Ava" on a card in To do. Run in the background. */
export async function startJob(coachId: string, jobId: string, userId: string | null): Promise<void> {
  const spec = launchJobSpec(jobId);
  if (!spec?.scope) throw new Error("Ava doesn't work on this one.");
  if (spec.id === "lists") return void (await draftProspectSearches(coachId, userId));
  if (spec.id === "linkedin") return void (await draftLinkedInProfile(coachId, userId));
  if (spec.id === "ideal-client") {
    const step = (await chainState(coachId)).find((s) => s.id === "ideal-client");
    if (step?.state === "next") return void (await draftPageAnswers(coachId, "market", userId));
  }
  const others = ((await openOf(coachId, spec.scope, "draft"))?.payload.sections ?? []).map((s) => s.key);
  // runAva replaces the page's open draft, so what another job has open there is written again with it.
  await runAva(coachId, spec.scope, userId, spec.sections ? [...spec.sections, ...others] : undefined);
}

/** Put the agreed Connect words into Get Calls, switched off. Never touches a campaign that's been on. */
async function intoGetCalls(coachId: string, section: DraftSection, campaignId: string | null, userId: string | null): Promise<void> {
  const handoff = handoffForSection(section.key)!;
  const plan = campaignPlan(handoff, { blocks: section.blocks, generated_at: "", model: "", edited_at: null })!;
  let id = campaignId;
  let name = plan.name;
  let before: unknown[] = [];
  if (id) {
    const { data: campaign } = await supabaseAdmin.from("linkedin_campaigns").select("id, name, status").eq("id", id).eq("coach_id", coachId).maybeSingle();
    if (!campaign) throw new Error("That campaign has gone. Pick another.");
    if (campaign.status !== "draft") throw new Error(`${campaign.name} has been switched on, so its words weren't changed. Pick another campaign.`);
    const { data: steps, error } = await supabaseAdmin
      .from("linkedin_campaign_steps")
      .select("id, position, step_type, body, wait_hours, variants, send_mode, fallback_hours, fallback_body, config")
      .eq("campaign_id", id)
      .order("position");
    if (error) throw new Error(error.message);
    name = campaign.name ?? name;
    before = steps ?? [];
    await replaceCampaignSteps(id, wordsIntoSteps((steps ?? []) as CampaignStepInput[], plan.steps) as CampaignStepInput[]);
  } else {
    const campaign = await createCampaign(coachId, { name: plan.name, channel: "linkedin" });
    id = campaign.id as string;
    await replaceCampaignSteps(id, plan.steps);
  }
  await add({
    coachId,
    jobKey: "page:campaigns",
    kind: "event",
    body: `Put the words into "${name}" in Get Calls. It's still switched off.`,
    // The steps as they were, in case they're wanted back.
    payload: { campaign: id, previousSteps: before } as ActivityItem["payload"],
    createdBy: userId,
  });
}

/** Release some of a draft's sections; the rest stay open for their own job. */
async function releaseSections(draft: ActivityItem, keys: string[], userId: string | null): Promise<void> {
  const all = draft.payload.sections ?? [];
  const mine = all.filter((s) => keys.includes(s.key));
  const rest = all.filter((s) => !keys.includes(s.key));
  if (!mine.length) throw new Error("This draft isn't waiting any more.");
  if (!rest.length) {
    await releaseDraft(draft.id, userId);
    return;
  }
  const now = new Date().toISOString();
  for (const s of mine) {
    await saveBuiltSection({ coachId: draft.coach_id, key: s.key, section: { blocks: s.blocks, generated_at: now, model: WRITING_MODEL, edited_at: null } });
  }
  const base = await withOpenDrafts(draft.coach_id, await ensurePracticeKnowledge(draft.coach_id), [draft.job_key]);
  const { error } = await supabaseAdmin
    .from("launch_job_activity")
    .update({ payload: { ...draft.payload, sections: rest, ...(draft.payload.inputs ? { inputs: inputPrint(base, { sections: rest.map((s) => s.key) }) } : {}) } })
    .eq("id", draft.id)
    .eq("status", "open");
  if (error) throw new Error(error.message);
  const saved = await add({
    coachId: draft.coach_id,
    jobKey: draft.job_key,
    kind: "draft",
    payload: { sections: mine, version: draft.payload.version },
    status: "saved",
    edited: draft.edited,
    createdBy: draft.created_by,
  });
  await supabaseAdmin.from("launch_job_activity").update({ resolved_at: now, resolved_by: userId }).eq("id", saved.id);
  await add({
    coachId: draft.coach_id,
    jobKey: draft.job_key,
    kind: "event",
    body: `Saved ${mine.map((s) => s.title).join(", ")} to the Blueprint${draft.edited ? ", after changes" : ", as Ava wrote it"}.`,
    createdBy: userId,
  });
}

/**
 * "Good" on a card. Boxes and written parts go into the coach's Blueprint, the
 * LinkedIn profile into their editor, lists start importing, and the Connect
 * words also go into Get Calls, switched off. The message telling the coach
 * waits on the same card; nothing is sent here.
 */
export async function approveJob(opts: {
  coachId: string;
  jobId: string;
  userId: string | null;
  campaignId?: string | null;
  picks?: { id: string; on: boolean }[];
  /** What BCA was looking at: if Ava has changed it since, they read it again first. */
  seen?: string[];
}): Promise<void> {
  const { coachId, userId } = opts;
  const spec = launchJobSpec(opts.jobId);
  if (!spec?.scope) throw new Error("There's nothing to release on this one.");
  const [draft, answers, searches] = await Promise.all([
    openOf(coachId, spec.scope, "draft"),
    openOf(coachId, spec.scope, "answers"),
    openOf(coachId, spec.scope, "searches"),
  ]);
  const found = [draft, answers, searches].filter((i): i is ActivityItem => Boolean(i));
  if (!found.length) throw new Error("There's nothing waiting on this one any more.");
  // This job's own part: Ava changing the other campaign on the page doesn't count.
  const marks = found.flatMap((i) => (i.kind === "draft" ? (i.payload.sections ?? []).filter((s) => !spec.sections || spec.sections.includes(s.key)).map((s) => `${s.key}@${s.drafted_at}`) : [i.id]));
  if (opts.seen && marks.some((m) => !opts.seen!.includes(m))) throw new Error("Ava changed this while you were reading. Have another look, then press Good.");

  if (searches) {
    await importSearches(searches.id, userId, opts.picks);
    return;
  }
  if (answers) await saveAnswers(answers.id, userId);
  if (!draft) return;
  const keys = (draft.payload.sections ?? []).map((s) => s.key);
  const mine = spec.sections ? keys.filter((k) => spec.sections!.includes(k)) : keys;
  if (spec.id === "connect") {
    const section = (draft.payload.sections ?? []).find((s) => s.key === "campaigns:messaging");
    if (!section) throw new Error("This draft isn't waiting any more.");
    const problem = campaignProblem(section);
    if (problem) throw new Error(problem);
    await intoGetCalls(coachId, section, opts.campaignId ?? null, userId);
  }
  const partial = mine.length > 0 && mine.length < keys.length;
  const messageBefore = await openOf(coachId, spec.scope, "message");
  await releaseSections(draft, mine.length ? mine : keys, userId);
  // A whole release queues the message to the coach itself; a part of one does it here.
  if (partial && spec.id !== "existing") await queueWhatNext(coachId, spec.scope);
  // Both campaigns share a page and one message, which goes with Connect: agreeing Existing connections adds no second one.
  if (spec.id === "existing" && !messageBefore) {
    const extra = await openOf(coachId, spec.scope, "message");
    if (extra) await dismiss(extra.id, userId);
  }
}
