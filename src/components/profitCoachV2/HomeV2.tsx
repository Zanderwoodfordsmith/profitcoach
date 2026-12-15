import Image from "next/image";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Factory,
  HardHat,
  HeartPulse,
  House,
  MoveRight,
  Plane,
  Scale,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { getCoachCases } from "@/lib/profitCoachV2/cases";
import { COACHES, COACHES_HREF, EXAMPLE_TOTAL, SCORE_HREF, STORY_HREF, SYSTEM_HREF } from "./data";
import { CoachCaseRow } from "./v5/CoachCaseRow";
import { CircleButton, CloseCard, CtaCard, FaqSection, Heading, V5Shell } from "./v5/parts";
import { QuoteList } from "./v5/QuoteList";

/** Sectors where Profit Coaches have results on their own sites (Summit, Beyondlean, Pam's site). */
const SECTORS = [
  { icon: Scale, label: "Legal" },
  { icon: HardHat, label: "Construction" },
  { icon: Factory, label: "Manufacturing" },
  { icon: HeartPulse, label: "Healthcare" },
  { icon: Wrench, label: "Plumbing and heating" },
  { icon: UtensilsCrossed, label: "Food" },
  { icon: Plane, label: "Aerospace" },
  { icon: House, label: "Property" },
];

/** Glass tabs under the hero: two coach results and the coach network. */
const TABS = [
  {
    figure: "£200k to £2m",
    label: "profit for a barristers' chambers, with Profit Coach John McCarthy",
    links: [
      { href: "/summit/case-studies/barristers-chambers-10x-profit", label: "Read this one" },
      { href: "#results", label: "More results" },
    ],
  },
  {
    figure: "£80k to £375k",
    label: "profit for a plumbing and heating business, with Profit Coach Pam Woodford",
    links: [
      { href: "/pam-site/case-studies/hart-plumbing-profit", label: "Read this one" },
      { href: "#results", label: "More results" },
    ],
  },
  {
    figure: "250+",
    label: "Profit Coaches trained worldwide, all working from the same score",
    links: [
      { href: COACHES_HREF, label: "Find your coach" },
      { href: STORY_HREF, label: "Our story" },
    ],
  },
];

function HeroCopy() {
  return (
    <div className="v5-hero-copy">
      <p className="v5-badge is-outline">
        <BadgeCheck aria-hidden /> For Owners of Businesses Doing £1M+
      </p>
      <h1 id="v5-hero-title">Is your business running you?</h1>
      <p className="v5-hero-lede is-short">
        Get your free BOSS Score, see exactly what&apos;s holding the business back, and fix it in the right order
        with a 90-day plan.
      </p>
      <div className="v5-hero-actions">
        <a className="v5-cbtn v5-cbtn-blue" href={SCORE_HREF}>
          Get My Free BOSS Score
        </a>
        <Link className="v5-link-light" href={SYSTEM_HREF}>
          See How It Works <ArrowRight aria-hidden />
        </Link>
      </div>
    </div>
  );
}

/** An owner on his own workshop floor, full width, with a navy fade behind the words. */
function HeroPhoto() {
  return (
    <section className="v5-hero v5-hero-photo" aria-labelledby="v5-hero-title" data-motion-hero>
      <div className="v5-hero-bg" aria-hidden>
        <Image src="/profit-coach-v2/owner-hero.jpg" alt="" fill sizes="100vw" priority />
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
    <section className="v5-proof" aria-label="Results">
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
        <p>Profit Coaches get results in</p>
        <SectorMarquee />
      </div>
    </section>
  );
}

