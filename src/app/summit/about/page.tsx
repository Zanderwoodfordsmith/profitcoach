import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { BadgeCheck, Dumbbell, Handshake, Heart, ShieldCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { BOOK_HREF, CAREER } from "@/components/summit/data";
import { CircleButton, CloseCard, Heading, PageHero, V5Shell } from "@/components/summit/v5/parts";
import { CareerTimeline } from "@/components/summit/v5/CareerTimeline";
import { summitMode, summitRobots } from "@/lib/summit/mode";

export const metadata: Metadata = {
  title: "About John McCarthy | Summit Business",
  description:
    "Army Reserves instructor, NHS director, then 100+ owners helped to grow profit. John McCarthy coaches owners of security firms and other established UK businesses.",
  robots: summitRobots,
};

const VALUES: { name: string; icon: LucideIcon }[] = [
  { name: "Honesty", icon: ShieldCheck },
  { name: "Hard work", icon: Dumbbell },
  { name: "Look after your people", icon: Users },
  { name: "Keep your word", icon: Handshake },
  { name: "Family first", icon: Heart },
];

const CREDENTIALS = [
  "Accredited Profit Coach",
  "15 years an Army Reserves instructor",
  "Passed Royal Marines Commando officer selection",
  "Former NHS director",
];

export default function AboutPage() {
  if (!summitMode().enabled) notFound();
  return (
    <V5Shell active="about">
      <PageHero
        light="I've seen a business lost."
        strong="So I know what's at stake."
        lede="From the Army Reserves to the NHS boardroom to 100+ owners helped. Now I help owners make more profit and get their time back."
      />

      <section className="v5-section v5-white" aria-labelledby="v5-story-title">
        <div className="v5-wrap v5-about">
          <figure className="v5-about-photo" data-reveal>
            <Image
              src="/summit/john.jpg"
              alt="John McCarthy"
              width={1419}
              height={1600}
              sizes="(max-width: 900px) 100vw, 480px"
              priority
            />
            <figcaption className="v5-photo-badge">
              <span className="v5-photo-badge-num">100+</span>
              <span>owners helped to grow profit</span>
            </figcaption>
          </figure>
          <div className="v5-about-copy">
            <Heading id="v5-story-title" light="My story," strong="in plain words." />
            <p>
              When I was a teenager, my family lost their business. After eight years in court with a rogue business
              partner, we lost the business, our savings and our home. I saw what it does to a family.
            </p>
            <p>
              I passed selection to be a Royal Marines Commando officer, then a serious back injury ended that. I spent 15
              years as a Physical Training Instructor in the Army Reserves, and worked in sports coaching.
            </p>
            <p>
              Then came 14 years in healthcare, launching products worth millions of pounds. As an NHS director I led a
              team of more than 50 people running £5m of services.
            </p>
            <p>
              When I started my own business, I bought a franchise. It didn&apos;t work, and I lost a lot of money and
              time. So I know the owner&apos;s chair from the inside.
            </p>
            <p>
              Since then I&apos;ve helped more than 100 owners grow their profit and win back their time. I also co-founded
              a counter-threat intelligence business with former FBI and military intelligence specialists, which is why
              I now work with more and more security firms.
            </p>
            <CircleButton href={BOOK_HREF}>Book a Constraint Call</CircleButton>
          </div>
        </div>
      </section>

      <section className="v5-section v5-soft" aria-labelledby="v5-career-title">
        <div className="v5-wrap">
          <div className="v5-head" data-reveal>
            <Heading id="v5-career-title" light="From the Army Reserves" strong="to the owner's side." />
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
                A good business makes a good profit and gives the owner and the team a healthy, happy life. I&apos;m
                straight talking, I stay calm under pressure, and I&apos;m always on the owner&apos;s side.
              </p>
            </div>
            <div className="v5-outside">
              <p className="v5-outside-tag">Outside work</p>
              <p>
                I live in Taunton with my wife and two sons. I run, surf, travel and keep fit, and I won several national
                martial arts tournaments in my younger days.
              </p>
              <p className="v5-outside-line">
                The Army taught me one thing above all: if something needs to happen, it gets done.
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
