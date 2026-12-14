"use client";

import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { AvaHalo } from "@/components/ava/AvaHalo";
import { LinkedInCampaignEditor } from "@/components/campaigns/LinkedInCampaignEditor";
import { Blocks } from "@/components/practice/document/Blocks";
import { StageCircle } from "@/components/practice/StageCircle";
import { sendTime } from "@/components/practice/comments/ScheduledMessage";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";
import { ActingOnCoach } from "@/contexts/ImpersonationContext";
import type { ActivityItem, DraftSection, ProspectSearchDraft } from "@/lib/launch/jobActivity";
import { connectHeld, launchJobSpec, type LaunchJob, type LaunchJobCoach, type LaunchJobId } from "@/lib/launch/jobs";
import type { JobCampaign, JobDetail } from "@/lib/launch/jobsServer";
import { addedToList, linesStillThere } from "@/lib/practiceKnowledge/addedLines";
import { blueprintPage } from "@/lib/practiceKnowledge/blueprint";
import type { BlueprintBlock } from "@/lib/practiceKnowledge/types";
import { formatSupportRelativeCompact } from "@/lib/support/tickets";
import { wordDiff } from "@/lib/wordDiff";

import { fetchDetail, JOB_LOOK, jobHeaders, keptDetail, type PickedJob } from "./launchJobsShared";

import "@/components/practice/document/blueprint.css";

/**
 * One job, in the middle of the coach's Launch page: its campaign in Get
 * Calls, what was said before, what's waiting now, and a box to tell Ava what
 * to change. A comment goes on to this coach's next job while she makes it, or
 * stays here when there isn't one; what she changed is marked in the words.
 */

export async function call(url: string, body: Record<string, unknown>): Promise<string | null> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await jobHeaders()) },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (res?.ok) return null;
  const data = (await res?.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? "Something went wrong. Try again.";
}

