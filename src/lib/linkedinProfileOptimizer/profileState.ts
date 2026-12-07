import type { ProfileOptimizerDraft } from "./types";

/**
 * Where the coach's new LinkedIn profile is (7 Dec). Written: waiting for them
 * to put it up (Coach review). Copied: they copied the headline and the About.
 * Up: ticked "I've done it". Null until it's written. Browser-safe.
 */
export type LinkedInProfileState = "written" | "copied" | "up";

export function linkedInProfileState(draft: ProfileOptimizerDraft, up: boolean): LinkedInProfileState | null {
  if (!draft.headline && !draft.about) return null;
  if (up) return "up";
  const copied = (!draft.headline || draft.copiedAt?.headline) && (!draft.about || draft.copiedAt?.about);
  return copied ? "copied" : "written";
}
