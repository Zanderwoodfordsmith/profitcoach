"use client";

/**
 * Shared pieces for the social designs (job 337): one frame at true size, a scaled copy for
 * previews, which words show on which slide, and making the PNG / PDF files.
 */
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { activeSlides, type FieldValues, type Slide, type SocialCoach, type SocialTemplate, type TemplateField } from "@/lib/socialTemplates";
import { TEMPLATE_CSS } from "@/lib/socialTemplates/designs.js";
import { frameToPng, pngsToPdf } from "@/lib/socialTemplates/exportImage";

/** One design at its true size. Scale it with a parent, never the frame itself. */
export function Frame({ t, slide, coach, values, frameRef }: { t: SocialTemplate; slide: Slide; coach: SocialCoach; values: FieldValues; frameRef?: (el: HTMLDivElement | null) => void }) {
  return (
    <div ref={frameRef} style={{ position: "relative", width: t.w, height: t.h, overflow: "hidden", background: "#fff" }}>
      {slide.render ? (
        slide.render(coach, values)
      ) : (
        <div className="stpl" style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: slide.html ? slide.html(coach, values) : "" }} />
      )}
    </div>
  );
}

export function Scaled({ t, width, children, interactive }: { t: SocialTemplate; width: number; children: React.ReactNode; interactive?: boolean }) {
  const k = width / t.w;
  return (
    <div style={{ width, height: t.h * k, overflow: "hidden", position: "relative" }}>
      <div style={{ transform: `scale(${k})`, transformOrigin: "0 0", width: t.w, height: t.h, pointerEvents: interactive ? "auto" : "none" }}>{children}</div>
    </div>
  );
}

export async function imagesReady(el: HTMLElement) {
  const imgs = Array.from(el.querySelectorAll("img"));
  await Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise<void>((r) => { img.onload = () => r(); img.onerror = () => r(); }))));
}

/** A value with the same shape but different words, so we can see where a field shows. */
function changed(f: TemplateField, v: string): string {
  if (f.kind === "select") return (f.options ?? []).map(([k]) => k).find((k) => k !== v) ?? `${v}x`;
  return swap(v);
}

/** A field shown on a slide. `lines` set = only those lines of a one-per-line field show here. */
export type SlideField = { field: TemplateField; lines?: number[] };

function swap(v: string): string {
  if (!v.trim()) return "Xq";
  const out = v.replace(/[A-Za-z]/g, (ch) => (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase())).replace(/\d/g, (d) => String((Number(d) + 1) % 10));
  return out === v ? `${v}x` : out;
}

/**
 * The fields whose words show on this slide. Drawn-in-code slides (brand graphics) are
 * one slide each, so they get every field. For a one-per-line field where each slide shows
 * one line (myths, thread posts), only that slide's lines are returned.
 */
export function fieldsOnSlide(t: SocialTemplate, slide: Slide, coach: SocialCoach, values: FieldValues): SlideField[] {
  if (!slide.html) return t.fields.map((field) => ({ field }));
  const html = slide.html;
  const base = html(coach, values);
  const differs = (next: FieldValues) => {
    try {
      return html(coach, next) !== base;
    } catch {
      return true;
    }
  };
  const out: SlideField[] = [];
  for (const f of t.fields) {
    const v = values[f.key] ?? f.default;
    if (!differs({ ...values, [f.key]: changed(f, v) })) continue;
    if (f.kind === "long" || f.kind === "lines") {
      const rows = v.split("\n");
      if (rows.length > 1) {
        const mine = rows.map((_, i) => i).filter((i) => differs({ ...values, [f.key]: rows.map((r, j) => (j === i ? swap(r) : r)).join("\n") }));
        if (mine.length && mine.length < rows.length) {
          out.push({ field: f, lines: mine });
          continue;
        }
      }
    }
    out.push({ field: f });
  }
  return out;
}

// ---------- Editing words on the slide itself ----------
// Each line (and each " | " part) of a field is wrapped in invisible markers before the design
// is drawn, then the markers become editable spans. A field only gets this when the design
// draws exactly the same thing with the markers stripped out; otherwise it keeps its box.

