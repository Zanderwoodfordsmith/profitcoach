"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { CoachesHubTabs } from "@/components/admin/CoachesHubTabs";
import { AudiencesPicture } from "@/components/launchPlan/AudiencesPicture";
import { StickyPageHeader } from "@/components/layout";
import { SectionInfoTip } from "@/components/settings/IntegrationsSettingsTab";
import { BUILD_STATUS_LABEL, JOURNEY_MOMENTS, JOURNEY_PHASES, type BuildStatus } from "@/lib/activation/coachJourney";
import { COACH_JOURNEY_NOTES } from "@/lib/activation/coachJourneyNotes";

import { JourneyOutputs } from "./JourneyOutputs";
import { timelineVersion } from "./JourneyTimelineVersionSwitch";
import { JourneyTable, STATUS_DOT } from "./JourneyTable";
import { LaunchChecklist } from "./LaunchChecklist";
import { isSopId, LaunchSops, type SopId } from "./LaunchSops";
import { CoachPicture, LaunchTimeline } from "./LaunchTimeline";
import { LaunchWorkflow } from "./LaunchWorkflow";

/** Selected toggle option: solid bright blue with white text (house rule). */
const TOGGLE_ON = "bg-sky-600 text-white";
const TOGGLE_OFF = "text-slate-600 hover:bg-slate-100 hover:text-slate-900";

type JourneyView = "timeline" | "sops" | "workflow" | "audiences" | "checklist" | "table" | "outputs" | "notes";

/** What Pam needs: one idea on each (8 Dec, Zander: "make all this way simpler"). */
const MAIN: { id: JourneyView; label: string }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "sops", label: "SOPs" },
  { id: "workflow", label: "Workflow" },
  { id: "audiences", label: "Audiences" },
  { id: "checklist", label: "Checklist" },
];
/** Our own plan for building it, payment to month 7, kept out of the way. */
const PLANNING: { id: JourneyView; label: string }[] = [
  { id: "table", label: "Table" },
  { id: "outputs", label: "Outputs" },
  { id: "notes", label: "Notes" },
];

function JourneyNotes() {
  return (
    <article className="max-w-3xl rounded-lg border border-slate-200 bg-white px-6 py-5 text-sm leading-relaxed text-slate-700">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => <h2 className="mb-2 mt-6 text-base font-semibold text-slate-900 first:mt-0">{children}</h2>,
          p: ({ children }) => <p className="mb-3">{children}</p>,
          ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1.5 pl-5">{children}</ol>,
          strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
          a: ({ children, href }) => (
            <a href={href} className="text-sky-700 underline underline-offset-2 hover:text-sky-900" target={href?.startsWith("/") ? undefined : "_blank"} rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {COACH_JOURNEY_NOTES}
      </ReactMarkdown>
    </article>
  );
}

export function CoachJourneyView() {
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);
  // The table's lane headings stick just under the page header.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeaderH(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // In the address, so a link can open one SOP (?view=sops&step=launch) and Back works.
  const params = useSearchParams();
  const asked = params.get("view");
  const view = [...MAIN, ...PLANNING].find((v) => v.id === asked)?.id ?? "timeline";
  const step = params.get("step");
  const setView = (next: JourneyView, sop?: SopId) => {
    window.history.pushState(null, "", `?view=${next}${sop ? `&step=${sop}` : ""}`);
    window.scrollTo({ top: 0 });
  };
  const planning = PLANNING.some((v) => v.id === view);
  const [closedPhases, setClosedPhases] = useState<Set<string>>(() => new Set());
  const allClosed = closedPhases.size === JOURNEY_PHASES.length;
  const togglePhase = (id: string) =>
    setClosedPhases((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const counts = useMemo(() => {
    const c: Record<BuildStatus, number> = { live: 0, partly: 0, build: 0 };
    for (const m of JOURNEY_MOMENTS) for (const step of Object.values(m.lanes)) if (step) c[step.status] += 1;
    return c;
  }, []);

  const toggle = (id: JourneyView, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setView(id)}
      className={`rounded-md px-3 py-1 text-sm font-medium ${view === id ? TOGGLE_ON : TOGGLE_OFF}`}
      aria-pressed={view === id}
    >
      {label}
    </button>
  );

  return (
    <>
      <StickyPageHeader title="Coaches" tabs={<CoachesHubTabs />} rootRef={headerRef} />
      <div className="flex min-w-0 flex-col gap-3" style={{ ["--journey-top" as string]: `${headerH}px` }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-0.5">
            {(planning ? PLANNING : MAIN).map((v) => toggle(v.id, v.label))}
          </div>
          <button type="button" onClick={() => setView(planning ? "timeline" : "table")} className="order-last text-sm text-slate-500 hover:text-slate-900 hover:underline">
            {planning ? "Back to the launch" : "Our build plan"}
          </button>
          {view === "table" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                {JOURNEY_MOMENTS.length} moments, payment to month 7
                <SectionInfoTip
                  label="Days"
                  text="Moments fire when something happens, or when it hasn't by the target day. Days count from joining; L+14 means 14 days after launch (the first invite or campaign send)."
                  wide
                />
              </span>
              {(Object.keys(counts) as BuildStatus[]).map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${STATUS_DOT[s]}`} aria-hidden />
                  {BUILD_STATUS_LABEL[s]} {counts[s]}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-4 rounded-sm bg-amber-50 ring-1 ring-inset ring-amber-200" aria-hidden />
                If it hasn&apos;t happened
              </span>
              <button
                type="button"
                onClick={() => setClosedPhases(allClosed ? new Set() : new Set(JOURNEY_PHASES.map((p) => p.id)))}
                className="font-medium text-[#0C5290] hover:underline"
              >
                {allClosed ? "Expand all" : "Collapse all"}
              </button>
            </div>
          ) : null}
        </div>

        {view === "timeline" ? <LaunchTimeline onOpenCall={(id) => setView("sops", id)} version={timelineVersion(params.get("v"))} /> : null}
        {view === "sops" ? <LaunchSops open={isSopId(step) ? step : "overview"} onOpen={(id) => setView("sops", id)} /> : null}
        {view === "workflow" ? <LaunchWorkflow /> : null}
        {view === "audiences" ? (
          <CoachPicture hint="Contacts has a fourth list, Introducers: people who could introduce them. Anyone can be on it, and we don't use it at launch.">
            <AudiencesPicture />
          </CoachPicture>
        ) : null}
        {view === "checklist" ? <LaunchChecklist /> : null}
        {view === "table" ? <JourneyTable closed={closedPhases} onTogglePhase={togglePhase} /> : null}
        {view === "outputs" ? <JourneyOutputs /> : null}
        {view === "notes" ? <JourneyNotes /> : null}
      </div>
    </>
  );
}
