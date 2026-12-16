import { WRITING_MODEL } from "@/lib/anthropicModel";
import type { FitLabel } from "@/lib/pool/fit";
import { resolveReference } from "@/lib/agent/context";
import { generateCampaignJson } from "@/lib/firstCampaign/generateJson";
import { linesStillThere, withAvaLines } from "@/lib/practiceKnowledge/addedLines";
import { parkedJob, sectionByKey } from "@/lib/practiceKnowledge/blueprint";
import { noSignOff } from "@/lib/practiceKnowledge/sectionWorkflow";
import { blocksToMarkdown } from "@/lib/practiceKnowledge/blocks";
import { changesText, sectionPrompt, writeSectionBlocks } from "@/lib/practiceKnowledge/buildSection";
import { ensureCoachLinkedIn } from "@/lib/practiceKnowledge/coachLinkedIn";
import { commentPage, pageChatKey } from "@/lib/practiceKnowledge/pageChat";
import { emailCoachAboutComment } from "@/lib/practiceKnowledge/commentMessaging";
import {
  addSectionComment,
  avaPageMessagesSince,
  listSectionComments,
  markCommentSent,
} from "@/lib/practiceKnowledge/sectionComments";
import { SECTION_SKILLS, writerContract } from "@/lib/practiceKnowledge/skills";
import { ensurePracticeKnowledge, patchPracticeKnowledge, saveBuiltSection } from "@/lib/practiceKnowledge/store";
import type { BlueprintBlock, PracticeKnowledgePayload, PracticeKnowledgeRow } from "@/lib/practiceKnowledge/types";
import {
  processDueSupportReplyEmails,
  queueSupportReplyEmailNotify,
} from "@/lib/support/notifyCoachOfReply";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { tellCoachAbout } from "@/lib/support/tellCoachAbout";

import { dropHidden, placeConnect, showToCoach, withRealWords } from "./campaignWords";
import { draftedAnswer, inputPrint, withOpenDrafts } from "./drafts";
import { avaSectionsFor, avaWorkFor, fillableAnswer, missingLabel, scopeLabel, scopePage, type AvaMissing } from "./avaWork";
import { launchThread } from "./threads";
import { whatNextMessage } from "./whatNext";
import { connectHeld } from "./jobs";

/**
 * Ava's Activity (job 172): Ava working for BCA on one Blueprint page
 * ("page:market") or launch job. Everything here is BCA-only until someone
 * presses Save or Send. Ava's drafts go into the coach's Blueprint on Save;
 * her messages go into the page's chat (or the job's) on Send, signed as Ava.
 * The job_key column holds the scope.
 */

export type ActivityKind = "note" | "ava" | "draft" | "message" | "answers" | "event" | "searches";
export type ActivityStatus = "open" | "saved" | "sent" | "dismissed" | "replaced";

export type DraftSection = { key: string; title: string; blocks: BlueprintBlock[]; drafted_at: string };
export type AnswerFill = {
  path: string;
  label: string;
  value: string;
  /** Where Ava got it, for her own drafts: "Pam's avatar doc", "Their LinkedIn". */
  from?: string;
  /** The coach's own lines, when Ava added to a short list of theirs. */
  own?: string[];
};

/** One prospect list Ava would build: her reason, and the Sales Navigator search. */
export type ProspectSearchDraft = {
  id: string;
  label: string;
  why: string;
  url: string;
  /** People LinkedIn says the search finds, when we could ask. */
  size: number | null;
  /** Picked to import. */
  on: boolean;
  /** Counted on BCA's LinkedIn, not the coach's, so 2nd and 3rd connections are BCA's: a rough number. */
  roughSize?: boolean;
  /** Ava's check of 10 people from the search, before import (job 271). */
  quality?: ListQuality;
  /** Ava's one try at fixing a weak list (job 278), kept only when more people fit. */
  fix?: ListFix;
};

/** One person from a search sample. Industry is the company's LinkedIn industry; at is their place in the list (1 = top); companyId opens the company on the hover card. */
export type ListPerson = { name: string; role: string; company: string; location: string; headline: string; url: string; industry?: string; at?: number; companyId?: string };

export type ListQuality = {
  checked: number;
  /** Good and OK: the people who'd be messaged. */
  fit: number;
  /** What the misfits share, in a sentence. */
  note: string;
  /** label is Good, OK or Bad (job 278); older checks only have fit. */
  people: (ListPerson & { fit: boolean; label?: FitLabel; why: string })[];
  at: string;
};

/** What Ava changed on a weak list, and the check before and after. */
export type ListFix = {
  /** What the misfits shared. */
  pattern: string;
  /** What she changed, in a few words, or why she changed nothing. */
  change: string;
  /** The new search went in: more people fit and it stayed big enough. */
  kept: boolean;
  before: { fit: number; checked: number; size: number | null };
  after?: { fit: number; checked: number; size: number | null };
  /** Every change Ava tested (Zander, 23 Nov): company words, a keyword NOT, a keyword include. */
  tries?: { change: string; after?: { fit: number; checked: number; size: number | null }; kept: boolean }[];
  at: string;
};

export type ActivityItem = {
  id: string;
  coach_id: string;
  job_key: string;
  kind: ActivityKind;
  body: string;
  payload: {
    sections?: DraftSection[];
    version?: number;
    /** What BCA asked Ava to change, for a redraft. */
    changes?: string;
    /** The messages as they were before BCA's last comment, so the card can show what changed. */
    was?: { key: string; label: string; body: string }[];
    /** The campaign in Get Calls that holds the Connect words: what's in `sections` is read from there (campaignWords.ts). */
    campaign?: string;
    /** On a comment or Ava's answer: the Launch Jobs card it's on, and whether the words changed. */
    job?: string;
    changed?: boolean;
    /** Sections that failed, by title. */
    failed?: string[];
    answers?: AnswerFill[];
    /** Missing answers a message asks for (paths). */
    asks?: string[];
    /** Ava filled these from what we know, not the coach's own words: saved as BCA's, for the coach to check. */
    by?: "ava";
    /** Ava's thinking, for BCA: what she used, what disagreed, what to check. */
    thinking?: string;
    /** Boxes no source answers, and how to ask. */
    missing?: { path: string; label: string; ask: string }[];
    searches?: ProspectSearchDraft[];
    /** Lists Ava dropped because too few of the people she checked fit (job 278). */
    dropped?: ProspectSearchDraft[];
    /** A LinkedIn profile draft: its parts by id. Release puts them in the LinkedIn editor. */
    linkedinParts?: Record<string, string>;
    /** The lists started from these searches. */
    imported?: { label: string; list: string }[];
    /** A fingerprint of what Ava read (inputPrint): when it changes, the launch chain writes this again. */
    inputs?: string;
    /** A message to the coach that sends itself at this time (9 Dec), as the admin who released the page. */
    send_at?: string | null;
    send_by?: string | null;
    /** BCA is changing the words: the time it was going to send, held until they save. */
    paused_send_at?: string | null;
  };
  status: ActivityStatus | null;
  edited: boolean;
  created_by: string | null;
  created_at: string;
  resolved_at: string | null;
};