export function LaunchJobPanel({
  coach,
  job,
  version,
  place,
  avaOn,
  next,
  returned,
  onOpen,
  onMove,
  onReload,
}: {
  coach: LaunchJobCoach;
  job: LaunchJob;
  version: number;
  /** "2 of 3 for Paul": where this one is in the coach's Your check. */
  place: string;
  /** How many jobs Ava is working on, all coaches. */
  avaOn: number;
  next: PickedJob | null;
  /** Another coach's job Ava has finished changing. */
  returned: (PickedJob & { name: string }) | null;
  onOpen: (next: PickedJob) => void;
  onMove: (change: Partial<LaunchJob>) => void;
  onReload: () => Promise<void>;
}) {
  const spec = launchJobSpec(job.id)!;
  const first = coach.name.trim().split(/\s+/)[0];
  const [detail, setDetail] = useState<JobDetail | null>(() => keptDetail({ coachId: coach.coach_id, jobId: job.id }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [campaign, setCampaign] = useState<string | null>(null);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [earlier, setEarlier] = useState(false);
  /** Only the message to the coach is left, but BCA wants Ava to change the words after all. */
  const [change, setChange] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const found = await fetchDetail({ coachId: coach.coach_id, jobId: job.id });
    if (typeof found === "string") setError(found);
    else setDetail(found);
  }, [coach.coach_id, job.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    void load();
  }, [load, version]);

  const mine = (s: DraftSection) => !spec.sections || spec.sections.includes(s.key);
  const items = detail?.items ?? [];
  const openItems = items.filter((i) => i.status === "open");
  const draft = openItems.find((i) => i.kind === "draft" && (i.payload.sections ?? []).some(mine));
  const answers = openItems.find((i) => i.kind === "answers");
  const searches = openItems.find((i) => i.kind === "searches");
  const message = openItems.find((i) => i.kind === "message");
  const toRead = [draft, answers, searches].filter((i): i is ActivityItem => Boolean(i));
  const past = items.filter((i) => i.status !== "open" && i.kind !== "draft" && i.kind !== "searches" && i.kind !== "answers");
  // BCA's last comment and what came of it, until it's agreed.
  const lastNote = past.findLastIndex((i) => i.kind === "note");
  const talk = lastNote >= 0 && past.slice(lastNote + 1).every((i) => i.kind === "ava") ? past.slice(lastNote) : [];
  const history = talk.length ? past.slice(0, lastNote) : past;
  const was = (key: string) => (label: string) => (talk.length && !working ? draft?.payload.was?.find((w) => w.key === key && w.label === label)?.body : undefined);
  const changed = (draft?.payload.was ?? []).filter((w) => mine({ key: w.key } as DraftSection)).length;
  const agreed = [...items].reverse().find((i) => i.kind === "draft" && i.status === "saved" && (i.payload.sections ?? []).some(mine));
  const working = job.column === "working";
  const campaigns = detail?.campaigns ?? [];
  // Agreed words only ever go into one that's never been switched on.
  const drafts = campaigns.filter((c) => c.status === "draft");
  // Ava hasn't written it: there's nothing to agree until the coach's result is in.
  const held = job.id === "connect" && connectHeld(draft?.payload.sections ?? []);
  const choosing = Boolean(toRead.length) && job.id === "connect" && !held;
  const campaignId = campaign ?? (choosing ? drafts : campaigns)[0]?.id ?? "new";
  const shownCampaign = campaigns.find((c) => c.id === campaignId);
  // The words are in this campaign, and it has never been on: the real one is here to read and change.
  const placed = Boolean(shownCampaign) && draft?.payload.campaign === shownCampaign?.id;
  const real = job.id === "connect" && shownCampaign?.status === "draft" && (placed || !toRead.length) ? shownCampaign : null;
  const telling = Boolean(message) && !toRead.length && !working && !change;
  const page = spec.page ? blueprintPage(spec.page) : null;
  const asCoach = (path: string) => `${path}?impersonate=${encodeURIComponent(coach.coach_id)}`;

  const goTo = (to: PickedJob | null) => {
    if (to && !(to.coachId === coach.coach_id && to.jobId === job.id)) onOpen(to);
  };

  /** Hand it to Ava and go on to the next one. */
  const hand = async (action: "reply" | "start") => {
    const said = text.trim();
    if (busy || (action === "reply" && !said)) return;
    setBusy("Handing it to Ava…");
    setError(null);
    const failed = await call("/api/admin/launch/jobs", { action, coachId: coach.coach_id, job: job.id, text: said, campaignId: campaignId === "new" ? null : campaignId });
    setBusy(null);
    if (failed) {
      setError(failed);
      return;
    }
    setText("");
    onMove({ column: "working", note: said ? `"${said}"` : "Ava is on it" });
    setChange(false);
    // One coach at a time: on to their next one, or stay and see it change.
    if (next?.coachId === coach.coach_id) goTo(next);
    else {
      bodyRef.current?.scrollTo({ top: 0 });
      void load();
    }
  };

  const good = async () => {
    if (busy) return;
    setBusy("Saving it…");
    setError(null);
    const failed = await call("/api/admin/launch/jobs", {
      action: "good",
      coachId: coach.coach_id,
      job: job.id,
      campaignId: campaignId === "new" ? null : campaignId,
      picks: searches ? (searches.payload.searches ?? []).map((s) => ({ id: s.id, on: ticks[s.id] ?? s.on })) : undefined,
      seen: toRead.flatMap((i) => (i.kind === "draft" ? (i.payload.sections ?? []).filter(mine).map((s) => `${s.key}@${s.drafted_at}`) : [i.id])),
    });
    await Promise.all([load(), onReload()]);
    setBusy(null);
    if (failed) setError(failed);
    else bodyRef.current?.scrollTo({ top: 0 });
  };

  /** Ava's older actions: send or drop the message, change words by hand. */
  const act = async (label: string, body: Record<string, unknown>) => {
    if (busy) return false;
    setBusy(label);
    setError(null);
    const failed = await call("/api/admin/launch/activity", { coachId: coach.coach_id, job: spec.scope, ...body });
    // Changed words only touch this page: the next edit can be saved without waiting for the board.
    const board = onReload();
    await (body.action === "edit" || body.action === "edit_answer" ? load() : Promise.all([load(), board]));
    setBusy(null);
    if (failed) setError(failed);
    return !failed;
  };

  const saveMessageBlock = (section: DraftSection) => async (index: number, body: string) => {
    const blocks = section.blocks.map((b, i): BlueprintBlock => (i === index && b.type === "message" ? { ...b, body } : b));
    return act("Saving your words…", { action: "edit", id: draft!.id, key: section.key, blocks });
  };

  return (
    <section aria-label={`${coach.name}: ${job.title}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-2.5 md:px-8">
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-[17px] font-semibold text-slate-900">
          <StageCircle look={JOB_LOOK[job.column]} />
          <span className="truncate">{job.title}</span>
        </h2>
        {avaOn ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-600 max-sm:hidden">
            <AvaHalo size={16} state="thinking" />
            Ava is on {avaOn}
          </span>
        ) : null}
        {returned ? (
          <button type="button" onClick={() => goTo(returned)} className={buttonClass("quiet", "small")}>
            {returned.name} is back from Ava
          </button>
        ) : null}
        <span className="text-[13px] tabular-nums text-slate-500">{place}</span>
        {next ? (
          <button type="button" onClick={() => goTo(next)} className={buttonClass("second", "small")}>
            Next
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </header>

      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 md:px-8">
        <div className="mx-auto max-w-[64rem]">
          {!detail ? (
            <p className="text-sm text-slate-500">{error ?? "Loading…"}</p>
          ) : (
            <>
              {spec.id === "connect" || spec.id === "go-live" ? (
                <CampaignStrip
                  campaigns={choosing ? drafts : campaigns}
                  campaign={shownCampaign}
                  choosing={choosing}
                  placed={choosing && placed}
                  onPick={setCampaign}
                  href={shownCampaign ? asCoach(`/coach/campaigns/${encodeURIComponent(shownCampaign.id)}`) : null}
                />
              ) : null}

              {history.length ? (
                <History items={earlier ? history : talk.length ? [] : history.slice(-3)} first={first} hidden={earlier ? 0 : talk.length ? history.length : Math.max(0, history.length - 3)} onMore={() => setEarlier(true)} />
              ) : null}

              {talk.length || working ? <LastComment
                  talk={talk}
                  asking={working ? job.note : null}
                  changed={changed}
                  swaps={
                    real && draft
                      ? (draft.payload.was ?? []).flatMap((w) => {
                          const now = (draft.payload.sections ?? []).filter(mine).flatMap((s) => s.blocks).find((b) => b.type === "message" && b.label === w.label);
                          return now?.type === "message" && now.body !== w.body ? [{ label: w.label, was: w.body, now: now.body }] : [];
                        })
                      : []
                  }
                /> : null}

              {answers ? <Boxes item={answers} first={first} disabled={Boolean(busy) || working} onSave={(path, value) => act("Saving your words…", { action: "edit_answer", id: answers.id, path, text: value })} /> : null}
              {searches ? <Lists searches={searches.payload.searches ?? []} thinking={searches.payload.thinking} note={searches.body} ticks={ticks} disabled={Boolean(busy) || working} onTick={(id, on) => setTicks((t) => ({ ...t, [id]: on }))} /> : null}
              {real ? (
                <div inert={working || undefined} className={working ? "opacity-60" : undefined}>
                  <ActingOnCoach coachId={coach.coach_id}>
                    <LinkedInCampaignEditor key={real.id} words={{ campaignId: real.id, version: (draft?.payload.sections ?? []).find(mine)?.drafted_at ?? "" }} />
                  </ActingOnCoach>
                </div>
              ) : draft ? (
                <div className="bp-doc @container space-y-8">
                  {draft.payload.failed?.length ? <p className="text-sm text-rose-700">Ava couldn&rsquo;t write: {draft.payload.failed.join(", ")}.</p> : null}
                  {(draft.payload.sections ?? []).filter(mine).map((section) => (
                    <section key={section.key}>
                      {(draft.payload.sections ?? []).filter(mine).length > 1 ? <h3 className="mb-3 text-subhead font-semibold text-slate-900">{section.title}</h3> : null}
                      <Sequence blocks={section.blocks} was={was(section.key)} onSaveMessage={working ? undefined : saveMessageBlock(section)} />
                    </section>
                  ))}
                </div>
              ) : null}

              {!toRead.length && !message ? <NothingWaiting coach={coach} job={job} first={first} agreed={shownCampaign?.messages.length ? undefined : agreed} mine={mine} busy={Boolean(busy)} onStart={() => void hand("start")} canStart={Boolean(spec.scope)} /> : null}

              {!real && !toRead.length && shownCampaign?.messages.length ? (
                <div className={`bp-doc @container ${message ? "" : "mt-5"}`}>
                  <Sequence blocks={shownCampaign.messages.map((m): BlueprintBlock => ({ type: "message", ...m }))} />
                </div>
              ) : null}

              {page && !shownCampaign ? (
                <p className="mt-6">
                  <a href={asCoach(page.href)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0c5290] hover:underline">
                    {page.inApp ? `Open ${first}’s ${page.slug === "lists" ? "Contacts" : "Campaigns"}` : `Open it in ${first}’s Blueprint`}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      {telling && message ? (
        <footer className="shrink-0 border-t border-slate-200 px-5 py-3 md:px-8">
          <div className="mx-auto max-w-[64rem]">
            {error ? <p className="mb-2 text-sm text-rose-700">{error}</p> : null}
            <MessageToSend
              key={message.id}
              item={message}
              first={first}
              about={shownCampaign?.name ?? null}
              busy={busy}
              onSend={(words) => act(`Sending to ${first}…`, { action: "send", id: message.id, text: words, campaignId: shownCampaign?.id ?? null })}
              onSkip={() => act("Moving it on…", { action: "dismiss", id: message.id })}
              onChange={() => setChange(true)}
              onHold={() => void act("Holding it while you change it…", { action: "pause_message", id: message.id })}
            />
          </div>
        </footer>
      ) : spec.scope ? (
        <footer className="shrink-0 border-t border-slate-200 px-5 py-3 md:px-8">
          <div className="mx-auto max-w-[64rem]">
            {working ? (
              <p role="status" className="flex items-center gap-2.5 text-sm text-slate-600">
                <AvaHalo size={22} state="thinking" />
                Ava is on it. Stay and it shows here, or carry on and it comes back to you.
              </p>
            ) : (
              <>
                {error ?? job.error ? <p className="mb-2 text-sm text-rose-700">{error ?? job.error}</p> : null}
                <textarea
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void hand("reply");
                    }
                  }}
                  aria-label="Tell Ava what to change"
                  placeholder={held ? `Tell Ava ${first}’s result and she writes the campaign…` : toRead.length ? "Tell Ava what to change…" : "Ask Ava for something on this one…"}
                  className={fieldClass("textarea", "normal", "resize-none")}
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="flex-1 text-right text-[13px] text-slate-500">{busy}</span>
                  <button type="button" disabled={Boolean(busy) || !text.trim()} onClick={() => void hand("reply")} className={buttonClass(toRead.length && !text.trim() ? "second" : "main", "small")}>
                    Send to Ava
                  </button>
                  {toRead.length && !held ? (
                    <button
                      type="button"
                      disabled={Boolean(busy) || Boolean(text.trim())}
                      title={text.trim() ? "You've written a change: send it to Ava, or clear it first" : GOOD_HINT[job.id] ?? `Goes into ${first}'s Blueprint. Nothing is sent to ${first}.`}
                      onClick={() => void good()}
                      className={buttonClass("main", "small")}
                    >
                      {searches ? "Good, import them" : "Good"}
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </footer>
      ) : null}
    </section>
  );
}

