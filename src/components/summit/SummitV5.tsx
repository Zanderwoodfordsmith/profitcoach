import Image from "next/image";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Check,
  HeartPulse,
  Leaf,
  MoveRight,
  Scale,
  Shield,
  ShieldCheck,
  Trees,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { getCaseStudies } from "@/lib/summit/content";
import { BOOK_HREF, EXAMPLE_TOTAL, GUARANTEE, GUARANTEE_ASK, SCORE_HREF } from "./data";
import { CaseRow } from "./v5/CaseRow";
import { CircleButton, CloseCard, CtaCard, FaqSection, HOME, Heading, V5Shell } from "./v5/parts";
import { QuoteList } from "./v5/QuoteList";

const SECTORS = [
  { icon: Scale, label: "Legal" },
  { icon: Briefcase, label: "Professional services" },
  { icon: HeartPulse, label: "Healthcare" },
  { icon: Wrench, label: "Engineering" },
  { icon: Trees, label: "Outdoor education" },
  { icon: Leaf, label: "Environmental" },
];

/** Glass tabs under the hero: each opens on hover to the page that proves it, in the same order as the menu. */
const TABS = [
  {
    figure: "£200k to £2m",
    label: "profit for a barristers' chambers in 5 years",
    links: [
      { href: `${HOME}/case-studies/barristers-chambers-10x-profit`, label: "Read this one" },
      { href: `${HOME}/case-studies`, label: "All case studies" },
    ],
  },
  {
    figure: "£300k to £3.5m",
    label: "revenue for an outdoor education group in 4 years",
    links: [
      { href: `${HOME}/case-studies/outdoor-education-growth`, label: "Read this one" },
      { href: `${HOME}/case-studies`, label: "All case studies" },
    ],
  },
  {
    figure: "100+",
    label: "owners helped to grow profit",
    links: [
      { href: `${HOME}/about`, label: "About John" },
      { href: `${HOME}/how-it-works`, label: "How it works" },
    ],
  },
];

function HeroCopy() {
  return (
    <div className="v5-hero-copy">
      <p className="v5-badge is-outline">
        <Shield aria-hidden /> For Owner-Run Security Firms
      </p>
      <h1 id="v5-hero-title">More profit. Fewer hours. Higher business value.</h1>
      <p className="v5-hero-lede is-short">
        Find the profit hiding in your business, keep more of what you earn, and stop being the one who holds it all
        together. Increase your business value and plan for the future.
      </p>
      <div className="v5-hero-actions">
        <a className="v5-cbtn v5-cbtn-blue" href={BOOK_HREF}>
          Book a Call
        </a>
        <a className="v5-link-light" href={SCORE_HREF}>
          Score Your Business <ArrowRight aria-hidden />
        </a>
      </div>
    </div>
  );
}

/** John in a security control room, full width, with a navy fade behind the words. */
function HeroPhoto() {
  return (
    <section className="v5-hero v5-hero-photo" aria-labelledby="v5-hero-title" data-motion-hero>
      <div className="v5-hero-bg" aria-hidden>
        <Image src="/summit/john-hero-buttoned.jpg" alt="" fill sizes="100vw" priority />
      </div>
      <div className="v5-wrap v5-hero-grid">
        <HeroCopy />
      </div>
    </section>
  );
}