const SELECT = "id, coach_id, job_key, kind, body, payload, status, edited, created_by, created_at, resolved_at";

export async function listActivity(coachId: string, jobKey: string): Promise<ActivityItem[]> {
  const { data, error } = await supabaseAdmin
    .from("launch_job_activity")
    .select(SELECT)
    .eq("coach_id", coachId)
    .eq("job_key", jobKey)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw new Error(error.message);
  return withRealWords((data ?? []) as ActivityItem[]);
}

export async function add(item: {
  coachId: string;
  jobKey: string;
  kind: ActivityKind;
  body?: string;
  payload?: ActivityItem["payload"];
  status?: ActivityStatus | null;
  edited?: boolean;
  createdBy?: string | null;
}): Promise<ActivityItem> {
  const { data, error } = await supabaseAdmin
    .from("launch_job_activity")
    .insert({
      coach_id: item.coachId,
      job_key: item.jobKey,
      kind: item.kind,
      body: item.body ?? "",
      payload: item.payload ?? {},
      status: item.status ?? null,
      edited: item.edited ?? false,
      created_by: item.createdBy ?? null,
    })
    .select(SELECT)
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not save to the activity.");
  return data as ActivityItem;
}

export async function getItem(id: string): Promise<ActivityItem> {
  const { data, error } = await supabaseAdmin.from("launch_job_activity").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("That item has gone.");
  return (await withRealWords([data as ActivityItem]))[0];
}

export async function resolve(id: string, status: ActivityStatus, userId: string | null, patch: Partial<ActivityItem> = {}) {
  const { error } = await supabaseAdmin
    .from("launch_job_activity")
    .update({ ...patch, status, resolved_at: new Date().toISOString(), resolved_by: userId })
    .eq("id", id)
    .eq("status", "open");
  if (error) throw new Error(error.message);
}

/** Close whatever of this kind is still open on the job: a newer one takes its place. */
export async function replaceOpen(coachId: string, jobKey: string, kind: ActivityKind) {
  await supabaseAdmin
    .from("launch_job_activity")
    .update({ status: "replaced", resolved_at: new Date().toISOString() })
    .eq("coach_id", coachId)
    .eq("job_key", jobKey)
    .eq("kind", kind)
    .eq("status", "open");
}

export async function openOf(coachId: string, jobKey: string, kind: ActivityKind): Promise<ActivityItem | null> {
  const { data } = await supabaseAdmin
    .from("launch_job_activity")
    .select(SELECT)
    .eq("coach_id", coachId)
    .eq("job_key", jobKey)
    .eq("kind", kind)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? (await withRealWords([data as ActivityItem]))[0] : null;
}

export async function coachFirstName(coachId: string): Promise<string> {
  const { data } = await supabaseAdmin.from("profiles").select("first_name, full_name").eq("id", coachId).maybeSingle();
  return data?.first_name?.trim() || data?.full_name?.trim().split(/\s+/)[0] || "the coach";
}

function jobLabel(jobKey: string): string {
  return scopeLabel(jobKey);
}

// ---------------------------------------------------------------- drafting

/**
 * Draft these sections without saving, in waves: a section whose earlier
 * section is drafted in the same run reads that draft. Each wave runs side
 * by side.
 */
async function draftSections(
  coachId: string,
  keys: string[],
  opts: { changes?: string | null; base?: DraftSection[]; scope?: string } = {}
): Promise<{ sections: DraftSection[]; failed: string[] }> {
  if (keys.some((key) => writerContract(key).sources.has("linkedin"))) {
    await ensureCoachLinkedIn(coachId).catch(() => null);
  }
  // Ava's open drafts on other pages count (the launch chain runs on drafts); this page's own doesn't.
  let row: PracticeKnowledgeRow = await withOpenDrafts(coachId, await ensurePracticeKnowledge(coachId), opts.scope ? [opts.scope] : []);
  const left = new Set(keys);
  const sections: DraftSection[] = [];
  const failed: string[] = [];
  const baseByKey = new Map((opts.base ?? []).map((s) => [s.key, s]));

  while (left.size) {
    const wave = [...left].filter((key) => !(sectionByKey(key)?.section.needs ?? []).some((need) => left.has(need)));
    if (!wave.length) break;
    const results = await Promise.all(
      wave.map(async (key) => {
        try {
          const { system, user, maxTokens } = await sectionPrompt(coachId, key, row);
          const base = baseByKey.get(key)?.blocks ?? null;
          const { blocks, error } = await writeSectionBlocks(key, {
            system,
            user: opts.changes?.trim() ? `${user}\n\n${changesText(opts.changes, base)}` : user,
            maxTokens,
          });
          if (!blocks.length) throw new Error(error || "came back empty");
          return { key, blocks };
        } catch {
          return { key, blocks: null };
        }
      })
    );
    const built = { ...row.built_sections };
    for (const result of results) {
      left.delete(result.key);
      const title = sectionByKey(result.key)?.section.title ?? result.key;
      if (!result.blocks) {
        failed.push(title);
        continue;
      }
      const drafted_at = new Date().toISOString();
      sections.push({ key: result.key, title, blocks: result.blocks, drafted_at });
      built[result.key] = { blocks: result.blocks, generated_at: drafted_at, model: WRITING_MODEL, edited_at: null };
    }
    row = { ...row, built_sections: built };
  }
  return { sections, failed };
}