const GOOD_HINT: Partial<Record<LaunchJobId, string>> = {
  connect: "The coach can see the campaign, still switched off. Nothing is sent.",
  linkedin: "Goes into their LinkedIn page for them to copy across. Nothing is sent.",
  lists: "Starts importing the ticked lists into their Prospects.",
};

/** BCA's last comment and what Ava did about it: the first thing to see when a job comes back. */
export function LastComment({ talk, asking, changed, swaps }: { talk: ActivityItem[]; asking: string | null; changed: number; /** Shown here when the words below are the campaign's own editor. */ swaps: { label: string; was: string; now: string }[] }) {
  const working = asking !== null;
  const [note, ...rest] = talk;
  // The board knows the new comment before the history here has it. It quotes BCA's words, cut short when long.
  const quoted = asking?.match(/^"([\s\S]*?)…?"$/)?.[1];
  const said = working && quoted && !note?.body.startsWith(quoted) ? quoted : working && !quoted ? null : note?.body;
  const answer = rest.at(-1);
  const nothing = !working && answer?.payload.changed === false;
  return (
    <div className={`mb-5 space-y-2 rounded-lg px-4 py-3 text-sm leading-normal ring-1 ring-inset ${working ? "bg-slate-50 ring-slate-200" : nothing ? "bg-amber-50 ring-amber-200" : "bg-emerald-50 ring-emerald-200"}`}>
      {said ? (
        <p className="whitespace-pre-wrap text-slate-700">
          <span className="mr-1.5 font-semibold text-slate-900">You</span>
          {said}
        </p>
      ) : null}
      {working ? (
        <p className="flex items-center gap-2 text-slate-700">
          <AvaHalo size={16} state="thinking" />
          {quoted ? "Ava is changing it…" : "Ava is on it…"}
        </p>
      ) : answer ? (
        <p className="whitespace-pre-wrap text-slate-900">
          <span className="mr-1.5 font-semibold">Ava</span>
          {answer.body}
        </p>
      ) : null}
      {nothing ? <p className="font-medium text-amber-900">Nothing has changed yet. Answer her below.</p> : null}
      {!working && changed ? <p className="text-slate-600">{changed === 1 ? "1 message changed" : `${changed} messages changed`}: new words in green, old ones crossed out.</p> : null}
      {working
        ? null
        : swaps.map((s) => (
            <div key={s.label} className="rounded-md bg-white px-3 py-2 ring-1 ring-inset ring-emerald-200">
              <p className="font-semibold text-slate-900">{s.label}</p>
              <p className="whitespace-pre-wrap text-slate-800">
                {wordDiff(s.was, s.now).map((part, i) =>
                  part.kind === "same" ? part.text : part.kind === "new" ? <ins key={i} className="rounded-sm bg-emerald-100 text-emerald-950 no-underline">{part.text}</ins> : <del key={i} className="text-slate-500">{part.text}</del>
                )}
              </p>
            </div>
          ))}
    </div>
  );
}

