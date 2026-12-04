"use client";

/**
 * A template design under the post in Compose (job 337): click through the slides the way
 * LinkedIn shows them, and change everything on the slide itself. Words: click and type.
 * Choices (level, pillar, step, colour) and numbers (BOSS scores): small menus on the slide.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, MousePointerClick, X } from "lucide-react";
import { activeSlides, templateById, type FieldValues, type Slide, type SocialCoach, type SocialTemplate, type TemplateField } from "@/lib/socialTemplates";
import { TEMPLATE_CSS } from "@/lib/socialTemplates/designs.js";
import { Frame, INLINE_EDIT_CSS, Scaled, applyChoice, applyInlineEdit, fieldsOnSlide, inlinePlan, inlineSlideHtml, markersToSpans } from "./designFrames";
import type { PostDesign } from "./TemplateStudio";

type Props = {
  design: PostDesign;
  onValues: (values: FieldValues) => void;
  onRemove: () => void;
  onChangeDesign: () => void;
  disabled?: boolean;
};

type EditHandlers = { onEdit: (id: string, text: string) => void };

/** Typing behaviour shared by both kinds of slide: Enter or Esc finishes, paste is plain text. */
function useTyping(onEdit: EditHandlers["onEdit"], onDone: () => void, onStart?: () => void) {
  const focused = useRef(false);
  const props = {
    onFocus: (e: React.FocusEvent) => {
      if (!(e.target as HTMLElement).dataset?.ed) return;
      if (!focused.current) onStart?.();
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      window.setTimeout(() => {
        if (!focused.current) onDone();
      }, 0);
    },
    onInput: (e: React.FormEvent) => {
      const el = e.target as HTMLElement;
      if (el.dataset?.ed) onEdit(el.dataset.ed, el.innerText);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === "Escape") {
        e.preventDefault();
        (e.target as HTMLElement).blur();
      }
    },
    onPaste: (e: React.ClipboardEvent) => {
      e.preventDefault();
      document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " "));
    },
  };
  return { focused, props };
}

/** An HTML design slide at true size, typed over in place. */
function EditableSlide({ w, h, html, onEdit }: { w: number; h: number; html: string } & EditHandlers) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(html);
  const { focused, props } = useTyping(onEdit, () => {
    if (ref.current) ref.current.innerHTML = latest.current;
  });
  // While typing, the browser already shows the words; redraw only once the typing stops.
  useLayoutEffect(() => {
    latest.current = html;
    if (ref.current && !focused.current) ref.current.innerHTML = html;
  }, [html, focused]);
  return (
    <div style={{ position: "relative", width: w, height: h, overflow: "hidden", background: "#fff" }}>
      <div ref={ref} className="stpl" style={{ position: "absolute", inset: 0 }} {...props} />
    </div>
  );
}

// Redrawing a brand graphic resets its words (and the cursor), so only redraw when the words
// themselves change: while typing they stay frozen.
const StillFrame = memo(Frame);

/** A brand graphic slide (drawn in code), typed over in place. */
function EditableRenderSlide({ t, slide, coach, wrapped, onEdit }: { t: SocialTemplate; slide: Slide; coach: SocialCoach; wrapped: FieldValues } & EditHandlers) {
  const ref = useRef<HTMLDivElement>(null);
  // While typing, keep drawing the words as they were; the browser shows the new ones.
  const [frozen, setFrozen] = useState<FieldValues | null>(null);
  const { props } = useTyping(onEdit, () => setFrozen(null), () => setFrozen(wrapped));
  const shown = frozen ?? wrapped;
  useLayoutEffect(() => {
    if (ref.current) markersToSpans(ref.current);
  });
  return (
    <div ref={ref} {...props}>
      <StillFrame t={t} slide={slide} coach={coach} values={shown} />
    </div>
  );
}