/** "Run Ava": draft every section still to write in this job, as one draft to check. */
export async function runAva(coachId: string, jobKey: string, userId: string | null, only?: string[]): Promise<ActivityItem> {
  const row = await withOpenDrafts(coachId, await ensurePracticeKnowledge(coachId), [jobKey]);
  const work = avaWorkFor(jobKey, row);
  // Ava's own runs write only the sections that aren't blocked (16 Nov).
  const keys = only ? work.toWrite.filter((key) => only.includes(key)) : work.toWrite;
  if (!keys.length) throw new Error("Nothing in this job for Ava to write.");
  const { sections, failed } = await draftSections(coachId, keys, { scope: jobKey });
  if (!sections.length) throw new Error("Ava couldn't write this. Try again.");
  const campaign = await placeConnect(coachId, sections, (await openOf(coachId, jobKey, "draft"))?.payload.campaign);
  await replaceOpen(coachId, jobKey, "draft");
  return add({
    coachId,
    jobKey,
    kind: "draft",
    body: work.missing.length ? `Written with ${work.missing.length} thing${work.missing.length === 1 ? "" : "s"} missing.` : "",
    payload: { sections, version: 1, failed: failed.length ? failed : undefined, inputs: inputPrint(row, { sections: sections.map((s) => s.key) }), campaign },
    status: "open",
    createdBy: userId,
  });
}

/** A new version of the open draft with BCA's changes, only for the sections they're about. */
async function redraft(draft: ActivityItem, changes: string, keys: string[], userId: string | null): Promise<ActivityItem> {
  const current = draft.payload.sections ?? [];
  const { sections: fresh, failed } = await draftSections(draft.coach_id, keys, {
    changes: `${changes.trim()}\n\nKeep every word these notes don't touch exactly as it is.`,
    base: current,
    scope: draft.job_key,
  });
  if (!fresh.length) throw new Error("Ava couldn't make that change. Try again.");
  const byKey = new Map(fresh.map((s) => [s.key, s]));
  const campaign = (await placeConnect(draft.coach_id, fresh, draft.payload.campaign)) ?? draft.payload.campaign;
  await resolve(draft.id, "replaced", userId);
  return add({
    coachId: draft.coach_id,
    jobKey: draft.job_key,
    kind: "draft",
    body: draft.body,
    payload: {
      sections: current.map((s) => byKey.get(s.key) ?? s),
      version: (draft.payload.version ?? 1) + 1,
      changes,
      campaign,
      failed: failed.length ? failed : undefined,
    },
    status: "open",
    // Changed by BCA's notes, so it doesn't count as "saved as Ava wrote it".
    edited: true,
    createdBy: userId,
  });
}

// ---------------------------------------------------------------- saving

export async function saveDraft(id: string, userId: string | null): Promise<ActivityItem> {
  const draft = await getItem(id);
  if (draft.kind !== "draft" || draft.status !== "open") throw new Error("This draft isn't waiting any more.");
  const sections = draft.payload.sections ?? [];
  if (connectHeld(sections)) throw new Error("The Connect campaign isn't written yet: there's no commercial achievement to write it from.");
  for (const section of sections) {
    await saveBuiltSection({
      coachId: draft.coach_id,
      key: section.key,
      section: { blocks: section.blocks, generated_at: new Date().toISOString(), model: WRITING_MODEL, edited_at: null },
    });
  }
  if (draft.payload.campaign) await showToCoach(draft.coach_id, draft.payload.campaign);
  await resolve(id, "saved", userId);
  const event = await add({
    coachId: draft.coach_id,
    jobKey: draft.job_key,
    kind: "event",
    body: `Saved ${sections.map((s) => s.title).join(", ")} to the Blueprint${draft.edited ? ", after changes" : ", as Ava wrote it"}. ${noSignOff(scopePage(draft.job_key) ?? "") ? "It's done: nothing for the coach to sign off." : "It's now with the coach to check."}`,
    createdBy: userId,
  });
  await queueWhatNext(draft.coach_id, draft.job_key, userId);
  return event;
}

/**
 * After a release, the message telling the coach what to do next (16 Nov).
 * It waits in the page's chat until BCA sends it, changes it or stops it
 * (10 Dec: never by itself). Only on pages the coach can see and check.
 */
export async function queueWhatNext(coachId: string, jobKey: string, userId: string | null = null): Promise<void> {
  const slug = scopePage(jobKey);
  if (!slug) return;
  const text = whatNextMessage(slug, await coachFirstName(coachId));
  if (text) await queueCoachMessage(coachId, jobKey, text, userId).catch(() => null);
}

export async function dismiss(id: string, userId: string | null): Promise<void> {
  const item = await getItem(id);
  if (item.status !== "open") return;
  await resolve(id, "dismissed", userId);
  if (item.kind === "draft" && item.payload.campaign) await dropHidden(item.coach_id, item.payload.campaign);
}

// ---------------------------------------------------------------- talking to Ava

function rules(): string {
  const writing = resolveReference("ai-knowledge/writing-rules.md")?.text ?? "";
  const voice = resolveReference("agent/VOICE.md")?.text ?? "";
  return [voice && `# Your voice\n\n${voice}`, writing && `# Writing rules\n\n${writing}`].filter(Boolean).join("\n\n");
}

function draftText(draft: Pick<ActivityItem, "payload"> | null): string {
  if (!draft) return "(No draft open.)";
  return (draft.payload.sections ?? [])
    .map((s) => `### ${s.title} [${s.key}]\n\n${blocksToMarkdown(s.blocks).slice(0, 6_000)}`)
    .join("\n\n");
}

/** How Ava takes a comment on a Launch Jobs card: as something to do (Zander, 7 Dec). Campaigns use it too (changeWords). */
export const COMMENT_RULES = `How to take the comment:
- It asks for a change, so make it. Never offer options, ask "want me to?", or say what you would do.
- If they suggest something loosely, aren't sure of the word, or ask what you think, pick the best one yourself, make the change, and say what you picked.
- "Why is this…?" or "this doesn't look right" means fix it.
- It's often dictated, so words can be misheard: "message one" is Message 1. Work out what they mean from what's written.
- Only leave the words alone when they need a fact nobody has given us, or the comment can't be about them. Then say in one line exactly what you need.`;

/**
 * BCA writes to Ava in the Activity tab. She answers, changes the open draft,
 * or drafts a message to the coach, whichever the note asks for.
 */
