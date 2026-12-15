import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, Check, DoorOpen, Download, FileText, Handshake, Route, TrendingDown, UserRound, UserX, X, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { BossWheel } from "@/components/BossCharts/BossWheel";
import { COACHES_HREF, EXAMPLE_AREA_SCORES, EXAMPLE_TOTAL, FRAMEWORKS, PLAN_POINTS, PLAYBOOKS_HREF, SCORE_HREF } from "../data";
import { AREAS, PLAYBOOKS } from "@/lib/bossData";
import { getAllPlaybookSummaries } from "@/lib/playbookContent";
import { AREA_TRANSFORMATIONS } from "@/lib/profitSystemCopy";
import { getCoachCases } from "@/lib/profitCoachV2/cases";
import { CoachCaseRow } from "./CoachCaseRow";
import { CloseCard, FaqSection, Heading, V5Shell } from "./parts";
import "./how.css";
import "./how2.css";

/**
 * How it works, rebuilt (30 Oct) in the home page's language: the home page's three step cards, opened up into
 * three chapters with the same photos, the same hero, the same glass and the same navy. One idea per section.
 */

/** BCA's three pillars, as named in the app; Owner Performance is the foundation under them. */
const PILLAR_NAMES: Record<string, string> = {
  foundation: "Foundation",
  vision: "Clarify Vision",
  velocity: "Control Velocity",
  value: "Create Value",
};

/** Area names on two lines: break after "&", otherwise at the first space. */
function twoLines(name: string): [string, string] {
  const amp = name.indexOf(" & ");
  if (amp > 0) return [name.slice(0, amp + 2), name.slice(amp + 3)];
  const sp = name.indexOf(" ");
  return sp > 0 ? [name.slice(0, sp), name.slice(sp + 1)] : [name, ""];
}

function AreaName({ name, className }: { name: string; className: string }) {
  const [a, b] = twoLines(name);
  return (
    <span className={className}>
      <span>{a}</span>
      <span>{b}</span>
    </span>
  );
}

/** The five levels, with the BCA site's colours, icons and words (public/site-v4/index.html). */
const OWNER_LEVELS = [
  {
    id: 1,
    name: "Overwhelm",
    line: "Fires every day. It's hard to think past this week.",
    more: "You don't know what to do next, and there are too many fires to run even the day-to-day.",
    color: "#DC2626",
    icon: "overwhelm",
  },
  {
    id: 2,
    name: "Overworked",
    line: "It works because you work. The team waits on you.",
    more: "You're worn out from checking everything, because the team isn't trained or set up to run it yet.",
    color: "#F97316",
    icon: "overworked",
  },
  {
    id: 3,
    name: "Organised",
    line: "Processes are in place. It runs without you, for a while.",
    more: "Processes and training are in place, so things can run without you, at least for a while.",
    color: "#EAB308",
    icon: "organised",
  },
  {
    id: 4,
    name: "Overseer",
    line: "Leaders own their areas. You steer the business.",
    more: "You manage how the business performs and work on it, not just in it.",
    color: "#22C55E",
    icon: "overseer",
  },
  {
    id: 5,
    name: "Owner",
    line: "The business runs, grows and pays you. You choose your role.",
    more: "Your leaders run the operation. You steer, with very little of the day-to-day.",
    color: "#238BF7",
    icon: "owner",
  },
];

/** "Focus, Purpose, Ideal Customer and 7 more": the playbooks that live at one level. */
function levelBooks(level: number) {
  const names = PLAYBOOKS.filter((p) => p.level === level).map((p) => p.name);
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}

type FitItem = { title: string; text: string; icon: LucideIcon };

const FIT_YES: FitItem[] = [
  { title: "An established business", text: "You own a UK business with a team, usually turning over £1m or more.", icon: Building2 },
  { title: "It all lands on you", text: "Every decision and problem still comes back to you.", icon: UserRound },
  { title: "Long hours, thin profit", text: "The work is there. What's left at the end isn't.", icon: TrendingDown },
  { title: "You make decisions", text: "You decide, act and want results you can measure.", icon: Handshake },
];

const FIT_NO: FitItem[] = [
  { title: "Not ready to change", text: "You aren't willing to change how you work yourself.", icon: UserX },
  { title: "Looking to hand it over", text: "You want someone to take the business off your hands.", icon: DoorOpen },
  { title: "After a quick fix", text: "You want results with no work from you or the team.", icon: Zap },
  { title: "Full of excuses", text: "You want reasons it can't work, not ways to make it work.", icon: FileText },
];

