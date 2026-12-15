import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileDown } from "lucide-react";
import { BOOK_HREF } from "@/components/summit/data";
import { CircleButton, CloseCard, HOME, Markdown, PageHero, ScoreCallout, V5Shell } from "@/components/summit/v5/parts";
import { getCaseStudies, getCaseStudy, glance, sections } from "@/lib/summit/content";
import { StoryCard } from "@/components/summit/v5/StoryCard";
import { summitMode, summitRobots } from "@/lib/summit/mode";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getCaseStudies().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const study = getCaseStudy((await params).slug);
  return {
    title: study ? `${study.title} | Case study | Summit` : "Case study | Summit",
    description: study?.summary,
    robots: summitRobots,
  };
}

export default async function CaseStudyPage({ params }: Props) {
  const { enabled } = summitMode();
  if (!enabled) notFound();
  const study = getCaseStudy((await params).slug);
  if (!study) notFound();
  const s = sections(study.body);
  const stats = s["At a glance"] ? glance(s["At a glance"]) : [];
  // The strongest stories first (the list is ordered by result), skipping the one being read
  const more = getCaseStudies()
    .filter((c) => c.slug !== study.slug)
    .slice(0, 2);

  return (
    <V5Shell active="cases">
      <PageHero
        light={`${study.client}.`}
        strong={study.title}
        lede={study.summary}
      />

      <section className="v5-section v5-white" aria-label="The case study">
        <div className="v5-wrap">
          {stats.length > 0 && (
            <ul
              className="v5-glance"
              aria-label="At a glance"
              style={{ "--glance-cols": stats.length } as CSSProperties}
            >
              {stats.map((g) => (
                <li key={g.text}>
                  <strong>{g.figure}</strong>
                  <span>{g.text}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="v5-case-detail">
            <article>
              {["The problem", "What we did"].map((h) =>
                s[h] ? (
                  <div className="v5-story-block" key={h}>
                    <h2>{h === "What we did" ? "The work" : h}</h2>
                    <Markdown>{s[h]}</Markdown>
                  </div>
                ) : null
              )}
              <ScoreCallout title="Could your business have the same leak?" />
              {s["What changed"] && (
                <div className="v5-story-block">
                  <h2>What changed</h2>
                  <Markdown>{s["What changed"]}</Markdown>
                </div>
              )}
              {s["What an owner can take from this"] && (
                <div className="v5-lesson">
                  <h2>What an owner can take from this</h2>
                  <Markdown>{s["What an owner can take from this"]}</Markdown>
                </div>
              )}
            </article>
            <aside className="v5-post-side">
              <dl className="v5-case-facts">
                <div>
                  <dt>Business</dt>
                  <dd>{study.client}</dd>
                </div>
                <div>
                  <dt>Sector</dt>
                  <dd>{study.sector}</dd>
                </div>
                <div>
                  <dt>Result</dt>
                  <dd>
                    {study.figure} {study.figureLabel}
                  </dd>
                </div>
                {study.timeframe && (
                  <div>
                    <dt>Timeframe</dt>
                    <dd>{study.timeframe}</dd>
                  </div>
                )}
              </dl>
              {study.pdf && (
                <a className="v5-case-pdf" href={study.pdf} target="_blank" rel="noreferrer">
                  <FileDown aria-hidden />
                  <span>
                    <strong>Download the full case study</strong>
                    <small>PDF</small>
                  </span>
                </a>
              )}
              <div className="v5-side-cta">
                <h3>Want this kind of result?</h3>
                <p>Book a Constraint Call and we&apos;ll find the one thing holding your business back.</p>
                <CircleButton href={BOOK_HREF} tone="white">
                  Book a Constraint Call
                </CircleButton>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {more.length > 0 && (
        <section className="v5-section v5-soft" aria-labelledby="v5-more-title">
          <div className="v5-wrap">
            <div className="v5-head v5-head-split">
              <h2 id="v5-more-title" className="v5-h2">
                <span>More</span> <strong>case studies.</strong>
              </h2>
              <Link className="v5-text-link" href={`${HOME}/case-studies`}>
                All Case Studies <ArrowRight aria-hidden />
              </Link>
            </div>
            <div className="v5-cs-grid">
              {more.map((c) => (
                <StoryCard key={c.slug} study={c} />
              ))}
            </div>
          </div>
        </section>
      )}

      <CloseCard />
    </V5Shell>
  );
}
