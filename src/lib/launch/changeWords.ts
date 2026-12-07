import "server-only";

import { connectionNoteLength } from "@/lib/campaigns/connectionNote";
import { generateCampaignJson } from "@/lib/firstCampaign/generateJson";
import { sectionByKey } from "@/lib/practiceKnowledge/blueprint";
import { messageBlanks, sectionPrompt, writeSectionBlocks } from "@/lib/practiceKnowledge/buildSection";
import { campaignPlan, handoffForSection } from "@/lib/practiceKnowledge/campaignHandoff";
import { ensurePracticeKnowledge } from "@/lib/practiceKnowledge/store";
import type { BlueprintBlock } from "@/lib/practiceKnowledge/types";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { CONNECT_KEY, isRequest, placeConnect, withCampaignWords } from "./campaignWords";
import { withOpenDrafts } from "./drafts";
import { add, COMMENT_RULES, listActivity, openOf, type DraftSection } from "./jobActivity";
import { connectHeld, unfilledGaps, type LaunchJobSpec } from "./jobs";

type Message = Extract<BlueprintBlock, { type: "message" }>;

/** The words that would go out, checked: over LinkedIn's limit or a gap left in means not yet. */
export function campaignProblem(section: Pick<DraftSection, "key" | "blocks">): string | null {
  const handoff = handoffForSection(section.key);
  const plan = handoff ? campaignPlan(handoff, { blocks: section.blocks, generated_at: "", model: "", edited_at: null }) : null;
  if (!plan) return "There are no messages in this yet.";
  const texts = section.blocks.flatMap((b) => (b.type === "message" ? [b.body] : []));
  const gaps = [...new Set(texts.flatMap(unfilledGaps))];
  if (gaps.length) return `Fill the gaps first: ${gaps.join(", ")}. Tell Ava the figures, or to use another result.`;
  for (const b of section.blocks) {
    if (b.type !== "message" || !isRequest(b.label)) continue;
    const length = connectionNoteLength(b.body.replace(/\{\{?\s*([a-z_]+)\s*\}?\}/gi, (_, name: string) => `{{${name.toLowerCase()}}}`));
    if (length > 300) return `${b.label} is ${length} characters once it's filled in. LinkedIn allows 300, so ask Ava to shorten it.`;
  }
  return null;
}

/**
 * BCA's comment on a campaign (Launch Jobs): Ava changes the messages it's
 * about and leaves every other word alone, so it takes one go and BCA sees
 * exactly what moved. Connect's words change in the campaign itself.
 */
