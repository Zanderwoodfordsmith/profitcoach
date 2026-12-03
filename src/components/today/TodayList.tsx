"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import {
  CalendarClock,
  Check,
  ChevronRight,
  FileCheck2,
  LineChart,
  ListChecks,
  MessageCircle,
  MessageSquareText,
  MessagesSquare,
  Moon,
  Newspaper,
  PenLine,
  Phone,
  PhoneCall,
  Send,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Tag,
  ThumbsUp,
  UserPlus,
  type LucideProps,
} from "lucide-react";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import {
  INTRODUCER_AIM,
  MINUTE_CHOICES,
  POSTS_A_WEEK,
  SSI_FOR_40_A_DAY,
  VIP_AIM,
  type TodayCall,
  type TodayContent,
  type TodayPerson,
  type TodayPlan,
  type TodayTask,
} from "@/lib/today/todayPlan";
import type { VipPost } from "@/lib/today/vipPosts";

type TodayResponse = {
  plan: TodayPlan;
  minutesSet: boolean;
  firstName: string | null;
  callsToday: TodayCall[];
  people: { replies: TodayPerson[]; calls: TodayPerson[]; comments: TodayPerson[] };
  vip: { posts: VipPost[]; withProfiles: number; tagged: number };
  content: TodayContent;
  week: {
    invites: number;
    inviteCap: number;
    ssi: number | null;
    vipTagged: number;
    introducersTagged: number;
    referralOff: boolean;
  };
};

type Icon = ComponentType<LucideProps>;
type View = "list" | "blocks";

/* ----------------------------------------------------------------------------
 * Time of day: the greeting, its icon and a quiet wash of colour in the hero.
 * -------------------------------------------------------------------------- */

type DayPart = { hello: string; icon: Icon; iconClass: string; wash: string };

function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12)
    return {
      hello: "Good morning",
      icon: Sunrise,
      iconClass: "text-amber-500",
      wash: "radial-gradient(90% 140% at 100% 0%, rgba(251,191,36,0.20) 0%, rgba(251,191,36,0) 55%), radial-gradient(70% 120% at 70% 0%, rgba(56,189,248,0.14) 0%, rgba(56,189,248,0) 60%)",
    };
  if (hour >= 12 && hour < 17)
    return {
      hello: "Good afternoon",
      icon: Sun,
      iconClass: "text-sky-500",
      wash: "radial-gradient(90% 140% at 100% 0%, rgba(56,189,248,0.22) 0%, rgba(56,189,248,0) 58%), radial-gradient(60% 120% at 60% 0%, rgba(12,82,144,0.08) 0%, rgba(12,82,144,0) 60%)",
    };
  if (hour >= 17 && hour < 21)
    return {
      hello: "Good evening",
      icon: Sunset,
      iconClass: "text-orange-500",
      wash: "radial-gradient(90% 140% at 100% 0%, rgba(249,115,22,0.18) 0%, rgba(249,115,22,0) 55%), radial-gradient(70% 120% at 70% 0%, rgba(139,92,246,0.12) 0%, rgba(139,92,246,0) 60%)",
    };
  return {
    hello: "Good evening",
    icon: Moon,
    iconClass: "text-indigo-500",
    wash: "radial-gradient(90% 140% at 100% 0%, rgba(99,102,241,0.20) 0%, rgba(99,102,241,0) 55%), radial-gradient(70% 120% at 70% 0%, rgba(12,82,144,0.10) 0%, rgba(12,82,144,0) 60%)",
  };
}

function useNow(stepMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), stepMs);
    return () => window.clearInterval(id);
  }, [stepMs]);
  return now;
}

/* ----------------------------------------------------------------------------
 * Colour per kind of work. Static class strings so Tailwind keeps them.
 * -------------------------------------------------------------------------- */

type Tone = "emerald" | "amber" | "sky" | "violet" | "slate";