/** Owner Performance has no line in the shared copy; the other nine come from AREA_TRANSFORMATIONS. */
const OWNER_SHIFT = { from: "Stretched thin", to: "Clear head, more time" };

/** What each area covers, in plain words, for the hover card under each letter. */
const AREA_ABOUT: Record<number, string> = {
  0: "How you run yourself: your focus, your energy and how you lead. If you burn out, none of the rest matters.",
  1: "Where the business is going, and a team that knows it and pulls the same way.",
  2: "How you'll win: who you serve, what you sell and what you say no to.",
  3: "Turning the plan into 90-day goals, weekly priorities and meetings that keep it on track.",
  4: "Prices, margins and cash, so the money you make stays in the business.",
  5: "A steady flow of the right customers, not feast one month and famine the next.",
  6: "How the work gets done, the same way every time, without you checking it.",
  7: "The few numbers that tell you how the business is doing, every week.",
  8: "Written processes and the right tools, so things run the same way every day.",
  9: "The right people in the right jobs, led well, running the day to day.",
};

/** The five playbooks in one area, from the first level up. */
function areaBooks(area: number) {
  return PLAYBOOKS.filter((p) => p.area === area)
    .sort((a, b) => a.level - b.level)
    .map((p) => p.name);
}

/** The live Profit System page: your score and plan, then the three pillars from today's business to your ideal one. */
const ROADMAP = [
  { title: "Your BOSS Score", text: "Where the business stands", note: "Step 1", tone: "done" },
  { title: "Your 90-day plan", text: "The fixes, in the right order", note: "Step 2", tone: "start" },
  { title: "Vision", text: "Clarity about the future" },
  { title: "Velocity", text: "Speed of profit and growth" },
  { title: "Value", text: "Long-term worth of the business" },
];

const PROMISES = [
  { title: "Data before advice", text: "Your score comes first, so the advice fits your business." },
  { title: "One playbook at a time", text: "Each fix has its own playbook, so the work fits where you are." },
  { title: "Re-score every quarter", text: "Watch profit and time come back, then pick the next fix." },
];

function Hero() {
  return (
    <section className="v5-hero v5-hero-photo h7-hero" aria-labelledby="h7-title" data-motion-hero>
        <div className="v5-hero-bg" aria-hidden>
          <Image src="/profit-coach-v2/coach-how-hero.jpg" alt="" fill sizes="100vw" priority />
        </div>
        <div className="v5-wrap v5-hero-grid">
          <div className="v5-hero-copy">
            <p className="v5-badge is-outline">
              <Route aria-hidden /> The Framework Behind Every Profit Coach
            </p>
            <h1 id="h7-title">
              <span>The Profit System.</span> <span>Every fix, in the right order.</span>
            </h1>
            <p className="v5-hero-lede is-short">
              Most coaching hands you advice. The Profit System hands you an order: where you are, what&apos;s holding
              the business back, and which playbook to open first.
            </p>
            <div className="v5-hero-actions">
              <a className="v5-cbtn v5-cbtn-blue" href={SCORE_HREF}>
                Get My Free BOSS Score
              </a>
              <a className="v5-link-light" href={PLAYBOOKS_HREF}>
                Explore the 50 Playbooks <ArrowRight aria-hidden />
              </a>
            </div>
          </div>
        </div>
    </section>
  );
}

