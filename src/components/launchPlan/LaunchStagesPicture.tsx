"use client";

import { Check, Phone, PlayCircle, UserPlus, Wrench } from "lucide-react";

import { LAUNCH_STAGES, type LaunchCallId, type LaunchStage } from "@/lib/activation/launchPlan";

/**
 * The launch as one checklist in time order (9 Dec): the day on the left, what
 * gets done on the right, a video before each call. Calls are the navy dots on
 * the line. Written to the coach. Pass onPick to make the calls clickable.
 */
export function LaunchStagesPicture({ onPick }: { onPick?: (id: LaunchCallId) => void }) {
  return (
    <div>
      <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900">Your launch, step by step</h2>
      <p className="mt-1 text-center text-sm text-slate-600">Three calls with us. A short video before each one, so you know what&apos;s coming.</p>

      <ol className="mx-auto mt-8 max-w-5xl">
        {LAUNCH_STAGES.map((stage, i) => (
          <Stage key={stage.when} stage={stage} last={i === LAUNCH_STAGES.length - 1} onPick={onPick} />
        ))}
      </ol>
    </div>
  );
}

function Stage({ stage, last, onPick }: { stage: LaunchStage; last: boolean; onPick?: (id: LaunchCallId) => void }) {
  // The same phone as the Launch view's call rows (9 Dec).
  const Icon = stage.call ? Phone : stage.when === "Day 1" ? UserPlus : Wrench;
  const heading = (
    <>
      <span className="block text-sm font-semibold text-[#0c5290]">{stage.when}</span>
      <span className="block text-lg font-semibold leading-snug text-slate-900">{stage.title}</span>
      {stage.minutes ? <span className="block text-sm font-medium text-slate-600">{stage.minutes} minutes</span> : null}
      <span className="mt-1 block text-sm leading-snug text-slate-600">{stage.text}</span>
    </>
  );
  return (
    <li className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 pb-8 md:grid-cols-[3rem_13rem_minmax(0,1fr)] md:gap-x-6">
      {/* The line from dot to dot. */}
      {!last ? <span className="absolute bottom-0 left-6 top-12 w-1 -translate-x-1/2 bg-sky-200" aria-hidden /> : null}
      <span
        className={`z-10 flex h-12 w-12 items-center justify-center rounded-full ${stage.call ? "bg-[#0c5290] text-white" : "border-2 border-[#0c5290] bg-white text-[#0c5290]"}`}
        aria-hidden
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="pt-0.5">
        {stage.call && onPick ? (
          <button
            type="button"
            onClick={() => onPick(stage.call!)}
            className="block rounded-md text-left outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[#0c5290]/40 focus-visible:ring-offset-4"
          >
            {heading}
          </button>
        ) : (
          heading
        )}
      </div>
      <div className={`col-start-2 mt-3 grid gap-x-6 gap-y-4 md:col-start-3 md:mt-0 ${stage.groups.length > 1 ? "lg:grid-cols-3" : ""} ${stage.call ? "rounded-lg bg-sky-50 px-4 py-3" : "pt-1"}`}>
        {stage.groups.map((group, gi) => (
          <div key={group.title ?? gi}>
            {group.title ? <h4 className="mb-2 text-sm font-semibold text-slate-900">{group.title}</h4> : null}
            {/* A long list fills two columns, top to bottom, so it still reads in order. */}
            <ul className={`space-y-2 ${!group.title && group.rows.length > 4 ? "md:columns-2 md:gap-x-6 md:space-y-0" : ""}`}>
              {group.rows.map((row) => (
                <li key={row.text} className="flex break-inside-avoid items-start gap-2.5 text-sm text-slate-800 md:mb-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#0c5290] bg-white text-[#0c5290]">
                    {row.video ? <PlayCircle className="h-3.5 w-3.5" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1 leading-5">
                    {row.text}
                    {row.note ? <span className="block text-xs text-slate-500">{row.note}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </li>
  );
}
