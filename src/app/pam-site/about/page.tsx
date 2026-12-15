import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { BadgeCheck, CheckCheck, Handshake, MessageSquareQuote, Smile, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { BOOK_HREF, CAREER } from "@/components/pamSite/data";
import { CircleButton, CloseCard, Heading, PageHero, V5Shell } from "@/components/pamSite/v5/parts";
import { CareerTimeline } from "@/components/pamSite/v5/CareerTimeline";
import { pamSiteMode, pamSiteRobots } from "@/lib/pamSite/mode";

export const metadata: Metadata = {
  title: "About Pam Woodford | Profit Coach",
  description:
    "Her own businesses from 17, overwork that nearly cost her everything, then world number one business coach. Pam Woodford coaches owners of construction and trades businesses.",
  robots: pamSiteRobots,
};

/** Pam's own picks in her Blueprint (voice values). */
const VALUES: { name: string; icon: LucideIcon }[] = [
  { name: "Say it straight", icon: MessageSquareQuote },
  { name: "Look after your people", icon: Users },
  { name: "Have fun", icon: Smile },
  { name: "Do it properly", icon: CheckCheck },
  { name: "Keep your word", icon: Handshake },
];

const CREDENTIALS = [
  "World No.1 business coach, 2015 to 2018",
  "250+ coaches trained in the Profit System",
  "Co-founder, Business Coach Academy",
  "Her own businesses since 17",
];

export default function AboutPage() {
  if (!pamSiteMode().enabled) notFound();
  return (
    <V5Shell active="about">
      <PageHero
        light="Overwork nearly cost me everything."
        strong="So I know what's at stake."
        lede="Five businesses by 1999, three years learning to walk again, then world number one business coach. Now I help owners keep more of what they earn."
      />

      <section className="v5-section v5-white" aria-labelledby="v5-story-title">
        <div className="v5-wrap v5-about">
          <figure className="v5-about-photo" data-reveal>
            <Image
              src="/pam-site/pam.jpg"
              alt="Pam Woodford"
              width={552}
              height={690}
              sizes="(max-width: 900px) 100vw, 480px"
              priority
            />
            <figcaption className="v5-photo-badge">
              <span className="v5-photo-badge-num">No.1</span>
              <span>business coach in the world, four years running</span>
            </figcaption>
          </figure>
          <div className="v5-about-copy">
            <Heading id="v5-story-title" light="My story," strong="in plain words." />
            <p>
              I started my first business at 17, with hard work and nothing else. Twenty years later I had five
              businesses, a great team and money in the bank. From the outside it looked great. But every part of it ran
              on me.
            </p>
            <p>
              On New Year&apos;s Day 2000 I went into work when I should have stayed at home. Within days I was
              paralysed from the neck down, and my family was called in to say goodbye.
            </p>
            <p>
              I spent three years learning to walk again, reading business books for up to eight hours a day. I went
              back £70,000 in debt, rebuilt everything within five years, and sold at 46. What I learned was simple and
              expensive: being really good at what you do doesn&apos;t make you good at business.
            </p>
            <p>
              Then I coached owners myself, and was ranked the world&apos;s number one business coach four years running,
              from 2015 to 2018. For the last eight years I&apos;ve worked with owners of construction and trades
              businesses. I know what a wrongly priced job costs, and what tight at month end really means.
            </p>
            <p>
              With my son, Zander, I co-founded the Business Coach Academy. More than 250 coaches have now trained in
              the Profit System we built, so other owners can fix the business before it costs them what it nearly cost
              me.
            </p>
            <CircleButton href={BOOK_HREF}>Book a Constraint Call</CircleButton>
          </div>
        </div>
      </section>

      <section className="v5-section v5-soft" aria-labelledby="v5-career-title">
        <div className="v5-wrap">
          <div className="v5-head" data-reveal>
            <Heading id="v5-career-title" light="From my first business at 17" strong="to the owner's side." />
          </div>
          <CareerTimeline stops={CAREER} />
        </div>
      </section>

      <section className="v5-section v5-white" aria-labelledby="v5-values-title">
        <div className="v5-wrap v5-two-col">
          <div data-reveal>
            <Heading id="v5-values-title" light="What I stand for." strong="How I work with you." />
            <div className="v5-prose">
              <p>
                A good business pays the owner back for the graft. I&apos;m known for straight talking, delivered with
                Yorkshire candour and a pinch of fun. I ask the questions so you find the answer, and I push when
                it&apos;s needed.
              </p>
            </div>
            <div className="v5-outside">
              <p className="v5-outside-tag">Outside work</p>
              <p>
                I live in Hull. Away from work you&apos;ll find me on the golf course.
              </p>
              <p className="v5-outside-line">
                Don&apos;t wait for a life-changing moment to make a better decision.
              </p>
            </div>
          </div>
          <div data-reveal>
            <ul className="v5-values" aria-label="Values">
              {VALUES.map((v) => (
                <li key={v.name}>
                  <span className="v5-value-icon" aria-hidden>
                    <v.icon strokeWidth={1.75} />
                  </span>
                  {v.name}
                </li>
              ))}
            </ul>
            <h3 className="v5-small-head">Qualifications</h3>
            <ul className="v5-chips v5-creds">
              {CREDENTIALS.map((c) => (
                <li key={c}>
                  <BadgeCheck aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <CloseCard />
    </V5Shell>
  );
}