/** What owners actually say, in their own words. */
const QUOTES = [
  "If I stop, the whole business stops.",
  "We're busier than ever, but there's less in the bank.",
  "Everything feels urgent, so I fix whatever shouts loudest.",
  "Every decision still comes back to me.",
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

/** The live site's three steps (Score it, Plan it, Fix it), as photo cards with more on hover. */
const STEPS = [
  {
    step: "Step 1",
    title: "Get your BOSS Score",
    text: "Straight questions about how the business really runs, across all ten areas.",
    points: [
      "About 3 minutes, and it's free",
      "A score out of 100 across 10 areas",
      "Your level, from Overwhelm to Owner",
    ],
    photo: "/profit-coach-v2/owner-laptop.jpg",
    href: SCORE_HREF,
    cta: "Get your score",
  },
  {
    step: "Step 2",
    title: "Get your 90-day plan",
    text: "Your results become a plan: the fixes that matter most, in the right order.",
    points: [
      "Each fix has its own playbook",
      "You always know what to work on next",
      "And what can wait",
    ],
    photo: "/profit-coach-v2/coach-desk.jpg",
    href: `${SYSTEM_HREF}#plan`,
    cta: "See the plan",
  },
  {
    step: "Step 3",
    title: "Fix it in the right order",
    text: "Work through the playbooks one at a time, with a Profit Coach beside you if you want one.",
    points: [
      "One playbook at a time",
      "A certified Profit Coach, if you want one",
      "Re-score every quarter and watch profit and time come back",
    ],
    photo: "/profit-coach-v2/coach-workshop.jpg",
    /** The coach stands on the left of this photo. */
    position: "12% center",
    href: SYSTEM_HREF,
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
          <Heading id="v5-phases-title" light="Score it. Plan it." strong="Fix it." center />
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

/** The short founder story: the conference group, Pam's story in four lines, and the one real testimonial. */
function Story() {
  return (
    <section className="v5-section v5-soft" id="story" aria-labelledby="v5-story-title">
      <div className="v5-wrap v5-about">
        <figure className="v5-about-photo v2-group-photo" data-reveal>
          <Image
            src="/profit-coach-v2/conference-group.jpg"
            alt="Pam, Zander and Profit Coaches at the January 2025 conference"
            width={2000}
            height={1500}
            sizes="(max-width: 900px) 100vw, 480px"
          />
          <figcaption className="v5-photo-badge">
            <span className="v5-photo-badge-num">250+</span>
            <span>coaches trained worldwide</span>
          </figcaption>
        </figure>
        <div className="v5-about-copy">
          <p className="v5-eyebrow">Our Story</p>
          <Heading id="v5-story-title" light="Overwork nearly cost Pam her life." strong="So we trained the coaches she never had." />
          <p>
            Pam spent three years learning to walk again, rebuilt the business and sold it at 46. Then, with her son
            Zander, she set out to train the coaches she wishes she&apos;d had.
          </p>
          <blockquote className="v2-quote">
            <p>
              &ldquo;The sessions we&apos;ve had fundamentally changed the way I do business. I can point to huge
              amounts of profit in my companies that Pam and only Pam recognised.&rdquo;
            </p>
            <footer>John Davy, entrepreneur and business owner</footer>
          </blockquote>
          <div className="v5-stat-cards">
            <div>
              <span className="v5-stat-num">250+</span>
              <span>coaches trained worldwide</span>
            </div>
            <div>
              <span className="v5-stat-num">50</span>
              <span>playbooks across the 10 areas of a business</span>
            </div>
          </div>
          <div className="v5-about-actions">
            <CircleButton href={STORY_HREF}>Read Our Story</CircleButton>
            <Link className="v5-text-link" href={COACHES_HREF}>
              Find your coach <ArrowRight aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Coaches with real experience: faces, names and the one line the live site gives each. */
export function Coaches() {
  return (
    <section className="v5-section v5-white" aria-labelledby="v2-coaches-title">
      <div className="v5-wrap">
        <div className="v5-head v5-head-split" data-reveal>
          <div>
            <p className="v5-eyebrow">250+ Coaches Trained Worldwide</p>
            <Heading id="v2-coaches-title" light="Find your coach" strong="with real experience." />
            <p className="v2-head-text">
              Former owners, managing directors and senior leaders, many with decades of running businesses
              themselves. Every one works from the same BOSS Score and the same 50 playbooks.
            </p>
          </div>
          <Link className="v5-pill-btn" href={COACHES_HREF}>
            Find Your Coach <MoveRight aria-hidden />
          </Link>
        </div>
        <ul className="v2-coaches" data-reveal>
          {COACHES.map((c) => (
            <li key={c.name}>
              <Link href={COACHES_HREF}>
                <Image src={c.photo} alt="" width={96} height={96} />
                <strong>{c.name}</strong>
                <span>{c.line}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Real results from Profit Coaches, each linking to the case study on the coach's own site. */
function Results() {
  return (
    <section className="v5-section v5-soft v5-results-row" id="results" aria-labelledby="v5-results-title">
      <div className="v5-wrap">
        <div className="v5-head v5-head-split" data-reveal>
          <div>
            <p className="v5-eyebrow">Results</p>
            <Heading id="v5-results-title" light="Real coaches." strong="Real numbers." />
          </div>
          <Link className="v5-pill-btn" href={COACHES_HREF}>
            Find Your Coach <MoveRight aria-hidden />
          </Link>
        </div>
      </div>
      <CoachCaseRow items={getCoachCases()} />
    </section>
  );
}

function Score() {
  return (
    <section className="v5-section v5-white" aria-labelledby="v5-score-title">
      <div className="v5-wrap">
        <CtaCard
          id="v5-score-title"
          eyebrow="Free BOSS Score"
          light="Your business has a score."
          strong="You just don't know it yet."
          text="In about 3 minutes you get your score out of 100, your BOSS Wheel, your level, and your first 90 days, already in order."
          href={SCORE_HREF}
          label="Get Your Free BOSS Score"
          photo="/profit-coach-v2/owner-laptop.jpg"
        />
      </div>
    </section>
  );
}

export function HomeV2() {
  return (
    <V5Shell active="home">
      <HeroPhoto />
      <Sectors />
      <Pains />
      <Changes />
      <Phases />
      <Story />
      <Coaches />
      <Results />
      <Score />
      <FaqSection side />
      <CloseCard />
    </V5Shell>
  );
}