const M_OPEN = "";
const M_MID = "";
const M_CLOSE = "";
const MARK_RE = /([\d.]+)|/g;

function wrapValue(fi: number, v: string): string {
  return v
    .split("\n")
    .map((line, li) => {
      const parts = line.split("|");
      return parts
        .map((p, pi) => {
          const lead = p.match(/^\s*/)?.[0] ?? "";
          const tail = p.match(/\s*$/)?.[0] ?? "";
          return `${lead}${M_OPEN}${fi}.${li}.${pi}${M_MID}${p.trim()}${M_CLOSE}${tail}`;
        })
        .join("|");
    })
    .join("\n");
}

function insideTag(html: string): boolean {
  let i = html.indexOf(M_OPEN);
  while (i !== -1) {
    if (html.lastIndexOf("<", i) > html.lastIndexOf(">", i)) return true;
    i = html.indexOf(M_OPEN, i + 1);
  }
  return false;
}

/** The slide as an HTML string, for either kind of slide (HTML designs or brand graphics). */
function drawerFor(slide: Slide): ((c: SocialCoach, v: FieldValues) => string) | null {
  if (slide.html) return slide.html;
  const render = slide.render;
  if (render) return (c, v) => renderToStaticMarkup(<>{render(c, v)}</>);
  return null;
}

/** Which fields can be typed on this slide, and the values with their invisible markers. */
export function inlinePlan(t: SocialTemplate, slide: Slide, coach: SocialCoach, values: FieldValues): { wrapped: FieldValues; inline: Set<string> } {
  const inline = new Set<string>();
  const draw = drawerFor(slide);
  if (!draw) return { wrapped: values, inline };
  let plain: string;
  try {
    plain = draw(coach, values);
  } catch {
    return { wrapped: values, inline };
  }
  const wrapped: FieldValues = { ...values };
  t.fields.forEach((f, fi) => {
    if (f.kind === "select") return;
    const v = values[f.key] ?? f.default;
    if (!v.trim()) return;
    try {
      const html = draw(coach, { ...values, [f.key]: wrapValue(fi, v) });
      if (!html.includes(M_OPEN) || insideTag(html) || html.replace(MARK_RE, "") !== plain) return;
      wrapped[f.key] = wrapValue(fi, v);
      inline.add(f.key);
    } catch {
      /* not typeable on the slide */
    }
  });
  if (!inline.size) return { wrapped: values, inline };
  try {
    const html = draw(coach, wrapped);
    if (insideTag(html) || html.replace(MARK_RE, "") !== plain) return { wrapped: values, inline: new Set() };
  } catch {
    return { wrapped: values, inline: new Set() };
  }
  return { wrapped, inline };
}

const SPAN_OPEN = '<span data-ed="$1" contenteditable="plaintext-only" spellcheck="true">';

/** The slide's HTML with editable spans, and the keys of the fields edited on the slide. */
export function inlineSlideHtml(t: SocialTemplate, slide: Slide, coach: SocialCoach, values: FieldValues): { html: string; inline: Set<string> } {
  const { wrapped, inline } = inlinePlan(t, slide, coach, values);
  const html = slide.html ? slide.html(coach, wrapped) : "";
  return { html: html.replace(/\uE000([\d.]+)\uE001/g, SPAN_OPEN).replace(/\uE002/g, "</span>"), inline };
}

/** Turn the invisible markers inside a drawn slide into editable spans (brand graphics). */
export function markersToSpans(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n.nodeValue ?? "").includes(M_OPEN)) hits.push(n as Text);
  for (const node of hits) {
    const holder = document.createElement("span");
    holder.innerHTML = (node.nodeValue ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\uE000([\d.]+)\uE001/g, SPAN_OPEN)
      .replace(/\uE002/g, "</span>");
    node.replaceWith(...Array.from(holder.childNodes));
  }
}

