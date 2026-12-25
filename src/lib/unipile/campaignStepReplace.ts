import {
  campaignStepAllowsVariants,
  campaignStepHasSendMode,
  campaignStepStoredSendMode,
  campaignStepStoresBody,
  isCampaignStepType,
  keepStepVariants,
  sanitizeMessageMediaPatch,
  sanitizeStepConfig,
  type CampaignStepMedia,
  type CampaignStepMediaKind,
  type CampaignStepType,
} from "@/lib/unipile/campaignStepTypes";
import { clampWaitHours } from "@/lib/unipile/waitDuration";

const STEP_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StepInput = {
  id?: string;
  position?: number;
  step_type: string;
  body?: string | null;
  wait_hours?: number | null;
  variants?: Array<{
    key: string;
    label?: string;
    body: string;
    media_kind?: CampaignStepMediaKind | null;
    media?: CampaignStepMedia | null;
  }> | null;
  send_mode?: "auto" | "remind" | null;
  fallback_hours?: number | null;
  fallback_body?: string | null;
  config?: Record<string, unknown> | null;
};

export type CleanedCampaignStep = {
  id?: string;
  position: number;
  step_type: CampaignStepType;
  body: string | null;
  wait_hours: number | null;
  variants: NonNullable<StepInput["variants"]>;
  send_mode: "auto" | "remind";
  fallback_hours: number | null;
  fallback_body: string | null;
  config: ReturnType<typeof sanitizeStepConfig>;
};

/** Sanitize steps for replace_linkedin_campaign_steps. Positions are 0..n. */
export function cleanCampaignStepsForSave(
  steps: StepInput[]
): CleanedCampaignStep[] {
  const seenIds = new Set<string>();
  const cleaned: CleanedCampaignStep[] = [];
  for (const s of steps) {
    if (!isCampaignStepType(s.step_type)) continue;
    const sendMode = campaignStepStoredSendMode(s.step_type, s.send_mode);
    const fallbackHours =
      sendMode === "remind" && campaignStepHasSendMode(s.step_type) && s.fallback_hours != null
        ? Math.max(1, Math.min(720, Number(s.fallback_hours)))
        : null;
    const rawId = typeof s.id === "string" ? s.id.trim() : "";
    const idKey = rawId.toLowerCase();
    const id =
      STEP_ID_RE.test(rawId) && !seenIds.has(idKey) ? rawId : undefined;
    if (id) seenIds.add(idKey);
    cleaned.push({
      ...(id ? { id } : {}),
      position: cleaned.length,
      step_type: s.step_type,
      body: campaignStepStoresBody(s.step_type)
        ? (s.body ?? "").slice(0, 16000)
        : null,
      wait_hours:
        s.step_type === "wait"
          ? clampWaitHours(Number(s.wait_hours ?? 24))
          : null,
      variants:
        campaignStepAllowsVariants(s.step_type) &&
        Array.isArray(s.variants) &&
        s.variants.length
          ? keepStepVariants(
              s.variants
                .filter((v) => v?.key)
                .map((v) => {
                  const media = sanitizeMessageMediaPatch({
                    media_kind: v.media_kind,
                    media: v.media,
                  });
                  return {
                    key: String(v.key).slice(0, 32),
                    label: v.label
                      ? String(v.label).slice(0, 120)
                      : undefined,
                    body: String(v.body ?? "").slice(0, 16000),
                    media_kind: media.media_kind,
                    media: media.media,
                  };
                })
            )
          : [],
      send_mode: sendMode,
      fallback_hours: fallbackHours,
      fallback_body:
        sendMode === "remind" && s.fallback_body
          ? String(s.fallback_body).slice(0, 16000)
          : null,
      config: sanitizeStepConfig(s.step_type, s.config),
    });
  }
  return cleaned;
}

type ExistingStep = {
  id: string;
  step_type: string;
  body?: string | null;
  wait_hours?: number | string | null;
};

/**
 * Ava and templates write a whole sequence without step ids. Saved like that,
 * every step is new and the old ones take their send records with them, so
 * changing one word cleared a coach's sent counts (Octave, SUP-0909). Give each
 * step the id of the one it replaces: the same step word for word first, then
 * the next one of its type. Steps that already carry ids come from the editor,
 * which knows which are new, so those are left alone.
 */
export function reuseStepIds(
  steps: CleanedCampaignStep[],
  existing: ExistingStep[]
): CleanedCampaignStep[] {
  if (steps.some((s) => s.id)) return steps;
  const left = [...existing];
  const take = (match: (old: ExistingStep) => boolean) => {
    const i = left.findIndex(match);
    return i < 0 ? undefined : left.splice(i, 1)[0]!.id;
  };
  const ids = steps.map((s) =>
    take(
      (old) =>
        old.step_type === s.step_type &&
        (old.body ?? "") === (s.body ?? "") &&
        Number(old.wait_hours ?? 0) === Number(s.wait_hours ?? 0)
    )
  );
  return steps.map((s, i) => {
    const id = ids[i] ?? take((old) => old.step_type === s.step_type);
    return id ? { ...s, id } : s;
  });
}

/** Steps this save switches from "You send this yourself" to automatic. Calls always wait for the coach. */
export function stepIdsNowAuto(
  cleaned: Array<{ id?: string; step_type: string; send_mode: "auto" | "remind" }>,
  oldSteps: Array<{ id: string; send_mode?: string | null }>
): string[] {
  return cleaned
    .filter(
      (s) =>
        s.step_type !== "call" &&
        s.send_mode === "auto" &&
        oldSteps.some((old) => old.id === s.id && old.send_mode === "remind")
    )
    .map((s) => s.id as string);
}