const TONE: Record<Tone, { tile: string; ring: string; fill: string; block: string; chip: string }> = {
  emerald: {
    tile: "bg-emerald-50 text-emerald-700",
    ring: "border-emerald-300 hover:border-emerald-500",
    fill: "bg-emerald-600 border-emerald-600",
    block: "bg-emerald-50 border-emerald-200 text-emerald-950",
    chip: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  amber: {
    tile: "bg-amber-50 text-amber-700",
    ring: "border-amber-300 hover:border-amber-500",
    fill: "bg-amber-500 border-amber-500",
    block: "bg-amber-50 border-amber-200 text-amber-950",
    chip: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  sky: {
    tile: "bg-sky-50 text-sky-700",
    ring: "border-sky-300 hover:border-sky-500",
    fill: "bg-sky-600 border-sky-600",
    block: "bg-sky-50 border-sky-200 text-sky-950",
    chip: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  violet: {
    tile: "bg-violet-50 text-violet-700",
    ring: "border-violet-300 hover:border-violet-500",
    fill: "bg-violet-600 border-violet-600",
    block: "bg-violet-50 border-violet-200 text-violet-950",
    chip: "bg-violet-50 text-violet-700 ring-violet-200",
  },
  slate: {
    tile: "bg-slate-100 text-slate-600",
    ring: "border-slate-300 hover:border-slate-500",
    fill: "bg-slate-600 border-slate-600",
    block: "bg-slate-50 border-slate-200 text-slate-900",
    chip: "bg-slate-100 text-slate-600 ring-slate-200",
  },
};

const TASK_LOOK: Record<string, { icon: Icon; tone: Tone }> = {
  replies: { icon: MessageCircle, tone: "emerald" },
  calls: { icon: Phone, tone: "emerald" },
  friendly: { icon: MessagesSquare, tone: "emerald" },
  "friendly-more": { icon: MessagesSquare, tone: "emerald" },
  vip: { icon: Star, tone: "amber" },
  "vip-more": { icon: Star, tone: "amber" },
  "hand-sends": { icon: Send, tone: "sky" },
  "tag-vip": { icon: Tag, tone: "amber" },
  "tag-introducers": { icon: UserPlus, tone: "emerald" },
  comments: { icon: MessageCircle, tone: "sky" },
  "post-comments": { icon: MessageSquareText, tone: "emerald" },
  "vip-posts": { icon: ThumbsUp, tone: "amber" },
  post: { icon: PenLine, tone: "violet" },
  "approve-posts": { icon: FileCheck2, tone: "violet" },
  "approve-newsletter": { icon: Newspaper, tone: "violet" },
  newsletter: { icon: Newspaper, tone: "violet" },
  "introducer-call": { icon: PhoneCall, tone: "emerald" },
  "week-review": { icon: LineChart, tone: "slate" },
};
const lookFor = (id: string) => TASK_LOOK[id] ?? { icon: ListChecks, tone: "slate" as Tone };

const CAMPAIGN_CHIP: Record<string, { label: string; tone: Tone }> = {
  connect: { label: "Connect", tone: "sky" },
  vip: { label: "VIP", tone: "amber" },
  referral: { label: "Referral", tone: "emerald" },
  interested: { label: "Follow-up", tone: "violet" },
  nurture: { label: "Nurture", tone: "slate" },
};

/* ----------------------------------------------------------------------------
 * Small helpers
 * -------------------------------------------------------------------------- */

const doneKey = (coach: string | null) => `bca-today-done:${coach ?? "me"}:${new Date().toISOString().slice(0, 10)}`;
const viewKey = "bca-today-view";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* a convenience only */
  }
}

function ago(iso: string | null | undefined): string {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 60) return mins <= 1 ? "just now" : `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

const clock = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const minuteLabel = (m: number) => (m === 60 ? "1 hr" : m === 90 ? "1½ hr" : `${m} min`);

const AVATAR_TINTS = [
  "bg-sky-100 text-sky-800",
  "bg-amber-100 text-amber-800",
  "bg-emerald-100 text-emerald-800",
  "bg-violet-100 text-violet-800",
  "bg-rose-100 text-rose-800",
  "bg-slate-200 text-slate-700",
];
function tintFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
}
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

function Avatar({ person, size = 36 }: { person: TodayPerson; size?: number }) {
  const style = { width: size, height: size };
  if (person.avatar) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={person.avatar} alt="" style={style} className="shrink-0 rounded-full object-cover ring-2 ring-white" />;
  }
  return (
    <span
      style={style}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium ring-2 ring-white ${tintFor(person.name)} ${size < 30 ? "text-caption" : "text-ui"}`}
      aria-hidden
    >
      {size < 30 ? initials(person.name).slice(0, 1) : initials(person.name)}
    </span>
  );
}