/** Pick an option; fields it fills follow along unless the coach changed their words. */
export function applyChoice(t: SocialTemplate, values: FieldValues, key: string, next: string): FieldValues {
  const f = t.fields.find((x) => x.key === key);
  const out = { ...values, [key]: next };
  if (!f?.fills) return out;
  const prev = values[key] ?? f.default;
  for (const [target, map] of Object.entries(f.fills)) {
    const cur = (values[target] ?? "").trim();
    if (!cur || cur === (map[prev] ?? "").trim()) out[target] = map[next] ?? "";
  }
  return out;
}

/** Put the words typed into one span back into its field's value. */
export function applyInlineEdit(t: SocialTemplate, values: FieldValues, id: string, text: string): FieldValues {
  const [fi, li, pi] = id.split(".").map(Number);
  const f = t.fields[fi];
  if (!f) return values;
  const rows = (values[f.key] ?? f.default).split("\n");
  const parts = (rows[li] ?? "").split("|");
  const clean = text.replace(/[\n\r|]+/g, " ").replace(/\s+/g, " ").trim();
  if (parts.length > 1) {
    parts[pi] = pi === 0 ? `${clean} ` : pi === parts.length - 1 ? ` ${clean}` : ` ${clean} `;
    rows[li] = parts.join("|");
  } else rows[li] = clean;
  return { ...values, [f.key]: rows.join("\n") };
}

export const INLINE_EDIT_CSS = `
.stpl [data-ed]{outline:none;border-radius:4px;cursor:text;transition:box-shadow .12s}
.stpl [data-ed]:hover{box-shadow:0 0 0 4px rgba(14,165,233,.55)}
.stpl [data-ed]:focus{box-shadow:0 0 0 5px rgba(14,165,233,.95);background:rgba(14,165,233,.08)}
`;

/**
 * A readable name for the file. For carousels LinkedIn shows it as the title, so use the
 * cover words when there are some, else the design's name.
 */
export function designTitle(t: SocialTemplate, values: FieldValues): string {
  const cover = t.fields
    .filter((f) => f.kind !== "select" && /^cover/i.test(f.key))
    .map((f) => (values[f.key] ?? "").trim())
    .filter(Boolean)
    .join(" ");
  const first = t.fields.find((f) => f.kind !== "select");
  const firstLine = first ? (values[first.key] ?? "").split("\n")[0].split("|")[0].trim() : "";
  const raw = cover || (firstLine.length > 80 ? `${firstLine.slice(0, 78).replace(/\s+\S*$/, "")}…` : firstLine) || t.name.replace(/\(.*?\)/g, "");
  return raw.replace(/[\\/:*?"<>|\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Post";
}

/** Render every slide off screen at full size and turn it into a PNG, or a PDF for carousels. */
export async function makeDesignFiles(t: SocialTemplate, coach: SocialCoach, values: FieldValues): Promise<{ kind: "images" | "document"; files: File[] }> {
  const slides = activeSlides(t, values);
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, { position: "fixed", left: "-30000px", top: "0", pointerEvents: "none" });
  document.body.appendChild(host);
  const root = createRoot(host);
  const refs: (HTMLDivElement | null)[] = [];
  try {
    flushSync(() => {
      root.render(
        <>
          <style>{TEMPLATE_CSS}</style>
          {slides.map((s, i) => (
            <Frame key={s.id} t={t} slide={s} coach={coach} values={values} frameRef={(el) => { refs[i] = el; }} />
          ))}
        </>,
      );
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const nodes = refs.filter(Boolean) as HTMLDivElement[];
    for (const n of nodes) await imagesReady(n);
    const pngs: Blob[] = [];
    for (const n of nodes) pngs.push(await frameToPng(n, t.w, t.h));
    const base = designTitle(t, values);
    if (pngs.length > 1) {
      const pdf = await pngsToPdf(pngs, t.w, t.h);
      return { kind: "document", files: [new File([pdf], `${base}.pdf`, { type: "application/pdf" })] };
    }
    return { kind: "images", files: [new File([pngs[0]], `${base}.png`, { type: "image/png" })] };
  } finally {
    root.unmount();
    host.remove();
  }
}
