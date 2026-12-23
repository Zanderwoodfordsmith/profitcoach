"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, FileText, Image as ImageIcon, Link2, type LucideIcon } from "lucide-react";

import "@/components/academy/classroomSystemBanner.css";

type ContentBox = {
  id: string;
  /** Path after /coach or /admin. */
  path: string;
  eyebrow: string;
  eyebrowColour: string;
  title: string;
  blurb: string;
  cover: string;
};

/** In the order they work: be seen, stay in touch, then what they give away. */
const BOXES: ContentBox[] = [
  {
    id: "linkedin-posts",
    path: "/content",
    eyebrow: "Be seen",
    eyebrowColour: "#0c5290",
    title: "Posts",
    blurb: "Plan and write the posts that keep owners thinking of you.",
    cover: "/academy/content/linkedin-posts.jpg",
  },
  {
    id: "newsletter",
    path: "/newsletters",
    eyebrow: "Stay in touch",
    eyebrowColour: "#0e7f9c",
    title: "Newsletter",
    blurb: "Write each issue. A longer read that shows owners how you think.",
    cover: "/academy/content/newsletter.jpg",
  },
  {
    id: "lead-magnets",
    path: "/lead-magnets",
    eyebrow: "Bring them in",
    eyebrowColour: "#0f766e",
    title: "Lead magnets",
    blurb: "Your BOSS Score and other free pages owners sign up on. Share them in your posts and newsletter.",
    cover: "/academy/content/lead-magnets.jpg",
  },
];

/**
 * Get Calls → Content (job 475): Posts, Newsletter and Lead magnets as
 * three cards, built like the Scripts cards, with the Toolkit under them as a
 * full-width banner like the Call simulator under Scripts.
 */
export function ContentOverview() {
  const prefix = usePathname()?.startsWith("/admin") ? "/admin" : "/coach";
  return (
    <div className="mx-auto w-[80%] max-w-6xl pt-11">
      <ul className="grid items-stretch gap-6 md:grid-cols-3">
        {BOXES.map((box) => (
          <li key={box.id}>
            <Link
              href={`${prefix}${box.path}`}
              className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/80 bg-white/35 shadow-[0_16px_44px_rgba(15,23,42,0.14),0_3px_10px_rgba(15,23,42,0.06)] backdrop-blur-xl ring-1 ring-inset ring-white/55 transition duration-300 hover:bg-white/45 hover:shadow-[0_28px_56px_rgba(15,23,42,0.24),0_8px_18px_rgba(15,23,42,0.1),0_0_0_1px_rgba(12,82,144,0.12),0_0_22px_rgba(12,82,144,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={box.cover} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-kicker font-semibold uppercase" style={{ color: box.eyebrowColour }}>
                  {box.eyebrow}
                </p>
                <h2 className="mt-1.5 text-xl font-semibold leading-snug tracking-tight text-slate-900">{box.title}</h2>
                <p className="mt-1.5 text-read leading-relaxed text-slate-600">{box.blurb}</p>
                <div className="mt-auto pt-4">
                  <span className="box-border flex h-[29px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300/50 bg-slate-200/90 text-xs font-semibold text-slate-600 transition group-hover:border-transparent group-hover:bg-[linear-gradient(155deg,#0a6fa8_0%,#1aa3e0_100%)] group-hover:text-white">
                    Open
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <ToolkitBanner prefix={prefix} />
    </div>
  );
}

/** What's in the toolkit, largest in the middle, like the faces on the Call simulator banner. */
const TOOLKIT_ICONS: { icon: LucideIcon; size: string; opacity: number }[] = [
  { icon: Link2, size: "17%", opacity: 0.8 },
  { icon: FileText, size: "24%", opacity: 1 },
  { icon: ImageIcon, size: "17%", opacity: 0.8 },
];

function ToolkitBanner({ prefix }: { prefix: "/coach" | "/admin" }) {
  return (
    <Link
      href={`${prefix}/toolkit/links`}
      className="classroom-system-banner group mt-6 flex flex-col overflow-hidden rounded-xl border border-white/80 bg-white/35 shadow-[0_16px_44px_rgba(15,23,42,0.14),0_3px_10px_rgba(15,23,42,0.06)] backdrop-blur-xl ring-1 ring-inset ring-white/55 transition duration-300 hover:bg-white/45 hover:shadow-[0_28px_56px_rgba(15,23,42,0.24),0_8px_18px_rgba(15,23,42,0.1),0_0_0_1px_rgba(12,82,144,0.12),0_0_22px_rgba(12,82,144,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
    >
      <div className="classroom-system-banner__preview !bg-[radial-gradient(120%_90%_at_50%_100%,#0c5290_0%,#051e36_62%)]">
        <div className="absolute inset-0 flex items-center justify-center gap-[5%] px-[6%]">
          {TOOLKIT_ICONS.map(({ icon: Icon, size, opacity }, i) => (
            <span
              key={i}
              className="flex aspect-square items-center justify-center rounded-full border border-white/60 bg-white/10 shadow-[0_0_40px_rgba(122,184,240,0.35)] transition duration-500 group-hover:scale-[1.04]"
              style={{ width: size, opacity }}
            >
              <Icon className="h-[42%] w-[42%] text-white" strokeWidth={1.6} aria-hidden />
            </span>
          ))}
        </div>
      </div>
      <div className="classroom-system-banner__copy classroom-system-banner__copy--mist flex flex-col justify-center p-5 sm:p-6">
        <h2 className="text-lg font-semibold leading-snug tracking-tight text-slate-900">Toolkit</h2>
        <p className="mt-1.5 max-w-md text-pretty text-sm leading-relaxed text-slate-600">
          Your links, brochure and ready-made graphics with your name and QR code. Copy, send or print, with nothing to design.
        </p>
        <span className="classroom-system-banner__button mt-4 inline-flex items-center gap-2 self-start rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#0c5290] shadow-sm transition group-hover:bg-sky-50">
          Open your toolkit
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
