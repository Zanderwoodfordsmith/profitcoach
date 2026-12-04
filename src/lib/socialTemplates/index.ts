/**
 * The social template library (job 337): every post, carousel and story design, grouped the way
 * coaches pick them. Designs live in designs.js (HTML at true size) and brand.tsx (designs built
 * on the app's own graphics: the 9-step snake, pillar hexagons, levels, BOSS wheel).
 */
import type { ReactNode } from "react";
import { DESIGNS, FIELD_OVERRIDES, FIELD_SPEC } from "./designs.js";
import { BRAND_TEMPLATES } from "./brand";

export type FieldKind = "text" | "long" | "lines" | "select";
export type TemplateField = {
  key: string;
  label: string;
  kind: FieldKind;
  default: string;
  options?: [string, string][];
  placeholder?: string;
  /** For a choice: picking an option also fills these fields (field key → option → words). */
  fills?: Record<string, Record<string, string>>;
};
export type FieldValues = Record<string, string>;

/** Coach details as the designs print them. Text is already safe for HTML. */
export type SocialCoach = {
  name: string;
  first: string;
  role: string;
  link: string;
  avatar: string;
  cut: string | null;
};

export type Family = "Classic" | "Clean" | "Native" | "Brand graphics" | "Carousel" | "Story";
export const FAMILIES: { id: Family; label: string; hint: string }[] = [
  { id: "Classic", label: "Classic", hint: "Navy bands, big type, the 5 / 3 / 9" },
  { id: "Clean", label: "Clean", hint: "Frameworks on light grey, signed by you" },
  { id: "Native", label: "Native", hint: "Looks like a phone, a desk or a note" },
  { id: "Brand graphics", label: "Brand graphics", hint: "The 9 steps, pillars, levels and BOSS wheel" },
  { id: "Carousel", label: "Carousels", hint: "Several slides, posted as a PDF" },
  { id: "Story", label: "Stories and reels", hint: "Tall 9:16, to download" },
];

export type Slide = {
  id: string;
  title: string;
  html?: (c: SocialCoach, v: FieldValues) => string;
  render?: (c: SocialCoach, v: FieldValues) => ReactNode;
  when?: (v: FieldValues) => boolean;
};

export type SocialTemplate = {
  id: string;
  code: string;
  family: Family;
  name: string;
  w: number;
  h: number;
  fields: TemplateField[];
  slides: Slide[];
  /** LinkedIn takes square, portrait and landscape images, and carousels as a PDF. */
  linkedin: boolean;
};

type RawDesign = { id: string; family: string; title: string; w: number; h: number; body: (c: SocialCoach, v: FieldValues) => string };

/** Codes match the design canvas, so "A9" means the same thing everywhere. */
const CODES: Record<string, string> = {
  "classic-level": "A1", "classic-pillar": "A2", "classic-number": "A3", "classic-score": "A4", "classic-quote": "A5", "classic-win": "A6",
  "classic-event-square": "A7", "classic-event-wide": "A8", "classic-beforeafter": "A9", "classic-step": "A10", "classic-tip": "A11",
  "classic-question": "A12", "classic-guide": "A13", "classic-countdown": "A14", "classic-replay": "A15", "classic-thumb": "A16",
  "clean-levels": "B1", "clean-layers": "B2", "clean-shifts": "B3", "clean-quadrant": "B4", "clean-funnel": "B5", "clean-checklist": "B6",
  "clean-venn": "B7", "clean-timeline": "B8", "clean-pyramid": "B9", "clean-compare": "B10", "clean-loop": "B11", "clean-gap": "B12",
  "native-text-light": "C1", "native-text-dark": "C2", "native-paper": "C3", "native-notes": "C4", "native-messages": "C5",
  "native-stickies": "C6", "native-search": "C7", "native-index": "C8", "native-poster": "C9", "native-calendar": "C10",
  "native-receipt": "C11", "native-polaroid": "C12",
  "car-levels": "D", "car-myths": "E", "car-pillars": "G", "car-thread": "H",
  "story-reel": "F1", "story-poll": "F2", "story-link": "F3", "story-thisorthat": "F4", "story-countdown": "F5", "story-quote": "F6", "story-reel-text": "F7",
};
const CAROUSEL_NAMES: Record<string, string> = {
  "car-levels": "The 5 levels (7 slides)",
  "car-myths": "3 profit myths (6 slides)",
  "car-pillars": "The 3 pillars (6 slides)",
  "car-thread": "Text-post thread (up to 9 slides)",
};