/** A small menu sitting on the slide, for a choice or a set of numbers. */
function SlideMenu({ field, value, onChange }: { field: TemplateField; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const pill = "rounded-full bg-white/95 px-3 py-1 text-caption font-semibold text-slate-900 shadow ring-1 ring-black/10";
  if (field.kind === "select") {
    return (
      <label className={`${pill} relative inline-flex items-center gap-1`}>
        <span className="text-slate-500">{field.label}:</span>
        <select value={value} onChange={(e) => onChange(e.target.value)} className="appearance-none bg-transparent pr-4 font-semibold outline-none">
          {(field.options ?? []).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5" />
      </label>
    );
  }
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className={`${pill} inline-flex items-center gap-1`}>
        {field.label.replace(/\s*\(.*\)$/, "")}
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-10 mt-1 w-72 rounded-lg bg-white p-2 shadow-lg ring-1 ring-black/10">
          <p className="text-caption text-slate-600">{field.label}</p>
          <textarea
            autoFocus
            value={value}
            rows={field.kind === "text" ? 2 : 4}
            onChange={(e) => onChange(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1 text-sm outline-none focus:border-sky-600"
          />
          <button type="button" onClick={() => setOpen(false)} className="mt-1 text-caption font-semibold text-sky-700 hover:underline">
            Done
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function PostDesignPreview({ design, onValues, onRemove, onChangeDesign, disabled }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ix, setIx] = useState(0);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const t = templateById(design.templateId);
  if (!t) return null;
  const values = design.values;
  const slides = activeSlides(t, values);
  const at = Math.min(ix, slides.length - 1);
  const slide = slides[at] ?? t.slides[0];
  const coach = design.coach;
  const onEdit = (id: string, text: string) => onValues(applyInlineEdit(t, design.values, id, text));

  let slideNode: ReactNode;
  let inline = new Set<string>();
  if (slide.html) {
    const r = inlineSlideHtml(t, slide, coach, values);
    inline = r.inline;
    slideNode = <EditableSlide key={slide.id} w={t.w} h={t.h} html={r.html} onEdit={onEdit} />;
  } else {
    const r = inlinePlan(t, slide, coach, values);
    inline = r.inline;
    slideNode = <EditableRenderSlide key={slide.id} t={t} slide={slide} coach={coach} wrapped={r.wrapped} onEdit={onEdit} />;
  }
  // Everything on this slide that isn't typed straight onto it gets a small menu on the slide.
  const menus = fieldsOnSlide(t, slide, coach, values)
    .map((sf) => sf.field)
    .filter((f, i, all) => !inline.has(f.key) && all.findIndex((x) => x.key === f.key) === i);
  const many = slides.length > 1;

  return (
    <div className="mt-1">
      <style>{TEMPLATE_CSS + INLINE_EDIT_CSS}</style>
      <div ref={boxRef} className="group relative bg-slate-100">
        {width > 0 ? (
          <Scaled t={t} width={width} interactive>
            {slideNode}
          </Scaled>
        ) : (
          <div className="aspect-square" />
        )}
        {menus.length ? (
          <div className="absolute left-2 top-2 flex max-w-[80%] flex-wrap gap-1.5">
            {menus.map((f) => (
              <SlideMenu
                key={f.key}
                field={f}
                value={values[f.key] ?? f.default}
                onChange={(v) => onValues(f.kind === "select" ? applyChoice(t, values, f.key, v) : { ...values, [f.key]: v })}
              />
            ))}
          </div>
        ) : null}
        {many ? (
          <>
            <button
              type="button"
              aria-label="Previous slide"
              disabled={at === 0}
              onClick={() => setIx(Math.max(0, at - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white shadow disabled:opacity-0"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              disabled={at >= slides.length - 1}
              onClick={() => setIx(Math.min(slides.length - 1, at + 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white shadow disabled:opacity-0"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-caption font-medium text-white">
              {at + 1} / {slides.length}
            </span>
          </>
        ) : null}
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          className="absolute right-2 top-2 rounded-full bg-black/55 p-1.5 text-white opacity-0 transition group-hover:opacity-100"
          aria-label="Remove design"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <p className="inline-flex items-center gap-1.5 text-sm text-slate-700">
          <MousePointerClick className="h-4 w-4 text-sky-600" />
          Click any words on the slide to change them.
        </p>
        <button type="button" onClick={onChangeDesign} disabled={disabled} className="ml-auto text-caption font-medium text-sky-700 hover:underline">
          Change design
        </button>
      </div>
    </div>
  );
}