export async function talkToAva(
  coachId: string,
  jobKey: string,
  userId: string | null,
  text: string,
  /** One job of the page (Launch Jobs, job 172): only these sections change, already released ones too. */
  only?: string[],
  /** The Launch Jobs card: a comment there is something to do, not a chat. */
  job?: string
): Promise<void> {
  const note = text.trim().slice(0, 4_000);
  if (!note) throw new Error("Write something first.");
  const about = (changed: boolean): ActivityItem["payload"] => (job ? { job, changed } : {});
  await add({ coachId, jobKey, kind: "note", body: note, payload: job ? { job } : {}, createdBy: userId });

  const [row, history, openDraft, boxes, name] = await Promise.all([
    ensurePracticeKnowledge(coachId),
    listActivity(coachId, jobKey),
    openOf(coachId, jobKey, "draft"),
    openOf(coachId, jobKey, "answers"),
    coachFirstName(coachId),
  ]);
  const inJob = (key: string) => !only || only.includes(key);
  // Nothing of this job is open, but it's been released: BCA is changing their mind, so the released words are the draft.
  const released = only?.length && !(openDraft?.payload.sections ?? []).some((s) => inJob(s.key))
    ? only
        .filter((key) => row.built_sections[key])
        .map((key) => ({
          key,
          title: sectionByKey(key)?.section.title ?? key,
          blocks: row.built_sections[key].blocks,
          drafted_at: row.built_sections[key].generated_at,
        }))
    : [];
  const shown: DraftSection[] = released.length ? released : (openDraft?.payload.sections ?? []).filter((s) => inJob(s.key));
  const draft = shown.length ? { payload: { sections: shown } } : null;
  const work = avaWorkFor(jobKey, row);
  const talk = history
    .filter((i) => i.kind === "note" || i.kind === "ava")
    .slice(-12)
    .map((i) => `${i.kind === "note" ? "BCA" : "Ava"}: ${i.body}`)
    .join("\n");
  const sectionKeys = (draft?.payload.sections ?? []).map((s) => s.key);

  const system = `You are Ava, BCA's assistant, working on one part of a Profit Coach's Blueprint. Only BCA staff read this chat; the coach never sees it.

Reply with one JSON object:
{"action": "answer" | "redraft" | "boxes" | "message", "reply": "...", "sections": ["page:id"], "boxes": [{"path": "...", "value": "..."}], "message": "..."}

- "redraft": BCA wants the open draft changed. List the section keys the change is about in "sections" (only keys from the open draft). "reply" says in one line what you're changing.
- "boxes": BCA wants the open boxes changed (only when there are open boxes). Put each changed box in "boxes" with its path and its whole new value; leave the others out. Never add a fact that isn't in the boxes, the draft or BCA's note. "reply" says in one line what you changed.
- "message": BCA wants you to message the coach. Put the message in "message", written to ${name}, under 80 words, one clear ask, no greeting fluff, no dashes as punctuation. "reply" says it's ready to check.
- "answer": anything else. Answer in "reply", under 100 words.
${job ? `\n${COMMENT_RULES}\nSo "redraft" (or "boxes") is the usual action here, and "answer" the rare one.\n` : ""}
${rules()}`;

  const user = `Working on: ${jobLabel(jobKey)}
Sections Ava writes here and still to do: ${work.toWrite.map((k) => sectionByKey(k)?.section.title ?? k).join(", ") || "none"}
Missing before Ava can write: ${work.missing.map((m) => missingLabel(m, jobKey)).join(", ") || "nothing"}

## Open draft
${draftText(draft)}
${boxes ? `\n## Open boxes\n${(boxes.payload.answers ?? []).map((a) => `- ${a.path} (${a.label}${a.own ? "; the coach wrote the first lines, keep those word for word" : ""}): ${a.value}`).join("\n")}\n` : ""}
## This chat so far
${talk}

Reply to BCA's last message now. JSON only.`;

  const { data } = await generateCampaignJson<{
    action?: string;
    reply?: string;
    sections?: string[];
    boxes?: { path?: string; value?: string }[];
    message?: string;
  }>({
    system,
    user,
    maxTokens: boxes ? 4000 : 1200,
  });
  const reply = data?.reply?.trim() || "Sorry, I didn't catch that. Try again?";

  if (data?.action === "redraft" && draft) {
    const keys = (data.sections ?? []).filter((k) => sectionKeys.includes(k));
    // On a Launch Jobs card she says it once it's done, so "changed" is never ahead of the words.
    const say = () => add({ coachId, jobKey, kind: "ava", body: reply, payload: about(true), createdBy: null });
    if (!job) await say();
    const picked = keys.length ? keys : sectionKeys;
    if (!released.length && openDraft) {
      await redraft(openDraft, note, picked, userId);
      if (job) await say();
      return;
    }
    // A released section goes back to a draft for BCA; the coach keeps the old words until it's released again.
    const { sections: fresh } = await draftSections(coachId, picked, {
      changes: `${note}\n\nKeep every word these notes don't touch exactly as it is.`,
      base: released,
      scope: jobKey,
    });
    if (!fresh.length) throw new Error("Ava couldn't make that change. Try again.");
    const others = openDraft?.payload.sections ?? [];
    if (openDraft) await resolve(openDraft.id, "replaced", userId);
    await add({
      coachId,
      jobKey,
      kind: "draft",
      payload: { sections: [...others, ...fresh], version: (openDraft?.payload.version ?? 0) + 1, changes: note },
      status: "open",
      edited: true,
      createdBy: userId,
    });
    if (job) await say();
    return;
  }
  if (data?.action === "boxes" && boxes) {
    const next = new Map((data.boxes ?? []).filter((b) => b.path && b.value?.trim()).map((b) => [b.path!, b.value!.trim()]));
    const answers = (boxes.payload.answers ?? []).map((a) => {
      if (!next.has(a.path)) return a;
      const lines = next.get(a.path)!.split("\n");
      // Ava never drops or rewords a line the coach wrote.
      return { ...a, value: a.own ? withAvaLines(linesStillThere(a.own, a.value.split("\n")), lines).join("\n") : lines.join("\n") };
    });
    const { error } = await supabaseAdmin
      .from("launch_job_activity")
      .update({ payload: { ...boxes.payload, answers }, edited: true })
      .eq("id", boxes.id)
      .eq("status", "open");
    if (error) throw new Error(error.message);
    await add({ coachId, jobKey, kind: "ava", body: reply, payload: about(next.size > 0), createdBy: null });
    return;
  }
  if (data?.action === "message" && data.message?.trim()) {
    await add({ coachId, jobKey, kind: "ava", body: reply, payload: about(false), createdBy: null });
    await replaceOpen(coachId, jobKey, "message");
    await add({ coachId, jobKey, kind: "message", body: data.message.trim(), status: "open", createdBy: null });
    return;
  }
  await add({ coachId, jobKey, kind: "ava", body: reply, payload: about(false), createdBy: null });
}

// ---------------------------------------------------------------- the full Ava, working for BCA