function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ring-1 ring-inset ${TONE[tone].chip}`}>{children}</span>;
}

/* ----------------------------------------------------------------------------
 * The page
 * -------------------------------------------------------------------------- */

/**
 * The Today list (job 329): the coach's day in one place. A greeting that
 * follows the time of day, the people waiting (from a campaign or not), and
 * the plan as a list or as time blocks around today's calls, fitted to the
 * minutes they have. Admin only while Zander reviews it.
 */
export function TodayList({ prefix = "/coach" }: { prefix?: "/coach" | "/admin" }) {
  const { impersonatingCoachId } = useImpersonation();
  const { profile } = useDashboardProfile();
  const isAdmin = profile?.role === "admin";
  const now = useNow();
  const [hidden, setHidden] = useState<string[]>([]);
  const [undo, setUndo] = useState<{ id: string; name: string; kind: DoneKind } | null>(null);
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const [view, setView] = useState<View>("list");

  const link = useCallback(
    (href?: string | null) => (href && href.startsWith("/coach/") ? `${prefix}${href.slice("/coach".length)}` : href ?? undefined),
    [prefix]
  );

  const load = useCallback(async () => {
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) {
      setError("Sign in again to load Today.");
      return;
    }
    const res = await fetch("/api/coach/today-plan", { headers });
    const body = (await res.json().catch(() => null)) as (TodayResponse & { error?: string }) | null;
    if (!res.ok || !body?.plan) {
      setError(body?.error ?? "Could not load your Today list.");
      return;
    }
    setError(null);
    setData(body);
  }, [impersonatingCoachId]);

  useEffect(() => {
    void load();
    setDone(readJson<string[]>(doneKey(impersonatingCoachId), []));
    setView(readJson<View>(viewKey, "list"));
  }, [load, impersonatingCoachId]);

  const setMinutes = async (minutes: number) => {
    setSaving(true);
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (headers) {
      await fetch("/api/coach/today-plan", { method: "PATCH", headers, body: JSON.stringify({ minutes }) }).catch(() => null);
    }
    await load();
    setSaving(false);
  };

  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((d) => d !== id) : [...done, id];
    setDone(next);
    writeJson(doneKey(impersonatingCoachId), next);
  };

  /** A button on Today: Done, Undo, Like, Comment, Ava's suggestion. */
  const act = useCallback(
    async (action: string, id: string, text?: string): Promise<{ ok: boolean; error?: string; text?: string | null }> => {
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) return { ok: false, error: "Sign in again." };
      const res = await fetch("/api/coach/today-plan/action", { method: "POST", headers, body: JSON.stringify({ action, id, text }) }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { error?: string; text?: string | null } | null;
      if (!res?.ok) return { ok: false, error: body?.error ?? "That didn't work. Try again." };
      return { ok: true, text: body?.text ?? null };
    },
    [impersonatingCoachId]
  );

  const markDone = async (person: TodayPerson, kind: DoneKind) => {
    setHidden((h) => [...h, person.id]);
    setUndo({ id: person.id, name: person.name, kind });
    const r = await act(DONE_ACTION[kind].done, person.id);
    if (!r.ok) {
      setHidden((h) => h.filter((x) => x !== person.id));
      setUndo(null);
      return;
    }
    void load();
  };

  const undoDone = async () => {
    if (!undo) return;
    const { id, kind } = undo;
    setUndo(null);
    setHidden((h) => h.filter((x) => x !== id));
    await act(DONE_ACTION[kind].undo, id);
    void load();
  };

  const chooseView = (v: View) => {
    setView(v);
    writeJson(viewKey, v);
  };

  const part = dayPart(now.getHours());

  if (error) {
    return <p className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-ui text-amber-900">{error}</p>;
  }
  if (!data) return <TodaySkeleton />;

  const { plan, week } = data;
  const visible = (list: TodayPerson[]) => list.filter((p) => !hidden.includes(p.id));
  const people = { replies: visible(data.people.replies), calls: data.people.calls, comments: visible(data.people.comments ?? []) };
  const planTasks = [...plan.waiting, ...plan.today];
  const doneMinutes = planTasks.filter((t) => done.includes(t.id)).reduce((s, t) => s + t.minutes, 0);
  const waitingCount = people.replies.length + people.calls.length + people.comments.length;

  return (
    <div className="space-y-8 pb-16">
      <Hero
        part={part}
        now={now}
        firstName={data.firstName}
        waiting={waitingCount}
        planned={plan.planned}
        calls={data.callsToday}
        budget={plan.budget}
        minutesSet={data.minutesSet}
        saving={saving}
        onMinutes={setMinutes}
        view={view}
        onView={chooseView}
      />

      {plan.blocker ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-5 py-4 text-ui text-slate-600">{plan.blocker}</p>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          {waitingCount || undo ? (
            <Waiting
              replies={people.replies}
              calls={people.calls}
              comments={people.comments}
              link={link}
              onDone={markDone}
              undo={undo}
              onUndo={undoDone}
            />
          ) : null}

          <section aria-labelledby="today-plan">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 id="today-plan" className="text-subhead font-semibold text-slate-900">
                Your plan
              </h2>
              <span className="text-caption tabular-nums text-slate-500">
                {planTasks.length} {planTasks.length === 1 ? "thing" : "things"} · about {plan.planned} min
              </span>
            </div>
            {planTasks.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
                <p className="text-ui font-medium text-slate-900">Nothing needs you today.</p>
                <p className="mt-1 text-ui text-slate-500">Your campaigns are sending. Enjoy the quiet.</p>
              </div>
            ) : view === "list" ? (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {planTasks.map((t) => (
                  <TaskRow key={t.id} task={t} done={done.includes(t.id)} onToggle={() => toggle(t.id)} link={link} />
                ))}
              </ul>
            ) : (
              <TimeBlocks tasks={planTasks} calls={data.callsToday} now={now} done={done} onToggle={toggle} link={link} />
            )}
          </section>

          <VipPosts vip={data.vip} act={act} viewingAs={Boolean(impersonatingCoachId)} link={link} onChange={() => void load()} />

          {plan.later.length ? <Later tasks={plan.later} link={link} /> : null}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Progress doneMinutes={doneMinutes} planned={plan.planned} doneCount={planTasks.filter((t) => done.includes(t.id)).length} total={planTasks.length} />
          <Week week={week} />
          <ContentCard content={data.content} forBca={isAdmin ? plan.forBca : []} />
          {data.callsToday.length ? <CallsToday calls={data.callsToday} /> : null}
        </aside>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Hero: greeting, date, the day in one sentence, and the two controls.
 * -------------------------------------------------------------------------- */

function Hero({
  part,
  now,
  firstName,
  waiting,
  planned,
  calls,
  budget,
  minutesSet,
  saving,
  onMinutes,
  view,
  onView,
}: {
  part: DayPart;
  now: Date;
  firstName: string | null;
  waiting: number;
  planned: number;
  calls: TodayCall[];
  budget: number;
  minutesSet: boolean;
  saving: boolean;
  onMinutes: (m: number) => void;
  view: View;
  onView: (v: View) => void;
}) {
  const DayIcon = part.icon;
  const date = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const nextCall = calls.find((c) => new Date(c.start).getTime() > now.getTime());
  const summary = [
    waiting ? `${waiting} ${waiting === 1 ? "person is" : "people are"} waiting for you.` : "Nobody is waiting on you.",
    planned ? `Your plan takes about ${planned} minutes.` : null,
    nextCall ? `Next call at ${clock(new Date(nextCall.start))} with ${nextCall.name}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <header className="relative overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(12,82,144,0.25)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 transition-[background] duration-1000" style={{ background: part.wash }} />
      <div className="relative flex flex-col gap-6 px-6 py-7 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-ui text-slate-500">
            <DayIcon className={`h-5 w-5 ${part.iconClass}`} strokeWidth={1.75} aria-hidden />
            {date}
          </p>
          <h1 className="mt-3 text-heading text-slate-900 [text-wrap:balance]">
            <span className="font-light">{part.hello}</span>
            {firstName ? <span className="font-semibold">, {firstName}</span> : null}
          </h1>
          <p className="mt-2 max-w-[60ch] text-read text-slate-600">{summary}</p>
        </div>

        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center lg:flex-col lg:items-end">
          <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
            <span className="text-caption text-slate-500">Time today</span>
            <Segmented
              label="Minutes for outreach today"
              value={String(budget)}
              disabled={saving}
              options={MINUTE_CHOICES.map((m) => ({ value: String(m), label: minuteLabel(m) }))}
              onChange={(v) => onMinutes(Number(v))}
            />
          </div>
          <Segmented
            label="Show the plan as"
            value={view}
            options={[
              { value: "list", label: "List", icon: ListChecks },
              { value: "blocks", label: "Time blocks", icon: CalendarClock },
            ]}
            onChange={(v) => onView(v as View)}
          />
          {!minutesSet ? <p className="text-caption text-slate-500">Planned for 30 minutes until you pick.</p> : null}
        </div>
      </div>
    </header>
  );
}

const SEG_BASE =
  "inline-flex flex-1 items-center justify-center gap-1.5 sm:flex-none whitespace-nowrap rounded-full px-3 py-1.5 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-60";
/** Selected: solid bright blue, white text (agreed look for toggles). */
const SEG_ON = "bg-sky-600 text-white shadow-sm";
const SEG_OFF = "text-slate-600 hover:text-slate-900";

