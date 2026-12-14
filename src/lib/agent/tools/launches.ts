import { inCheckOrder, LAUNCH_JOB_COLUMNS, launchJobSpec, LAUNCH_JOBS, nextToCheck, type LaunchJob, type LaunchJobCoach, type LaunchJobId } from "@/lib/launch/jobs";
import { GETTING_LIVE_STEPS, type GettingLiveStepKey } from "@/lib/gettingLiveSteps";
import type { ActivityItem, DraftSection } from "@/lib/launch/jobActivity";
import type { JobDetail } from "@/lib/launch/jobsServer";
import { BCA_RULES_FILE, loadBcaRules, RULE_PARTS, withRule, type RulePart } from "@/lib/practiceKnowledge/bcaRules";
import { blocksToMarkdown } from "@/lib/practiceKnowledge/blocks";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

import { launchCardHref, launchCardOnScreen } from "../launchScreen";
import type { AgentMode, AgentToolContext, AgentToolDef } from "../types";
import { AgentToolError, bool, isUuid, str, strList } from "./util";

/**
 * Ava runs launches with BCA (7 Dec): every coach's launch at once, the next
 * card on screen, a comment handed over while BCA moves on. Admin only, every
 * tool here: a coach's Ava must never see another coach. The work itself is
 * the Launch Jobs board's (src/lib/launch/jobsServer.ts), so a card is the
 * same card whichever way it's worked. Nothing here sends or goes live.
 */

const BCA_ONLY: AgentMode[] = ["admin"];
const WORDS_MAX = 7_000;
const JOB_IDS = LAUNCH_JOBS.map((j) => j.id);

// jobsServer is server-only, so it's loaded when a tool runs (the tests read this file's definitions).
const server = () => import("@/lib/launch/jobsServer");

/**
 * The board takes a few seconds to add up, and Ava needs it to find any card.
 * One load serves a few questions in a row. It's only for finding a card: what
 * she writes to or agrees is checked again by the board itself.
 */
const BOARD_KEPT_MS = 20_000;
let keptBoard: { at: number; load: Promise<LaunchJobCoach[]> } | null = null;

function loadBoard(): Promise<LaunchJobCoach[]> {
  if (keptBoard && Date.now() - keptBoard.at < BOARD_KEPT_MS) return keptBoard.load;
  const load = server().then((s) => s.loadLaunchJobs());
  const mine = { at: Date.now(), load };
  keptBoard = mine;
  load.catch(() => {
    if (keptBoard === mine) keptBoard = null;
  });
  return load;
}

/** Something on it just changed: the next question gets the new one. */
function reloadBoard(): Promise<LaunchJobCoach[]> {
  keptBoard = null;
  return loadBoard();
}

/** Start adding up the board while Ava is still thinking about which card she wants. */
export function warmLaunchBoard(): void {
  loadBoard().catch(() => {});
}

const columnLabel = (job: LaunchJob) => LAUNCH_JOB_COLUMNS.find((c) => c.id === job.column)?.label ?? job.column;
const jobLine = (job: LaunchJob) => ({
  job: job.id,
  title: job.title,
  where: `${columnLabel(job)}${job.blocked ? " (something else first)" : ""}`,
  note: job.note,
  ...(job.error ? { last_try_failed: job.error } : {}),
});

type Card = { coach: LaunchJobCoach; job: LaunchJob };

function cardOf(coaches: LaunchJobCoach[], at: { coachId: string; jobId: string } | null): Card | null {
  const coach = at ? coaches.find((c) => c.coach_id === at.coachId) : undefined;
  const job = coach?.jobs.find((j) => j.id === at?.jobId);
  return coach && job ? { coach, job } : null;
}

const cardRef = (card: Card | null) => (card ? { coach_id: card.coach.coach_id, coach: card.coach.name, job: card.job.id, title: card.job.title, note: card.job.note } : null);