/**
 * What the full Ava is told about a page's work when BCA talks to her there
 * (4 Nov: one Ava, the Ava tab and Activity in one): the sections BCA writes
 * and the skill for each, what's missing, and what's waiting for BCA.
 */
export async function activityBrief(coachId: string, jobKey: string): Promise<string[]> {
  const [row, items] = await Promise.all([ensurePracticeKnowledge(coachId), listActivity(coachId, jobKey)]);
  const work = avaWorkFor(jobKey, row);
  const toWrite = new Set(work.toWrite);
  // Only what's on the page: a hidden section (the bio on Your Offer) is still written, but Ava shouldn't lead with it here.
  const sections = avaSectionsFor(jobKey).filter((key) => sectionByKey(key)?.section.face !== "stored").map((key) => {
    const skill = SECTION_SKILLS[key];
    return `${sectionByKey(key)?.section.title ?? key} [${key}] ${toWrite.has(key) ? "to write" : "written"}${skill ? `, skill ${skillName(skill.file)}` : ""}`;
  });
  const lines: string[] = [];
  if (sections.length) lines.push(`Sections BCA writes on this page: ${sections.join("; ")}`);
  // Only About You waits on the coach (16 Dec, Zander). An empty box anywhere else is BCA's: Ava fills it.
  const coachOwes = work.missing.filter((m) => m.coach);
  const bcaBoxes = work.missing.filter((m) => !m.coach && m.kind === "answer");
  const bcaSections = work.missing.filter((m) => !m.coach && m.kind === "section");
  if (bcaBoxes.length) {
    lines.push(
      `Empty boxes BCA fills: ${bcaBoxes.map((m) => missingLabel(m, jobKey)).join(", ")}. Never wait on the coach for these: draft the page with draft_page (the page each is on): it fills them, then writes.`
    );
  }
  if (bcaSections.length) lines.push(`Write these first: ${bcaSections.map((m) => missingLabel(m, jobKey)).join(", ")}`);
  if (coachOwes.length) lines.push(`Still open in the coach's About You: ${coachOwes.map((m) => missingLabel(m, jobKey)).join(", ")}`);
  const waiting = items
    .filter((i) => i.status === "open")
    .map((i) =>
      i.kind === "draft"
        ? `Ava's draft (version ${i.payload.version ?? 1}) of ${(i.payload.sections ?? []).map((s) => `${s.title} [${s.key}]`).join(", ")}`
        : i.kind === "message"
          ? "a message to the coach, not sent yet"
          : i.kind === "answers"
            ? "answers from the coach's chat reply, to check"
            : null
    )
    .filter(Boolean);
  lines.push(`Waiting for BCA in the strip at the top of your panel: ${waiting.length ? waiting.join("; ") : "nothing"}`);
  return lines;
}

/** The open draft and message on a page, for the full Ava to read. */
export async function openWork(coachId: string, jobKey: string): Promise<{ draft: string | null; message: string | null }> {
  const [draft, message] = await Promise.all([openOf(coachId, jobKey, "draft"), openOf(coachId, jobKey, "message")]);
  return { draft: draft ? draftText(draft) : null, message: message?.body ?? null };
}

/** BCA asked the full Ava to change the waiting draft: a new version of the sections named (all, if none). */
export async function changeOpenDraft(
  coachId: string,
  jobKey: string,
  changes: string,
  keys: string[],
  userId: string | null
): Promise<ActivityItem> {
  const draft = await openOf(coachId, jobKey, "draft");
  if (!draft) throw new Error("No draft is waiting on this page.");
  const all = (draft.payload.sections ?? []).map((s) => s.key);
  const picked = keys.filter((k) => all.includes(k));
  return redraft(draft, changes.trim().slice(0, 4_000), picked.length ? picked : all, userId);
}

/**
 * A message from Ava to the coach. It waits in the page's chat for BCA's Send:
 * nothing sends itself (Zander, 10 Dec, after Liam got a day-old release
 * message). `releasedBy` only marks it as a release's message for the email.
 */
export async function queueCoachMessage(coachId: string, jobKey: string, text: string, releasedBy: string | null = null): Promise<ActivityItem> {
  const body = text.trim().slice(0, 2_000);
  if (!body) throw new Error("The message is empty.");
  await replaceOpen(coachId, jobKey, "message");
  const payload = releasedBy ? { send_by: releasedBy } : {};
  return add({ coachId, jobKey, kind: "message", body, payload, status: "open", createdBy: null });
}

/** BCA started changing a scheduled message: it holds until they save, so half-changed words never go. */
export async function pauseMessage(id: string): Promise<void> {
  const item = await getItem(id);
  if (item.kind !== "message" || item.status !== "open" || !item.payload.send_at) return;
  const { error } = await supabaseAdmin
    .from("launch_job_activity")
    .update({ payload: { ...item.payload, send_at: null, paused_send_at: item.payload.send_at } })
    .eq("id", id)
    .eq("status", "open");
  if (error) throw new Error(error.message);
}

/** BCA saved their words: a held message goes back on its timer, at the time it showed (or the next minute, if that's gone). */
export async function editMessage(id: string, text: string): Promise<void> {
  const item = await getItem(id);
  if (item.kind !== "message" || item.status !== "open") throw new Error("This message isn't waiting any more.");
  const body = text.trim().slice(0, 2_000);
  if (!body) throw new Error("The message is empty.");
  const held = item.payload.paused_send_at;
  const payload = held ? { ...item.payload, send_at: held, paused_send_at: null } : item.payload;
  const { error } = await supabaseAdmin
    .from("launch_job_activity")
    .update({ body, payload, edited: item.edited || body !== item.body.trim() })
    .eq("id", id)
    .eq("status", "open");
  if (error) throw new Error(error.message);
}

/** BCA wrote to the coach on the page themselves: Ava's message there would say it twice, so it doesn't go. */
export async function dropForOwnMessage(coachId: string, page: string, userId: string): Promise<void> {
  const jobKey = `page:${page}`;
  const open = await openOf(coachId, jobKey, "message");
  if (!open) return;
  await resolve(open.id, "dismissed", userId);
  await add({ coachId, jobKey, kind: "event", body: "You wrote to the coach in the chat, so Ava's message wasn't sent.", createdBy: userId });
}

