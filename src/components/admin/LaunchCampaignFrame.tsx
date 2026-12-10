"use client";

import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { AvaHalo } from "@/components/ava/AvaHalo";
import { requestAvaOpen } from "@/components/ava/avaPageLink";
import { buttonClass } from "@/components/ui/Button";
import { inCheckOrder, launchJobSpec } from "@/lib/launch/jobs";
import type { JobDetail } from "@/lib/launch/jobsServer";

import { Facts, JobList } from "./CoachLaunchPage";
import { campaignToOpen, campaignHref, connectDraft, fetchDetail, JobFace, jobHref, keptDetail, nextJob, openHref, useLaunchJobs, type PickedJob } from "./launchJobsShared";
import { call, LastComment, MessageToSend } from "./LaunchJobPanel";

/** Ava opens beside the first campaign; closed after that, she stays closed. */
let offeredAva = false;

/**
 * BCA in a launching coach's account, on their Connect campaign (job 342): the
 * real page, with a bar only BCA sees. Whose it is, their other launch jobs,
 * what we know, Good and Next. Changes are said to Ava, on the right. Any other
 * campaign, or a coach who isn't launching, is just the page.
 */
export function LaunchCampaignFrame({ coachId, campaignId, children }: { coachId: string; campaignId: string; children: (version: string | undefined) => ReactNode }) {
  const router = useRouter();
  const { coaches, version, load: reload } = useLaunchJobs();
  const [detail, setDetail] = useState<JobDetail | null>(() => keptDetail({ coachId, jobId: "connect" }));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const found = await fetchDetail({ coachId, jobId: "connect" });
    if (typeof found !== "string") setDetail(found);
  }, [coachId]);
  useEffect(() => {
    void load();
  }, [load, version]);

  const coach = coaches?.find((c) => c.coach_id === coachId);
  const job = coach?.jobs.find((j) => j.id === "connect");
  const campaign = detail?.campaigns.find((c) => c.id === campaignId);
  const shown = Boolean(coach && job && campaign);

  useEffect(() => {
    if (!shown || offeredAva || !window.matchMedia("(min-width: 1024px)").matches) return;
    offeredAva = true;
    requestAvaOpen();
  }, [shown]);

  // The next one is fetched while this one is being read, so Next goes straight to it.
  const next = coaches ? nextJob(coaches, { coachId, jobId: "connect" }) : null;
  const nextKey = next ? `${next.coachId}:${next.jobId}` : null;
  useEffect(() => {
    if (next && !keptDetail(next)) void fetchDetail(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key says which one it is
  }, [nextKey]);

  const draft = detail ? connectDraft(detail) : undefined;
  const mine = launchJobSpec("connect")!.sections!;
  const sections = (draft?.payload.sections ?? []).filter((s) => mine.includes(s.key));
  // Only while her words are in this campaign waiting to be checked.
  const wordsVersion = draft?.payload.campaign === campaignId ? sections[0]?.drafted_at : undefined;
  const working = job?.column === "working";

  if (!coach || !job || !campaign || !detail) {
    return (
      <div>
        <div />
        <div>{children(undefined)}</div>
      </div>
    );
  }

  const first = coach.name.trim().split(/\s+/)[0];
  const here = draft?.payload.campaign === campaignId;
  const elsewhere = draft && !here ? campaignToOpen(detail) : null;
  const message = draft ? undefined : detail.items.find((i) => i.status === "open" && i.kind === "message");
  const past = detail.items.filter((i) => i.status !== "open" && !["draft", "searches", "answers"].includes(i.kind));
  const lastNote = past.findLastIndex((i) => i.kind === "note");
  const talk = lastNote >= 0 && past.slice(lastNote + 1).every((i) => i.kind === "ava") ? past.slice(lastNote) : [];
  const was = (draft?.payload.was ?? []).filter((w) => mine.includes(w.key));
  const swaps = was.flatMap((w) => {
    const now = sections.flatMap((s) => s.blocks).find((b) => b.type === "message" && b.label === w.label);
    return now?.type === "message" && now.body !== w.body ? [{ label: w.label, was: w.body, now: now.body }] : [];
  });
  const returned = inCheckOrder(coaches ?? []).find((x) => x.job.column === "check" && x.job.back && x.coach.coach_id !== coachId);

  const open = (to: PickedJob) => {
    const target = coaches?.find((c) => c.coach_id === to.coachId);
    if (target && !(to.coachId === coachId && to.jobId === "connect")) router.push(openHref(target, to.jobId));
  };

  const run = async (label: string, url: string, body: Record<string, unknown>) => {
    if (busy) return false;
    setBusy(label);
    setError(null);
    const failed = await call(url, body);
    await Promise.all([load(), reload()]);
    setBusy(null);
    setError(failed);
    return !failed;
  };
  const good = () =>
    run("Saving it…", "/api/admin/launch/jobs", { action: "good", coachId, job: "connect", campaignId, seen: sections.map((s) => `${s.key}@${s.drafted_at}`) });
  const act = (label: string, body: Record<string, unknown>) => run(label, "/api/admin/launch/activity", { coachId, job: launchJobSpec("connect")!.scope, ...body });

  const state = working
    ? "Ava is changing the words"
    : elsewhere
      ? "Ava’s words to check are in another campaign"
      : here
        ? campaign.hidden
          ? `Ready for you to check. ${first} sees it once you press Good.`
          : "To check"
        : message
          ? `Agreed. ${first} hasn’t been told yet`
          : job.note;

  return (
    <div className="lg:group-data-[ava-open]/appshell:pr-[26.5rem]">
      <div>
        <div className="-mx-4 -mt-3 mb-3 border-b border-slate-200 bg-slate-50 px-4 py-2 md:-ml-8 md:pl-8 md:group-data-[ava-open]/appshell:mr-0 md:-mr-8 md:pr-8 md:group-data-[ava-open]/appshell:pr-2" role="region" aria-label={`${coach.name}’s launch, only BCA sees this`}>
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => router.push("/admin?view=jobs")} className={buttonClass("quiet", "small", "-ml-3")}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              Launch Jobs
            </button>
            <Drop
              label={
                <>
                  <JobFace coach={coach} size={20} />
                  <span className="font-semibold text-slate-900">{coach.name}</span>
                </>
              }
            >
              <JobList coach={coach} current="connect" onOpen={(jobId) => open({ coachId, jobId })} />
            </Drop>
            <Drop label="What we know" wide>
              <Facts key={coachId} coachId={coachId} first={first} />
            </Drop>
            <span className="ml-auto flex shrink-0 items-center gap-2">
              {elsewhere ? (
                <button type="button" onClick={() => router.push(campaignHref(coachId, elsewhere))} className={buttonClass("second", "small")}>
                  Open it
                </button>
              ) : null}
              {here && !working ? (
                <button type="button" disabled={Boolean(busy)} onClick={() => void good()} title={`${first} can see the campaign, still switched off. Nothing is sent.`} className={buttonClass("main", "small")}>
                  Good
                </button>
              ) : null}
              {next && !(next.coachId === coachId && next.jobId === "connect") ? (
                <button type="button" onClick={() => open(next)} className={buttonClass("second", "small")}>
                  Next
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-slate-600">
            {working ? <AvaHalo size={16} state="thinking" /> : null}
            <span role="status">{busy ?? state}</span>
          </p>
          {returned ? (
            <p className="mt-0.5 text-[13px]">
              <button type="button" onClick={() => open({ coachId: returned.coach.coach_id, jobId: returned.job.id })} className="font-medium text-[#0c5290] hover:underline">
                Next: {returned.coach.name}’s is ready to check →
              </button>
            </p>
          ) : null}
        </div>
        {error ?? job.error ? <p className="mb-3 text-sm text-rose-700">{error ?? job.error}</p> : null}
        {here && (talk.length || working) ? <LastComment talk={talk} asking={working ? job.note : null} changed={was.length} swaps={swaps} /> : null}
        {message && !working ? (
          <div className="mb-4 rounded-lg bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200">
            <MessageToSend
              key={message.id}
              item={message}
              first={first}
              about={campaign.name}
              busy={busy}
              onSend={(text) => act(`Sending to ${first}…`, { action: "send", id: message.id, text, campaignId })}
              onSkip={() => act("Moving it on…", { action: "dismiss", id: message.id })}
              onChange={() => requestAvaOpen()}
              onHold={() => void act("Holding it while you change it…", { action: "pause_message", id: message.id })}
            />
          </div>
        ) : null}
      </div>
      <div inert={working || undefined} className={working ? "opacity-60" : undefined}>
        {children(wordsVersion)}
      </div>
    </div>
  );
}

/** The same card as before, to compare until Zander has picked. */
export function OldCardLink({ coachId }: { coachId: string }) {
  const router = useRouter();
  return (
    <button type="button" onClick={() => router.push(`${jobHref({ coach_id: coachId, slug: null }, "connect")}&card=1`)} className={buttonClass("quiet", "small")}>
      Old card
    </button>
  );
}

function Drop({ label, wide, children }: { label: ReactNode; wide?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Escape also closes Ava: this one is only for the list.
      e.preventDefault();
      setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={buttonClass("quiet", "small")}>
        {label}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? (
        <div className={`absolute left-0 top-full z-40 mt-1 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-lg bg-white p-2 shadow-lg ring-1 ring-slate-200 ${wide ? "w-[min(26rem,85vw)] [&>div]:mt-0 [&>div]:border-t-0 [&>div]:pt-2" : "w-72"}`}>{children}</div>
      ) : null}
    </div>
  );
}