/** The next card for BCA: the rest of this coach first, then the next coach. */
function nextCard(coaches: LaunchJobCoach[], after: { coachId: string; jobId: string } | null): Card | null {
  const same = after ? nextToCheck(coaches.filter((c) => c.coach_id === after.coachId), after) : null;
  const next = cardOf(coaches, same ?? nextToCheck(coaches, after));
  // Round again to the one they're on: there isn't another.
  return next && after && next.coach.coach_id === after.coachId && next.job.id === after.jobId ? null : next;
}

async function findCard(input: Record<string, unknown>): Promise<Card & { all: LaunchJobCoach[] }> {
  const coachId = str(input, "coach_id");
  const jobId = str(input, "job");
  if (!isUuid(coachId)) throw new AgentToolError("Use a coach_id from launch_board.");
  const all = await loadBoard();
  const coach = all.find((c) => c.coach_id === coachId);
  if (!coach) throw new AgentToolError("That coach isn't on the launch list.");
  const job = coach.jobs.find((j) => j.id === jobId);
  if (!job) throw new AgentToolError(`${coach.name} has no "${jobId}" card. Their cards: ${coach.jobs.map((j) => j.id).join(", ")}.`);
  return { all, coach, job };
}

/** What's on a card now, the way the page shows it. */
function onCard(detail: JobDetail, jobId: LaunchJobId) {
  const spec = launchJobSpec(jobId)!;
  const mine = (s: Pick<DraftSection, "key">) => !spec.sections || spec.sections.includes(s.key);
  const open = detail.items.filter((i) => i.status === "open");
  const draft = open.find((i) => i.kind === "draft" && (i.payload.sections ?? []).some(mine));
  const answers = jobId === "existing" ? undefined : open.find((i) => i.kind === "answers");
  const searches = open.find((i) => i.kind === "searches");
  const message = jobId === "existing" ? undefined : open.find((i) => i.kind === "message");
  const toRead = [draft, answers, searches].filter((i): i is ActivityItem => Boolean(i));
  // The exact version read: Good is refused when Ava has changed it since.
  const seen = toRead.flatMap((i) => (i.kind === "draft" ? (i.payload.sections ?? []).filter(mine).map((s) => `${s.key}@${s.drafted_at}`) : [i.id]));
  const fresh = detail.campaigns.filter((c) => c.status === "draft");
  const campaign = (jobId === "connect" && toRead.length ? fresh : detail.campaigns)[0] ?? null;
  return { draft, answers, searches, message, toRead, seen, campaign, mine };
}

