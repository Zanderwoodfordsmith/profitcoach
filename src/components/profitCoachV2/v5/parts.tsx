import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUp, MoveRight, Users } from "lucide-react";
import { figtree, instrumentSerif } from "@/fonts";
import {
  BCA_HREF,
  BLOG_HREF,
  COACHES_HREF,
  LOGIN_HREF,
  PLAYBOOKS_HREF,
  PRIVACY_HREF,
  SCORE_HREF,
  SITE_BASE,
  STORY_HREF,
  SYSTEM_HREF,
  TERMS_HREF,
} from "../data";
import { PremiumMotion } from "../PremiumMotion";
import { FaqList } from "./FaqList";
import { NavMenu } from "./NavMenu";
import "../sitePremium.css";
import "../siteBca.css";
import "../siteV5.css";
import "./pages.css";
import "./v2.css";

export const HOME = SITE_BASE;

export const NAV = [
  { href: SYSTEM_HREF, label: "The Profit System", key: "system" },
  { href: STORY_HREF, label: "Our Story", key: "story" },
  { href: COACHES_HREF, label: "Find Your Coach", key: "coaches" },
] as const;

export type NavKey = (typeof NAV)[number]["key"] | "home";

/** The Profit Coach logo, white, for the navy nav and footer. */
export function Wordmark() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="v2-logo" src="/brand/profit-coach-logo-site-white.svg" alt="The Profit Coach" width={1488} height={222} />;
}

export function CircleButton({
  href,
  children,
  tone = "blue",
}: {
  href: string;
  children: React.ReactNode;
  tone?: "blue" | "white";
}) {
  return (
    <a className={`v5-cbtn v5-cbtn-${tone}`} href={href}>
      {children}
      <MoveRight aria-hidden />
    </a>
  );
}

export function Heading({
  id,
  light,
  strong,
  center = false,
  as: Tag = "h2",
}: {
  id?: string;
  light?: string;
  strong: string;
  center?: boolean;
  as?: "h1" | "h2";
}) {
  return (
    <Tag id={id} className={`v5-h2${center ? " is-center" : ""}`}>
      {light && <span>{light}</span>} <strong>{strong}</strong>
    </Tag>
  );
}

function Nav({ active }: { active: NavKey }) {
  return (
    <header className="v5-nav" data-motion-nav>
      <div className="v5-wrap v5-nav-inner">
        <Link className="v5-wordmark" href={HOME} aria-label="The Profit Coach home">
          <Wordmark />
        </Link>
        <nav className="v5-nav-pill" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.key} href={n.href} aria-current={active === n.key ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="v5-nav-actions">
          <a className="v5-phone" href={SCORE_HREF}>
            <span>Get Your Score</span>
            <ArrowRight aria-hidden />
          </a>
          <NavMenu links={NAV} active={active} />
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="v5-footer">
      <div className="v5-wrap v5-footer-grid">
        <div>
          <span className="v5-wordmark">
            <Wordmark />
          </span>
          <p>Less chaos. More profit. Real freedom.</p>
        </div>
        <div>
          <h3>Explore</h3>
          <Link href={SYSTEM_HREF}>The Profit System</Link>
          <Link href={PLAYBOOKS_HREF}>The 50 Playbooks</Link>
          <Link href={`${SYSTEM_HREF}#frameworks`}>Free Frameworks</Link>
          <Link href={BLOG_HREF}>Blog</Link>
        </div>
        <div>
          <h3>Company</h3>
          <Link href={STORY_HREF}>Our Story</Link>
          <Link href={COACHES_HREF}>Find Your Coach</Link>
          <a href={BCA_HREF}>Become a Profit Coach</a>
        </div>
        <div>
          <h3>Members</h3>
          <p className="v2-footer-note">Coaches and clients sign in here.</p>
          <Link href={LOGIN_HREF}>Member Login</Link>
        </div>
      </div>
      <div className="v5-wrap v5-footer-bottom">
        <span>
          © {new Date().getFullYear()} The Profit Coach · <a href={PRIVACY_HREF}>Privacy</a> ·{" "}
          <a href={TERMS_HREF}>Terms</a>
        </span>
        <a href="#top" className="v5-footer-top">
          Back to top <ArrowUp aria-hidden />
        </a>
      </div>
    </footer>
  );
}

/** Phone-only bar: the two actions stay one thumb away on every page. */
function MobileBar() {
  return (
    <nav className="v5-mobile-bar" aria-label="Quick actions">
      <a href={COACHES_HREF}>
        <Users aria-hidden /> Find a Coach
      </a>
      <a href={SCORE_HREF} className="is-primary">
        Get Your Score <ArrowRight aria-hidden />
      </a>
    </nav>
  );
}

