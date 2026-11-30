import { withOpenDrafts } from "@/lib/launch/drafts";
import { sanitizeBuiltSections } from "@/lib/practiceKnowledge/blocks";
import { ensurePracticeKnowledge } from "@/lib/practiceKnowledge/store";
import type { BuiltSection, PracticeKnowledgeRow } from "@/lib/practiceKnowledge/types";

import type { AgentToolContext } from "../types";
import { coachOf } from "./util";

/**
 * The coach's Blueprint for Ava to read. For admins it includes Ava's open
 * launch drafts that haven't been released yet (marked with isDraft); coaches
 * only see saved work. Never use this to save: it's a read view.
 */
export async function readableBlueprint(ctx: AgentToolContext): Promise<PracticeKnowledgeRow> {
  const coach = coachOf(ctx);
  const row = await ensurePracticeKnowledge(coach.id);
  if (ctx.mode !== "admin") return row;
  const withDrafts = await withOpenDrafts(coach.id, row);
  return { ...withDrafts, built_sections: sanitizeBuiltSections(withDrafts.built_sections) };
}

/** A section that is Ava's unreleased launch draft (overlayDrafts marks them model "draft"). */
export function isDraft(section: BuiltSection | null | undefined): boolean {
  return section?.model === "draft";
}
