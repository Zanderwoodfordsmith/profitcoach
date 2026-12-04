"use client";

/**
 * Every LinkedIn design in one grid, for Compose's Templates tab (job 337). Click one and it
 * goes under the post with the coach's name and photo, ready to type on.
 */
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { FAMILIES, SOCIAL_TEMPLATES, defaultValues, socialCoach, type Family, type SocialCoach, type SocialTemplate } from "@/lib/socialTemplates";
import { TEMPLATE_CSS } from "@/lib/socialTemplates/designs.js";
import { Frame, Scaled } from "./designFrames";

/** The signed-in coach's name, photo, cut-out and BOSS Score link, for the designs. */
export function useSocialCoach(): SocialCoach {
  const { impersonatingCoachId } = useImpersonation();
  const [c, setC] = useState<{ name: string; link: string; avatar: string | null; cut: string | null }>({ name: "", link: "", avatar: null, cut: null });
  useEffect(() => {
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
        if (!cancelled) setC({ name: b.name || "", link: b.coach_slug ? `theprofitcoach.com/score/${b.coach_slug}` : "", avatar: b.avatar_url, cut });
      } catch {
        /* placeholders stay */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [impersonatingCoachId]);
  return useMemo(() => socialCoach({ name: c.name, role: "Profit Coach", link: c.link, avatar: c.avatar, cut: c.cut }), [c]);
}

const POSTABLE = SOCIAL_TEMPLATES.filter((t) => t.linkedin);
const POST_FAMILIES = FAMILIES.filter((f) => POSTABLE.some((t) => t.family === f.id));

type Props = {
  coach: SocialCoach;
  onPick: (t: SocialTemplate) => void;
  busyId: string | null;
  /** Shown first in the grid (the older quote card). */
  lead?: React.ReactNode;
};

export function TemplatePicker({ coach, onPick, busyId, lead }: Props) {
  const [family, setFamily] = useState<Family | "all">("all");
  const list = family === "all" ? POSTABLE : POSTABLE.filter((t) => t.family === family);
  return (
    <div>
      <style>{TEMPLATE_CSS}</style>
      <div className="flex flex-wrap gap-1.5">
        {[{ id: "all" as const, label: "All", hint: "Every design you can post" }, ...POST_FAMILIES].map((f) => (
          <button
            key={f.id}
            type="button"
            title={f.hint}
            onClick={() => setFamily(f.id)}
            className={`rounded-full px-2.5 py-1 text-caption font-semibold ${family === f.id ? "bg-sky-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid max-h-[420px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
        {family === "all" ? lead : null}
        {list.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={!!busyId}
            onClick={() => onPick(t)}
            className="relative rounded-lg bg-white p-1.5 text-left ring-1 ring-slate-200 hover:ring-2 hover:ring-sky-600 disabled:opacity-60"
          >
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-slate-100">
              <Scaled t={t} width={t.w >= t.h ? 104 : Math.round((104 * t.w) / t.h)}>
                <Frame t={t} slide={t.slides[0]} coach={coach} values={defaultValues(t)} />
              </Scaled>
            </div>
            <p className="mt-1 line-clamp-2 text-caption font-medium leading-tight text-slate-800">{t.name}</p>
            {busyId === t.id ? (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-white/70">
                <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}
