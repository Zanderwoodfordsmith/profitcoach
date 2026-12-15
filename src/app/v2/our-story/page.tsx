import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { CAREER, SYSTEM_HREF } from "@/components/profitCoachV2/data";
import { CircleButton, CloseCard, Heading, PageHero, V5Shell } from "@/components/profitCoachV2/v5/parts";
import { CareerTimeline } from "@/components/profitCoachV2/v5/CareerTimeline";
import { Coaches } from "@/components/profitCoachV2/HomeV2";
import { v2Mode, v2Robots } from "@/lib/profitCoachV2/mode";

export const metadata: Metadata = {
  title: "Our Story · The Profit Coach",
  description:
    "Overworking in her own business nearly cost Pam her life. So she and her son Zander set out to train the coaches she wishes she'd had.",
  robots: v2Robots,
};

const ZANDER_POINTS = ["Coached Olympic athletes", "22,000 entrepreneurs and coaches", "TEDx speaker"];

/** Every line here comes from the live Our Story page (public/site-v4/our-story.html). */
export default function OurStoryV2Page() {
  if (!v2Mode().enabled) notFound();
  return (
    <V5Shell active="story">
      <PageHero
        light="The coaches"
        strong="Pam never had."
        lede="Overworking in her own business nearly cost Pam her life. So she and her son Zander set out to train the coaches she wishes she'd had."
        photo="/profit-coach-v2/conference-group.jpg"
      />

      <section className="v5-section v5-white" aria-labelledby="v2-pam-title">
        <div className="v5-wrap v5-about">
          <figure className="v5-about-photo" data-reveal>
            <Image
              src="/profit-coach-v2/story/pam-baby-zander.webp"
              alt="Pam with Zander as a baby"
              width={768}
              height={1024}
              sizes="(max-width: 900px) 100vw, 480px"
              priority
            />
            <figcaption className="v5-photo-badge">
              <span className="v5-photo-badge-num">2</span>
              <span>Pam&apos;s level in 1999: Overworked</span>
            </figcaption>
          </figure>
          <div className="v5-about-copy">
            <p className="v5-eyebrow">Before it nearly cost her everything</p>
            <Heading id="v2-pam-title" light="Pam was stuck" strong="at Level 2." />
            <p>
              Pam started her first business at 17 with, in her words, unbridled enthusiasm and a hard work ethic and
              nothing else. Twenty years later she had five businesses, a great team and money in the bank.
            </p>
            <p>
              On the outside it looked great. But every part of it ran on her. In the Profit System that&apos;s Level
              2, Overworked: the level most owners get stuck at, and the one the BOSS Score is built to get you out of.
            </p>
            <p>
              On New Year&apos;s Day 2000 she caught flu and went into work anyway. Within days she was paralysed from
              the neck down. On day ten, her family was called in to say goodbye.
            </p>
            <blockquote className="v2-quote">
              <p>&ldquo;I remember them taking me into the hospital to say goodbye.&rdquo;</p>
              <footer>Zander, who was ten</footer>
            </blockquote>
            <p>
              Pam spent three years learning to walk again, reading business books for up to eight hours a day. She
              went back £70,000 in debt, and within five years she had rebuilt everything. She sold at 46.
            </p>
            <p>
              What she learned was simple and expensive: being really good at what you do doesn&apos;t make you good at
              business.
            </p>
            <div className="v2-about-cta">
              <CircleButton href={`${SYSTEM_HREF}#levels`}>See the Five Levels</CircleButton>
            </div>
          </div>
        </div>
      </section>

      <section className="v5-section v5-soft" aria-labelledby="v2-career-title">
        <div className="v5-wrap">
          <div className="v5-head" data-reveal>
            <Heading id="v2-career-title" light="From her first business at 17" strong="to 250+ coaches." />
          </div>
          <CareerTimeline stops={CAREER} />
        </div>
      </section>

      <section className="v5-section v5-white" aria-labelledby="v2-zander-title">
        <div className="v5-wrap v5-two-col">
          <div data-reveal>
            <p className="v5-eyebrow">Zander&apos;s story</p>
            <Heading id="v2-zander-title" light="He grew up" strong="inside the business." />
            <div className="v5-prose">
              <p>
                At eight, Zander told his mum he had already spent too many years of his life in her business. The line
                stayed with both of them.
              </p>
              <p>
                In his early 20s he coached Olympic athletes and their coaches, then built a personal growth brand
                serving more than 22,000 entrepreneurs and coaches. Everywhere he went, he met owners living his
                mum&apos;s story.
              </p>
            </div>
            <blockquote className="v2-quote">
              <p>&ldquo;Yours is not a unique story. We hear it all the time.&rdquo;</p>
              <footer>Zander, to Pam</footer>
            </blockquote>
            <ul className="v5-chips v5-creds">
              {ZANDER_POINTS.map((c) => (
                <li key={c}>
                  <BadgeCheck aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
          </div>
          <figure className="v5-about-photo v2-group-photo" data-reveal>
            <Image
              src="/profit-coach-v2/story/zander-young.webp"
              alt="Zander in his twenties"
              width={1200}
              height={900}
              sizes="(max-width: 900px) 100vw, 50vw"
            />
          </figure>
        </div>
      </section>

      <section className="v5-section v5-soft" aria-labelledby="v2-today-title">
        <div className="v5-wrap v5-two-col">
          <figure className="v5-about-photo v2-group-photo" data-reveal>
            <Image
              src="/profit-coach-v2/stage.jpg"
              alt="Pam and Zander on stage with business owners"
              width={1100}
              height={831}
              sizes="(max-width: 900px) 100vw, 50vw"
            />
          </figure>
          <div data-reveal>
            <p className="v5-eyebrow">Today</p>
            <Heading id="v2-today-title" light="The coaches" strong="she wishes she'd had." />
            <div className="v5-prose">
              <p>
                Together they turned what Pam learned into the Profit System: a score of the whole business, including
                the owner, and 50 playbooks in the order the score says to use them.
              </p>
              <p>
                More than 250 Profit Coaches have now been trained in it, so other owners can fix the business before it
                costs them what it nearly cost Pam.
              </p>
            </div>
            <blockquote className="v2-quote">
              <p>&ldquo;Don&apos;t wait for a life-changing moment to make a better decision.&rdquo;</p>
              <footer>Pam Woodford</footer>
            </blockquote>
          </div>
        </div>
      </section>

      <Coaches />

      <CloseCard />
    </V5Shell>
  );
}
