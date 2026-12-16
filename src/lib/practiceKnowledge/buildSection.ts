import { WRITING_MODEL } from "@/lib/anthropicModel";
import { generateCampaignJson } from "@/lib/firstCampaign/generateJson";
import {
  buildLibraryContextText,
  buildVocabularyText,
  findLibraryMatch,
  loadCoachLinkedInSummary,
} from "@/lib/firstCampaign/loadCoachContext";
import { templateFillIns } from "@/lib/campaigns/connectionNote";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { sectionByKey } from "./blueprint";
import { blocksToMarkdown, sanitizeBlocks } from "./blocks";
import { ensureCoachLinkedIn, type CoachLinkedIn } from "./coachLinkedIn";
import { fitConnectionNote } from "./connectionNote";
import { listOnboardingTranscripts, onboardingTranscriptText } from "./ingestOnboarding";
import { copyCheckPrompt } from "@/lib/copywritingMethod";
import { loadBcaRules, rulesPrompt } from "./bcaRules";
import { SECTION_SKILLS, skillSystemPrompt, skillUserPrompt, writerContract } from "./skills";
import { listValue } from "./sourced";
import {
  ensurePracticeKnowledge,
  getLatestDecisionRecord,
  getLatestIntakeSession,
  saveBuiltSection,
} from "./store";
import type { BlueprintBlock, DecisionRecordPayload, PracticeKnowledgeRow } from "./types";

function decisionText(payload: DecisionRecordPayload | null | undefined): string {
  if (!payload) return "";
  return Object.entries(payload)
    .filter(([, v]) => String(v ?? "").trim())
    .map(([k, v]) => `${k.replaceAll("_", " ")}: ${v}`)
    .join("\n");
}

/** The industry to pull library pains and vocabulary for. Locked choices first. */
function focusIndustry(row: PracticeKnowledgeRow, decision: DecisionRecordPayload | null): string {
  return (
    decision?.target_market?.trim() ||
    row.report_payload?.market_hypotheses?.[0]?.industry?.trim() ||
    listValue(row.payload.market.industries_credibility)[0] ||
    listValue(row.payload.market.industries_worked)[0] ||
    ""
  );
}

export function isBuildableSection(key: string): boolean {
  // Sections on hidden pages keep their skill but are not written.
  return Boolean(SECTION_SKILLS[key] && sectionByKey(key));
}

/**
 * Everything one writer is sent for one coach, exactly as the build sends it.
 * The admin flow map shows this so the prompts can be read and improved.
 * Pass `existing` to read without creating a Blueprint row.
 */
export async function sectionPrompt(
  coachId: string,
  key: string,
  existing?: PracticeKnowledgeRow
): Promise<{ row: PracticeKnowledgeRow; system: string; user: string; maxTokens: number }> {
  const method = skillSystemPrompt(key);
  if (!method) throw new Error("That section is not one we write.");
  // BCA's general rules from checking launches. A failed read never stops the writing.
  const rules = await loadBcaRules().then((text) => rulesPrompt(text, key)).catch((err) => {
    console.error("bca rules:", err instanceof Error ? err.message : err);
    return "";
  });
  const system = rules ? `${method}\n\n---\n\n${rules}` : method;

  const [row, linkedin, session, decisionRow, profile, onboarding] = await Promise.all([
    existing ?? ensurePracticeKnowledge(coachId),
    loadCoachLinkedInSummary(coachId),
    getLatestIntakeSession(coachId),
    getLatestDecisionRecord(coachId).catch(() => null),
    supabaseAdmin.from("profiles").select("full_name").eq("id", coachId).maybeSingle(),
    listOnboardingTranscripts(coachId).catch(() => []),
  ]);
  const decision = decisionRow?.payload ?? null;
  const industry = focusIndustry(row, decision);
  const libraryRow = industry ? await findLibraryMatch(industry).catch(() => null) : null;
  const library = [buildLibraryContextText(libraryRow), buildVocabularyText(libraryRow)]
    .filter(Boolean)
    .join("\n\n");

  const user = skillUserPrompt({
    key,
    row,
    coachName: (profile.data?.full_name as string | null) || "the coach",
    linkedinSummary: linkedin.summary,
    turns: session?.turns ?? [],
    decision: decisionText(decision),
    library,
    onboardingTranscript: onboardingTranscriptText(onboarding),
  });
  return { row, system, user, maxTokens: SECTION_SKILLS[key].maxTokens ?? 4096 };
}

/** Campaigns the app sends word for word: nobody fills in a [blank] first. */
const SENT_AS_WRITTEN = new Set(["campaigns:messaging", "campaigns:conversation"]);

