import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  Check,
  Clock,
  MoveRight,
  NotebookPen,
  Plus,
  ShieldCheck,
  Target,
  User,
  X,
} from "lucide-react";
import { StartApplyPanelNative } from "@/components/booking/StartApplyPanelNative";
import {
  BOOKING,
  CALL_AGENDA,
  CALL_MINUTES,
  FOR,
  NOT_FOR,
} from "@/components/pamSite/data";
import { ConstraintWheel } from "@/components/pamSite/v5/ConstraintWheel";
import { Heading, V5Shell } from "@/components/pamSite/v5/parts";
import { pamSiteMode, pamSiteRobots } from "@/lib/pamSite/mode";
import "@/components/pamSite/v5/how.css";
import "@/components/pamSite/v5/book.css";

export const metadata: Metadata = {
  title: "The Constraint Call | Pam Woodford, Profit Coach",
  description:
    "Every business has one thing holding its profit back. On a free call, one to one, Pam Woodford finds yours and the one to three things to fix first.",
  robots: pamSiteRobots,
};

/** A simple line of work, with the slow step and the pile in front of it. */
const LINE = ["Enquiries", "Pricing", "On site", "Final account", "Cash in"];
const SLOW = 1;

const TAKEAWAYS = [
  {
    title: "The one thing holding you back",
    text: "Named plainly, from your own numbers.",
  },
  {
    title: "The one to three things to do next",
    text: "In the order to do them, so the first fix makes the next one easier.",
  },
  { title: "Notes you keep", text: "Yours whether we work together or not." },
];

const QUESTIONS = [
  {
    q: "Do I need to take the BOSS Score first?",
    a: "It helps. If you've taken it, we start with your scores. If not, bring your rough numbers and we work from those.",
  },
  {
    q: "What should I bring?",
    a: "Your rough numbers (sales, profit, team size) and the thing that bothers you most right now. And an honest picture of where the business really is.",
  },
  {
    q: "Is it a sales pitch?",
    a: `It's ${CALL_MINUTES} minutes on your business. If there's a fit, we talk about working together at the end, and you'll know the full fee before you commit to anything. If there isn't, you keep the notes and the plan.`,
  },
  {
    q: "What if you can't help?",
    a: "I'll tell you, and where I can, I'll point you to someone who can.",
  },
];

const BOOK_POINTS = [
  { icon: User, text: "Free, one to one with Pam" },
  { icon: NotebookPen, text: "You keep the notes" },
  { icon: ShieldCheck, text: "If I can't help, I'll tell you" },
];

function BookingForm() {
  return (
    <StartApplyPanelNative
      variant="page"
      intent="owner"
      enableLeadCapture
      slug={BOOKING.slug}
      calendarSlug={BOOKING.calendar}
      title="Book your Constraint Call"
      lead="Tell me a bit about your business, then pick a time."
    />
  );
}

/** Words and proof on the left, one white booking card on the right; on the brand blue or a pale blue. */
function BookBand({ tone }: { tone: "blue" | "light" }) {
  return (
    <section
      className={`v5-bk is-${tone}`}
      id="book"
      aria-labelledby="v5-cc-book-title"
    >
      {tone === "blue" && <div className="v5-hero-beams" aria-hidden />}
      <div className="v5-wrap v5-bk-grid">
        <div className="v5-bk-head">
          <Heading
            id="v5-cc-book-title"
            light={`${CALL_MINUTES} minutes.`}
            strong="One thing found."
          />
          <p>
            Every week the leak stays, the profit keeps draining out.
          </p>
        </div>
        <div className="v5-bk-form">
          <BookingForm />
        </div>
        <div className="v5-bk-trust">
          <ul className="v5-bk-points">
            {BOOK_POINTS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon aria-hidden /> {text}
              </li>
            ))}
          </ul>
          <div className="v5-bk-paul">
            <Image src="/pam-site/pam-avatar.jpg" alt="" width={104} height={104} />
            <span>
              <strong>Pam Woodford</strong>
              World No.1 business coach
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function PickTime({ label = "Pick a Time" }: { label?: string }) {
  return (
    <a className="v5-cta-btn" href="#book">
      {label} <MoveRight aria-hidden />
    </a>
  );
}

