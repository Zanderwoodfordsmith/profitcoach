import fs from "node:fs";
import path from "node:path";
import { cache } from "react";

/** Case studies are Markdown files with simple `key: "value"` frontmatter. */
type Doc = { meta: Record<string, string>; body: string };

const ROOT = path.join(process.cwd(), "content", "summit");

function parse(raw: string): Doc {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const m = line.match(/^([A-Za-z]+):\s*"?(.*?)"?\s*$/);
    if (m) meta[m[1]] = m[2];
  }
  return { meta, body: match[2].trim() };
}

function readDir(dir: string): Doc[] {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .map((f) => parse(fs.readFileSync(path.join(full, f), "utf8")));
}

export type CaseStudy = {
  slug: string;
  title: string;
  client: string;
  sector: string;
  status: string;
  figure: string;
  figureLabel: string;
  summary: string;
  timeframe: string;
  photo: string;
  /** Words on the photo in the case study lists; the figure when empty. */
  photoText: string;
  /** John's full case study PDF, when he has one. */
  pdf: string;
  order: number;
  confirm: string;
  body: string;
};

export const getCaseStudies = cache((): CaseStudy[] =>
  readDir("case-studies")
    .filter((d) => d.meta.slug && d.meta.title)
    .map(({ meta, body }) => ({
      slug: meta.slug,
      title: meta.title,
      client: meta.client || "",
      sector: meta.sector || "",
      status: meta.status || "",
      figure: meta.figure || "",
      figureLabel: meta.figureLabel || "",
      summary: meta.summary || "",
      timeframe: meta.timeframe || "",
      photo: meta.photo || "",
      photoText: meta.photoText || meta.figure || "",
      pdf: meta.pdf || "",
      order: Number(meta.order) || 99,
      confirm: meta.confirm || "",
      body,
    }))
    .sort((a, b) => a.order - b.order)
);

export const getCaseStudy = (slug: string) => getCaseStudies().find((c) => c.slug === slug) ?? null;

/** Splits a case study body into its H2 sections, keyed by heading. */
export function sections(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = body.split(/^## /m);
  for (const part of parts.slice(1)) {
    const nl = part.indexOf("\n");
    out[part.slice(0, nl).trim()] = part.slice(nl + 1).trim();
  }
  return out;
}

/** "- **57 to 40** people for the same output" becomes a figure and its line. */
export function glance(md: string) {
  return md
    .split("\n")
    .map((l) => l.replace(/^[-*]\s+/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^\*\*(.+?)\*\*\s*[:,-]?\s*(.*)$/);
      return m ? { figure: m[1], text: m[2] } : { figure: "", text: l.replace(/\*\*/g, "") };
    });
}