function Segmented({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; icon?: Icon }[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full rounded-full border border-slate-200 bg-white/80 p-0.5 backdrop-blur-sm sm:inline-flex sm:w-auto">
      {options.map((o) => {
        const on = o.value === value;
        const OIcon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`${SEG_BASE} ${on ? SEG_ON : SEG_OFF}`}
          >
            {OIcon ? <OIcon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Waiting for you: campaign replies, everything else, and comments on their
 * posts. "Done" = no reply needed: it leaves Today (it stays in Conversations)
 * and comes back when they write again.
 * -------------------------------------------------------------------------- */

type DoneKind = "conversation" | "comment";
const DONE_ACTION: Record<DoneKind, { done: string; undo: string }> = {
  conversation: { done: "done", undo: "undo" },
  comment: { done: "comment-done", undo: "comment-undo" },
};

function Waiting({
  replies,
  calls,
  comments,
  link,
  onDone,
  undo,
  onUndo,
}: {
  replies: TodayPerson[];
  calls: TodayPerson[];
  comments: TodayPerson[];
  link: (h?: string | null) => string | undefined;
  onDone: (p: TodayPerson, kind: DoneKind) => void;
  undo: { id: string; name: string } | null;
  onUndo: () => void;
}) {
  const byInterest = (a: TodayPerson, b: TodayPerson) => Number(Boolean(b.interested)) - Number(Boolean(a.interested));
  const fromCampaigns = replies.filter((p) => p.source).sort(byInterest);
  const other = replies.filter((p) => !p.source).sort(byInterest);
  const total = replies.length + calls.length + comments.length;

  return (
    <section aria-labelledby="today-waiting">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="today-waiting" className="text-subhead font-semibold text-slate-900">
          Waiting for you <span className="ml-1 font-normal tabular-nums text-slate-400">{total}</span>
        </h2>
        <Link href={link("/coach/conversations") ?? "#"} className="text-caption font-medium text-[#0C5290] hover:underline">
          All conversations
        </Link>
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {calls.length ? <PeopleGroup title="Calls to make" people={calls} action="Call" link={link} /> : null}
        {fromCampaigns.length ? (
          <PeopleGroup title="From your campaigns" people={fromCampaigns} action="Reply" link={link} onDone={(p) => onDone(p, "conversation")} />
        ) : null}
        {other.length ? (
          <PeopleGroup title="Not from a campaign" people={other} action="Reply" link={link} onDone={(p) => onDone(p, "conversation")} />
        ) : null}
        {comments.length ? (
          <PeopleGroup title="Commented on your post" people={comments} action="Reply" link={link} onDone={(p) => onDone(p, "comment")} />
        ) : null}
        {total === 0 ? <p className="px-5 py-4 text-ui text-slate-500">Nobody is waiting on you.</p> : null}
        {undo ? (
          <div role="status" className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-2.5">
            <span className="truncate text-caption text-slate-600">
              <span className="font-medium text-slate-900">{undo.name}</span> is off today&apos;s list. They&apos;ll come back if they write again.
            </span>
            <button type="button" onClick={onUndo} className="shrink-0 text-caption font-medium text-[#0C5290] hover:underline">
              Undo
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function PeopleGroup({
  title,
  people,
  action,
  link,
  onDone,
}: {
  title: string;
  people: TodayPerson[];
  action: string;
  link: (h?: string | null) => string | undefined;
  onDone?: (p: TodayPerson) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, 5);
  return (
    <div className="border-t border-slate-100 first:border-t-0">
      <p className="bg-slate-50/70 px-5 py-2 text-caption font-medium text-slate-500">
        {title} <span className="tabular-nums text-slate-400">· {people.length}</span>
      </p>
      <ul className="divide-y divide-slate-100">
        {shown.map((p) => {
          const href = link(p.href);
          const chip = p.source ? CAMPAIGN_CHIP[p.source.kind] ?? { label: p.source.label, tone: "slate" as Tone } : null;
          return (
            <li key={p.id} className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50/60">
              <Avatar person={p} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate text-ui font-medium text-slate-900">{p.name}</span>
                  {p.interested ? <Chip tone="emerald">Interested</Chip> : null}
                  {chip ? (
                    <span title={p.source?.label}>
                      <Chip tone={chip.tone}>{chip.label}</Chip>
                    </span>
                  ) : null}
                </div>
                {p.detail ? <p className="mt-0.5 truncate text-caption text-slate-500">{p.detail}</p> : null}
              </div>
              {p.when ? <span className="hidden shrink-0 text-caption tabular-nums text-slate-400 sm:inline">{ago(p.when)}</span> : null}
              <div className="flex shrink-0 items-center gap-1.5">
                {href ? (
                  <Link
                    href={href}
                    target={href.startsWith("http") ? "_blank" : undefined}
                    rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="rounded-full border border-slate-200 px-3 py-1 text-caption font-medium text-[#0C5290] transition-colors hover:border-[#0C5290]/40 hover:bg-sky-50"
                  >
                    {action}
                  </Link>
                ) : null}
                {onDone ? (
                  <button
                    type="button"
                    onClick={() => onDone(p)}
                    title="No reply needed. They come back if they write again."
                    aria-label={`Done: no reply needed for ${p.name}`}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
                    Done
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {people.length > 5 ? (
        <button type="button" onClick={() => setAll((v) => !v)} className="w-full border-t border-slate-100 px-5 py-2 text-left text-caption font-medium text-[#0C5290] hover:bg-slate-50">
          {all ? "Show fewer" : `Show ${people.length - 5} more`}
        </button>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Your VIPs on LinkedIn: their recent posts, to like or comment on. Sent only
 * when the coach presses, never while an admin is viewing as them.
 * -------------------------------------------------------------------------- */

type Act = (action: string, id: string, text?: string) => Promise<{ ok: boolean; error?: string; text?: string | null }>;

function VipPosts({
  vip,
  act,
  viewingAs,
  link,
  onChange,
}: {
  vip: TodayResponse["vip"];
  act: Act;
  viewingAs: boolean;
  link: (h?: string | null) => string | undefined;
  onChange: () => void;
}) {
  const [gone, setGone] = useState<string[]>([]);
  const posts = vip.posts.filter((p) => !gone.includes(p.id));

  return (
    <section id="today-vips" aria-labelledby="today-vips-title" className="scroll-mt-28">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="today-vips-title" className="text-subhead font-semibold text-slate-900">
          Your VIPs on LinkedIn {posts.length ? <span className="ml-1 font-normal tabular-nums text-slate-400">{posts.length}</span> : null}
        </h2>
        <span className="hidden text-caption text-slate-500 sm:inline">New posts from your VIPs, checked each day</span>
      </div>
      {viewingAs && posts.length ? (
        <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-caption text-slate-600">
          You&apos;re viewing as this coach. Like and Comment would post from their LinkedIn, so they&apos;re off here.
        </p>
      ) : null}
      {posts.length ? (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {posts.map((p) => (
            <VipPostRow
              key={p.id}
              post={p}
              act={act}
              viewingAs={viewingAs}
              onGone={() => {
                setGone((g) => [...g, p.id]);
                onChange();
              }}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-200 bg-white px-5 py-6 text-ui text-slate-500">
          {vip.tagged === 0 ? (
            <>
              Tag owners you know as VIP and their posts show up here, ready to like or comment on.{" "}
              <Link href={link("/coach/contacts") ?? "#"} className="font-medium text-[#0C5290] hover:underline">
                Go to Contacts
              </Link>
            </>
          ) : vip.withProfiles === 0 ? (
            "Your VIPs have no LinkedIn profile saved, so their posts can't be checked."
          ) : (
            "Nothing new from your VIPs in the last two weeks. Today looks at 15 of them each day."
          )}
        </div>
      )}
    </section>
  );
}

const LIKE_ON = "border-sky-200 bg-sky-50 text-sky-700";
const LIKE_OFF = "border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50";

function VipPostRow({ post, act, viewingAs, onGone }: { post: VipPost; act: Act; viewingAs: boolean; onGone: () => void }) {
  const [liked, setLiked] = useState(Boolean(post.likedAt));
  const [busy, setBusy] = useState<"like" | "comment" | "suggest" | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const person: TodayPerson = { id: post.id, name: post.name, avatar: post.avatar };
  const long = post.text.length > 280 || post.text.split("\n").filter((l) => l.trim()).length > 3;

  const like = async () => {
    setBusy("like");
    setError(null);
    const r = await act("vip-like", post.id);
    setBusy(null);
    if (r.ok) setLiked(true);
    else setError(r.error ?? null);
  };

  const openComment = async () => {
    setOpen(true);
    setError(null);
    if (text) return;
    setBusy("suggest");
    const r = await act("vip-suggest", post.id);
    setBusy(null);
    if (r.ok && r.text) setText(r.text);
  };

  const send = async () => {
    setBusy("comment");
    setError(null);
    const r = await act("vip-comment", post.id, text);
    setBusy(null);
    if (r.ok) onGone();
    else setError(r.error ?? null);
  };

  const done = async () => {
    onGone();
    await act("vip-done", post.id);
  };

  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <Avatar person={person} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-ui font-medium text-slate-900">
              {post.personUrl ? (
                <a href={post.personUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {post.name}
                </a>
              ) : (
                post.name
              )}
            </p>
            {post.postedAt ? <span className="shrink-0 text-caption tabular-nums text-slate-400">{ago(post.postedAt)}</span> : null}
          </div>
          {post.headline ? <p className="truncate text-caption text-slate-500">{post.headline}</p> : null}
          <p className={`mt-2 max-w-[70ch] whitespace-pre-line text-ui text-slate-700 ${more ? "" : "line-clamp-3"}`}>{post.text}</p>
          {long || post.postUrl ? (
            <div className="mt-1 flex gap-3">
              {long ? (
                <button type="button" onClick={() => setMore((m) => !m)} className="text-caption font-medium text-slate-500 hover:text-slate-900">
                  {more ? "Show less" : "Show more"}
                </button>
              ) : null}
              {post.postUrl ? (
                <a href={post.postUrl} target="_blank" rel="noopener noreferrer" className="text-caption font-medium text-[#0C5290] hover:underline">
                  Open on LinkedIn
                </a>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={like}
              disabled={liked || viewingAs || busy !== null}
              aria-pressed={liked}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed ${
                liked ? LIKE_ON : LIKE_OFF
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
              {liked ? "Liked" : busy === "like" ? "Liking…" : "Like"}
            </button>
            <button
              type="button"
              onClick={() => (open ? setOpen(false) : void openComment())}
              aria-expanded={open}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1 text-caption font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <MessageSquareText className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
              Comment
            </button>
            <button
              type="button"
              onClick={done}
              title="Hide this post"
              className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
              Done
            </button>
          </div>

          {open ? (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <label htmlFor={`vip-comment-${post.id}`} className="text-caption text-slate-500">
                {busy === "suggest" ? "Ava is writing a comment…" : text ? "Ava's suggestion. Make it yours before you send it." : "Your comment"}
              </label>
              <textarea
                id={`vip-comment-${post.id}`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                disabled={busy === "suggest"}
                className="mt-1.5 w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2 text-ui text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100 disabled:opacity-60"
                placeholder="Pick up one point from their post and add something of your own."
              />
              <div className="mt-2 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1 text-caption font-medium text-slate-600 hover:text-slate-900">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={send}
                  disabled={viewingAs || !text.trim() || busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-1 text-caption font-medium text-white shadow-sm transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                  {busy === "comment" ? "Sending…" : "Send comment"}
                </button>
              </div>
            </div>
          ) : null}
          {error ? <p className="mt-2 text-caption text-rose-700">{error}</p> : null}
        </div>
      </div>
    </li>
  );
}

/* ----------------------------------------------------------------------------
 * The plan as a list
 * -------------------------------------------------------------------------- */

function CheckCircle({ done, tone, onToggle, label }: { done: boolean; tone: Tone; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={done}
      aria-label={done ? `Mark not done: ${label}` : `Mark done: ${label}`}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 motion-safe:active:scale-90 ${
        done ? TONE[tone].fill : `bg-white ${TONE[tone].ring}`
      }`}
    >
      <Check className={`h-3.5 w-3.5 text-white transition-opacity duration-200 ${done ? "opacity-100" : "opacity-0"}`} strokeWidth={3} aria-hidden />
    </button>
  );
}

function TaskRow({ task, done, onToggle, link }: { task: TodayTask; done: boolean; onToggle: () => void; link: (h?: string | null) => string | undefined }) {
  const { icon: TIcon, tone } = lookFor(task.id);
  const href = link(task.href);
  const isReplies = task.id === "replies" || task.id === "friendly" || task.id === "calls" || task.id === "post-comments";
  return (
    <li className={`flex gap-4 px-5 py-4 transition-colors ${done ? "bg-slate-50/50" : "hover:bg-slate-50/40"}`}>
      <span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TONE[tone].tile} ${done ? "opacity-50" : ""}`}>
        <TIcon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-ui font-medium ${done ? "text-slate-400 line-through decoration-slate-300" : "text-slate-900"}`}>{task.title}</p>
        {!done ? <p className="mt-1 max-w-[62ch] text-ui text-slate-500">{task.why}</p> : null}
        {!done && !isReplies && task.people?.length ? (
          <div className="mt-3 flex items-center gap-3">
            <div className="flex -space-x-2">
              {task.people.slice(0, 5).map((p) => (
                <span key={p.id} title={p.name}>
                  <Avatar person={p} size={26} />
                </span>
              ))}
            </div>
            <span className="truncate text-caption text-slate-500">
              {task.people
                .slice(0, 2)
                .map((p) => p.name.split(" ")[0])
                .join(", ")}
              {task.people.length + (task.morePeople ?? 0) > 2 ? ` and ${task.people.length + (task.morePeople ?? 0) - 2} more` : ""}
            </span>
          </div>
        ) : null}
        {!done && href && !isReplies ? (
          <Link href={href} className="mt-3 inline-flex items-center gap-1 text-caption font-medium text-[#0C5290] hover:underline">
            Open
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-3">
        <CheckCircle done={done} tone={tone} onToggle={onToggle} label={task.title} />
        <span className="text-caption tabular-nums text-slate-400">{task.minutes} min</span>
      </div>
    </li>
  );
}

/* ----------------------------------------------------------------------------
 * The plan as time blocks, flowing around today's booked calls.
 * -------------------------------------------------------------------------- */

const MIN_BLOCK = 44;
/** Pixels per minute: tall enough that the shortest task can show its name, within reason. */
function pxPerMin(tasks: TodayTask[]) {
  const shortest = Math.min(...tasks.map((t) => t.minutes), 30);
  return Math.min(6, Math.max(1.7, MIN_BLOCK / Math.max(1, shortest)));
}

type Slot = { kind: "task"; task: TodayTask; start: Date; end: Date } | { kind: "call"; call: TodayCall; start: Date; end: Date };

function planSlots(tasks: TodayTask[], calls: TodayCall[], startAt: Date): Slot[] {
  const fixed = calls
    .map((c) => {
      const start = new Date(c.start);
      const end = c.end ? new Date(c.end) : new Date(start.getTime() + 30 * 60_000);
      return { kind: "call" as const, call: c, start, end };
    })
    .filter((c) => c.end.getTime() > startAt.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const slots: Slot[] = [];
  let cursor = startAt.getTime();
  for (const task of tasks) {
    const len = task.minutes * 60_000;
    for (const c of fixed) {
      if (cursor < c.end.getTime() && cursor + len > c.start.getTime()) cursor = c.end.getTime();
    }
    slots.push({ kind: "task", task, start: new Date(cursor), end: new Date(cursor + len) });
    cursor += len;
  }
  return [...slots, ...fixed].sort((a, b) => a.start.getTime() - b.start.getTime());
}

function TimeBlocks({
  tasks,
  calls,
  now,
  done,
  onToggle,
  link,
}: {
  tasks: TodayTask[];
  calls: TodayCall[];
  now: Date;
  done: string[];
  onToggle: (id: string) => void;
  link: (h?: string | null) => string | undefined;
}) {
  const startOptions = useMemo(() => {
    const first = new Date(now);
    first.setSeconds(0, 0);
    first.setMinutes(Math.ceil(first.getMinutes() / 15) * 15);
    return Array.from({ length: 16 }, (_, i) => new Date(first.getTime() + i * 15 * 60_000));
  }, [now]);
  const [startIso, setStartIso] = useState<string | null>(null);
  const startAt = startIso ? new Date(startIso) : startOptions[0];

  const slots = planSlots(tasks, calls, startAt);
  const PX_PER_MIN = pxPerMin(tasks);
  const dayStart = new Date(Math.min(startAt.getTime(), ...slots.map((s) => s.start.getTime())));
  dayStart.setMinutes(dayStart.getMinutes() < 30 ? 0 : 30, 0, 0);
  const dayEnd = new Date(Math.max(...slots.map((s) => s.end.getTime()), startAt.getTime() + 15 * 60_000));
  if (dayEnd.getMinutes() % 30 || dayEnd.getSeconds()) dayEnd.setMinutes(Math.ceil(dayEnd.getMinutes() / 30) * 30, 0, 0);
  const totalMin = (dayEnd.getTime() - dayStart.getTime()) / 60_000;
  const y = (d: Date) => ((d.getTime() - dayStart.getTime()) / 60_000) * PX_PER_MIN;
  const hours = Array.from({ length: Math.round(totalMin / 30) + 1 }, (_, i) => new Date(dayStart.getTime() + i * 30 * 60_000));
  const nowY = now >= dayStart && now <= dayEnd ? y(now) : null;
  const finish = slots.filter((s) => s.kind === "task").at(-1)?.end;
  // Blocks keep their real start where they can; a short one never sits under the next.
  const layout: { top: number; height: number }[] = [];
  let floor = 0;
  for (const s of slots) {
    const top = Math.max(y(s.start) + 16, floor);
    const height = Math.max(MIN_BLOCK, ((s.end.getTime() - s.start.getTime()) / 60_000) * PX_PER_MIN - 4);
    layout.push({ top, height });
    floor = top + height + 4;
  }
  const boxHeight = Math.max(totalMin * PX_PER_MIN + 32, floor + 16);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <label className="flex items-center gap-2 text-caption text-slate-500">
          Start at
          <select
            value={startAt.toISOString()}
            onChange={(e) => setStartIso(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-caption font-medium tabular-nums text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            {startOptions.map((d) => (
              <option key={d.toISOString()} value={d.toISOString()}>
                {clock(d)}
              </option>
            ))}
          </select>
        </label>
        {finish ? <span className="text-caption tabular-nums text-slate-500">Done by {clock(finish)}</span> : null}
      </div>
      <div className="relative px-5 py-4" style={{ height: boxHeight }}>
        {hours.map((h) => (
          <div key={h.toISOString()} className="absolute left-5 right-5 flex items-start gap-3" style={{ top: y(h) + 16 }}>
            <span className="w-11 -translate-y-1/2 text-right text-caption tabular-nums text-slate-400">{clock(h)}</span>
            <span className="mt-0 h-px flex-1 bg-slate-100" />
          </div>
        ))}
        {nowY != null ? (
          <div className="pointer-events-none absolute left-[4.25rem] right-5 z-10 flex items-center" style={{ top: nowY + 16 }} aria-hidden>
            <span className="-ml-1 h-2 w-2 rounded-full bg-sky-500" />
            <span className="h-px flex-1 bg-sky-500/70" />
          </div>
        ) : null}
        {slots.map((s, i) => {
          const top = layout[i].top;
          const height = layout[i].height;
          const range = `${clock(s.start)}–${clock(s.end)}`;
          if (s.kind === "call") {
            return (
              <div
                key={`call-${s.call.id}`}
                className="absolute left-[4.75rem] right-5 flex items-center gap-3 rounded-md border border-[#0C5290]/20 bg-[#0C5290] px-3 text-white shadow-sm"
                style={{ top, height }}
              >
                <PhoneCall className="h-4 w-4 shrink-0 opacity-90" strokeWidth={1.75} aria-hidden />
                <div className="min-w-0">
                  <p className="truncate text-ui font-medium">Call with {s.call.name}</p>
                  <p className="text-caption tabular-nums text-sky-100">{range}</p>
                </div>
              </div>
            );
          }
          const { icon: TIcon, tone } = lookFor(s.task.id);
          const isDone = done.includes(s.task.id);
          const href = link(s.task.href);
          return (
            <div
              key={s.task.id}
              className={`absolute left-[4.75rem] right-5 flex items-start gap-3 rounded-md border px-3 py-2 transition-opacity ${TONE[tone].block} ${isDone ? "opacity-55" : ""}`}
              style={{ top, height }}
            >
              <TIcon className="mt-0.5 h-4 w-4 shrink-0 opacity-70" strokeWidth={1.75} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className={`truncate text-ui font-medium ${isDone ? "line-through" : ""}`}>
                  {href ? (
                    <Link href={href} className="hover:underline">
                      {s.task.title}
                    </Link>
                  ) : (
                    s.task.title
                  )}
                </p>
                <p className="text-caption tabular-nums opacity-70">{range}</p>
              </div>
              <CheckCircle done={isDone} tone={tone} onToggle={() => onToggle(s.task.id)} label={s.task.title} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * If you have more time
 * -------------------------------------------------------------------------- */

function Later({ tasks, link }: { tasks: TodayTask[]; link: (h?: string | null) => string | undefined }) {
  const [open, setOpen] = useState(false);
  const minutes = tasks.reduce((s, t) => s + t.minutes, 0);
  return (
    <section>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-1.5 text-ui font-medium text-slate-600 hover:text-slate-900"
      >
        If you have more time
        <span className="font-normal tabular-nums text-slate-400">
          · {tasks.length} more, about {minutes} min
        </span>
        <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${open ? "rotate-90" : ""}`} aria-hidden />
      </button>
      {open ? (
        <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {tasks.map((t) => {
            const { icon: TIcon, tone } = lookFor(t.id);
            const href = link(t.href);
            return (
              <li key={t.id} className="flex items-center gap-4 px-5 py-3">
                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONE[tone].tile}`}>
                  <TIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-ui font-medium text-slate-700">{t.title}</p>
                  <p className="truncate text-caption text-slate-500">{t.why}</p>
                </div>
                <span className="shrink-0 text-caption tabular-nums text-slate-400">{t.minutes} min</span>
                {href ? (
                  <Link href={href} className="shrink-0 text-caption font-medium text-[#0C5290] hover:underline">
                    Open
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

/* ----------------------------------------------------------------------------
 * Right column: today's progress, this week, calls
 * -------------------------------------------------------------------------- */

function Progress({ doneMinutes, planned, doneCount, total }: { doneMinutes: number; planned: number; doneCount: number; total: number }) {
  const pct = planned ? Math.min(1, doneMinutes / planned) : 0;
  const allDone = total > 0 && doneCount === total;
  const r = 70;
  const arc = Math.PI * r;
  return (
    <section className="rounded-lg border border-slate-200 bg-white px-5 pb-5 pt-4">
      <h2 className="text-ui font-semibold text-slate-900">Today so far</h2>
      <div className="relative mx-auto mt-2 w-full max-w-[220px]">
        <svg viewBox="0 0 180 100" className="w-full" role="img" aria-label={`${doneMinutes} of ${planned} minutes done`}>
          <defs>
            <linearGradient id="today-arc" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#0C5290" />
              <stop offset="100%" stopColor="#1A8FD4" />
            </linearGradient>
          </defs>
          <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="#EEF2F7" strokeWidth="14" strokeLinecap="round" />
          <path
            d="M20 90 A70 70 0 0 1 160 90"
            fill="none"
            stroke="url(#today-arc)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={arc}
            strokeDashoffset={arc * (1 - pct)}
            className="transition-[stroke-dashoffset] duration-700 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          {allDone ? (
            <>
              <p className="text-subhead font-semibold text-slate-900">All done</p>
              <p className="text-caption text-slate-500">That&apos;s today&apos;s outreach.</p>
            </>
          ) : (
            <>
              <p className="text-title tabular-nums text-slate-900">
                {doneMinutes}
                <span className="text-ui font-normal text-slate-400"> / {planned} min</span>
              </p>
              <p className="text-caption text-slate-500">
                {doneCount} of {total} done
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Meter({ value, max, marker }: { value: number; max: number; marker?: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="relative mt-2 h-1.5 rounded-full bg-slate-100">
      <div className="h-full rounded-full bg-gradient-to-r from-[#0C5290] to-[#1A8FD4]" style={{ width: `${pct}%` }} />
      {marker != null ? (
        <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-slate-400" style={{ left: `${Math.min(100, (marker / max) * 100)}%` }} aria-hidden />
      ) : null}
    </div>
  );
}

function Week({ week }: { week: TodayResponse["week"] }) {
  const ssi = week.ssi == null ? null : Math.round(week.ssi);
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <h2 className="px-5 pt-4 text-ui font-semibold text-slate-900">This week</h2>
      <dl className="divide-y divide-slate-100">
        <div className="px-5 py-3.5">
          <div className="flex items-baseline justify-between">
            <dt className="text-caption text-slate-500">Invites sent for you</dt>
            <dd className="text-ui font-semibold tabular-nums text-slate-900">
              {week.inviteCap ? (
                <>
                  {week.invites}
                  <span className="font-normal text-slate-400"> / {week.inviteCap}</span>
                </>
              ) : (
                <span className="font-normal text-slate-400">Not connected</span>
              )}
            </dd>
          </div>
          {week.inviteCap ? <Meter value={week.invites} max={week.inviteCap} /> : null}
        </div>
        <div className="px-5 py-3.5">
          <div className="flex items-baseline justify-between">
            <dt className="text-caption text-slate-500">LinkedIn SSI</dt>
            <dd className="text-ui font-semibold tabular-nums text-slate-900">{ssi ?? <span className="font-normal text-slate-400">Not read yet</span>}</dd>
          </div>
          {ssi != null ? (
            <>
              <Meter value={ssi} max={100} marker={SSI_FOR_40_A_DAY} />
              <p className="mt-2 text-caption text-slate-500">
                {ssi >= SSI_FOR_40_A_DAY ? "70 or more: up to 40 invites a day." : "At 70, LinkedIn lets you send 40 invites a day instead of 20."}
              </p>
            </>
          ) : null}
        </div>
        <div className="px-5 py-3.5">
          <div className="flex items-baseline justify-between">
            <dt className="text-caption text-slate-500">VIPs tagged</dt>
            <dd className="text-ui font-semibold tabular-nums text-slate-900">
              {week.vipTagged}
              <span className="font-normal text-slate-400"> / {VIP_AIM}</span>
            </dd>
          </div>
          <Meter value={week.vipTagged} max={VIP_AIM} />
        </div>
        {!week.referralOff ? (
          <div className="px-5 py-3.5">
            <div className="flex items-baseline justify-between">
              <dt className="text-caption text-slate-500">Introducers tagged</dt>
              <dd className="text-ui font-semibold tabular-nums text-slate-900">
                {week.introducersTagged}
                <span className="font-normal text-slate-400"> / {INTRODUCER_AIM}</span>
              </dd>
            </div>
            <Meter value={week.introducersTagged} max={INTRODUCER_AIM} />
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function ContentCard({ content, forBca }: { content: TodayContent; forBca: string[] }) {
  const next = content.nextNewsletterAt ? new Date(content.nextNewsletterAt) : null;
  const overdue = next != null && next.getTime() < Date.now();
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <h2 className="px-5 pt-4 text-ui font-semibold text-slate-900">Posts and newsletter</h2>
      <dl className="divide-y divide-slate-100">
        <div className="px-5 py-3.5">
          <div className="flex items-baseline justify-between">
            <dt className="text-caption text-slate-500">Posts this week</dt>
            <dd className="text-ui font-semibold tabular-nums text-slate-900">
              {content.postsThisWeek}
              <span className="font-normal text-slate-400"> / {POSTS_A_WEEK}</span>
            </dd>
          </div>
          <Meter value={content.postsThisWeek} max={POSTS_A_WEEK} />
          {content.draftPosts ? (
            <p className="mt-2 text-caption text-slate-500">
              {content.draftPosts} {content.draftPosts === 1 ? "draft" : "drafts"} ready to approve.
            </p>
          ) : null}
        </div>
        <div className="flex items-baseline justify-between px-5 py-3.5">
          <dt className="text-caption text-slate-500">Next newsletter</dt>
          <dd className={`text-ui font-semibold tabular-nums ${overdue || (content.hasNewsletter && !next) ? "text-amber-700" : "text-slate-900"}`}>
            {!content.hasNewsletter ? (
              <span className="font-normal text-slate-400">None yet</span>
            ) : next && !overdue ? (
              next.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
            ) : (
              "Due now"
            )}
          </dd>
        </div>
      </dl>
      {content.bcaWrites ? (
        <p className="border-t border-slate-100 px-5 py-3 text-caption text-slate-500">BCA writes your posts and newsletters for your first 12 weeks. You approve them.</p>
      ) : null}
      {forBca.length ? (
        <div className="border-t border-amber-100 bg-amber-50/70 px-5 py-3">
          <p className="text-caption font-medium text-amber-900">For BCA (only admins see this)</p>
          <ul className="mt-1 space-y-0.5 text-caption text-amber-900/80">
            {forBca.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function CallsToday({ calls }: { calls: TodayCall[] }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <h2 className="px-5 pt-4 text-ui font-semibold text-slate-900">Calls today</h2>
      <ul className="divide-y divide-slate-100">
        {calls.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-5 py-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0C5290] text-white">
              <PhoneCall className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-ui font-medium text-slate-900">{c.name}</p>
              <p className="text-caption tabular-nums text-slate-500">{clock(new Date(c.start))}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TodaySkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading your day">
      <div className="h-[168px] animate-pulse rounded-lg border border-slate-200 bg-white" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}