const spec = FIELD_SPEC as Record<string, TemplateField[]>;
const overrides = FIELD_OVERRIDES as Record<string, TemplateField[]>;

function dedupe(fields: TemplateField[]): TemplateField[] {
  const seen = new Set<string>();
  return fields.filter((f) => (seen.has(f.key) ? false : (seen.add(f.key), true)));
}

function fromDesigns(): SocialTemplate[] {
  const out: SocialTemplate[] = [];
  const carousels = new Map<string, SocialTemplate>();
  for (const d of DESIGNS as RawDesign[]) {
    const slideMatch = d.id.match(/^(car-[a-z]+)-(\d+)$/);
    if (slideMatch) {
      const group = slideMatch[1];
      const n = Number(slideMatch[2]);
      let t = carousels.get(group);
      if (!t) {
        t = { id: group, code: CODES[group] ?? "", family: "Carousel", name: CAROUSEL_NAMES[group] ?? group, w: d.w, h: d.h, fields: [], slides: [], linkedin: true };
        carousels.set(group, t);
        out.push(t);
      }
      t.fields = dedupe([...t.fields, ...(overrides[d.id] ?? []), ...(spec[d.id] ?? [])]);
      t.slides.push({
        id: d.id,
        title: d.title,
        html: d.body,
        when: group === "car-thread" ? (v) => (v.posts ?? "").split("\n").filter((x) => x.trim()).length >= n : undefined,
      });
      continue;
    }
    const family: Family = d.family === "Story and reel" ? "Story" : (d.family as Family);
    out.push({
      id: d.id,
      code: CODES[d.id] ?? "",
      family,
      name: d.title,
      w: d.w,
      h: d.h,
      fields: dedupe([...(overrides[d.id] ?? []), ...(spec[d.id] ?? [])]),
      slides: [{ id: d.id, title: d.title, html: d.body }],
      linkedin: family !== "Story" && !(d.w === 1280 && d.h === 720),
    });
  }
  return out;
}

const codeOrder = (code: string) => {
  const m = code.match(/^([A-Z])(\d*)$/);
  return m ? m[1].charCodeAt(0) * 100 + Number(m[2] || 0) : 99999;
};

export const SOCIAL_TEMPLATES: SocialTemplate[] = [...fromDesigns(), ...BRAND_TEMPLATES].sort((a, b) => codeOrder(a.code) - codeOrder(b.code));

export function templateById(id: string): SocialTemplate | undefined {
  return SOCIAL_TEMPLATES.find((t) => t.id === id);
}

export function defaultValues(t: SocialTemplate): FieldValues {
  return Object.fromEntries(t.fields.map((f) => [f.key, f.default]));
}

/** The slides a template shows with these values (a thread grows with its posts). */
export function activeSlides(t: SocialTemplate, v: FieldValues): Slide[] {
  return t.slides.filter((s) => !s.when || s.when(v));
}

export function sizeLabel(t: SocialTemplate): string {
  if (t.w === t.h) return "Square";
  if (t.h === 1920) return "Story 9:16";
  if (t.h === 1350) return "Portrait 4:5";
  if (t.w === 1280) return "YouTube";
  return "Landscape";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Coach details for the designs, with the text made safe for HTML. */
export function socialCoach(input: { name?: string | null; first?: string | null; role?: string | null; link?: string | null; avatar?: string | null; cut?: string | null }): SocialCoach {
  const name = (input.name || "Your name").trim();
  return {
    name: esc(name),
    first: esc((input.first || name.split(" ")[0] || "").trim()),
    role: esc((input.role || "Profit Coach").trim()),
    link: esc((input.link || "theprofitcoach.com/score/your-link").trim()),
    avatar: input.avatar || "/social-templates/no-photo.svg",
    cut: input.cut || null,
  };
}
