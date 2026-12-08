"use client";

import { List, MessageCircle, MessagesSquare, Mic, Newspaper, PenLine, Plug, Send, Star, TrendingUp, UserRound, Video, type LucideIcon } from "lucide-react";

import { LAUNCH_MONTHS, LAUNCH_RUNNING, WEEK_WHO, type LaunchCallId, type WeekIcon, type WeekStep, type WeekWho } from "@/lib/activation/launchPlan";

/**
 * The launch week by week, like Brian's 16-week install picture (job 174):
 * months on top, weeks under them, an icon for each thing that happens, and
 * bars for what keeps running. Colour says who does it. Written to the coach.
 */

const ICON: Record<WeekIcon, LucideIcon> = {
  ava: Mic,
  connect: Plug,
  write: PenLine,
  list: List,
  send: Send,
  call: Video,
  profile: UserRound,
  star: Star,
  message: MessageCircle,
  reply: MessagesSquare,
  news: Newspaper,
  improve: TrendingUp,
};

const DOT: Record<WeekWho, string> = {
  bca: "bg-[#1a8fd4] text-white",
  together: "bg-[#0c5290] text-white",
  you: "border-2 border-[#0c5290] bg-white text-[#0c5290]",
};

const WEEKS = LAUNCH_MONTHS.flatMap((m) => m.weeks);
const COLS = { gridTemplateColumns: `repeat(${WEEKS.length}, minmax(0, 1fr))` };

function Step({ step, onPick }: { step: WeekStep; onPick?: (id: LaunchCallId) => void }) {
  const Icon = ICON[step.icon];
  const body = (
    <>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${DOT[step.who]}`}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className={`text-sm leading-snug ${step.call ? "font-semibold text-[#0c5290]" : "text-slate-700"}`}>
        {step.text}
        <span className="sr-only">. {WEEK_WHO[step.who]}</span>
      </span>
    </>
  );
  const box = "flex w-full items-center gap-3 text-left lg:flex-col lg:gap-1.5 lg:text-center";
  return step.call && onPick ? (
    <button type="button" onClick={() => onPick(step.call!)} className={`${box} rounded-lg outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[#0c5290]/40 focus-visible:ring-offset-4`}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

export function LaunchWeeksPicture({ onPick }: { onPick?: (id: LaunchCallId) => void }) {
  return (
    <div>
      <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900">Your launch, week by week</h2>
      <ul className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm text-slate-700">
        {(["bca", "together", "you"] as WeekWho[]).map((who) => (
          <li key={who} className="inline-flex items-center gap-2">
            <span className={`h-4 w-4 rounded-full ${DOT[who]}`} aria-hidden />
            {WEEK_WHO[who]}
          </li>
        ))}
      </ul>

      <div className="mt-8 space-y-8 lg:grid lg:space-y-0" style={COLS}>
        {LAUNCH_MONTHS.map((m) => (
          <section key={m.title} className="lg:px-1.5" style={{ gridColumn: `span ${m.weeks.length}` }}>
            <h3 className="text-center">
              <span className="block text-lg font-semibold text-[#0c5290]">{m.title}</span>
              <span className="block text-sm text-slate-600">{m.focus}</span>
            </h3>
            <div className="mt-2 hidden h-3 border-x-2 border-t-2 border-[#0c5290]/30 lg:block" aria-hidden />
            <div className="mt-3 space-y-5 lg:mt-1 lg:grid lg:space-y-0" style={{ gridTemplateColumns: `repeat(${m.weeks.length}, minmax(0, 1fr))` }}>
              {m.weeks.map((w) => (
                <div key={w.label} className="lg:px-1">
                  <p className="rounded bg-[#0c5290] px-2 py-1 text-center text-sm font-semibold text-white">{w.label}</p>
                  <ul className="mt-4 space-y-3.5 lg:px-1">
                    {w.steps.map((s) => (
                      <li key={s.text}>
                        <Step step={s} onPick={onPick} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <h3 className="mt-8 text-sm font-semibold text-slate-900">What keeps running</h3>
      <ul className="mt-2 space-y-1.5">
        {LAUNCH_RUNNING.map((r) => (
          <li key={r.name} className="lg:grid" style={COLS}>
            <p className="rounded bg-sky-100 px-3 py-1.5 text-sm text-slate-700 lg:mx-1.5" style={{ gridColumn: `${r.from} / -1` }}>
              <span className="font-semibold text-[#0c5290]">{r.name}:</span> {r.text}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
