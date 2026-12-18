import { PROSPECT_STATUS_LABELS, type ProspectStatusValue } from "@/lib/prospectStatus";

/** The stages Add to Pipeline offers on Contacts (job 462). */
export const PIPELINE_ADD_STAGES = [
  "replied",
  "interested",
  "booked",
  "follow_up",
] as const satisfies readonly ProspectStatusValue[];

export type PipelineAddStage = (typeof PIPELINE_ADD_STAGES)[number];

/** Pipeline is the people you are talking to, so a whole list can't go in at once. */
export const MAX_PIPELINE_ADD = 200;

export function asPipelineAddStage(value: unknown): PipelineAddStage | null {
  return typeof value === "string" &&
    (PIPELINE_ADD_STAGES as readonly string[]).includes(value)
    ? (value as PipelineAddStage)
    : null;
}

export function pipelineAddStageLabel(stage: PipelineAddStage): string {
  return PROSPECT_STATUS_LABELS[stage];
}

/** What the coach reads after Add to Pipeline. */
export function pipelineAddNotice(
  stage: PipelineAddStage,
  result: { added: number; already: number; skipped: number }
): string {
  const parts: string[] = [];
  if (result.added > 0) {
    parts.push(
      `${result.added.toLocaleString()} added to Pipeline as ${pipelineAddStageLabel(stage)}.`
    );
  }
  if (result.already > 0) {
    parts.push(
      result.already === 1
        ? "1 was already in Pipeline, so their stage stays as it is."
        : `${result.already.toLocaleString()} were already in Pipeline, so their stage stays as it is.`
    );
  }
  if (result.skipped > 0) {
    parts.push(
      `${result.skipped.toLocaleString()} left out: no LinkedIn profile, email or phone.`
    );
  }
  return parts.join(" ") || "Nobody was added.";
}