/** The [blanks] still in the messages of a section. */
export function messageBlanks(blocks: BlueprintBlock[]): string[] {
  return [...new Set(blocks.flatMap((b) => (b.type === "message" ? templateFillIns(b.body) : [])))];
}

/**
 * The model call and the fixes that follow it, without saving. The evals run
 * exactly this, so what they score is what a coach would get.
 */
export async function writeSectionBlocks(
  key: string,
  prompt: { system: string; user: string; maxTokens: number }
): Promise<{ blocks: BlueprintBlock[]; error?: string }> {
  const { data, error } = await generateCampaignJson<{ blocks?: unknown }>({ ...prompt, writing: true });
  let blocks = sanitizeBlocks(data?.blocks);
  // Campaigns reach owners, so they get the check pass. A failed check keeps the first draft.
  // One with no messages is Ava saying there isn't enough to write it from: nothing to check.
  if (blocks.some((b) => b.type === "message") && key.startsWith("campaigns:")) {
    const checked = await generateCampaignJson<{ blocks?: unknown }>({
      ...prompt,
      writing: true,
      user: copyCheckPrompt(prompt.user, blocksToMarkdown(blocks), { blanks: !SENT_AS_WRITTEN.has(key) }),
    });
    const fixed = sanitizeBlocks(checked.data?.blocks);
    if (fixed.length) blocks = fixed;
  }
  // A blank left in a message would go out as it is, so it gets one more go without them.
  const blanks = SENT_AS_WRITTEN.has(key) ? messageBlanks(blocks) : [];
  if (blanks.length) {
    const filled = await generateCampaignJson<{ blocks?: unknown }>({
      ...prompt,
      writing: true,
      user: [
        prompt.user,
        `## Your draft\n\n${blocksToMarkdown(blocks).slice(0, 14_000)}`,
        `## Take out the blanks\nThese messages are sent exactly as written, and they still have blanks in them: ${blanks.join(", ")}. Rewrite each line that has one using only what the record above says: another real result, or the same one said in words. Never make up a figure, and leave nothing in square brackets. Keep every other line word for word. Return the whole section in the same JSON format, and nothing else.`,
      ].join("\n\n"),
    });
    const whole = sanitizeBlocks(filled.data?.blocks);
    if (whole.length && messageBlanks(whole).length < blanks.length) blocks = whole;
  }
  return { blocks: blocks.length ? await fitConnectionNote(key, blocks) : blocks, error };
}

/** What a writer is told when the person asked for changes to a draft. */
export function changesText(changes: string, base: BlueprintBlock[] | null): string {
  return [
    `## Changes asked for\n\n${changes.trim().slice(0, 2_000)}`,
    "Make these changes. They are notes on the writing. A new fact (a number, a client, a result, a year) only goes in if it is already in what they told us above. Otherwise keep the placeholder.",
    base?.length ? `## The draft to change\n\n${blocksToMarkdown(base).slice(0, 12_000)}` : "",
    "Write the changed section now. Return only the JSON object.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * A draft of one "We build" section, not saved. A writer that reads LinkedIn
 * gets it imported first when we can find the coach's address. The page's
 * build and Ava both write through here, so they read the same things.
 */
export async function draftSection(
  coachId: string,
  key: string,
  opts?: { changes?: string | null; base?: BlueprintBlock[] | null; linkedinUrl?: string | null; row?: PracticeKnowledgeRow }
): Promise<{ blocks: BlueprintBlock[]; linkedin: CoachLinkedIn | null }> {
  const linkedin = writerContract(key).sources.has("linkedin")
    ? await ensureCoachLinkedIn(coachId, { linkedinUrl: opts?.linkedinUrl })
    : null;
  const { system, user, maxTokens } = await sectionPrompt(coachId, key, opts?.row);
  const changes = opts?.changes?.trim();
  const { blocks, error } = await writeSectionBlocks(key, {
    system,
    user: changes ? `${user}\n\n${changesText(changes, opts?.base ?? null)}` : user,
    maxTokens,
  });
  if (!blocks.length) throw new Error(error || "The section came back empty. Try again.");
  return { blocks, linkedin };
}

/**
 * Write one "We build" section for a coach and save it. Used by the build
 * route and by admin scripts. Throws with a readable message on failure.
 */
export async function buildSection(coachId: string, key: string): Promise<PracticeKnowledgeRow> {
  const { blocks } = await draftSection(coachId, key);
  return saveBuiltSection({
    coachId,
    key,
    section: {
      blocks,
      generated_at: new Date().toISOString(),
      model: WRITING_MODEL,
      edited_at: null,
    },
  });
}