/** The cron (every minute): send the messages whose time has come, as the admin who released the page. */
export async function sendDueMessages(): Promise<{ sent: number; failed: number }> {
  const { data, error } = await supabaseAdmin
    .from("launch_job_activity")
    .select("id, body, payload")
    .eq("kind", "message")
    .eq("status", "open")
    .limit(200);
  if (error) throw new Error(error.message);
  const now = Date.now();
  const due = ((data ?? []) as Pick<ActivityItem, "id" | "body" | "payload">[]).filter(
    (m) => m.payload.send_at && m.payload.send_by && Date.parse(m.payload.send_at) <= now
  );
  let sent = 0;
  let failed = 0;
  for (const m of due) {
    try {
      await sendMessage(m.id, m.payload.send_by!, m.body);
      sent += 1;
    } catch (err) {
      failed += 1;
      console.error("scheduled coach message:", err instanceof Error ? err.message : "failed");
      // It waits for BCA's Send instead, so the Launch board shows it again.
      await supabaseAdmin
        .from("launch_job_activity")
        .update({ payload: { ...m.payload, send_at: null } })
        .eq("id", m.id)
        .eq("status", "open");
    }
  }
  return { sent, failed };
}

/**
 * BCA saved a draft Ava wrote in her chat (write_blueprint_section). Kept as a
 * saved draft on the section's page, so it counts in "saved as she wrote it"
 * like a draft from the Write button. Edited when BCA asked for changes first.
 */
export async function recordChatDraft(opts: {
  coachId: string;
  key: string;
  title: string;
  blocks: BlueprintBlock[];
  edited: boolean;
  userId: string | null;
}): Promise<void> {
  const page = opts.key === "linkedin:rewrite" ? "linkedin" : sectionByKey(opts.key)?.page.slug;
  if (!page) return;
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin.from("launch_job_activity").insert({
    coach_id: opts.coachId,
    job_key: `page:${page}`,
    kind: "draft",
    body: "Written in Ava's chat.",
    payload: { sections: [{ key: opts.key, title: opts.title, blocks: opts.blocks, drafted_at: now }], version: 1 },
    status: "saved",
    edited: opts.edited,
    created_by: opts.userId,
    resolved_at: now,
    resolved_by: opts.userId,
  });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- the coach's chat

/** The job's chat thread for this coach, made when it's first needed. */
async function jobThreadId(coachId: string, jobKey: string): Promise<string> {
  const { data: found } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id")
    .eq("created_by", coachId)
    .eq("topic", jobKey)
    .maybeSingle();
  if (found?.id) return found.id as string;
  const thread = launchThread(jobKey);
  const { data, error } = await supabaseAdmin
    .from("community_feedback_reports")
    .insert({
      created_by: coachId,
      source: "direct",
      type: thread?.type ?? "question",
      title: thread?.label ?? jobKey,
      details: thread?.hint ?? "",
      status: "open",
      topic: jobKey,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not open the job's chat.");
  return data.id as string;
}

type ChatLine = { body: string; created_at: string; created_by: string; as_ava: boolean };

async function chatLines(coachId: string, jobKey: string): Promise<{ threadId: string | null; lines: ChatLine[] }> {
  const slug = scopePage(jobKey);
  if (slug) {
    // A page's chat: every comment on the page, old section ones too.
    const lines = (await listSectionComments(coachId))
      .filter((c) => commentPage(c.section_key) === slug)
      .map((c) => ({
        body: c.body,
        created_at: c.created_at,
        created_by: c.author_side === "coach" ? coachId : (c.author_id ?? "ava"),
        as_ava: c.author_side === "ava",
      }));
    return { threadId: null, lines };
  }
  const { data: thread } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("id")
    .eq("created_by", coachId)
    .eq("topic", jobKey)
    .maybeSingle();
  if (!thread?.id) return { threadId: null, lines: [] };
  const { data } = await supabaseAdmin
    .from("community_feedback_replies")
    .select("body, created_at, created_by, as_ava")
    .eq("report_id", thread.id)
    .order("created_at", { ascending: true })
    .limit(200);
  return { threadId: thread.id as string, lines: (data ?? []) as ChatLine[] };
}

/**
 * How Ava's chasing stands on this job: chases sent since the coach last
 * wrote, whether she wrote to this coach today (any job), and the coach's
 * words since Ava last asked.
 */
export async function chaseState(coachId: string, jobKey: string) {
  const { lines } = await chatLines(coachId, jobKey);
  let chases = 0;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].created_by === coachId) break;
    if (lines[i].as_ava) chases += 1;
  }
  const lastAva = [...lines].reverse().find((l) => l.as_ava) ?? null;
  const replies = lastAva ? lines.filter((l) => l.created_by === coachId && l.created_at > lastAva.created_at) : [];

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  // Every chat of the coach's, the Blueprint chat included, then pages not yet in one.
  const { data: threads } = await supabaseAdmin.from("community_feedback_reports").select("id").eq("created_by", coachId);
  const ids = (threads ?? []).map((t) => t.id as string);
  const [{ count }, onPages] = await Promise.all([
    ids.length
      ? supabaseAdmin
          .from("community_feedback_replies")
          .select("id", { count: "exact", head: true })
          .in("report_id", ids)
          .eq("as_ava", true)
          .gte("created_at", since)
      : Promise.resolve({ count: 0 }),
    avaPageMessagesSince(coachId, since),
  ]);
  return { chases, sentToday: (count ?? 0) + onPages > 0, replies: replies.map((r) => r.body) };
}

/** Ava drafts a message asking the coach for what's missing. BCA checks it before it goes. */
export async function askCoach(coachId: string, jobKey: string, userId: string | null): Promise<ActivityItem> {
  const [row, name, boxes] = await Promise.all([ensurePracticeKnowledge(coachId), coachFirstName(coachId), openOf(coachId, jobKey, "answers")]);
  const work = avaWorkFor(jobKey, row);
  // Only what the coach fills in. BCA's own gaps are BCA's to fill.
  const asks: AvaMissing[] = work.missing.filter((m) => m.coach);
  // Boxes Ava couldn't fill from anything we have (price, guarantee): only the coach knows (16 Nov).
  const boxAsks = boxes?.payload.by === "ava" ? (boxes.payload.missing ?? []) : [];
  if (!asks.length && !boxAsks.length) throw new Error(`Nothing missing here is ${name}'s to fill in.`);
  const { data } = await generateCampaignJson<{ message?: string }>({
    system: `You are Ava, on the BCA team, writing to a new Profit Coach in the chat on their Blueprint. You are openly an AI assistant and BCA checks your messages.

Write one short message (under 80 words) that asks for exactly the things listed and nothing more, in everyday words a 12-year-old understands. Where a question is given, ask that question, not a broader one. Say why in half a line: we need it to write their ${jobLabel(jobKey)}. Make it easy: they can just reply here, in their own words. No greeting fluff, no sign-off (the chat shows your name). No dashes as punctuation.

Return JSON: {"message": "..."}

${rules()}`,
    user: `Coach's first name: ${name}
Working on: ${jobLabel(jobKey)}
What we still need from them:
${[
  ...asks.map((m) => `- ${missingLabel(m, jobKey)}${m.ask ? `. Question: ${m.ask}` : ""}`),
  ...boxAsks.map((m) => `- ${m.label}${m.ask ? `. Question: ${m.ask}` : ""}`),
].join("\n")}

JSON only.`,
    maxTokens: 600,
  });
  const message = data?.message?.trim();
  if (!message) throw new Error("Ava couldn't write the message. Try again.");
  await replaceOpen(coachId, jobKey, "message");
  return add({
    coachId,
    jobKey,
    kind: "message",
    body: message,
    payload: { asks: [...asks.map((m) => m.path ?? m.id), ...boxAsks.map((m) => m.path)] },
    status: "open",
    createdBy: userId,
  });
}

