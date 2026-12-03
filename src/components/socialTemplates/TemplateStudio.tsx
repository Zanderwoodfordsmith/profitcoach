"use client";

/**
 * Template studio (job 337): pick one of the social designs, change the words, see it live,
 * then attach it to a LinkedIn post (image, or a PDF for carousels) or download it.
 * Used from Content → Compose → Image → Templates.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ImagePlus, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import {
  FAMILIES,
  SOCIAL_TEMPLATES,
  activeSlides,
  defaultValues,
  sizeLabel,
  socialCoach,
  type Family,
  type FieldValues,
  type Slide,
  type SocialCoach,
  type SocialTemplate,
} from "@/lib/socialTemplates";
import { TEMPLATE_CSS } from "@/lib/socialTemplates/designs.js";
import { frameToPng, pngsToPdf, saveFile } from "@/lib/socialTemplates/exportImage";

export type StudioAttach = { kind: "images" | "document"; files: File[] };

type Props = {
  open: boolean;
  onClose: () => void;
  /** Leave out to offer download only. */
  onAttach?: (a: StudioAttach) => Promise<void>;
};

type CoachInput = { name: string; role: string; link: string; avatar: string | null; cut: string | null };

/** One design at its true size. Scale it with a parent, never the frame itself. */
function Frame({ t, slide, coach, values, frameRef }: { t: SocialTemplate; slide: Slide; coach: SocialCoach; values: FieldValues; frameRef?: (el: HTMLDivElement | null) => void }) {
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

function Scaled({ t, width, children }: { t: SocialTemplate; width: number; children: React.ReactNode }) {
  const k = width / t.w;
  return (
    <div style={{ width, height: t.h * k, overflow: "hidden", position: "relative" }}>
      <div style={{ transform: `scale(${k})`, transformOrigin: "0 0", width: t.w, height: t.h, pointerEvents: "none" }}>{children}</div>
    </div>
  );
}

async function imagesReady(el: HTMLElement) {
  const imgs = Array.from(el.querySelectorAll("img"));
  await Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise<void>((r) => { img.onload = () => r(); img.onerror = () => r(); }))));
}

