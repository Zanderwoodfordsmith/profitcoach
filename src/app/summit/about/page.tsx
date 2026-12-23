import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Award, BadgeCheck, Dumbbell, Handshake, Heart, ShieldCheck, Users } from "lucide-react";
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
  "Passed Royal Marines Commando officer assessment",
  "Former NHS director",
  "Former Market Access and Business Development Director",
];

/** John's coaching awards (ticket 858). */
const AWARDS = [
  "Lifetime Impact Award 2026",
  "Global Coach of the Year 2025",
  "Global Coach of the Year 2024",
  "Global Coach of the Year 2023",
  "Global Outstanding Client Results 2023",
  "Global Outstanding Client Results 2022",
  "EMEA Employee Engagement Coach Award",
];

export default function AboutPage() {
  if (!summitMode().enabled) notFound();
  return (
    <V5Shell active="about">
      <PageHero
        light="I've seen a business lost."
        strong="So I know what's at stake."
        lede="From military service and sports development to commercial leadership and the NHS boardroom. Now a multi-award-winning Global Business Coach, having helped 100+ business owners, I now help owners grow profits, win back their time and build more valuable businesses."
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
              When I was a teenager, my family lost their business. After eight years fighting a rogue business partner
              in court, we lost the business, our savings and our home. I saw first-hand what that can do to a family.
            </p>
            <p>
              My career took me from passing the Royal Marines Commando officer assessment, before a back injury ended
              that ambition, to 15 years as a Physical Training Instructor in the Army Reserves. I also trained security
              guards at the US Embassy in Lesotho and oversaw security construction projects, before moving into sports
              management and coaching.
            </p>
            <p>
              I spent 14 years in healthcare, launching multimillion-pound products, developing growth strategies and
              training sales and executive teams. Then, as an NHS director, I led over 50 people running £5m of
              services.
            </p>
            <p>
              In 2014, I started my first business. I&apos;ve experienced both business success and the frustration of
              getting things wrong. I understand what&apos;s at stake for business owners.
            </p>
            <p>
              Since then, I&apos;ve helped 100+ owners grow profits, improve cash flow, win back time, increase business
              value, scale, and exit.
            </p>
            <p>
              I also co-founded a Counter Threat Intelligence business with former FBI and military intelligence
              specialists, giving me first-hand insight into the security sector.
            </p>
            <CircleButton href={BOOK_HREF}>Book a Constraint Call</CircleButton>
          </div>
        </div>
      </section>

      <section className="v5-section v5-soft" aria-labelledby="v5-career-title">
        <div className="v5-wrap">
          <div className="v5-head" data-reveal>
            <Heading id="v5-career-title" light="From military service, sport and commercial leadership" strong="to the owner's side." />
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
                A good business makes a good profit while giving the owner and the team a healthy, happy and fulfilling
                life, both at work and outside it. I&apos;m straight-talking, calm under pressure and always on the
                owner&apos;s side.
              </p>
            </div>
            <div className="v5-outside">
              <p className="v5-outside-tag">Outside work</p>
              <p>
                I live in the Southwest with my wife and sons. I enjoy running, keeping fit, surfing and travelling.
                I&apos;ve also won multiple awards for my work as a business coach and profit growth specialist.
              </p>
              <p className="v5-outside-line">
                The Army taught me one thing above all: success comes from having a good team around you, looking after
                each other and making sure nobody gets left behind.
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
            <h3 className="v5-small-head">Coaching awards</h3>
            <ul className="v5-chips v5-creds">
              {AWARDS.map((c) => (
                <li key={c}>
                  <Award aria-hidden />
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