/** Step 1: the owner at his desk with the wheel laid over the corner, then the ten areas as big letters. */
function ScoreStep() {
  // + | ADD | PRO FIT: the foundation and the three pillars, PRO and FIT kept close so PROFIT reads as one word
  const groups = [
    { pillar: "foundation", gap: "", areas: AREAS.slice(0, 1) },
    { pillar: "vision", gap: "is-gap-lg", areas: AREAS.slice(1, 4) },
    { pillar: "velocity", gap: "is-gap-lg", areas: AREAS.slice(4, 7) },
    { pillar: "value", gap: "is-gap-sm", areas: AREAS.slice(7) },
  ];
  return (
    <section id="score" className="v5-section v5-white h7-score" aria-labelledby="h7-score-title">
      <div className="v5-wrap h7-split">
        <figure className="h7-media" data-reveal>
          <div className="h7-photo is-wide">
            <Image src="/profit-coach-v2/owner-laptop.jpg" alt="An owner taking his BOSS Score at his desk" fill sizes="(max-width: 900px) 100vw, 680px" />
          </div>
          <div className="h7-wheel-card">
            <BossWheel
              areaScores={EXAMPLE_AREA_SCORES}
              totalScore={EXAMPLE_TOTAL}
              showLegend={false}
              size="compact"
              aria-label="Example BOSS wheel across ten business areas"
            />
          </div>
        </figure>
        <div className="h7-copy" data-reveal>
          <p className="v5-eyebrow">Step 1</p>
          <Heading id="h7-score-title" light="Score it." strong="See where the profit leaks." />
          <p className="h7-text">
            Straight questions about how the business really runs give you a score out of 100 across the ten areas,
            from cash and sales to your team and you. It&apos;s free and takes about 3 minutes.
          </p>
          <Link className="v5-orbit-btn" href={SCORE_HREF}>
            Get My BOSS Score <ArrowRight aria-hidden />
          </Link>
        </div>
      </div>

      <div className="v5-wrap h7-letters-wrap">
        <p className="h7-letters-intro">Ten areas in three pillars, built on one foundation: you. Read the letters.</p>
        <ul className="h7-letters">
          {groups.map((g) => (
            <li key={g.pillar} className={`h7-letter-group is-${g.pillar} ${g.gap}`}>
              <p className="h7-pillar">{PILLAR_NAMES[g.pillar]}</p>
              <ul>
                {g.areas.map((a) => {
                  const shift = a.id === 0 ? OWNER_SHIFT : AREA_TRANSFORMATIONS[a.id];
                  return (
                    <li key={a.id} className={`h7-letter is-${a.pillar}`} tabIndex={0}>
                      <span className="h7-letter-mark" aria-hidden>
                        {a.code}
                      </span>
                      <AreaName name={a.name} className="h7-letter-name" />
                      <span className="h7-card h7-letter-card" role="tooltip">
                        <span className="h7-card-eyebrow">{PILLAR_NAMES[a.pillar]}</span>
                        <strong className="h7-card-title">{a.name}</strong>
                        <span className="h7-card-text">{AREA_ABOUT[a.id]}</span>
                        {shift && (
                          <span className="h7-letter-shift">
                            {shift.from} <ArrowRight aria-hidden /> <strong>{shift.to}</strong>
                          </span>
                        )}
                        <span className="h7-card-books">
                          <span>5 playbooks</span>
                          {areaBooks(a.id).join(", ")}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Step 2: the navy band. A coach and an owner going through the plan, the plan laid over the photo's corner. */
function PlanStep() {
  return (
    <section id="plan" className="v5-phases h7-call" aria-labelledby="h7-call-title">
      <svg className="v5-phases-arcs" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <circle cx="1240" cy="980" r="640" />
        <circle cx="160" cy="-160" r="520" />
      </svg>
      <div className="v5-wrap h7-split is-flip">
        <div className="h7-copy" data-reveal>
          <p className="v5-eyebrow">Step 2</p>
          <Heading id="h7-call-title" light="Plan it." strong="The fixes that matter most, in order." />
          <p className="h7-text">
            Your results become a 90-day plan: the fixes that matter most, in the right order, each with its own
            playbook. You always know what to work on next, and what can wait.
          </p>
          <ul className="h7-leave">
            {PLAN_POINTS.map((l) => (
              <li key={l.title}>
                <Check aria-hidden /> {l.text}
              </li>
            ))}
          </ul>
          <p className="h7-note">Want someone beside you? Every Profit Coach works from the same plan.</p>
          <a className="v5-orbit-btn is-on-dark" href={COACHES_HREF}>
            Find Your Coach <ArrowRight aria-hidden />
          </a>
        </div>
        <figure className="h7-media" data-reveal>
          <div className="h7-photo is-tall">
            <Image src="/profit-coach-v2/coach-desk.jpg" alt="A Profit Coach going through the numbers with an owner" fill sizes="(max-width: 900px) 100vw, 520px" />
          </div>
          <div className="h7-agenda">
            <p>Your 90-day plan</p>
            <ol>
              {PLAN_POINTS.map((a, i) => (
                <li key={a.title}>
                  <span aria-hidden>{i + 1}</span>
                  {a.title}
                </li>
              ))}
            </ol>
          </div>
        </figure>
      </div>
    </section>
  );
}

/** Step 3: one wide photo with the five-stop roadmap on a panel across its foot, then three plain promises. */
function FixStep() {
  return (
    <section id="fix" className="v5-section v5-white h7-fix" aria-labelledby="h7-fix-title">
      <div className="v5-wrap">
        <div className="v5-head is-center" data-reveal>
          <p className="v5-eyebrow">Step 3</p>
          <Heading id="h7-fix-title" light="Fix it." strong="In the right order." center />
          <p>
            Work through the playbooks one at a time, with a certified Profit Coach beside you if you want one.
            Re-score every quarter and watch profit and time come back.
          </p>
        </div>
        <div className="h7-wide" data-reveal>
          <div className="h7-photo is-band">
            <Image src="/profit-coach-v2/coach-workshop.jpg" alt="A Profit Coach running a 90-day planning session with an owner's team" fill sizes="(max-width: 900px) 100vw, 1240px" />
          </div>
          <ol className="h7-road">
            {ROADMAP.map((r, i) => (
              <li key={r.title} className={r.tone ? `is-${r.tone}` : undefined}>
                <span className="h7-road-dot" aria-hidden>
                  {r.tone === "done" ? <Check /> : i + 1}
                </span>
                <strong>{r.title}</strong>
                <span>{r.text}</span>
                {r.note && <em>{r.note}</em>}
              </li>
            ))}
          </ol>
        </div>
        <ul className="h7-promises">
          {PROMISES.map((p) => (
            <li key={p.title} data-reveal>
              <strong>{p.title}</strong>
              {p.text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * Where are you today? The BCA staircase of five owner levels (hover one and it widens to say more), then the 50
 * playbooks: one for each step up in each area. Each playbook shows its one-line description on hover (from the real playbook content).
 */
function LevelsAndPlaybooks({ about }: { about: Map<string, string> }) {
  const levels = [...OWNER_LEVELS].reverse();
  return (
    <section id="levels" className="v5-section v5-soft h7-levels" aria-labelledby="h7-levels-title">
      <div className="v5-wrap">
        <div className="v5-head" data-reveal>
          <Heading id="h7-levels-title" light="Where are you today?" strong="Five levels of business owner." />
          <p>Every owner sits on one of five levels. Your BOSS Score shows which, and what it takes to reach the next.</p>
        </div>
        <ol className="h7-stairs">
          {OWNER_LEVELS.map((lv) => (
            <li
              key={lv.id}
              className={`h7-stair${lv.id === 5 ? " is-top" : ""}`}
              style={{ "--lvl": lv.id, "--c": lv.color } as React.CSSProperties}
              tabIndex={0}
              data-reveal
            >
              <span className="h7-stair-icon" aria-hidden>
                <Image src={`/levels/${lv.icon}.png`} alt="" width={54} height={54} />
              </span>
              <p className="h7-stair-tag">Level {lv.id}</p>
              <h3>{lv.name}</h3>
              <p className="h7-stair-line">{lv.line}</p>
              <div className="h7-stair-extra">
                <div>
                  <p>{lv.more}</p>
                  <p className="h7-stair-books">
                    <span>Playbooks here</span>
                    {levelBooks(lv.id)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <div className="v5-head is-center h7-books-head" data-reveal>
          <p className="v5-eyebrow">Behind Every Fix</p>
          <Heading id="h7-books-title" light="50 playbooks." strong="One for every step up." center />
          <p>Each area of your business sits at its own level. There&apos;s a playbook for every step up, so we fix the next thing, not everything at once.</p>
        </div>
        <div className="h7-grid-scroll" data-reveal>
          <table className="h7-grid">
            <thead>
              <tr>
                <th scope="col">
                  <span className="h7-sr">Level</span>
                </th>
                {AREAS.map((a) => (
                  <th key={a.id} scope="col">
                    <span className={`h7-grid-code is-${a.pillar}`}>{a.code}</span>
                    <AreaName name={a.name} className="h7-grid-area" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {levels.map((lv) => (
                <tr key={lv.id} style={{ "--lv": lv.color } as React.CSSProperties}>
                  <th scope="row">
                    <span className="h7-level-icon" aria-hidden>
                      <Image src={`/levels/${lv.icon}.png`} alt="" width={36} height={36} />
                    </span>
                    {lv.name}
                  </th>
                  {AREAS.map((a) => {
                    const p = PLAYBOOKS.find((b) => b.level === lv.id && b.area === a.id);
                    const text = p ? about.get(p.ref) : undefined;
                    return (
                      <td key={a.id}>
                        {p?.name}
                        {p && text && (
                          <span className="h7-tip h7-card" role="tooltip">
                            <span className="h7-card-eyebrow">
                              {a.name}, level {lv.id}
                            </span>
                            <strong className="h7-card-title">{p.name}</strong>
                            <span className="h7-card-text">{text}</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function FitColumn({ yes, items }: { yes: boolean; items: FitItem[] }) {
  const Mark = yes ? Check : X;
  return (
    <div className={`h7-fit-card${yes ? "" : " is-no"}`} data-reveal>
      <div className="h7-fit-head">
        <span className="h7-fit-mark" aria-hidden>
          <Mark strokeWidth={2.25} />
        </span>
        <h3>
          This is <em>{yes ? "for" : "not"}</em> {yes ? "you if" : "for you if"}
        </h3>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.title}>
            <span className="h7-fit-icon" aria-hidden>
              <item.icon strokeWidth={1.75} />
            </span>
            <div>
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Who it's for and who it isn't, in the BCA website's design (bca-website components/home/FitColumns.tsx). */
function Fit() {
  return (
    <section className="v5-section v5-white" aria-labelledby="h7-fit-title">
      <div className="v5-wrap">
        <div className="v5-head is-center" data-reveal>
          <Heading id="h7-fit-title" light="Is this for you?" strong="Who it's for, and who it isn't." center />
        </div>
        <div className="h7-fit">
          <FitColumn yes items={FIT_YES} />
          <FitColumn yes={false} items={FIT_NO} />
        </div>
      </div>
    </section>
  );
}

/** Free frameworks: the four print-pack PDFs the live site gives away. */
function Frameworks() {
  return (
    <section id="frameworks" className="v5-section v5-white" aria-labelledby="v2-frameworks-title">
      <div className="v5-wrap">
        <div className="v5-head" data-reveal>
          <p className="v5-eyebrow">Free Frameworks</p>
          <Heading id="v2-frameworks-title" light="Take the system" strong="with you." />
          <p>
            The four frameworks every Profit Coach works from, as print-ready PDFs: the 50 playbooks map, the nine
            steps, the BOSS Scorecard and old way, new way.
          </p>
        </div>
        <ul className="v2-frameworks" data-reveal>
          {FRAMEWORKS.map((f) => (
            <li key={f.href}>
              <a href={f.href} target="_blank" rel="noreferrer">
                {f.title}
                <span>
                  <Download aria-hidden /> PDF
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Real results from Profit Coaches, the same row as the home page. */
function Proof() {
  const items = getCoachCases();
  if (items.length === 0) return null;
  return (
    <section className="v5-section v5-soft v5-results-row" aria-labelledby="h7-proof-title">
      <div className="v5-wrap">
        <div className="v5-head v5-head-split" data-reveal>
          <div>
            <p className="v5-eyebrow">Results</p>
            <Heading id="h7-proof-title" light="What more profit" strong="looked like with a Profit Coach." />
          </div>
          <Link className="v5-pill-btn" href={COACHES_HREF}>
            Find Your Coach <ArrowRight aria-hidden />
          </Link>
        </div>
      </div>
      <CoachCaseRow items={items} />
    </section>
  );
}

/**
 * A short read for the hover card: whole sentences from the playbook's first paragraph, about two lines' worth
 * (so "Focus is where everything starts." gets the sentences after it too). Never cut mid-sentence.
 */
function excerpt(text: string) {
  const para = text.replace(/(\.\.\.|…)$/, "").split(/\n\s*\n/)[0].replace(/\s+—\s+/g, ", ").trim();
  const sentences = para.match(/.+?[.!?]+(?=\s|$)/g) ?? [];
  let out = "";
  for (const raw of sentences) {
    const next = (out + " " + raw.trim()).trim();
    if (out && next.length > 230) break;
    out = next;
    if (out.length >= 120) break;
  }
  return out.length <= 260 ? out : "";
}

export async function ProfitSystemPage() {
  let about = new Map<string, string>();
  try {
    about = new Map((await getAllPlaybookSummaries({ descriptionLength: 600 })).map((p) => [p.ref, excerpt(p.description)]));
  } catch {
    // Descriptions are a hover extra; the grid still shows every playbook without them.
  }
  return (
    <V5Shell active="system">
      <Hero />
      <ScoreStep />
      <PlanStep />
      <FixStep />
      <LevelsAndPlaybooks about={about} />
      <Fit />
      <Frameworks />
      <Proof />
      <FaqSection side />
      <CloseCard />
    </V5Shell>
  );
}