export function V5Shell({
  children,
  active,
  switcher,
}: {
  children: React.ReactNode;
  active: NavKey;
  /** Preview-only design switch (the Constraint Call booking section). */
  switcher?: React.ReactNode;
}) {
  return (
    <div className={`bp-root bp-bca v5-root ${figtree.variable} ${instrumentSerif.variable}`} id="top" data-motion-root>
      <Nav active={active} />
      <main>{children}</main>
      <Footer />
      <MobileBar />
      <PremiumMotion />
      {switcher}
    </div>
  );
}

/** The navy band that opens every inner page. */
export function PageHero({
  light,
  strong,
  lede,
  photo,
  children,
}: {
  light?: string;
  strong: string;
  lede?: string;
  /** A photo on the right that fades into the navy behind the words. */
  photo?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="v5-page-hero" data-motion-hero>
      {photo ? (
        <div className="v5-page-hero-photo" aria-hidden>
          <Image src={photo} alt="" fill sizes="(max-width: 900px) 100vw, 64vw" priority />
        </div>
      ) : (
        <div className="v5-hero-beams" aria-hidden />
      )}
      <div className="v5-wrap">
        <Heading as="h1" light={light} strong={strong} />
        {lede && <p className="v5-page-lede">{lede}</p>}
        {children}
      </div>
    </section>
  );
}

/** Questions in the open, centred, with topic tabs and a way to ask anything else.
 *  `side`: heading and the ask card on the left, questions on the right (home, on trial beside the centred one). */
export function FaqSection({ side = false }: { side?: boolean }) {
  if (side) {
    return (
      <section className="v5-section v5-white" id="faq" aria-labelledby="v5-faq-title">
        <div className="v5-wrap v5-faq-side">
          <div className="v5-faq-side-left" data-reveal>
            <p className="v5-eyebrow">FAQs</p>
            <Heading id="v5-faq-title" light="Fair" strong="questions." />
            <div className="v5-faq-side-ask">
              <p>
                Still not sure? Take the free BOSS Score. It takes about 3 minutes, and your answers show where to
                start.
              </p>
              <a className="v5-pill-btn" href={SCORE_HREF}>
                Get Your Free BOSS Score <MoveRight aria-hidden />
              </a>
            </div>
          </div>
          <FaqList chevron />
        </div>
      </section>
    );
  }
  return (
    <section className="v5-section v5-white" id="faq" aria-labelledby="v5-faq-title">
      <div className="v5-wrap">
        <div className="v5-head is-center" data-reveal>
          <Heading id="v5-faq-title" light="Fair" strong="questions." center />
        </div>
        <FaqList />
        <div className="v5-faq2-ask" data-reveal>
          <div>
            <h3>Still not sure?</h3>
            <p>Take the free BOSS Score. It takes about 3 minutes, and your answers show where to start.</p>
          </div>
          <CircleButton href={SCORE_HREF}>Get Your Free BOSS Score</CircleButton>
        </div>
      </div>
    </section>
  );
}

/** Dark card with the words on the left and a photo filling the right half. Used for the score and the call. */
export function CtaCard({
  id,
  eyebrow,
  light,
  strong,
  text,
  href,
  label,
  photo,
  position,
  children,
}: {
  id: string;
  eyebrow: string;
  light: string;
  strong: string;
  text: string;
  href: string;
  label: string;
  photo: string;
  /** Where the photo's focus sits when it's cropped, e.g. "15% center". */
  position?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="v5-cta" data-reveal>
      <div className="v5-cta-copy">
        <p className="v5-cta-eyebrow">{eyebrow}</p>
        <h2 id={id} className="v5-cta-title">
          <span>{light}</span> <strong>{strong}</strong>
        </h2>
        <p className="v5-cta-text">{text}</p>
        <a className="v5-cta-btn" href={href}>
          {label} <MoveRight aria-hidden />
        </a>
        {children}
      </div>
      <div className="v5-cta-media">
        <Image src={photo} alt="" fill sizes="(max-width: 900px) 100vw, 620px" style={position ? { objectPosition: position } : undefined} />
      </div>
    </div>
  );
}

export function CloseCard() {
  return (
    <section className="v5-close-wrap" aria-labelledby="v5-close-title">
      <div className="v5-wrap">
        <CtaCard
          id="v5-close-title"
          eyebrow="Free, about 3 minutes"
          light="Every business has a score."
          strong="What's yours?"
          text="Your score out of 100, your level, and what to work on first."
          href={SCORE_HREF}
          label="Get Your Free BOSS Score"
          photo="/profit-coach-v2/owner-coach.jpg"
          position="72% center"
        >
          <a className="v2-cta-alt" href={COACHES_HREF}>
            Or find your coach <ArrowRight aria-hidden />
          </a>
        </CtaCard>
      </div>
    </section>
  );
}