function History({ items, first, hidden, onMore }: { items: ActivityItem[]; first: string; hidden: number; onMore: () => void }) {
  return (
    <div className="mb-5 border-b border-slate-100 pb-4">
      {hidden ? (
        <button type="button" onClick={onMore} className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-slate-500 hover:text-slate-900">
          {hidden} earlier
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
      <ol className="space-y-2">
        {items.map((item) => {
          const who = item.kind === "ava" ? "Ava" : item.kind === "note" ? "You" : item.kind === "message" ? (item.status === "sent" ? `Sent to ${first}` : "Not sent") : null;
          return (
            <li key={item.id} className="flex items-baseline gap-2 text-sm leading-normal">
              <p className={`min-w-0 flex-1 whitespace-pre-wrap ${who ? "text-slate-700" : "text-slate-500"}`}>
                {who ? <span className="mr-1.5 font-semibold text-slate-900">{who}</span> : null}
                {item.body}
              </p>
              <time dateTime={item.created_at} title={new Date(item.created_at).toLocaleString("en-GB")} className="shrink-0 text-xs tabular-nums text-slate-400">
                {formatSupportRelativeCompact(item.created_at)}
              </time>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const CAMPAIGN_STATUS: Record<string, string> = { draft: "Switched off", running: "Sending", paused: "Paused", completed: "Finished" };

/** The campaign in Get Calls this is about, at the top: which one, whether it's on, who's in it, and the way to it. */
function CampaignStrip({
  campaigns,
  campaign,
  choosing,
  placed,
  onPick,
  href,
}: {
  campaigns: JobCampaign[];
  campaign?: JobCampaign;
  /** Not agreed yet: BCA can still pick where the words go. */
  choosing: boolean;
  /** The words being read are already in this campaign. */
  placed: boolean;
  onPick: (id: string) => void;
  href: string | null;
}) {
  if (!campaigns.length && !choosing) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200">
      <span className="text-sm text-slate-600">{placed ? "These words are in" : choosing ? "Good puts this into" : "Campaign"}</span>
      {choosing || campaigns.length > 1 ? (
        <select aria-label="Campaign" value={campaign?.id ?? "new"} onChange={(e) => onPick(e.target.value)} className={fieldClass("select", "small", "min-w-0 max-w-[14rem]")}>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          {choosing ? <option value="new">A new campaign</option> : null}
        </select>
      ) : (
        <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{campaign?.name}</span>
      )}
      <span className="flex-1 whitespace-nowrap text-sm text-slate-600">
        {campaign ? `${CAMPAIGN_STATUS[campaign.status] ?? campaign.status}${campaign.hidden ? ", hidden from the coach until Good" : ""} · ${campaign.people ? `${campaign.people.toLocaleString("en-GB")} people` : "nobody in it yet"}` : "Made when you press Good, switched off"}
      </span>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass("second", "small")}>
          Open the campaign
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}

/** A campaign's words, straight in: the two connection requests side by side, without Ava's summary above them. */
function Sequence({ blocks, was, onSaveMessage }: { blocks: BlueprintBlock[]; was?: (label: string) => string | undefined; onSaveMessage?: (index: number, body: string) => Promise<boolean> }) {
  const at = (test: RegExp) => blocks.findIndex((b) => b.type === "message" && test.test(b.label ?? ""));
  const a = at(/^connection request\s*(a)?$/i);
  const b = at(/^connection request b$/i);
  if (a < 0 || b < 0) return <Blocks blocks={blocks} was={was} onSaveMessage={onSaveMessage} />;
  // Short names, so the two can be told apart side by side on a laptop.
  const one = (index: number, label: string) => {
    const block = blocks[index] as Extract<BlueprintBlock, { type: "message" }>;
    return <Blocks blocks={[{ ...block, label }]} was={() => was?.(block.label ?? "")} onSaveMessage={onSaveMessage ? (_, body) => onSaveMessage(index, body) : undefined} />;
  };
  // B's own heading goes: its card says what it is.
  const rest = blocks.map((block, index) => ({ block, index })).filter(({ block, index }) => index > a && index !== b && !(block.type === "heading" && /connection request b/i.test(block.text)));
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 @3xl:grid-cols-2">
        {one(a, "Request A")}
        {one(b, "Request B")}
      </div>
      <Blocks blocks={rest.map((x) => x.block)} was={was} onSaveMessage={onSaveMessage ? (i, body) => onSaveMessage(rest[i].index, body) : undefined} />
    </div>
  );
}

/** The last step on a job: tell the coach. Sent from here as Ava, or BCA tells them another way. */
export function MessageToSend({
  item,
  first,
  about,
  busy,
  onSend,
  onSkip,
  onChange,
  onHold,
}: {
  item: ActivityItem;
  first: string;
  /** The campaign the chat will be about. */
  about: string | null;
  busy: string | null;
  onSend: (text: string) => Promise<boolean>;
  onSkip: () => Promise<boolean>;
  onChange: () => void;
  /** It sends itself (9 Dec): typing holds it, so half-changed words never go. */
  onHold: () => void;
}) {
  const [text, setText] = useState(item.body);
  const [held, setHeld] = useState(false);
  const sendAt = held ? null : item.payload.send_at;
  return (
    <>
      <p className="text-sm text-slate-600">
        <span className="mr-1.5 font-semibold text-slate-900">Tell {first}</span>
        {about ? `Starts a chat about this campaign, with a button that opens it, and emails ${first}. Signed Ava.` : "Goes into their Blueprint chat and by email, signed Ava."}
        {sendAt ? ` Scheduled for ${sendTime(sendAt)}.` : null}
      </p>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (sendAt) {
            setHeld(true);
            onHold();
          }
        }}
        rows={3} aria-label={`Message to ${first}`} className={fieldClass("textarea", "normal", "mt-2 resize-y")} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={Boolean(busy)} onClick={onChange} className={buttonClass("quiet", "small")}>
          Ask Ava to change the words
        </button>
        <span className="flex-1 text-right text-[13px] text-slate-500">{busy}</span>
        <button type="button" disabled={Boolean(busy)} onClick={() => void onSkip()} className={buttonClass("second", "small")}>
          I&rsquo;ll tell them myself
        </button>
        <button type="button" disabled={Boolean(busy) || !text.trim()} onClick={() => void onSend(text)} className={buttonClass("main", "small")}>
          Send to {first}
        </button>
      </div>
    </>
  );
}

/** Boxes Ava filled in. Click one to change it by hand. */
function Boxes({ item, first, disabled, onSave }: { item: ActivityItem; first: string; disabled: boolean; onSave: (path: string, value: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState<{ path: string; value: string } | null>(null);
  const missing = item.payload.missing ?? [];
  return (
    <section className="mb-8">
      {item.payload.thinking ? <p className="mb-4 text-sm leading-normal text-slate-600">{item.payload.thinking}</p> : null}
      <dl className="divide-y divide-slate-100">
        {(item.payload.answers ?? []).map((a) => (
          <div key={a.path} className="py-3 first:pt-0">
            <dt className="flex items-baseline gap-2 text-sm font-semibold text-slate-900">
              <span className="flex-1">{a.label}</span>
              {editing?.path === a.path ? null : (
                <button type="button" disabled={disabled} onClick={() => setEditing({ path: a.path, value: a.value })} className="text-[13px] font-medium text-[#0c5290] hover:underline disabled:opacity-50">
                  Edit
                </button>
              )}
            </dt>
            {editing?.path === a.path ? (
              <dd className="mt-1.5">
                <textarea value={editing.value} onChange={(e) => setEditing({ path: a.path, value: e.target.value })} rows={Math.min(10, Math.max(3, editing.value.split("\n").length + 1))} aria-label={a.label} className={fieldClass("textarea", "normal", "resize-y")} />
                <span className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={disabled || !editing.value.trim()}
                    onClick={async () => {
                      if (await onSave(a.path, editing.value.trim())) setEditing(null);
                    }}
                    className={buttonClass("main", "small")}
                  >
                    Save
                  </button>
                  <button type="button" onClick={() => setEditing(null)} className={buttonClass("quiet", "small")}>
                    Cancel
                  </button>
                </span>
              </dd>
            ) : (
              <dd className="mt-0.5 whitespace-pre-wrap text-[15px] leading-normal text-slate-700">
                {a.own
                  ? addedToList(a.value.split("\n"), a.own, a.own).lines.map((line) => (
                      <span key={line} className={`block ${linesStillThere(a.own, [line]).length ? "" : "text-sky-700"}`}>
                        {line}
                        {linesStillThere(a.own, [line]).length ? null : <span className="ml-2 text-xs">Added by Ava</span>}
                      </span>
                    ))
                  : a.value}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {missing.length ? (
        <p className="mt-3 text-sm text-amber-800">
          Only {first} knows: {missing.map((m) => m.label).join(", ")}.
        </p>
      ) : null}
    </section>
  );
}

function Lists({ searches, thinking, note, ticks, disabled, onTick }: { searches: ProspectSearchDraft[]; thinking?: string; note: string; ticks: Record<string, boolean>; disabled: boolean; onTick: (id: string, on: boolean) => void }) {
  const on = (s: ProspectSearchDraft) => ticks[s.id] ?? s.on;
  const total = searches.filter(on).reduce((n, s) => n + (s.size ?? 0), 0);
  return (
    <section>
      {thinking ? <p className="text-[15px] leading-normal text-slate-700">{thinking}</p> : null}
      {note ? <p className="mt-2 text-sm text-amber-800">{note}</p> : null}
      <ul className="mt-4 divide-y divide-slate-100 border-y border-slate-100">
        {searches.map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-2.5">
            <input type="checkbox" checked={on(s)} disabled={disabled} onChange={(e) => onTick(s.id, e.target.checked)} aria-label={`Import ${s.label}`} className="mt-1 h-4 w-4 accent-sky-600" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{s.label}</p>
              {s.why ? <p className="text-sm text-slate-600">{s.why}</p> : null}
            </div>
            <p className="shrink-0 text-right text-sm tabular-nums text-slate-600">
              {s.size === null ? "Size unknown" : s.size.toLocaleString("en-GB")}
              {s.quality?.checked ? (
                <span className="block text-xs text-slate-500" title={s.quality.note || undefined}>
                  {s.quality.fit} of {s.quality.checked} fit
                </span>
              ) : null}
            </p>
            <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} in Sales Navigator`} title="Open in Sales Navigator" className="mt-0.5 text-[#0c5290]">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-slate-600">{total.toLocaleString("en-GB")} people ticked.</p>
    </section>
  );
}

/** Nothing of Ava's to read: where the job is, and the way on. */
function NothingWaiting({
  coach,
  job,
  first,
  agreed,
  mine,
  busy,
  canStart,
  onStart,
}: {
  coach: LaunchJobCoach;
  job: LaunchJob;
  first: string;
  agreed?: ActivityItem;
  mine: (s: DraftSection) => boolean;
  busy: boolean;
  canStart: boolean;
  onStart: () => void;
}) {
  const [show, setShow] = useState(false);
  if (job.column === "working") return null;
  return (
    <section>
      <p className="flex items-center gap-2 text-[15px] text-slate-800">
        <StageCircle look={JOB_LOOK[job.column]} />
        {job.note}
      </p>
      {job.column === "todo" && canStart && !job.blocked ? (
        <button type="button" disabled={busy} onClick={onStart} className={buttonClass("main", "small", "mt-3")}>
          Start Ava
        </button>
      ) : null}
      {job.id === "go-live" && !coach.sending ? (
        <p className="mt-2 text-sm text-slate-500">Open the campaign as {first} to add people and switch it on. Nothing here switches it on for you.</p>
      ) : null}
      {agreed ? (
        <>
          <button type="button" aria-expanded={show} onClick={() => setShow((v) => !v)} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
            What you agreed
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${show ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {show ? (
            <div className="bp-doc @container mt-3 space-y-8">
              {(agreed.payload.sections ?? []).filter(mine).map((s) => (
                <Blocks key={s.key} blocks={s.blocks} />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