export async function changeWords(opts: {
  coachId: string;
  spec: LaunchJobSpec;
  userId: string | null;
  note: string;
  /** The campaign's words on screen, when no draft was waiting. */
  onScreen: { label: string; body: string }[];
  /** The campaign those words are in. */
  campaignId?: string;
}): Promise<void> {
  const { coachId, spec, userId, note } = opts;
  const scope = spec.scope!;
  const key = spec.sections![0];
  const history = (await listActivity(coachId, scope)).filter((i) => (i.kind === "note" || i.kind === "ava") && (!i.payload.job || i.payload.job === spec.id)).slice(-8);
  await add({ coachId, jobKey: scope, kind: "note", body: note, payload: { job: spec.id }, createdBy: userId });

  const [row, open] = await Promise.all([ensurePracticeKnowledge(coachId).then((r) => withOpenDrafts(coachId, r, [scope])), openOf(coachId, scope, "draft")]);
  const waiting = (open?.payload.sections ?? []).find((s) => s.key === key);
  const base = waiting?.blocks ?? withCampaignWords(row.built_sections[key]?.blocks ?? [], opts.onScreen);
  const current = base.filter((b): b is Message => b.type === "message");
  if (!current.length && !(waiting && connectHeld([waiting]))) throw new Error("There are no messages to change yet.");

  const { system, user, maxTokens } = await sectionPrompt(coachId, key, row);
  if (!current.length) {
    // Ava was waiting for a commercial achievement, so this comment is usually it: she writes the campaign with it.
    const asked = `${user}\n\n## From BCA, just now\n\n${[...history.filter((i) => i.kind === "note").map((i) => i.body), note].join("\n\n")}\n\nThis is part of the coach's record: facts in it can be used as they're given. You held this campaign for want of a commercial achievement. Write it if there's one now, or if BCA says to write it anyway. Return only the JSON object.`;
    const { blocks, error } = await writeSectionBlocks(key, { system, user: asked, maxTokens });
    if (!blocks.length) throw new Error(error || "Ava couldn't write this. Try again.");
    const written = !connectHeld([{ key, blocks }]);
    if (written) await saveChanged({ coachId, scope, key, blocks, was: [], note, userId });
    const why = blocks.flatMap((b) => (b.type === "callout" ? [b.text] : [])).join("\n");
    await add({ coachId, jobKey: scope, kind: "ava", body: written ? "I've written the campaign with that." : why || "There still isn't a commercial achievement to write it from.", payload: { job: spec.id, changed: written }, createdBy: null });
    return;
  }
  const ask = [
    user,
    "# This time: change what's already written",
    "Ignore the output format above. The campaign is written, BCA has read it and left a comment.",
    `## The messages now\n\n${current.map((m) => `### ${m.label}\n${m.body}`).join("\n\n")}`,
    history.length ? `## Comments before this one\n\n${history.map((i) => `${i.kind === "note" ? "BCA" : "Ava"}: ${i.body}`).join("\n")}` : "",
    `## BCA's comment\n\n${note}`,
    COMMENT_RULES,
    `- Change only what the comment is about. When it's about particular words, they change wherever they appear.
- Every other message, line and figure stays exactly as it is, even if you'd write it differently or can't find it in the record: BCA has read and agreed those words, often from a call you can't see. If something else looks wrong, leave it and say so in "reply".
- A new fact only goes in if it's in the record above or in BCA's comment. No [blanks]. A connection request stays under 300 characters with the fields filled in.`,
    `Return only this JSON: {"messages": [{"label": "the message's label, exactly", "body": "its whole new text"}], "reply": "one or two short sentences to BCA: what you changed and to what"}. List only the messages that changed.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  type Answer = { messages?: { label?: string; body?: string }[]; reply?: string };
  const apply = (answer: Answer | null): BlueprintBlock[] => {
    const next = new Map((answer?.messages ?? []).filter((m) => m.label && m.body?.trim()).map((m) => [m.label!.trim().toLowerCase(), m.body!.trim()]));
    return base.map((b) => {
      const body = b.type === "message" ? next.get((b.label ?? "").trim().toLowerCase()) : undefined;
      if (b.type !== "message" || !body || body === b.body) return b;
      // Ava's note says when it goes, then why she wrote it as it was: only the first still holds.
      return { ...b, body, note: b.note?.match(/^[^.]*\./)?.[0].replace(/^[^.]*\bcharacters\b[^.]*\.$/i, "") || undefined };
    });
  };
  const wrong = (blocks: BlueprintBlock[]) => (spec.id === "connect" ? campaignProblem({ key, blocks }) : messageBlanks(blocks).length ? `It still has blanks: ${messageBlanks(blocks).join(", ")}.` : null);

  // A whole line that vanished from a message, such as its closing question: usually a slip, so she looks again.
  const dropped = (blocks: BlueprintBlock[]) =>
    base.flatMap((b, i) => {
      const now = blocks[i];
      if (b.type !== "message" || now.type !== "message" || now.body === b.body) return [];
      const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
      const left = lines(now.body);
      return left.length < lines(b.body).length ? lines(b.body).filter((l) => !left.includes(l)).map((l) => `${b.label}: "${l}"`) : [];
    });

  let { data, error } = await generateCampaignJson<Answer>({ system, user: ask, maxTokens, writing: true });
  if (!data) throw new Error(error || "Ava couldn't make that change. Try again.");
  let blocks = apply(data);
  const before = wrong(base);
  const problem = wrong(blocks);
  const gone = dropped(blocks);
  if ((problem && problem !== before) || gone.length) {
    const fix = [
      problem && problem !== before ? `It can't be used: ${problem}` : "",
      gone.length ? `These lines were there before and have changed or gone, leaving the message shorter:\n${gone.join("\n")}\nPut back every one the comment didn't ask you to take out or change.` : "",
    ].filter(Boolean);
    ({ data, error } = await generateCampaignJson<Answer>({ system, user: `${ask}\n\n## Your last try\n\n${JSON.stringify(data)}\n\n${fix.join("\n\n")}\n\nReturn the JSON again, every changed message in full.`, maxTokens, writing: true }));
    blocks = apply(data);
    const still = wrong(blocks);
    if (!data || (still && still !== before)) throw new Error(`Ava's change didn't fit, so nothing was changed. ${still ?? ""}`.trim());
  }
  const was = base.flatMap((b, i) => {
    const now = blocks[i];
    return b.type === "message" && now.type === "message" && now.body !== b.body ? [{ key, label: b.label ?? "", body: b.body }] : [];
  });
  const reply = data?.reply?.trim() || (was.length ? "Changed." : "I didn't change anything. Tell me which message you mean?");
  if (was.length) await saveChanged({ coachId, scope, key, blocks, was, note, userId, campaignId: waiting ? undefined : opts.campaignId });
  await add({ coachId, jobKey: scope, kind: "ava", body: reply, payload: { job: spec.id, changed: was.length > 0 }, createdBy: null });
}

/** Put the changed part into the page's open draft, read again now: the other campaign on it may have moved while Ava was writing. */
async function saveChanged(opts: { coachId: string; scope: string; key: string; blocks: BlueprintBlock[]; was: { key: string; label: string; body: string }[]; note: string; userId: string | null; campaignId?: string }): Promise<void> {
  const open = await openOf(opts.coachId, opts.scope, "draft");
  const section: DraftSection = { key: opts.key, title: sectionByKey(opts.key)?.section.title ?? opts.key, blocks: opts.blocks, drafted_at: new Date().toISOString() };
  const sections = open?.payload.sections ?? [];
  const linked = open?.payload.campaign ?? opts.campaignId;
  const campaign = opts.key === CONNECT_KEY ? await placeConnect(opts.coachId, [section], linked) : open?.payload.campaign;
  const payload = {
    ...(open?.payload ?? {}),
    campaign,
    sections: sections.some((s) => s.key === opts.key) ? sections.map((s) => (s.key === opts.key ? section : s)) : [...sections, section],
    version: (open?.payload.version ?? 0) + 1,
    changes: opts.note,
    was: [...(open?.payload.was ?? []).filter((w) => w.key !== opts.key), ...opts.was],
  };
  if (!open) {
    await add({ coachId: opts.coachId, jobKey: opts.scope, kind: "draft", payload, status: "open", edited: true, createdBy: opts.userId });
    return;
  }
  // Marked edited, so Ava's own runs never write over what BCA asked for.
  const { data, error } = await supabaseAdmin.from("launch_job_activity").update({ payload, edited: true }).eq("id", open.id).eq("status", "open").select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("This draft was closed while Ava was changing it. Try again.");
}
