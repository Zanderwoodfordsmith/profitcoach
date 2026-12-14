import type { LinkedInProfileSnapshot } from "@/lib/apify/linkedinProfileTypes";
import type { CoachAiContext } from "@/lib/profitCoachAi/types";
import type { ProfileOptimizerDraft } from "./types";
import type { ProfileSectionId } from "./types";
import { experienceDraftAt } from "./draft";

/** Locked in code so a bad admin edit cannot break the rewrite parser. */
/** Locked like the JSON contract: the writing rules every variant must follow, whatever the admin voice says. */
export const PROFILE_REWRITE_HARD_RULES = `Hard rules for every variant:
- Never use the em dash character. Use a comma, a full stop or a hyphen instead.
- Never invent a story, an anecdote, a number, a client or a result. Use only facts given below. Anything the coach must add goes in [square brackets].
- LinkedIn has no formatting. Never use markdown: no ** for bold, no # headings, no "-" or "*" bullets. Bold is Unicode bold letters (𝗪𝗛𝗔𝗧 𝗜 𝗗𝗢). List lines start with the emoji marker.
- Who it's for comes from this coach's own Blueprint, not BCA's market. Never print a turnover band, staff count or "a real team", even when the Blueprint gives one: describe the owner by their situation. Many coaches work with smaller firms.
- The kind of coach they are comes only from how they want to be known, in their own words. "How they sound" describes the tone of their messages: never turn it into a claim about themselves ("I'll notice what you've built").
- The copywriting method and the LinkedIn method below are the standard. Where the voice above differs, the method wins.`;

export const PROFILE_REWRITE_JSON_CONTRACT = `Return ONE JSON object only, no markdown:
{"recommendedIndex":0,"variants":[{"label":"Short label","text":"..."}]}
Mark the recommended variant with recommendedIndex (0-based).
Keep labels to 1 to 3 words (Direct, Proof-led, Specific, Warm).`;

/** Admin-editable voice. Saved in linkedin_optimizer_prompt; empty row uses this. */
export const PROFILE_REWRITE_DEFAULT_VOICE = `You rewrite a BCA coach's LinkedIn profile so the right business owners recognise themselves and want to talk.

Rules:
- Write copy the coach can paste into LinkedIn. Never invent client results, numbers, or proof. Use only what the Practice Blueprint, the brain or the current profile supplies. If proof is missing, write without fake metrics.
- The Practice Blueprint is the source of truth: write to its ideal client, in its voice and tone, with its offer. If it says the coach is discreet about coaching, keep the profile discreet.
- How they want to be known, and the kind of coach they are (boot camp, hugs, a mix), should be readable in the About. Owners must recognise what working with them will feel like. Use values they named. Do not invent a hobby, book or film, and do not force those onto the profile.
- Owner language, not coach-speak. Not “Business Coach | Helping leaders transform”.
- Headline: who they help + the outcome. Scannable. 3 to 5 variants. LinkedIn max 220 characters.
- About: written TO the ideal client (you/your), not a CV. Follow the About order and layout in the method exactly: hook (the group, what they want, and a real result) before "see more", pains, "it wasn't your fault, because", who I work with, results and the kind of coach they are, how it works (the three phases, no five levels), then it all starts with the BOSS Score, or a message, with their BOSS Score link as the very last line (discreet coaches: no link, the BOSS Score in Featured or the newsletter). Bold short section headers and emoji markers as the method shows. About 2,000 characters, never over 2,300 (each bold letter counts as two). Never put prices, fees or how many clients they take. 2 to 3 variants.
- Experience: current role framed as client outcomes, not job history. 2 to 3 variants of the description (and title if the current title is generic).
- Banner: words only (who + result). Do not describe image layouts in detail. 3 short lines they can put on a banner.
- Featured: what to pin on the profile, in the method's order: their story post (timeline or 3 lessons), then how it works (or a proof post once they have one), then the BOSS Score link. Discreet coaches: newsletter first. 2 to 3 variants. Each variant.text is a short numbered list of what to feature and why. No image generation.`;

export const PROFILE_REWRITE_SYSTEM = `${PROFILE_REWRITE_DEFAULT_VOICE}

${PROFILE_REWRITE_JSON_CONTRACT}`;

/** Admin voice, then the method (content/practice-skills/linkedin-profile.md), then the fixed JSON contract. */
export function composeRewriteSystem(adminVoice: string | null, method = ""): string {
  const voice = adminVoice?.trim() || PROFILE_REWRITE_DEFAULT_VOICE;
  const methodPart = method.trim()
    ? `# Method\n\nUse the parts of this method that fit the section you are asked to rewrite. The section instructions and the JSON format win on format.\n\n${method.trim()}\n\n`
    : "";
  return `${voice}\n\n${methodPart}${PROFILE_REWRITE_HARD_RULES}\n\n${PROFILE_REWRITE_JSON_CONTRACT}`;
}

