"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { StageCircle } from "@/components/practice/StageCircle";
import { cardClass } from "@/components/ui/Card";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { inCheckOrder, LAUNCH_JOB_COLUMNS, type LaunchJobCoach, type LaunchJobId } from "@/lib/launch/jobs";
import type { LaunchFacts } from "@/lib/launch/jobsServer";

import { CoachGettingLive } from "./CoachGettingLive";
import { LaunchJobPanel } from "./LaunchJobPanel";
import { campaignHref, campaignToOpen, fetchDetail, fetchFacts, JOB_LOOK, jobHref, keptDetail, keptFacts, nextJob, openHref, useLaunchJobs, type PickedJob } from "./launchJobsShared";

/**
 * Admin → a coach → Launch (job 172, 7 Dec): one job at a time with room to
 * read it, the coach's other jobs on the right, and under them what they told
 * us, so a claim can be checked without leaving the page. Next finishes this
 * coach, then goes to the next one.
 */
export function CoachLaunchPage({ coachRef, coachId, job }: { coachRef: string; coachId: string | null; job: string | null }) {
  const router = useRouter();
  const { coaches, error, version, load, move } = useLaunchJobs();
  const coach = coaches?.find((c) => c.slug === coachRef || c.coach_id === coachRef || c.coach_id === coachId);

  // No job in the address: the first one waiting for BCA, else the first not finished.
  const current =
    coach?.jobs.find((j) => j.id === job) ??
    (coach ? (inCheckOrder([coach]).find((x) => x.job.column === "check")?.job ?? coach.jobs.find((j) => j.column !== "done") ?? coach.jobs[0]) : undefined);
  const steps = job === "steps";

  const at: PickedJob | null = coach && current ? { coachId: coach.coach_id, jobId: current.id } : null;
  const next = at && coaches ? nextJob(coaches, at) : null;

  // Connect opens the real campaign in the coach's account (job 342). &card=1 stays on the card.
  const { setImpersonatingCoachId } = useImpersonation();
  const connectFor = coach && current?.id === "connect" && job === "connect" ? coach.coach_id : null;
  const [onCard, setOnCard] = useState<string | null>(null);
  const leaving = useRef<string | null>(null);
  useEffect(() => {
    if (!connectFor || leaving.current === connectFor || onCard === connectFor) return;
    let gone = false;
    void (async () => {
      const stay = new URLSearchParams(window.location.search).get("card") === "1";
      const detail = stay ? null : await fetchDetail({ coachId: connectFor, jobId: "connect" });
      if (gone) return;
      const campaign = detail && typeof detail !== "string" ? campaignToOpen(detail) : null;
      if (!campaign) {
        setOnCard(connectFor);
        return;
      }
      leaving.current = connectFor;
      setImpersonatingCoachId(connectFor);
      router.replace(campaignHref(connectFor, campaign));
    })();
    return () => {
      gone = true;
    };
  }, [connectFor, onCard, router, setImpersonatingCoachId]);
  // Ava has finished one BCA commented on earlier, for another coach.
  const returned = inCheckOrder(coaches ?? []).find((x) => x.job.column === "check" && x.job.back && x.coach.coach_id !== coach?.coach_id);
  const place = useMemo(() => {
    const first = coach?.name.trim().split(/\s+/)[0] ?? "";
    const waiting = inCheckOrder(coach ? [coach] : []).filter((x) => x.job.column === "check");
    const i = waiting.findIndex((x) => x.job.id === current?.id);
    if (!waiting.length) return `Nothing to check for ${first}`;
    return i < 0 ? `${waiting.length} to check for ${first}` : `${i + 1} of ${waiting.length} for ${first}`;
  }, [coach, current?.id]);
  const avaOn = (coaches ?? []).reduce((n, c) => n + c.jobs.filter((j) => j.column === "working").length, 0);

  const open = (to: PickedJob) => {
    const target = coaches?.find((c) => c.coach_id === to.coachId);
    if (!target) return;
    const href = openHref(target, to.jobId);
    // The same coach: only the job changes, so there's no page to load.
    if (target.coach_id === coach?.coach_id && href.startsWith("/admin/")) window.history.pushState(null, "", href);
    else router.push(href);
  };

  // The next card is fetched while this one is being read.
  const nextCoach = next ? coaches?.find((c) => c.coach_id === next.coachId) : undefined;
  const nextHref = next && nextCoach ? jobHref(nextCoach, next.jobId) : null;
  useEffect(() => {
    if (!nextHref || !next) return;
    router.prefetch(nextHref);
    if (!keptDetail(next)) void fetchDetail(next);
    if (!keptFacts(next.coachId)) void fetchFacts(next.coachId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the address says which card it is
  }, [nextHref, router]);

  if (!coaches) return <p className="text-sm text-slate-500">{error ?? "Loading the launch…"}</p>;
  // Not being launched now: their steps, and the way to add them.
  if (!coach || !current || !at) return coachId ? <CoachGettingLive coachId={coachId} /> : null;
  if (connectFor && onCard !== connectFor) return <p className="text-sm text-slate-500">Opening {coach.name.trim().split(/\s+/)[0]}&rsquo;s campaign…</p>;

  return (
    // With Ava open, the column on the right goes under her panel (28rem) and the words being read stay clear of it.
    <div className="-mx-4 -mb-6 -mt-4 flex flex-col bg-white max-lg:min-h-[70dvh] md:-mx-8 lg:h-[calc(100dvh-6.25rem)] lg:flex-row lg:group-data-[ava-open]/appshell:pr-28">
      {steps ? (
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
          <CoachGettingLive coachId={coach.coach_id} />
        </div>
      ) : (
        <LaunchJobPanel
          key={`${at.coachId}:${at.jobId}`}
          coach={coach}
          job={current}
          version={version}
          place={place}
          avaOn={avaOn}
          next={next}
          returned={returned ? { coachId: returned.coach.coach_id, jobId: returned.job.id, name: returned.coach.name.trim().split(/\s+/)[0] } : null}
          onOpen={open}
          onMove={(change) => move(at, change)}
          onReload={load}
        />
      )}
      <aside className="shrink-0 overflow-y-auto overscroll-contain border-slate-200 px-4 py-4 max-lg:border-t lg:w-[21rem] lg:border-l">
        <JobList coach={coach} current={steps ? null : current.id} onOpen={(id) => open({ coachId: coach.coach_id, jobId: id })} />
        <button
          type="button"
          aria-current={steps || undefined}
          onClick={() => window.history.pushState(null, "", jobHref(coach, current.id).replace(/job=[^&]+/, "job=steps"))}
          className={`mt-0.5 flex w-full rounded-md px-2.5 py-1.5 text-left text-sm ${steps ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}
        >
          Steps, funnel and comments
        </button>
        <Facts key={coach.coach_id} coachId={coach.coach_id} first={coach.name.trim().split(/\s+/)[0]} />
      </aside>
    </div>
  );
}

export function JobList({ coach, current, onOpen }: { coach: LaunchJobCoach; current: LaunchJobId | null; onOpen: (id: LaunchJobId) => void }) {
  const first = coach.name.trim().split(/\s+/)[0];
  return (
    <nav aria-label={`${first}'s launch`}>
      <h3 className="px-2.5 pb-1.5 text-sm font-semibold text-slate-900">{first}&rsquo;s launch</h3>
      <ul className="space-y-0.5">
        {coach.jobs.map((j) => (
          <li key={j.id}>
            <button
              type="button"
              aria-current={j.id === current || undefined}
              onClick={() => onOpen(j.id)}
              title={`${LAUNCH_JOB_COLUMNS.find((c) => c.id === j.column)?.label}: ${j.note}`}
              className={`flex w-full items-start gap-2.5 rounded-md px-2.5 py-1.5 text-left ${j.id === current ? "bg-slate-100" : "hover:bg-slate-50"}`}
            >
              <StageCircle look={JOB_LOOK[j.column]} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${j.id === current ? "font-semibold text-slate-900" : j.column === "done" ? "text-slate-500" : "text-slate-800"}`}>{j.title}</span>
                {j.column === "done" ? null : <span className="block truncate text-xs text-slate-500">{j.note}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** What the coach told us and what's on their LinkedIn: where every claim has to come from. */
export function Facts({ coachId, first }: { coachId: string; first: string }) {
  const [facts, setFacts] = useState<LaunchFacts | null>(() => keptFacts(coachId));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    void fetchFacts(coachId).then((found) => {
      if (gone) return;
      if (found) setFacts(found);
      else setFailed(true);
    });
    return () => {
      gone = true;
    };
  }, [coachId]);

  if (!facts) return <p className="mt-6 px-2.5 text-sm text-slate-500">{failed ? `Could not load what we know about ${first}.` : "Loading what we know…"}</p>;
  return (
    <div className="mt-5 space-y-1 border-t border-slate-200 px-2.5 pt-4">
      <h3 className="pb-1 text-sm font-semibold text-slate-900">What we know</h3>
      {facts.discreet ? <p className="pb-2 text-sm text-amber-800">Keeping it quiet: no &ldquo;coach&rdquo;, and don&rsquo;t name the firm {first} is at now.</p> : null}
      <Fold title="Results" open>
        {facts.results.length ? (
          <ul className="space-y-3">
            {facts.results.map((r, i) => (
              <li key={i}>
                {r.who ? <p className="font-medium text-slate-900">{r.who}</p> : null}
                {r.change ? <p className="text-slate-800">{r.change}</p> : null}
                {r.how ? <p className="text-slate-600">{r.how}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-slate-500">{first} hasn&rsquo;t given us one.</p>
        )}
      </Fold>
      {facts.roles.length || facts.headline ? (
        <Fold title="LinkedIn" open={!facts.results.length}>
          {facts.headline ? <p className="mb-2 text-slate-800">{facts.headline}</p> : null}
          <ul className="space-y-3">
            {facts.roles.map((r, i) => (
              <li key={i}>
                <p className="font-medium text-slate-900">{[r.title, r.company].filter(Boolean).join(", ")}</p>
                {r.when ? <p className="text-xs text-slate-500">{r.when}</p> : null}
                {r.text ? <p className="whitespace-pre-line text-slate-600">{r.text}</p> : null}
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
      {facts.said.length ? (
        <Fold title={`In ${first}'s words`} open={!facts.results.length}>
          <dl className="space-y-3">
            {facts.said.map((s) => (
              <div key={s.label}>
                <dt className="font-medium text-slate-900">{s.label}</dt>
                <dd className="whitespace-pre-line text-slate-600">{s.text}</dd>
              </div>
            ))}
          </dl>
        </Fold>
      ) : null}
      {facts.note || facts.comments.length ? (
        <Fold title="Our note" open>
          {facts.note ? <p className="whitespace-pre-line text-slate-700">{facts.note}</p> : null}
          {facts.comments.map((c) => (
            <p key={c.id} className={cardClass("soft", "mt-2 whitespace-pre-line rounded-lg p-2.5 text-slate-700")}>
              {c.by ? <span className="mr-1.5 font-semibold text-slate-900">{c.by}</span> : null}
              {c.body}
            </p>
          ))}
        </Fold>
      ) : null}
    </div>
  );
}

function Fold({ title, open: start = false, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <section>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-1 py-1.5 text-left text-sm font-medium text-slate-600 hover:text-slate-900">
        {title}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? <div className="pb-3 text-sm leading-normal">{children}</div> : null}
    </section>
  );
}