/** The sectors drifting slowly sideways; two copies make the loop seamless. */
function SectorMarquee() {
  const row = [...SECTORS, ...SECTORS];
  return (
    <div className="v5-marquee">
      {[0, 1].map((copy) => (
        <ul key={copy} aria-hidden={copy === 1 || undefined}>
          {row.map(({ icon: Icon, label }, i) => (
            <li key={`${label}-${i}`} aria-hidden={i >= SECTORS.length || undefined}>
              <Icon aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/** Proof under the hero: three glass tabs sitting on its bottom edge, then the sectors drifting past. */
function Sectors() {
  return (
    <section className="v5-proof" aria-label="John's results">
      <div className="v5-proof-band">
        <div className="v5-wrap v5-wrap-wide">
          <ul className="v5-proof-glass">
            {TABS.map((t) => (
              <li key={t.figure} className="v5-tab-slot">
                <div className="v5-tab">
                  <p className="v5-tab-figure">{t.figure}</p>
                  <p className="v5-tab-label">{t.label}</p>
                  <div className="v5-tab-more">
                    <div>
                      {t.links.map((l, i) => (
                        <Link key={l.href} className={i === 0 ? "is-main" : undefined} href={l.href}>
                          {l.label} <ArrowRight aria-hidden />
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="v5-wrap v5-wrap-wide v5-proof-strip">
        <p>Results delivered in</p>
        <SectorMarquee />
      </div>
    </section>
  );
}

/** What owners actually say, in their own words. */
const QUOTES = [
  "If I stop, the whole business stops.",
  "We're busier than ever, but there's less in the bank.",
  "We win the contracts, but the margins are thin.",
  "If my best person walks out, we're stuck.",
  "I work the longest hours and pay myself last.",
  "I haven't had a proper week off in years.",
];

/** The real problem: a headline that takes the blame off the owner, their own words, and what it costs. */
function Pains() {
  return (
    <section className="v5-section v5-white v5-problem-section" aria-labelledby="v5-pains-title">
      <div className="v5-wrap">
        <div className="v5-problem">
          <div className="v5-problem-copy" data-reveal>
            <p className="v5-eyebrow">The Real Problem</p>
            <Heading id="v5-pains-title" light="You're not the problem." strong="Your operating system is." />
            <p className="v5-problem-text">
              Every business has an operating system: how work, decisions and money move through it. Yours
              hasn&apos;t kept up, so it all lands on you. The Business Operating System Score (BOSS) finds the one
              thing holding it back. <strong>Because it&apos;s time you were the boss again.</strong>
            </p>
            <div className="v5-problem-cta">
              <Link className="v5-orbit-btn" href={SCORE_HREF}>
                Get My BOSS Score <ArrowRight aria-hidden />
              </Link>
            </div>
          </div>
          <QuoteList quotes={QUOTES} />
        </div>
      </div>
    </section>
  );
}

/** Fine line drawings that sit on top of each result card. */
function ClockArt() {
  return (
    <svg viewBox="0 0 120 120" className="v5-art v5-art-clock" aria-hidden>
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2;
        const r1 = i % 5 === 0 ? 38 : 45;
        return (
          <line
            key={i}
            x1={60 + Math.sin(a) * r1}
            y1={60 - Math.cos(a) * r1}
            x2={60 + Math.sin(a) * 52}
            y2={60 - Math.cos(a) * 52}
            style={{ transitionDelay: `${900 + i * 14}ms` }}
          />
        );
      })}
      <line className="v5-art-hand" x1="60" y1="60" x2="60" y2="30" />
      <line className="v5-art-hand" x1="60" y1="60" x2="80" y2="68" />
      <circle className="v5-art-dot" cx="60" cy="60" r="2.5" />
    </svg>
  );
}

function RiseArt() {
  const n = 13;
  return (
    <svg viewBox="0 0 120 120" className="v5-art v5-art-rise" aria-hidden>
      <line className="v5-art-base" x1="14" y1="100" x2="106" y2="100" />
      {Array.from({ length: n }, (_, i) => {
        const x = 18 + i * 7;
        const h = 10 + Math.pow(i / (n - 1), 1.6) * 70;
        return <line key={i} x1={x} y1={100} x2={x} y2={100 - h} style={{ transitionDelay: `${1100 + i * 60}ms` }} />;
      })}
      <circle className="v5-art-dot" cx={18 + (n - 1) * 7} cy={20} r="3" />
    </svg>
  );
}

function RosetteArt() {
  return (
    <svg viewBox="0 0 120 120" className="v5-art v5-art-rosette" aria-hidden>
      <g>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <circle key={i} cx={60 + Math.sin(a) * 17} cy={60 - Math.cos(a) * 17} r="27" />;
        })}
      </g>
      <circle className="v5-art-dot" cx="60" cy="60" r="2.5" />
    </svg>
  );
}

const RESULTS = [
  {
    art: <ClockArt />,
    label: "Time",
    title: "Your weekends back.",
    text: "Your team handles the day-to-day, so it stops landing on you.",
  },
  {
    art: <RiseArt />,
    label: "Profit",
    title: "Keep what you earn.",
    text: "Better prices, tighter costs and steady cash, so more of what you make stays in the business.",
  },
  {
    art: <RosetteArt />,
    label: "Value",
    title: "A business worth buying.",
    text: "It runs without you, so it's worth more, whether you keep it, hand it on or sell.",
  },
];

/** BOSS on its own line, wires down to three results. Only the light round BOSS moves; cards come alive on hover. */
function Changes() {
  return (
    <section className="v5-hub-section" aria-labelledby="v5-changes-title">
      <div className="v5-wrap">
        <div className="v5-head is-center v5-hub-head" data-reveal>
          <p className="v5-eyebrow">What Changes</p>
          <Heading id="v5-changes-title" light="A business that runs," strong="without running you." center />
        </div>

        <div className="v5-hub" data-reveal>
          <Link className="v5-hub-core" href={SCORE_HREF}>
            <strong>BOSS</strong>
            <span className="v5-hub-core-name">Business Operating System Score</span>
            <ArrowRight aria-hidden />
          </Link>
          <div className="v5-wire" aria-hidden>
            <span className="v5-wire-stem" />
            <span className="v5-wire-bar is-left" />
            <span className="v5-wire-bar is-right" />
            <span className="v5-wire-drop is-1" />
            <span className="v5-wire-drop is-2" />
            <span className="v5-wire-drop is-3" />
          </div>
          <ul className="v5-hub-cards">
            {RESULTS.map((r) => (
              <li key={r.label} className="v5-hub-card" data-reveal>
                <div className="v5-hub-art">{r.art}</div>
                <p className="v5-hub-label">{r.label}</p>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function About() {
  return (
    <section className="v5-section v5-soft" id="about" aria-labelledby="v5-about-title">
      <div className="v5-wrap v5-about">
        <figure className="v5-about-photo" data-reveal>
          <Image src="/summit/john.jpg" alt="John McCarthy" width={1419} height={1600} sizes="(max-width: 900px) 100vw, 480px" />
          <figcaption className="v5-photo-badge">
            <span className="v5-photo-badge-num">100+</span>
            <span>owners helped to grow profit</span>
          </figcaption>
        </figure>
        <div className="v5-about-copy">
          <Heading id="v5-about-title" light="I've seen a business lost." strong="So I know what's at stake." />
          <p>
            My family lost their business when I was a teenager. Years later, my own franchise failed too. Before
            moving into business coaching, I spent 15 years training soldiers in the Army Reserves, 12 years developing
            and implementing growth strategies and training commercial sales teams, and ran £5m worth of NHS services.
            Today, as a multi-award-winning Global Business Coach, having helped 100+ business owners, I help business
            owners grow their profits, win back their time and build successful, valuable businesses.
          </p>
          <ul className="v5-about-points">
            <li>
              <BadgeCheck aria-hidden /> Accredited Profit Coach, with a proven system for growing profit
            </li>
            <li>
              <BadgeCheck aria-hidden /> Co-founded a counter-threat intelligence business with former FBI and military
              intelligence specialists
            </li>
            <li>
              <BadgeCheck aria-hidden /> Straight talking. I hold you to what you say you&apos;ll do
            </li>
          </ul>
          <div className="v5-stat-cards">
            <div>
              <span className="v5-stat-num">£200k to £2m</span>
              <span>profit for a barristers&apos; chambers in 5 years</span>
            </div>
            <div>
              <span className="v5-stat-num">£300k to £3.5m</span>
              <span>revenue for an outdoor education group in 4 years</span>
            </div>
          </div>
          <div className="v5-about-actions">
            <CircleButton href={BOOK_HREF}>Book a Constraint Call</CircleButton>
            <Link className="v5-text-link" href={`${HOME}/about`}>
              More about John <ArrowRight aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** New step cards: a photo each, and on hover a blue panel rises with more detail. */
const STEPS = [
  {
    step: "Step 1",
    title: "Score your business",
    text: "A free BOSS Score shows where your business is losing time and money.",
    points: [
      "13 quick questions",
      "Takes a few minutes, and it's free",
      "A score out of 100 across the 10 areas of your business",
    ],
    photo: "/summit/owner-laptop.jpg",
    href: SCORE_HREF,
    cta: "Get your score",
  },
  {
    step: "Step 2",
    title: "Find the constraint",
    text: "On a Constraint Call we find the one thing holding your business back.",
    points: [
      "We go through your score and your numbers together",
      "You leave with the one to three things to do next",
      "If I can't help, I'll tell you",
    ],
    photo: "/summit/john-desk.jpg",
    href: BOOK_HREF,
    cta: "Book a Constraint Call",
  },
  {
    step: "Step 3",
    title: "Fix it for good",
    text: "We find the quick cash first, then fix the rest with a 90-day plan.",
    points: [
      "Two 90-minute sessions a month, in person or on Zoom",
      "Urgent problems first, then the plan to grow",
      "You leave each session with actions, and I hold you to them",
    ],
    photo: "/summit/john-workshop.jpg",
    /** John stands on the left of this photo. */
    position: "18% center",
    href: `${HOME}/how-it-works`,
    cta: "See how it works",
  },
];

function ScoreChip() {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="v5-step-chip" aria-hidden>
      <svg viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} className="v5-step-chip-track" />
        <circle
          cx="28"
          cy="28"
          r={r}
          className="v5-step-chip-fill"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - EXAMPLE_TOTAL / 100)}
        />
        <text x="28" y="33" textAnchor="middle">
          {EXAMPLE_TOTAL}
        </text>
      </svg>
      <span>
        <strong>Your BOSS Score</strong>
        out of 100
      </span>
    </div>
  );
}

function Phases() {
  return (
    <section className="v5-phases" aria-labelledby="v5-phases-title">
      <svg className="v5-phases-arcs" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <circle cx="300" cy="980" r="640" />
        <circle cx="1240" cy="-120" r="560" />
      </svg>
      <div className="v5-wrap">
        <div className="v5-head is-center" data-reveal>
          <p className="v5-eyebrow">How It Works</p>
          <Heading id="v5-phases-title" light="Three steps to" strong="more profit and fewer hours." center />
        </div>
        <ol className="v5-phase-cards">
          {STEPS.map((p, i) => (
            <li key={p.title} className="v5-phase is-reveal" data-reveal>
              <Image src={p.photo} alt="" fill sizes="(max-width: 900px) 100vw, 400px" style={"position" in p ? { objectPosition: p.position } : undefined} />
              {i === 0 && <ScoreChip />}
              <span className="v5-phase-wash" aria-hidden />
              <div className="v5-phase-body">
                <span className="v5-phase-step">{p.step}</span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
                <div className="v5-phase-more">
                  <div>
                    <ul>
                      {p.points.map((pt) => (
                        <li key={pt}>
                          <Check aria-hidden />
                          {pt}
                        </li>
                      ))}
                    </ul>
                    <a className="v5-outline-btn" href={p.href}>
                      {p.cta} <ArrowRight aria-hidden />
                    </a>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Results() {
  const items = getCaseStudies().map(({ slug, title, sector, summary, photo }) => ({ slug, title, sector, summary, photo }));
  return (
    <section className="v5-section v5-white v5-results-row" id="results" aria-labelledby="v5-results-title">
      <div className="v5-wrap">
        <div className="v5-head v5-head-split" data-reveal>
          <div>
            <p className="v5-eyebrow">Case Studies</p>
            <Heading id="v5-results-title" light="Real work." strong="Real numbers." />
          </div>
          <Link className="v5-pill-btn" href={`${HOME}/case-studies`}>
            All Case Studies <MoveRight aria-hidden />
          </Link>
        </div>
      </div>
      <CaseRow items={items} base={`${HOME}/case-studies`} />
    </section>
  );
}

/** John's six-month guarantee, on the home page at his request (ticket 858). */
function Guarantee() {
  return (
    <section className="v5-section v5-white v5-guarantee-section" aria-labelledby="v5-guarantee-title">
      <div className="v5-wrap">
        <div className="v5-guarantee" data-reveal>
          <span className="v5-guarantee-icon" aria-hidden>
            <ShieldCheck />
          </span>
          <div>
            <p className="v5-eyebrow">My Guarantee</p>
            <Heading id="v5-guarantee-title" light="More profit than you pay," strong="within six months." />
            <p className="v5-guarantee-text">{GUARANTEE}</p>
            <p className="v5-guarantee-small">{GUARANTEE_ASK}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Score() {
  return (
    <section className="v5-section v5-soft" aria-labelledby="v5-score-title">
      <div className="v5-wrap">
        <CtaCard
          id="v5-score-title"
          eyebrow="Free BOSS Score"
          light="Where is your business"
          strong="losing money?"
          text="13 quick questions give you a score out of 100 across the 10 areas of your business, and show you what to fix first. It takes a few minutes and it's free."
          href={SCORE_HREF}
          label="Get Your Free BOSS Score"
          photo="/summit/owner-laptop.jpg"
        />
      </div>
    </section>
  );
}

export function SummitV5() {
  return (
    <V5Shell active="home">
      <HeroPhoto />
      <Sectors />
      <Pains />
      <Changes />
      <About />
      <Phases />
      <Results />
      <Guarantee />
      <Score />
      <FaqSection side />
      <CloseCard />
    </V5Shell>
  );
}