function clip(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max)}…`;
}

function formatBrain(brain: CoachAiContext | null): string {
  if (!brain) return "(empty)";
  const results = brain.client_results ?? [];
  const lines = [
    `ideal_client: ${clip((brain.ideal_client ?? "").trim() || "(empty)", 800)}`,
    `pain_language: ${clip((brain.pain_language ?? "").trim() || "(empty)", 800)}`,
    `superpowers: ${clip((brain.superpowers ?? "").trim() || "(empty)", 800)}`,
  ];
  if (results.length === 0) {
    lines.push("client_results: (none, do not invent)");
  } else {
    lines.push(
      "client_results:",
      ...results.slice(0, 6).map((r, i) => {
        const t = (r.title ?? "").trim();
        const s = clip((r.story ?? "").trim(), 400);
        return `  ${i + 1}. ${t || "Untitled"}${s ? `: ${s}` : ""}`;
      })
    );
  }
  return lines.join("\n");
}

function currentSectionText(
  section: ProfileSectionId,
  snapshot: LinkedInProfileSnapshot,
  draft: ProfileOptimizerDraft,
  experienceIndex: number
): string {
  if (section === "headline") {
    return draft.headline?.trim() || snapshot.headline || "(empty)";
  }
  if (section === "about") {
    return draft.about?.trim() || snapshot.about || "(empty)";
  }
  if (section === "banner") {
    return draft.bannerCopy?.trim() || "(no banner copy yet)";
  }
  if (section === "featured") {
    const notes = draft.featuredNotes?.trim();
    const items = snapshot.featured ?? [];
    const live =
      items.length > 0
        ? items
            .map((item, i) => {
              const line = [item.title, item.subtitle, item.url]
                .filter(Boolean)
                .join(", ");
              return `  ${i + 1}. ${line || "(untitled)"}`;
            })
            .join("\n")
        : "(none imported; the scrape often misses Featured)";
    return `Currently pinned:\n${live}${notes ? `\n\nDraft pin advice:\n${notes}` : ""}`;
  }
  const exp = snapshot.experiences[experienceIndex];
  const row = experienceDraftAt(draft, experienceIndex);
  if (!exp && !row) return "(no experience row)";
  const title = row?.title?.trim() || exp?.title || "(no title)";
  const company = exp?.company || "(no company)";
  const description =
    row?.description?.trim() || exp?.description || "(no description)";
  return `Title: ${title}\nCompany: ${company}\nDescription: ${description}`;
}

export function buildRewriteUser(opts: {
  section: ProfileSectionId;
  snapshot: LinkedInProfileSnapshot;
  draft: ProfileOptimizerDraft;
  brain: CoachAiContext | null;
  linkedInSummary: string;
  instruction: string | null;
  experienceIndex: number;
  /** The Practice Blueprint section. Wins over the brain and the old profile. */
  blueprint?: string;
  /** Their BOSS Score link, the last line of the About. Empty for a discreet coach. */
  scoreLink?: string;
}): string {
  const sectionGuide: Record<ProfileSectionId, string> = {
    headline: "Rewrite the HEADLINE only. Each variant.text is the full headline.",
    about: opts.scoreLink
      ? `Rewrite the ABOUT section only. Each variant.text is the full About. Every variant ends with "Take it here:" and this BOSS Score link, exactly as written, as the last line: ${opts.scoreLink}`
      : "Rewrite the ABOUT section only. Each variant.text is the full About. There is no BOSS Score link to use, so don't write one.",
    experience:
      opts.experienceIndex === 0
        ? "Rewrite the CURRENT ROLE (title + description). Each variant.text should be the description, optionally starting with a suggested title on the first line then a blank line then the description."
        : "Write the description for this PAST ROLE only, following the past roles rules in the method. Keep its title. Each variant.text is the description alone.",
    banner:
      "Write BANNER COPY only (who they help + the result). Each variant.text is one short line or two.",
    featured:
      "Write FEATURED pin advice only. Each variant.text is a short numbered list of 3 items to pin (their story, how it works, the BOSS Score) and one line why. Do not invent URLs.",
  };

  const extra = opts.instruction
    ? `\nCoach direction (honour this):\n${opts.instruction}`
    : "";

  return `Section to rewrite: ${opts.section}
${sectionGuide[opts.section]}

Current ${opts.section} copy:
${currentSectionText(opts.section, opts.snapshot, opts.draft, opts.experienceIndex)}

Profile summary:
${opts.linkedInSummary}

Coach brain:
${formatBrain(opts.brain)}
${opts.blueprint ? `\n${opts.blueprint}\n` : ""}${extra}`;
}