export default function ConstraintCallPage() {
  if (!pamSiteMode().enabled) notFound();

  return (
    <V5Shell active="home">
      {/* 1 Revolutionary: the promise, with the wheel that shows it. */}
      <section
        className="v5-cc-hero"
        aria-labelledby="v5-cc-title"
        data-motion-hero
      >
        <div className="v5-hero-beams" aria-hidden />
        <div className="v5-wrap v5-cc-hero-grid">
          <div className="v5-cc-hero-copy">
            <p className="v5-badge is-outline">
              <Target aria-hidden /> The Constraint Call
            </p>
            <Heading
              as="h1"
              id="v5-cc-title"
              light="Your business has one constraint."
              strong="Let's find it, and fix it first."
            />
            <p className="v5-page-lede">
              You and your team put in the hours. Most of the profit leaks out
              through one thing. Find that, and the work you already do starts
              to pay. I&apos;ll show you what it is.
            </p>
            <div className="v5-cc-hero-actions">
              <PickTime />
              <ul className="v5-cc-facts">
                <li>
                  <Clock aria-hidden /> {CALL_MINUTES} minutes
                </li>
                <li>
                  <User aria-hidden /> One to one
                </li>
                <li>
                  <Check aria-hidden /> Free
                </li>
              </ul>
            </div>
          </div>
          <figure className="v5-cc-hero-wheel" data-depth="0.05">
            <ConstraintWheel dark ground="#0a2d57" />
            <figcaption className="v5-glass v5-cc-chip is-areas">
              <strong>10 areas</strong>
              <span>checked in a set order</span>
            </figcaption>
            <div className="v5-glass v5-cc-chip is-paul">
              <Image src="/pam-site/pam-avatar.jpg" alt="" width={96} height={96} />
              <span>
                <strong>With Pam Woodford</strong>
                World No.1 business coach
              </span>
            </div>
          </figure>
        </div>
      </section>

      {/* 2 to 5 Resentment, recognition, redefine: the slow machine sets the pace (The Goal). */}
      <section
        className="v5-section v5-white"
        aria-labelledby="v5-cc-why-title"
      >
        <div className="v5-wrap v5-cc-split">
          <div data-reveal>
            <Heading
              id="v5-cc-why-title"
              light="Why more effort"
              strong="hasn't moved it."
            />
            <p className="v5-cc-text">
              Another hire. A new system. A push on sales. Each one helped a
              bit, and still the business runs through you.
            </p>
            <p className="v5-cc-text">
              Picture a line of work. One step is slower than the rest, and it
              sets the pace for all of it. Speed up any other step and the work
              just piles up in front of the slow one. An hour saved there is an
              hour saved everywhere. An hour saved anywhere else changes very
              little.
            </p>
            <p className="v5-cc-text">
              Every business has a slow step. It might be pricing, hiring, cash,
              a manager, or you.
            </p>
          </div>
          <figure
            className="v5-cc-line"
            data-reveal
            aria-label="A line of work where pricing is the slow step and work piles up in front of it"
          >
            <ol>
              {LINE.map((name, i) => (
                <li
                  key={name}
                  className={
                    i === SLOW ? "is-slow" : i < SLOW ? "is-before" : undefined
                  }
                >
                  {i === SLOW && (
                    <span className="v5-cc-pile" aria-hidden>
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  <span className="v5-cc-station">{name}</span>
                  {i === SLOW && (
                    <span className="v5-cc-slow-tag">Your constraint</span>
                  )}
                </li>
              ))}
            </ol>
            <figcaption>
              Speed up any other step and the pile just grows.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* The calendar, third on the page. 11 and 12: reverse and risk. */}
      <BookBand tone="blue" />

      {/* 6 and 7 Revelation and release: the thinking's done, and what they walk away with. */}
      <section
        className="v5-section v5-soft"
        aria-labelledby="v5-cc-done-title"
      >
        <div className="v5-wrap">
          <div className="v5-head" data-reveal>
            <Heading
              id="v5-cc-done-title"
              light="The thinking's"
              strong="already done for you."
            />
            <p>
              You bring your numbers and an honest picture. The Profit System
              does the sorting. It checks the 10 areas of your business in a set
              order, from sales and cash to systems, your team and you, so we
              spend the call on the answer instead of guessing where to look.
            </p>
          </div>
          <ol className="v5-cc-takeaways">
            {TAKEAWAYS.map((t, i) => (
              <li key={t.title} data-reveal>
                <span className="v5-cc-num" aria-hidden>
                  {i + 1}
                </span>
                <h3>{t.title}</h3>
                <p>{t.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 8 and 9 Reasons and reassure: how the call goes, and one real result. */}
      <section
        className="v5-section v5-white"
        aria-labelledby="v5-cc-how-title"
      >
        <div className="v5-wrap v5-cc-split is-top">
          <div className="v5-how-visual v5-how-call" data-reveal>
            <p className="v5-how-label">On the call</p>
            <ol className="v5-how-agenda">
              {CALL_AGENDA.map((a, i) => (
                <li key={a.title}>
                  <span className="v5-how-agenda-num" aria-hidden>
                    {i + 1}
                  </span>
                  <div>
                    <strong>{a.title}</strong>
                    <span>{a.text}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div data-reveal>
            <Heading
              id="v5-cc-how-title"
              light="Eight years in construction."
              strong="The same few leaks."
            />
            <p className="v5-cc-text">
              I&apos;ve done this for builders, plumbing and heating firms, food
              producers and property businesses. Overwork in my own businesses
              nearly cost me everything, so I know what&apos;s at stake when it
              all lands on you.
            </p>
            <blockquote className="v5-cc-proof">
              <p>
                At Hobson &amp; Porter in Hull, the teams worked in silos and
                blamed each other, and the directors were doing jobs further
                down. We got the teams working as one and the directors working
                on the business. In one quarter, a year heading for a big loss
                came back to break-even.
              </p>
              <footer>
                <Image
                  src="/pam-site/pam-avatar.jpg"
                  alt=""
                  width={96}
                  height={96}
                />
                <span>
                  <strong>Pam Woodford</strong>
                  World No.1 business coach
                </span>
              </footer>
            </blockquote>
          </div>
        </div>
      </section>

      <section className="v5-section v5-soft" aria-labelledby="v5-cc-fit-title">
        <div className="v5-wrap">
          <div className="v5-head is-center" data-reveal>
            <Heading
              id="v5-cc-fit-title"
              light="Is this for you?"
              strong="Be honest, and we get further."
              center
            />
            <p>
              I ask one thing: tell me where the business really is. The more
              specific you are, the more useful the call.
            </p>
          </div>
          <div className="v5-fit">
            <div className="v5-fit-card is-yes" data-reveal>
              <h3>
                <Check aria-hidden /> This is for you if
              </h3>
              <ul>
                {FOR.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
            <div className="v5-fit-card" data-reveal>
              <h3>
                <X aria-hidden /> This is not for you if
              </h3>
              <ul>
                {NOT_FOR.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section
        className="v5-section v5-white"
        aria-labelledby="v5-cc-faq-title"
      >
        <div className="v5-wrap v5-cc-faq">
          <div className="v5-head is-center" data-reveal>
            <Heading
              id="v5-cc-faq-title"
              light="Before you"
              strong="book."
              center
            />
          </div>
          <div className="v5-faq2-list">
            {QUESTIONS.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>
                  {f.q}
                  <span className="v5-faq2-ic" aria-hidden>
                    <Plus />
                  </span>
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
          <div className="v5-cc-faq-cta">
            <PickTime label="Book Your Constraint Call" />
          </div>
        </div>
      </section>
    </V5Shell>
  );
}