/** BCA approved Ava's message: it goes into the job's chat as Ava, and to the coach's email like any reply. */
export async function sendMessage(id: string, userId: string, body: string, campaignId?: string | null): Promise<ActivityItem> {
  const item = await getItem(id);
  if (item.kind !== "message" || item.status !== "open") throw new Error("This message isn't waiting any more.");
  const text = body.trim();
  if (!text) throw new Error("The message is empty.");
  // Claimed before it goes, so the 15-minute timer and a Send press can never both send it (9 Dec).
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from("launch_job_activity")
    .update({ status: "sent", body: text, edited: item.edited || text !== item.body.trim(), resolved_at: new Date().toISOString(), resolved_by: userId })
    .eq("id", id)
    .eq("status", "open")
    .select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) throw new Error("This message isn't waiting any more.");
  const state = { went: false };
  try {
    return await deliverMessage(item, userId, text, campaignId ?? null, state);
  } catch (err) {
    // Nothing reached the coach: it waits again.
    if (!state.went) {
      await supabaseAdmin
        .from("launch_job_activity")
        .update({ status: "open", body: item.body, edited: item.edited, resolved_at: null, resolved_by: null })
        .eq("id", id);
    }
    throw err;
  }
}

async function deliverMessage(item: ActivityItem, userId: string, text: string, campaignId: string | null, state: { went: boolean }): Promise<ActivityItem> {
  const slug = scopePage(item.job_key);
  const campaign = slug === "campaigns" ? await campaignToTellAbout(item.coach_id, campaignId) : null;
  if (campaign) {
    // It's about a campaign in Get Calls, so the chat is about that campaign, not the Blueprint page (Zander, 7 Dec).
    const { reportId, emailed } = await tellCoachAbout({ coachId: item.coach_id, path: `/coach/campaigns/${campaign.id}`, name: campaign.name, userId, text });
    state.went = true;
    return add({
      coachId: item.coach_id,
      jobKey: item.job_key,
      kind: "event",
      body: `Went into a chat about "${campaign.name}"${emailed ? " and by email" : ""}.`,
      payload: { campaign: campaign.id, chat: reportId } as ActivityItem["payload"],
      createdBy: userId,
    });
  }
  if (slug) {
    // Into the page's chat as Ava, and by email so the coach knows (16 Nov).
    const posted = await addSectionComment({ coachId: item.coach_id, sectionKey: pageChatKey(slug), authorId: userId, side: "ava", body: text });
    state.went = true;
    const mailed = await emailCoachAboutComment({
      coachId: item.coach_id,
      sectionKey: pageChatKey(slug),
      authorId: userId,
      body: text,
      media: [],
      // A release's message (it sends itself): the email says the page is ready.
      ready: Boolean(item.payload.send_by),
    }).catch(() => null);
    // The message shows it went by email too (9 Dec).
    if (mailed?.ok) await markCommentSent(item.coach_id, posted.id, { email: true }).catch(() => null);
    return add({
      coachId: item.coach_id,
      jobKey: item.job_key,
      kind: "event",
      body: `Ava's message went into the ${jobLabel(item.job_key)} chat${mailed?.ok ? " and by email" : ""}.`,
      createdBy: userId,
    });
  }
  const threadId = await jobThreadId(item.coach_id, item.job_key);
  const { error } = await supabaseAdmin
    .from("community_feedback_replies")
    .insert({ report_id: threadId, created_by: userId, body: text, as_ava: true });
  if (error) throw new Error(error.message);
  state.went = true;

  // Email, like any BCA reply, when the thread is set to notify.
  const { data: report } = await supabaseAdmin
    .from("community_feedback_reports")
    .select("member_notify_email")
    .eq("id", threadId)
    .maybeSingle();
  let emailed = false;
  if (report?.member_notify_email !== false) {
    const queued = await queueSupportReplyEmailNotify(threadId).catch(() => null);
    if (queued?.ok) {
      const result = await processDueSupportReplyEmails(5, undefined, threadId).catch(() => null);
      emailed = Boolean(result?.sent);
    }
  }
  return add({
    coachId: item.coach_id,
    jobKey: item.job_key,
    kind: "event",
    body: `Ava's message went into the ${jobLabel(item.job_key)} chat${emailed ? " and by email" : ""}.`,
    createdBy: userId,
  });
}

/** The Connect campaign a message is about: the one BCA had on screen, else the newest. Null when they have none. */
async function campaignToTellAbout(coachId: string, campaignId: string | null): Promise<{ id: string; name: string } | null> {
  // Loaded here: boardData reads this file.
  const { campaignKind } = await import("@/lib/practiceKnowledge/boardData");
  const { data } = await supabaseAdmin
    .from("linkedin_campaigns")
    .select("id, name, source_playbook_id")
    .eq("coach_id", coachId)
    .eq("channel", "linkedin")
    .neq("status", "archived")
    .order("created_at", { ascending: false });
  const mine = ((data ?? []) as { id: string; name: string | null; source_playbook_id: string | null }[]).filter((c) => campaignKind(c) === "connect");
  const found = mine.find((c) => c.id === campaignId) ?? mine[0];
  return found ? { id: found.id, name: found.name ?? "your Connect campaign" } : null;
}