function cardWords(detail: JobDetail, jobId: LaunchJobId): string {
  const { draft, answers, searches, campaign, mine } = onCard(detail, jobId);
  const parts = [
    ...(draft?.payload.sections ?? []).filter(mine).map((s) => `## ${s.title}\n\n${blocksToMarkdown(s.blocks, 3)}`),
    answers ? `## Boxes Ava filled in\n\n${(answers.payload.answers ?? []).map((a) => `${a.label}: ${a.value}`).join("\n")}` : "",
    searches
      ? `## Lists\n\n${(searches.payload.searches ?? []).map((s) => `- ${s.label}${s.size === null ? "" : ` (${s.size.toLocaleString("en-GB")} people${s.roughSize ? ", rough" : ""})`}${s.on ? "" : ", not ticked"}: ${s.why}`).join("\n")}`
      : "",
  ].filter(Boolean);
  // Nothing waiting: the words are the campaign's own.
  if (!parts.length && campaign) parts.push(`## ${campaign.name}\n\n${campaign.messages.map((m) => `### ${m.label}\n${m.body}`).join("\n\n")}`);
  const text = parts.join("\n\n");
  return text.length > WORDS_MAX ? `${text.slice(0, WORDS_MAX)}…` : text;
}

/** Good is only for the card BCA is looking at, so one can't be agreed unread or in a batch. */
async function notOnScreen(ctx: AgentToolContext, coachId: string, jobId: string): Promise<string | null> {
  const card = await launchCardOnScreen(ctx.screenPath);
  if (card?.coach.id === coachId && card.job === jobId) return null;
  return "That card wasn't on their screen when they said it. Open it with open_launch_card and move_page true, then wait for them to read it and say it's good.";
}

/** Start now, and keep the server up until it's finished. */
async function inBackground(label: string, work: () => Promise<unknown>): Promise<void> {
  const running = work().catch((err) => console.error(`${label}:`, err instanceof Error ? err.message : "failed"));
  const { after } = await import("next/server");
  after(() => running);
}

/** Anything changed or agreed can unlock what comes after it. */
async function advance(coachId: string, userId: string): Promise<void> {
  const { advanceCoach } = await import("@/lib/launch/avaAuto");
  await advanceCoach(coachId, userId);
}

/** Steps BCA can tick by hand. Campaign live is only ever what the app sees running. */
const HAND_STEPS = GETTING_LIVE_STEPS.filter((s) => s.key !== "campaign_live").map((s) => s.key);

function handSteps(input: Record<string, unknown>, key: "tick" | "untick"): GettingLiveStepKey[] {
  const asked = strList(input, key);
  const wrong = asked.filter((s) => !HAND_STEPS.some((k) => k === s));
  if (wrong.length) throw new AgentToolError(`Can't ${key} ${wrong.join(", ")}. Steps: ${HAND_STEPS.join(", ")}. Campaign live ticks itself when a campaign is running.`);
  return asked as GettingLiveStepKey[];
}

const CARD_PROPERTIES = {
  coach_id: { type: "string", description: "From launch_board, or the working state" },
  job: { type: "string", enum: JOB_IDS },
};

export const launchTools: AgentToolDef[] = [
  {
    name: "launch_board",
    label: "Looking at every launch",
    modes: BCA_ONLY,
    description:
      "Admin only. Every coach BCA is launching: who is sending, each unfinished card and where it is (To do, Working, Your check, With coach), what their go-live still waits on, and the next card for BCA to check. Read it before saying what to focus on, who is next or who is waiting on whom.",
    input_schema: { type: "object", properties: {} },
    run: async () => {
      const coaches = await loadBoard();
      const count = (column: LaunchJob["column"]) => coaches.reduce((n, c) => n + c.jobs.filter((j) => j.column === column).length, 0);
      return {
        coaches_launching: coaches.length,
        sending: coaches.filter((c) => c.sending).length,
        cards_for_bca_to_check: count("check"),
        cards_ava_is_working_on: count("working"),
        next_to_check: cardRef(nextCard(coaches, null)),
        back_from_ava: inCheckOrder(coaches).filter((x) => x.job.column === "check" && x.job.back).map(cardRef),
        coaches: coaches.map((c) => ({
          coach_id: c.coach_id,
          name: c.name,
          sending: c.sending,
          // One line a card: every coach has to fit in what Ava can read at once.
          not_finished: c.jobs.filter((j) => j.column !== "done").map((j) => `${j.id}: ${columnLabel(j)}${j.blocked ? " (something else first)" : ""}. ${j.error ? `Last try failed: ${j.error}` : j.note}`),
        })),
      };
    },
  },
  {
    name: "launch_checklist",
    label: "Looking at their launch steps",
    modes: BCA_ONLY,
    description:
      "Admin only. One coach's launch steps (About You, Blueprint call, LinkedIn profile, prospect list, campaign, coach agrees, first reply and so on): what's done, and whether the app saw it or BCA ticked it. Can also put a coach on the launch list, and tick or untick steps by hand, when BCA asks. With only a coach_id it just reads. Ticking never releases, sends or switches anything on.",
    input_schema: {
      type: "object",
      properties: {
        coach_id: { type: "string", description: "From launch_board, or find_coach for someone not on the list" },
        add_to_list: { type: "boolean", description: "true puts them on the launch list" },
        tick: { type: "array", items: { type: "string", enum: HAND_STEPS }, description: "Steps BCA says are done" },
        untick: { type: "array", items: { type: "string", enum: HAND_STEPS }, description: "Hand ticks to take off" },
      },
      required: ["coach_id"],
    },
    run: async (input, ctx) => {
      const coachId = str(input, "coach_id");
      if (!isUuid(coachId)) throw new AgentToolError("Use a coach_id from launch_board or find_coach.");
      const tick = handSteps(input, "tick");
      const untick = handSteps(input, "untick");
      const add = bool(input, "add_to_list") === true;
      const { data: person, error } = await supabaseAdmin.from("profiles").select("full_name, role, access_removed_at").eq("id", coachId).maybeSingle();
      if (error) throw new Error(error.message);
      if (person?.role !== "coach" || person.access_removed_at) throw new AgentToolError("That isn't a current coach.");
      const name = String(person.full_name ?? "That coach");

      const { loadGettingLive, saveGettingLive } = await import("@/lib/gettingLive");
      const load = async () => (await loadGettingLive({ coachId })).rows.find((r) => r.coach_id === coachId);
      let row = await load();
      if (!row && !add) {
        if (tick.length || untick.length) throw new AgentToolError(`${name} isn't on the launch list. Add them first, if BCA wants that.`);
        return { coach: name, on_launch_list: false };
      }
      const changes = [...(add && !row ? [{ add: true }] : []), ...tick.map((step) => ({ tick: { step, on: true } })), ...untick.map((step) => ({ tick: { step, on: false } }))];
      // One at a time: each save reads the ticks already there.
      for (const change of changes) {
        const saved = await saveGettingLive({ coach_id: coachId, ...change }, ctx.actorUserId);
        if (saved !== "ok") throw new Error("Launch steps can't be saved right now.");
      }
      if (changes.length) {
        reloadBoard().catch(() => {});
        row = await load();
      }
      return {
        coach: name,
        on_launch_list: Boolean(row),
        steps: (row?.steps ?? []).map((s) => ({ step: s.key, label: s.label, done: s.done, ...(s.source ? { ticked_by: s.source === "app" ? "the app" : "BCA" } : {}), ...(s.detail ? { detail: s.detail.slice(0, 200) } : {}) })),
        ...(changes.length ? { ok: true, _note: `Updated ${name}'s launch` } : {}),
      };
    },
  },
  {
    name: "open_launch_card",
    label: "Reading the card",
    modes: BCA_ONLY,
    description:
      "Admin only. Read a launch card: the words waiting, what changed since their last comment, the campaign, and what the coach told us. BCA's page stays where it is and they get a button to the card, unless move_page is true. With no coach_id it's the next card to check after the one on screen (the rest of that coach first). With a coach_id and no job, that coach's first card to check. Returns `version`, which approve_launch_card needs.",
    input_schema: {
      type: "object",
      properties: {
        ...CARD_PROPERTIES,
        move_page: { type: "boolean", description: "true only when BCA asked to open this card, asked for the next one, said yes to opening it, or asked to be taken through the cards. Leave it out when you only need to read the card, or after a change" },
      },
    },
    run: async (input, ctx) => {
      const { loadJob, loadLaunchFacts } = await server();
      const coachId = str(input, "coach_id");
      const here = await launchCardOnScreen(ctx.screenPath);
      let card: Card | null;
      if (coachId && str(input, "job")) {
        card = await findCard(input);
      } else {
        const all = await loadBoard();
        if (coachId) {
          const coach = all.find((c) => c.coach_id === coachId);
          if (!coach) throw new AgentToolError("That coach isn't on the launch list.");
          card = { coach, job: nextCard([coach], null)?.job ?? coach.jobs.find((j) => j.column !== "done") ?? coach.jobs[0] };
        } else {
          card = nextCard(all, here?.job ? { coachId: here.coach.id, jobId: here.job } : null);
        }
      }
      if (!card) return { nothing_to_check: true, note: "No other card is waiting for BCA." };
      const { coach, job } = card;
      ctx.setCoach({ id: coach.coach_id, name: coach.name });
      const link = { href: launchCardHref(coach, job.id), label: `${coach.name}: ${job.title}` };
      // Already looking at it (Connect's is the campaign itself): never swap their view of it for another.
      const onScreen = here?.coach.id === coach.coach_id && here.job === job.id;
      const move = !onScreen && bool(input, "move_page") === true;
      // The page starts opening now, not after Ava has read it.
      if (move) ctx.go?.(link);
      const [detail, facts] = await Promise.all([loadJob(coach.coach_id, launchJobSpec(job.id)!), loadLaunchFacts(coach.coach_id)]);
      const { draft, message, toRead, seen, campaign } = onCard(detail, job.id);
      const waiting = coach.jobs.filter((j) => j.column === "check");
      const lastNote = detail.items.findLast((i) => i.kind === "note");
      const lastAnswer = lastNote ? detail.items.findLast((i) => i.kind === "ava" && i.created_at > lastNote.created_at) : undefined;
      return {
        ...(onScreen ? {} : { _link: { ...link, ...(move ? { go: true } : {}) } }),
        on_their_screen: onScreen || move,
        coach_id: coach.coach_id,
        coach: coach.name,
        sending: coach.sending,
        ...jobLine(job),
        to_check_for_this_coach: waiting.map((j) => j.title),
        go_live: coach.jobs.find((j) => j.id === "go-live")?.note,
        version: toRead.length ? seen.join("|") : null,
        words: cardWords(detail, job.id) || null,
        message_waiting_for_bca_to_send: message?.body ?? null,
        last_comment: lastNote ? { bca_said: lastNote.body, you_said: lastAnswer?.body ?? null } : null,
        words_before_that_comment: draft?.payload.was?.map((w) => ({ label: w.label, was: w.body.slice(0, 900) })) ?? [],
        campaign: campaign ? { name: campaign.name, switched_on: campaign.status !== "draft", people: campaign.people } : null,
        what_we_know: {
          bca_note: facts.note.slice(0, 600) || null,
          keeping_it_quiet: facts.discreet,
          headline: facts.headline || null,
          results: facts.results.slice(0, 5).map((r) => [r.who, r.change, r.how].filter(Boolean).join(": ").slice(0, 1_200)),
        },
      };
    },
  },
  {
    name: "comment_on_launch_card",
    label: "Handing over the change",
    modes: BCA_ONLY,
    description:
      "Admin only. Hand BCA's change to the writer for one card. It starts straight away in the background (usually under a minute) and the card comes back to Your check by itself with the old and new words marked, so never wait for it. Pass what BCA said, in their words.",
    input_schema: {
      type: "object",
      properties: { ...CARD_PROPERTIES, comment: { type: "string", description: "What to change, in BCA's own words. Fix only obvious dictation slips." } },
      required: ["coach_id", "job", "comment"],
    },
    run: async (input, ctx) => {
      const comment = str(input, "comment");
      if (!comment) throw new AgentToolError("Say what to change.");
      const { all, coach, job } = await findCard(input);
      const spec = launchJobSpec(job.id)!;
      if (!spec.scope) throw new AgentToolError(`There's nothing written on ${job.title}.`);
      if (job.column === "working") throw new AgentToolError("Still working on this one. It comes back by itself.");
      const { loadJob, replyToJob } = await server();
      const { startRun, underRun } = await import("@/lib/launch/runs");
      const campaign = onCard(await loadJob(coach.coach_id, spec), job.id).campaign;
      const run = await startRun(coach.coach_id, spec.scope, `"${comment.length > 70 ? `${comment.slice(0, 70)}…` : comment}"`, ctx.actorUserId, spec.id);
      if (!run) throw new AgentToolError("Still working on this one. It comes back by itself.");
      reloadBoard().catch(() => {});
      await inBackground("ava launch comment", async () => {
        await underRun(run, () => replyToJob(coach.coach_id, spec.id, ctx.actorUserId, comment, campaign?.id ?? null));
        await advance(coach.coach_id, ctx.actorUserId);
      });
      return { ok: true, working_on: `${coach.name}: ${job.title}`, next_to_check: cardRef(nextCard(all, { coachId: coach.coach_id, jobId: job.id })), _note: `Working on ${coach.name}'s ${job.title}` };
    },
  },
  {
    name: "start_launch_card",
    label: "Starting it",
    modes: BCA_ONLY,
    description: "Admin only. Write a card that's in To do and not waiting on something else. It runs in the background and lands in Your check when it's ready.",
    input_schema: { type: "object", properties: CARD_PROPERTIES, required: ["coach_id", "job"] },
    run: async (input, ctx) => {
      const { coach, job } = await findCard(input);
      const spec = launchJobSpec(job.id)!;
      if (!spec.scope) throw new AgentToolError(`${job.title} isn't one you write.`);
      if (job.column !== "todo" || job.blocked) throw new AgentToolError(`Only a card in To do can be started. This one: ${columnLabel(job)}, ${job.note}.`);
      const { startJob } = await server();
      const { startRun, underRun } = await import("@/lib/launch/runs");
      const run = await startRun(coach.coach_id, spec.scope, "Ava is on it", ctx.actorUserId);
      if (!run) throw new AgentToolError("Already working on this one. It comes back by itself.");
      reloadBoard().catch(() => {});
      await inBackground("ava launch start", async () => {
        await underRun(run, () => startJob(coach.coach_id, spec.id, ctx.actorUserId));
        await advance(coach.coach_id, ctx.actorUserId);
      });
      return { ok: true, working_on: `${coach.name}: ${job.title}`, _note: `Writing ${coach.name}'s ${job.title}` };
    },
  },
  {
    name: "approve_launch_card",
    label: "Saving it as good",
    modes: BCA_ONLY,
    description:
      "Admin only. BCA's Good, only when they have just said this card is good. Only works for the card on their screen, at the `version` open_launch_card gave. Words go into the coach's Blueprint; Connect's also go into the campaign, switched off. Lists ask for a confirmation first, because importing starts. It sends nothing and switches nothing on: the message telling the coach waits on the card.",
    input_schema: {
      type: "object",
      properties: { ...CARD_PROPERTIES, version: { type: "string", description: "Exactly as open_launch_card returned it" } },
      required: ["coach_id", "job", "version"],
    },
    gate: async (input, ctx) => {
      const coachId = str(input, "coach_id");
      const jobId = str(input, "job");
      if (!str(input, "version")) return { error: "Open the card first: there may be nothing on it to agree." };
      // Set on the card by this gate, so confirming it later isn't asked what's on screen.
      if (input._asked !== true) {
        const problem = await notOnScreen(ctx, coachId, jobId);
        if (problem) return { error: problem };
      }
      if (jobId !== "lists") return { confirm: false };
      const { coach } = await findCard(input);
      const { searches } = onCard(await (await server()).loadJob(coachId, launchJobSpec("lists")!), "lists");
      const picked = (searches?.payload.searches ?? []).filter((s) => s.on);
      if (!picked.length) return { error: "No lists are ticked to import." };
      ctx.setCoach({ id: coach.coach_id, name: coach.name });
      return {
        confirm: true,
        title: `Import ${picked.length} list${picked.length === 1 ? "" : "s"} for ${coach.name}`,
        details: picked.map((s) => ({ label: s.label, value: s.size === null ? "Size not known" : `${s.size.toLocaleString("en-GB")} people` })),
        warning: "Starts importing people from Sales Navigator now. Nobody is messaged.",
        input: { ...input, _asked: true },
      };
    },
    run: async (input, ctx) => {
      const { coach, job } = await findCard(input);
      const spec = launchJobSpec(job.id)!;
      if (!spec.scope) throw new AgentToolError(`There's nothing to agree on ${job.title}.`);
      const { approveJob, loadJob } = await server();
      const { startRun, underRun } = await import("@/lib/launch/runs");
      const campaign = onCard(await loadJob(coach.coach_id, spec), job.id).campaign;
      const run = await startRun(coach.coach_id, spec.scope, "Saving it", ctx.actorUserId, spec.id);
      if (!run) throw new AgentToolError("Still working on this one. Wait for it to come back, then have them read it again.");
      try {
        await underRun(run, () => approveJob({ coachId: coach.coach_id, jobId: spec.id, userId: ctx.actorUserId, campaignId: campaign?.id ?? null, seen: str(input, "version").split("|") }));
      } catch (err) {
        throw new AgentToolError(err instanceof Error ? err.message : "Could not save it.");
      }
      await inBackground("ava launch good", () => advance(coach.coach_id, ctx.actorUserId));
      const now = await reloadBoard();
      const after = now.find((c) => c.coach_id === coach.coach_id);
      const left = after?.jobs.find((j) => j.id === job.id);
      return {
        ok: true,
        coach: coach.name,
        this_card_now: left ? jobLine(left) : null,
        go_live: after?.jobs.find((j) => j.id === "go-live")?.note,
        next_to_check: cardRef(nextCard(now, { coachId: coach.coach_id, jobId: job.id })),
        _note: `Saved ${coach.name}'s ${job.title}`,
      };
    },
  },
  {
    name: "stuck_coaches",
    label: "Checking the other coaches",
    modes: BCA_ONLY,
    description:
      "Admin only. Current coaches who are not on the launch list and are stuck: where, the first thing to fix, their last week's numbers, and whether a nudge is waiting for BCA. Coaches being launched are left out (use launch_board for them).",
    input_schema: { type: "object", properties: {} },
    run: async () => {
      const [{ loadCoachHealth }, { loadLaunchList }] = await Promise.all([import("@/lib/coachHealth"), import("@/lib/gettingLive")]);
      const [rows, launching, nudges] = await Promise.all([
        loadCoachHealth(),
        loadLaunchList(),
        supabaseAdmin.from("ava_nudges").select("id, coach_id, scan_date").eq("status", "queued"),
      ]);
      if (nudges.error) throw new Error(nudges.error.message);
      const nudgeOf = new Map((nudges.data ?? []).map((n) => [n.coach_id as string, n]));
      const stuck = rows.filter((r) => r.level !== "green" && !launching.has(r.coach_id));
      return {
        stuck: stuck.length,
        coaches: stuck.map((r) => {
          const nudge = nudgeOf.get(r.coach_id);
          return {
            coach_id: r.coach_id,
            name: r.name,
            level: r.level,
            stuck_at: r.stuck_at,
            fix_first: r.next_step,
            last_active_days: r.last_active_days,
            invites_7d: r.invites_7d,
            interested_30d: r.interested_30d,
            calls_30d: r.calls_30d,
            ...(nudge ? { nudge_id: nudge.id, nudge_waiting_since: nudge.scan_date } : {}),
          };
        }),
      };
    },
  },
  {
    name: "decide_nudge",
    label: "Looking at the nudge",
    modes: BCA_ONLY,
    description:
      "Admin only. A nudge waiting for BCA (nudge_id from stuck_coaches): send it, with new words if BCA gave any, or skip it. Sending always asks for confirmation on a card that shows the message. It goes into the coach's Blueprint chat, signed Ava.",
    input_schema: {
      type: "object",
      properties: {
        nudge_id: { type: "string" },
        decision: { type: "string", enum: ["send", "skip"] },
        message: { type: "string", description: "Only when BCA wants different words" },
      },
      required: ["nudge_id", "decision"],
    },
    gate: async (input, ctx) => {
      const id = str(input, "nudge_id");
      const { data: nudge } = isUuid(id) ? await supabaseAdmin.from("ava_nudges").select("coach_id, stuck_at, body, status").eq("id", id).maybeSingle() : { data: null };
      if (!nudge) return { error: "Use a nudge_id from stuck_coaches." };
      if (nudge.status !== "queued") return { error: "That nudge was already decided." };
      if (str(input, "decision") === "skip") return { confirm: false };
      if (str(input, "decision") !== "send") return { error: "decision must be send or skip." };
      const { loadAgentCoach } = await import("../coaches");
      const coach = await loadAgentCoach(nudge.coach_id as string);
      if (!coach) return { error: "That coach has gone." };
      ctx.setCoach(coach);
      const message = str(input, "message") || String(nudge.body);
      return {
        confirm: true,
        title: `Send this to ${coach.name}`,
        details: [{ label: "Stuck at", value: String(nudge.stuck_at) }],
        warning: "Goes to the coach. If it's their quiet hours it waits until those end.",
        preview: message,
        input: { ...input, message },
      };
    },
    run: async (input, ctx) => {
      const id = str(input, "nudge_id");
      const send = str(input, "decision") === "send";
      const now = new Date().toISOString();
      const { data, error } = await supabaseAdmin
        .from("ava_nudges")
        .update({ status: send ? "approved" : "rejected", ...(send ? { body: str(input, "message") } : {}), decided_at: now, decided_by: ctx.actorUserId, updated_at: now })
        .eq("id", id)
        .eq("status", "queued")
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new AgentToolError("That nudge was already decided.");
      if (!send) return { ok: true, skipped: true, _note: "Skipped the nudge" };
      const { postApprovedNudges } = await import("@/lib/ava/nudges");
      const { posted } = await postApprovedNudges(id);
      return { ok: true, sent: posted > 0, note: posted ? "It's in their Blueprint chat." : "Held for now (quiet hours, snoozed, or one already went today). It goes by itself when it can." };
    },
  },
  {
    name: "save_writing_rule",
    label: "Writing the rule",
    modes: BCA_ONLY,
    needsCoach: true,
    description:
      "Admin only. Turn a correction into a general rule every coach's writing follows from now on. Only for how to write, never about one coach: no names, firms, figures or stories. Asks for confirmation on a card that shows the rule. Doesn't reach LinkedIn profiles or prospect lists yet.",
    input_schema: {
      type: "object",
      properties: {
        applies_to: { type: "string", enum: [...RULE_PARTS], description: "The part it's about, or Everything" },
        rule: { type: "string", description: "One plain sentence, e.g. \"Say the result before the job title in the connection note.\"" },
      },
      required: ["applies_to", "rule"],
    },
    gate: async (input) => {
      const part = str(input, "applies_to");
      const rule = str(input, "rule");
      if (!(RULE_PARTS as readonly string[]).includes(part)) return { error: `applies_to must be one of: ${RULE_PARTS.join(", ")}.` };
      if (rule.length < 10 || rule.length > 400) return { error: "One plain sentence, under 400 characters." };
      const named = await coachNamed(rule);
      if (named) return { error: `Every coach's writing reads this, so it can't name a coach ("${named}"). Say it as a general rule, or leave it on that coach's card.` };
      const text = await loadBcaRules();
      if (withRule(text, part as RulePart, rule) === text) return { error: "That rule is there already." };
      return {
        confirm: true,
        title: "Save this rule for every coach",
        details: [{ label: "Used when writing", value: part }],
        warning: "Every coach's writing follows it from the next draft. Change or remove it in Admin → Ava.",
        preview: rule,
      };
    },
    run: async (input, ctx) => {
      const { saveFileWithHistory } = await import("../fileVersions");
      const content = withRule(await loadBcaRules(), str(input, "applies_to") as RulePart, str(input, "rule"));
      const { error } = await saveFileWithHistory({ store: "agent", file: BCA_RULES_FILE, content, userId: ctx.actorUserId });
      if (error) throw new Error(error);
      return { ok: true, saved: str(input, "rule") };
    },
  },
];

/** A coach's name in a rule everyone's writing would read. Case counts: "Mark" is a name, "mark" isn't. */
async function coachNamed(text: string): Promise<string | null> {
  const launching = await import("@/lib/gettingLive").then((m) => m.loadLaunchList());
  const { data, error } = await supabaseAdmin.from("profiles").select("full_name").in("id", [...launching.keys()]);
  if (error) throw new Error(error.message);
  return nameIn(text, (data ?? []).map((p) => String(p.full_name ?? "")));
}

export function nameIn(text: string, names: string[]): string | null {
  const words = new Set(text.match(/\p{L}[\p{L}'-]*/gu)?.map((w) => w.replace(/'s$/, "")) ?? []);
  for (const name of names) {
    const hit = name.trim().split(/\s+/).find((part) => part.length > 2 && words.has(part));
    if (hit) return hit;
  }
  return null;
}