export function TemplateStudio({ open, onClose, onAttach }: Props) {
  const { impersonatingCoachId } = useImpersonation();
  const [family, setFamily] = useState<Family>("Classic");
  const [id, setId] = useState<string>(SOCIAL_TEMPLATES[0].id);
  const [valuesById, setValuesById] = useState<Record<string, FieldValues>>({});
  const [slideIx, setSlideIx] = useState(0);
  const [coachIn, setCoachIn] = useState<CoachInput>({ name: "", role: "Profit Coach", link: "", avatar: null, cut: null });
  const [busy, setBusy] = useState<null | "attach" | "download">(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const exportRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getCoachAuthHeaders(impersonatingCoachId);
        if (!headers) return;
        const res = await fetch("/api/coach/toolkit", { headers });
        if (!res.ok) return;
        const b = (await res.json()) as { name: string | null; avatar_url: string | null; coach_slug: string | null; cutout_url?: string | null };
        let cut: string | null = null;
        if (b.cutout_url) {
          const head = await fetch(b.cutout_url, { method: "HEAD" }).catch(() => null);
          if (head?.ok) cut = b.cutout_url;
        }
        if (cancelled) return;
        setCoachIn((prev) => ({
          name: prev.name || b.name || "",
          role: prev.role,
          link: prev.link || (b.coach_slug ? `theprofitcoach.com/score/${b.coach_slug}` : ""),
          avatar: b.avatar_url,
          cut,
        }));
      } catch {
        /* placeholders stay */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, impersonatingCoachId]);

  const coach = useMemo(() => socialCoach({ name: coachIn.name, role: coachIn.role, link: coachIn.link, avatar: coachIn.avatar, cut: coachIn.cut }), [coachIn]);
  const t = SOCIAL_TEMPLATES.find((x) => x.id === id) ?? SOCIAL_TEMPLATES[0];
  const values = valuesById[t.id] ?? defaultValues(t);
  const slides = activeSlides(t, values);
  const slide = slides[Math.min(slideIx, slides.length - 1)] ?? t.slides[0];
  const list = SOCIAL_TEMPLATES.filter((x) => x.family === family);

  const setValue = (key: string, value: string) => setValuesById((all) => ({ ...all, [t.id]: { ...values, [key]: value } }));

  async function makeFiles(): Promise<{ kind: "images" | "document"; files: File[] }> {
    setExporting(true);
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const nodes = exportRefs.current.slice(0, slides.length).filter(Boolean) as HTMLDivElement[];
      for (const n of nodes) await imagesReady(n);
      const pngs: Blob[] = [];
      for (const n of nodes) pngs.push(await frameToPng(n, t.w, t.h));
      const base = `${t.code || "post"}-${t.id}`.toLowerCase();
      if (pngs.length > 1) {
        const pdf = await pngsToPdf(pngs, t.w, t.h);
        return { kind: "document", files: [new File([pdf], `${base}.pdf`, { type: "application/pdf" })] };
      }
      return { kind: "images", files: [new File([pngs[0]], `${base}.png`, { type: "image/png" })] };
    } finally {
      setExporting(false);
    }
  }

  async function run(kind: "attach" | "download") {
    setBusy(kind);
    setError(null);
    try {
      const out = await makeFiles();
      if (kind === "download") saveFile(out.files[0], out.files[0].name);
      else if (onAttach) {
        await onAttach(out);
        onClose();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong making the picture.");
    } finally {
      setBusy(null);
    }
  }

  const canAttach = !!onAttach && t.linkedin;

  return (
    <Modal open={open} onClose={onClose} busy={!!busy} title="Templates" subtitle="Pick a design, change the words, then add it to your post." maxWidthClassName="max-w-6xl">
      <style>{TEMPLATE_CSS}</style>
      <div className="flex flex-wrap gap-1.5">
        {FAMILIES.map((f) => (
          <button
            key={f.id}
            type="button"
            title={f.hint}
            onClick={() => {
              setFamily(f.id);
              const first = SOCIAL_TEMPLATES.find((x) => x.family === f.id);
              if (first) {
                setId(first.id);
                setSlideIx(0);
              }
            }}
            className={`rounded-full px-3 py-1 text-sm font-medium ${family === f.id ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)_300px]">
        {/* Template list */}
        <div className="grid max-h-[62vh] grid-cols-2 content-start gap-2 overflow-y-auto pr-1">
          {list.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                setId(x.id);
                setSlideIx(0);
              }}
              className={`rounded-lg border p-1.5 text-left ${x.id === t.id ? "border-sky-600 ring-2 ring-sky-600/30" : "border-slate-200 hover:border-slate-300"}`}
            >
              <Scaled t={x} width={108}>
                <Frame t={x} slide={x.slides[0]} coach={coach} values={valuesById[x.id] ?? defaultValues(x)} />
              </Scaled>
              <div className="mt-1 text-caption font-medium leading-tight text-slate-800">
                {x.code ? <span className="text-slate-400">{x.code} </span> : null}
                {x.name}
              </div>
            </button>
          ))}
        </div>

        {/* Preview */}
        <div className="flex flex-col items-center">
          <div className="rounded-lg bg-slate-100 p-3">
            <Scaled t={t} width={t.h > t.w * 1.4 ? 300 : t.w > t.h ? 480 : 420}>
              <Frame t={t} slide={slide} coach={coach} values={values} />
            </Scaled>
          </div>
          <div className="mt-2 flex items-center gap-3 text-caption text-slate-500">
            {slides.length > 1 ? (
              <>
                <button type="button" aria-label="Previous slide" disabled={slideIx === 0} onClick={() => setSlideIx((i) => Math.max(0, i - 1))} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span>
                  Slide {Math.min(slideIx, slides.length - 1) + 1} of {slides.length}
                </span>
                <button type="button" aria-label="Next slide" disabled={slideIx >= slides.length - 1} onClick={() => setSlideIx((i) => Math.min(slides.length - 1, i + 1))} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            ) : null}
            <span>
              {sizeLabel(t)} · {t.w} × {t.h}
            </span>
          </div>
        </div>

        {/* Words */}
        <div className="flex max-h-[62vh] flex-col gap-3 overflow-y-auto pr-1">
          {t.fields.map((f) => (
            <label key={f.key} className="block">
              <span className="text-kicker font-semibold uppercase text-slate-500">{f.label}</span>
              {f.kind === "select" ? (
                <select value={values[f.key] ?? f.default} onChange={(e) => setValue(f.key, e.target.value)} className={fieldClass("select", "normal", "mt-1")}>
                  {(f.options ?? []).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : f.kind === "text" ? (
                <input value={values[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => setValue(f.key, e.target.value)} className={fieldClass("input", "normal", "mt-1")} />
              ) : (
                <textarea value={values[f.key] ?? ""} placeholder={f.placeholder} rows={f.kind === "long" ? 5 : 4} onChange={(e) => setValue(f.key, e.target.value)} className={fieldClass("textarea", "normal", "mt-1")} />
              )}
            </label>
          ))}
          <details className="rounded-lg border border-slate-200 p-2">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">Your name and link</summary>
            <div className="mt-2 space-y-2">
              {(["name", "role", "link"] as const).map((k) => (
                <label key={k} className="block">
                  <span className="text-kicker font-semibold uppercase text-slate-500">{k === "role" ? "Under your name" : k}</span>
                  <input value={coachIn[k]} onChange={(e) => setCoachIn((c) => ({ ...c, [k]: e.target.value }))} className={fieldClass("input", "normal", "mt-1")} />
                </label>
              ))}
              {!coachIn.cut ? <p className="text-caption text-slate-500">No cut-out photo yet, so designs use your round photo.</p> : null}
            </div>
          </details>
          <button type="button" onClick={() => setValuesById((all) => ({ ...all, [t.id]: defaultValues(t) }))} className="self-start text-caption text-slate-500 underline hover:text-slate-700">
            Reset the words
          </button>
        </div>
      </div>

      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
        {!t.linkedin ? <span className="mr-auto text-caption text-slate-500">This size is for Instagram, Facebook or YouTube, so download it.</span> : null}
        <button type="button" disabled={!!busy} onClick={() => void run("download")} className={buttonClass("second", "small")}>
          {busy === "download" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          Download {slides.length > 1 ? "PDF" : "PNG"}
        </button>
        {canAttach ? (
          <button type="button" disabled={!!busy} onClick={() => void run("attach")} className={buttonClass("main", "small")}>
            {busy === "attach" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {slides.length > 1 ? "Add to post as a carousel" : "Add to post"}
          </button>
        ) : null}
      </div>

      {/* Full-size copies, only while making the files */}
      {exporting ? (
        <div aria-hidden="true" style={{ position: "fixed", left: -30000, top: 0, pointerEvents: "none" }}>
          {slides.map((s, i) => (
            <Frame key={s.id} t={t} slide={s} coach={coach} values={values} frameRef={(el) => { exportRefs.current[i] = el; }} />
          ))}
        </div>
      ) : null}
    </Modal>
  );
}