/** The coach replied in the chat: Ava picks out the answers she asked for, for BCA to check. */
export async function fillFromReplies(coachId: string, jobKey: string, userId: string | null): Promise<ActivityItem> {
  const [row, state] = await Promise.all([ensurePracticeKnowledge(coachId), chaseState(coachId, jobKey)]);
  if (!state.replies.length) throw new Error("The coach hasn't replied since Ava asked.");
  const work = avaWorkFor(jobKey, row);
  const fields = work.missing
    .filter((m) => m.kind === "answer" && m.path && fillableAnswer(m.path))
    .map((m) => ({ path: m.path!, label: m.label }));
  if (!fields.length) throw new Error("None of the missing answers can be filled from a chat reply. Fill them in on the Blueprint.");
  const { data } = await generateCampaignJson<{ answers?: { path?: string; value?: string }[] }>({
    system: `You pick a coach's answers out of their chat messages. Use their own words; tidy only spelling and line breaks. Never add a fact they didn't say. Leave out any answer they didn't give.

Return JSON: {"answers": [{"path": "...", "value": "..."}]}`,
    user: `Answers we need:\n${fields.map((f) => `- ${f.path}: ${f.label}`).join("\n")}\n\nTheir messages:\n${state.replies.map((r) => `"""${r.slice(0, 4_000)}"""`).join("\n\n")}\n\nJSON only.`,
    maxTokens: 1500,
  });
  const byPath = new Map(fields.map((f) => [f.path, f.label]));
  const answers: AnswerFill[] = (data?.answers ?? [])
    .filter((a) => a.path && byPath.has(a.path) && a.value?.trim())
    .map((a) => ({ path: a.path!, label: byPath.get(a.path!)!, value: a.value!.trim() }));
  if (!answers.length) throw new Error("Ava couldn't find any of the missing answers in their reply.");
  await replaceOpen(coachId, jobKey, "answers");
  return add({ coachId, jobKey, kind: "answers", payload: { answers }, status: "open", createdBy: userId });
}

/** Put the checked answers into the coach's Blueprint, as theirs. */
export async function saveAnswers(id: string, userId: string | null, edits?: AnswerFill[]): Promise<ActivityItem> {
  const item = await getItem(id);
  if (item.kind !== "answers" || item.status !== "open") throw new Error("These answers aren't waiting any more.");
  const answers = (edits ?? item.payload.answers ?? []).filter((a) => a.value.trim() && fillableAnswer(a.path));
  if (!answers.length) throw new Error("No answers to save.");
  const patch: Record<string, Record<string, unknown>> = {};
  const { payload } = await ensurePracticeKnowledge(item.coach_id);
  for (const a of answers) {
    const field = fillableAnswer(a.path)!;
    const [group, key] = a.path.split(".");
    const own = item.payload.answers?.find((x) => x.path === a.path)?.own;
    // "interview": the coach said it, so it counts as their own answer. Ava's drafts are BCA's, for the coach to check.
    (patch[group] ??= {})[key] = draftedAnswer(payload, field, { value: a.value, own }, item.payload.by === "ava" ? "admin" : "interview");
  }
  await patchPracticeKnowledge({ coachId: item.coach_id, payloadPatch: patch as Partial<PracticeKnowledgePayload> });
  const changed = JSON.stringify(answers) !== JSON.stringify(item.payload.answers ?? []);
  await resolve(id, "saved", userId, { edited: changed, payload: { ...item.payload, answers } });
  const event = await add({
    coachId: item.coach_id,
    jobKey: item.job_key,
    kind: "event",
    body:
      item.payload.by === "ava"
        ? `Released ${answers.map((a) => a.label).join(", ")} to the coach${noSignOff(scopePage(item.job_key) ?? "") ? "" : " to check"}${changed ? ", after changes" : ", as Ava wrote it"}.`
        : `Put the coach's answers into the Blueprint: ${answers.map((a) => a.label).join(", ")}.`,
    createdBy: userId,
  });
  if (item.payload.by === "ava") await queueWhatNext(item.coach_id, item.job_key, userId);
  return event;
}

// ---------------------------------------------------------------- across coaches

/** Saved as Ava wrote it, out of all saved drafts, per job, across every coach. */
export async function draftScores(): Promise<Record<string, { saved: number; asWritten: number }>> {
  const { data } = await supabaseAdmin
    .from("launch_job_activity")
    .select("job_key, edited")
    .eq("kind", "draft")
    .eq("status", "saved")
    .limit(5_000);
  const out: Record<string, { saved: number; asWritten: number }> = {};
  for (const row of data ?? []) {
    const score = (out[row.job_key as string] ??= { saved: 0, asWritten: 0 });
    score.saved += 1;
    if (!row.edited) score.asWritten += 1;
  }
  return out;
}

/** What's waiting for BCA, per coach and job: Ava's drafts, messages and answers still open. */
export async function openForCoaches(coachIds?: string[]): Promise<Record<string, Record<string, number>>> {
  let query = supabaseAdmin.from("launch_job_activity").select("coach_id, job_key").eq("status", "open").limit(5_000);
  if (coachIds) query = query.in("coach_id", coachIds);
  const { data } = await query;
  const out: Record<string, Record<string, number>> = {};
  for (const row of data ?? []) {
    if (parkedJob(row.job_key as string)) continue;
    const byJob = (out[row.coach_id as string] ??= {});
    byJob[row.job_key as string] = (byJob[row.job_key as string] ?? 0) + 1;
  }
  return out;
}

/** "connection-campaign/follow-ups.md" → "Connection campaign: follow ups". */
function skillName(file: string): string {
  const words = file
    .replace(/\.md$/, "")
    .split("/")
    .map((part) => part.replace(/-/g, " ").replace(/\blinkedin\b/gi, "LinkedIn"))
    .join(": ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A skill file Ava follows on this job, and the sections she writes with it. */
export type JobSkill = { id: string; name: string; sections: string[] };

/**
 * The skills Ava uses for this job's sections: each writer's method file and
 * its parts, as Admin → Ava lists them (practice-skills/...).
 */
export function jobSkills(jobKey: string): JobSkill[] {
  const out = new Map<string, JobSkill>();
  for (const key of avaSectionsFor(jobKey)) {
    const skill = SECTION_SKILLS[key];
    if (!skill) continue;
    const title = sectionByKey(key)?.section.title ?? key;
    for (const file of [skill.file, ...(skill.parts ?? [])]) {
      const id = `practice-skills/${file}`;
      const entry = out.get(id) ?? {
        id,
        name: skillName(file),
        sections: [],
      };
      if (!entry.sections.includes(title)) entry.sections.push(title);
      out.set(id, entry);
    }
  }
  return [...out.values()];
}
