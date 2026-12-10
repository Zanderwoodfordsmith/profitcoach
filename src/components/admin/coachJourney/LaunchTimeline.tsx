"use client";

import { useRef, type ReactNode } from "react";
import { Maximize2 } from "lucide-react";

import { LaunchPlanPicture } from "@/components/launchPlan/LaunchPlanPicture";
import { LaunchStagesPicture } from "@/components/launchPlan/LaunchStagesPicture";
import { LaunchWeeksPicture } from "@/components/launchPlan/LaunchWeeksPicture";
import { buttonClass } from "@/components/ui/Button";
import type { LaunchCallId } from "@/lib/activation/launchPlan";

/** A picture written to the coach. Full screen shows it on its own, for sharing on a call. */
export function CoachPicture({ hint, children }: { hint?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div ref={ref} className="rounded-t-lg bg-white p-5 md:p-8 [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:overflow-auto [&:fullscreen]:rounded-none [&:fullscreen]:p-12 [&:fullscreen>*]:my-auto">
        {children}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-2.5 text-sm text-slate-600 md:px-8">
        <span>{hint}</span>
        <button type="button" onClick={() => void ref.current?.requestFullscreen?.()} className={buttonClass("second", "small")}>
          <Maximize2 className="h-3.5 w-3.5" aria-hidden />
          Full screen, to share on a call
        </button>
      </div>
    </section>
  );
}

/**
 * The launch for the coach. New (9 Dec): one checklist in time order. Old: the
 * four dates and the same thing week by week. Click a call to open its SOP.
 */
export function LaunchTimeline({ onOpenCall, version }: { onOpenCall: (id: LaunchCallId) => void; version: "new" | "old" }) {
  // In full screen the coach is looking: a click never opens BCA's notes.
  const open = (id: LaunchCallId) => {
    if (!document.fullscreenElement) onOpenCall(id);
  };
  if (version === "new") {
    return (
      <CoachPicture hint="Click a call to see how to run it.">
        <LaunchStagesPicture onPick={open} />
      </CoachPicture>
    );
  }
  return (
    <div className="space-y-4">
      <CoachPicture hint="Click a call to see how to run it.">
        <LaunchPlanPicture onPick={open} />
      </CoachPicture>
      <CoachPicture hint="The same launch with more detail.">
        <LaunchWeeksPicture onPick={open} />
      </CoachPicture>
    </div>
  );
}
