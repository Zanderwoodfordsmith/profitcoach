"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowRight, Copy, ExternalLink } from "lucide-react";
import { outfit } from "@/fonts";
import { SCORECARD_PAGE_BG } from "@/lib/bossScorecardQuestions";
import { BossScoreProWordmark, BossScoreWordmark } from "@/components/scorecard/BossScoreWordmark";
import {
  LEAD_MAGNETS,
  magnetShareCopyUrl,
} from "@/lib/leadMagnets/catalog";
import { leadMagnetsVersion } from "@/components/leadMagnets/LeadMagnetsVersionSwitch";

type Props = {
  coachSlug: string | null;
  appOrigin: string;
};

export function LeadMagnetsList({ coachSlug, appOrigin }: Props) {
  const pathname = usePathname() ?? "";
  const prefix = (pathname.startsWith("/admin") ? "/admin" : "/coach") as
    | "/admin"
    | "/coach";
  const params = useSearchParams();
  // Cards for admins while Zander compares (switch in the top bar); coaches keep rows.
  const cards = prefix === "/admin" && leadMagnetsVersion(params.get("v")) === "cards";
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const slugReady = Boolean(coachSlug);

  async function copyLink(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore — coach can select from the displayed URL
    }
  }

  if (cards) {
    // Built like the Scripts cards; the cover is the assessment's own title.
    return (
      <ul data-tour="magnets-list" className="grid items-stretch gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {LEAD_MAGNETS.map((magnet) => {
          const slug = coachSlug || "your-slug";
          const path = magnet.pathForSlug(slug);
          const copyUrl = magnetShareCopyUrl(path, appOrigin);
          const editorHref = `${prefix}/lead-magnets/${magnet.id}`;
          const pro = magnet.id === "boss-score-pro";
          return (
            <li
              key={magnet.id}
              className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/80 bg-white/35 shadow-[0_16px_44px_rgba(15,23,42,0.14),0_3px_10px_rgba(15,23,42,0.06)] backdrop-blur-xl ring-1 ring-inset ring-white/55 transition duration-300 hover:bg-white/45 hover:shadow-[0_28px_56px_rgba(15,23,42,0.24),0_8px_18px_rgba(15,23,42,0.1),0_0_0_1px_rgba(12,82,144,0.12),0_0_22px_rgba(12,82,144,0.18)]"
            >
              <Link href={editorHref} className="flex flex-1 flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400">
                <div
                  className={`relative flex aspect-[16/9] items-center justify-center overflow-hidden ${outfit.className}`}
                  style={{ background: SCORECARD_PAGE_BG }}
                >
                  <span className={`text-5xl font-semibold tracking-tight ${pro ? "pr-6" : ""}`}>
                    {pro ? <BossScoreProWordmark variant="hero" /> : <BossScoreWordmark />}
                  </span>
                </div>
                <div className="flex flex-1 flex-col px-5 pt-5">
                  <p className="text-kicker font-semibold uppercase" style={{ color: pro ? "#0e7f9c" : "#0c5290" }}>
                    {pro ? "50 questions" : "10 questions"}
                  </p>
                  <h2 className="mt-1.5 text-xl font-semibold leading-snug tracking-tight text-slate-900">{magnet.title}</h2>
                  <p className="mt-1.5 text-read leading-relaxed text-slate-600">{magnet.description}</p>
                </div>
              </Link>
              <div className="px-5 pb-5 pt-4">
                <div className="flex items-center gap-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-mono text-caption text-slate-500">{path}</span>
                  {slugReady ? (
                    <button
                      type="button"
                      data-tour="magnets-copy"
                      onClick={() => void copyLink(magnet.id, copyUrl)}
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden />
                      {copiedId === magnet.id ? "Copied" : "Copy"}
                    </button>
                  ) : null}
                  <Link
                    href={path}
                    data-tour="magnets-open"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-sky-700 hover:text-sky-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    Open
                  </Link>
                </div>
                <Link
                  href={editorHref}
                  className="mt-3 box-border flex h-[29px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300/50 bg-slate-200/90 text-xs font-semibold text-slate-600 transition hover:border-transparent hover:bg-[linear-gradient(155deg,#0a6fa8_0%,#1aa3e0_100%)] hover:text-white"
                >
                  Edit
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <ul data-tour="magnets-list">
      {LEAD_MAGNETS.map((magnet) => {
        const slug = coachSlug || "your-slug";
        const path = magnet.pathForSlug(slug);
        const copyUrl = magnetShareCopyUrl(path, appOrigin);
        const editorHref = `${prefix}/lead-magnets/${magnet.id}`;

        return (
          <li
            key={magnet.id}
            className="border-b border-slate-100 last:border-b-0"
          >
            <div className="flex items-start gap-4 px-5 py-4">
              <Link
                href={editorHref}
                className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40 focus-visible:ring-offset-2 sm:h-24 sm:w-36"
              >
                <Image
                  src={magnet.imageSrc}
                  alt={magnet.imageAlt}
                  fill
                  className="object-cover object-top"
                  sizes="144px"
                  priority
                />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                  <Link
                    href={editorHref}
                    className="min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40"
                  >
                    <h2 className="text-ui font-semibold tracking-tight text-slate-900 hover:text-[#0c5290]">
                      {magnet.title}
                    </h2>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2.5 text-sm">
                    <span className="font-mono text-caption text-slate-500">
                      {path}
                    </span>
                    {slugReady ? (
                      <button
                        type="button"
                        data-tour="magnets-copy"
                        onClick={() => void copyLink(magnet.id, copyUrl)}
                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden />
                        {copiedId === magnet.id ? "Copied" : "Copy"}
                      </button>
                    ) : null}
                    <Link
                      href={path}
                      data-tour="magnets-open"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-sky-700 hover:text-sky-900"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      Open
                    </Link>
                  </div>
                </div>
                <Link
                  href={editorHref}
                  className="mt-1 block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40"
                >
                  <p className="text-sm leading-relaxed text-slate-600">
                    {magnet.description}
                  </p>
                </Link>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
