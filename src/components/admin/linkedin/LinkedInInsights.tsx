"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Loader2, MessageCircle, ThumbsUp } from "lucide-react";
import type { LinkedInHistoryPayload } from "@/lib/linkedinHistory/loadHistory";
import {
  buildInsights,
  DAYS,
  FORMAT_LABEL,
  HOOK_LABEL,
  SLOTS,
  whenWords,
  type Group,
  type Insights,
  type InsightPost,
  type Move,
  type RangeDays,
  type Tile,
} from "@/lib/linkedinHistory/insights";
import { buttonClass } from "@/components/ui/Button";

const BOX = "rounded-lg border border-slate-200 bg-white";
const NAVY = "linear-gradient(170deg, #1765ab, #0b4d88 45%, #083764 80%, #05264a)";
const RANGES: Array<{ days: RangeDays; label: string }> = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "12 months" },
];
const n = (v: number) => Math.round(v).toLocaleString("en-GB");
const shortDate = (ms: number | string) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;

/** 30 days / 90 days / 12 months. Sits in the Content tab row, beside "Updated". */
export function InsightsRangeSwitch({ value, onChange }: { value: RangeDays; onChange: (v: RangeDays) => void }) {
  return (
    <div className="inline-flex h-9 overflow-hidden rounded-lg border border-slate-200 bg-white" role="group" aria-label="Time range">
      {RANGES.map((r, idx) => (
        <span key={r.days} className="flex">
          {idx > 0 ? <span className="w-px self-stretch bg-slate-200" aria-hidden /> : null}
          <button
            type="button"
            aria-pressed={value === r.days}
            onClick={() => onChange(r.days)}
            className={`px-3.5 text-sm font-medium transition ${value === r.days ? "bg-sky-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`}
          >
            {r.label}
          </button>
        </span>
      ))}
    </div>
  );
}

/**
 * LinkedIn Insights: what to do next first (three moves with the numbers
 * behind them), then the evidence: rhythm, best time, what works, top posts.
 * Built from the coach's imported LinkedIn history, so "Use as" shows theirs.
 */
export function LinkedInInsights({
  history,
  loading,
  importing,
  onImport,
  range,
  onRangeChange,
  onCompose,
  newslettersHref,
}: {
  history: LinkedInHistoryPayload | null;
  loading: boolean;
  importing: boolean;
  onImport?: () => void;
  range: RangeDays;
  onRangeChange: (r: RangeDays) => void;
  onCompose?: () => void;
  newslettersHref?: string;
}) {
  const insights = useMemo(() => (history ? buildInsights(history.posts, range) : null), [history, range]);

  if (loading && !history) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading your LinkedIn numbers…
      </div>
    );
  }
  if (!history) return null;

  if (!history.last_import?.last_ok_at) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6">
        <div>
          <p className="text-base font-semibold text-slate-900">See what works on your LinkedIn</p>
          <p className="mt-1 text-sm text-slate-600">
            {history.connected
              ? "Bring in your past posts. We show you when to post, what to post and how often."
              : "Connect LinkedIn first, then bring in your past posts."}
          </p>
          {history.last_import?.last_error ? <p className="mt-1 text-xs text-rose-700">Last try: {history.last_import.last_error}</p> : null}
        </div>
        {history.connected && onImport ? (
          <button type="button" onClick={onImport} disabled={importing} className={buttonClass("main")}>
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {importing ? "Bringing them in…" : "Bring in my posts"}
          </button>
        ) : null}
      </div>
    );
  }

  const i = insights!;
  return (
    <div className="space-y-6">
      <NextMoves
        insights={i}
        onWiden={range < 365 && i.measured > 0 && i.measured < 8 ? () => onRangeChange(365) : undefined}
        onCompose={onCompose}
        newslettersHref={newslettersHref}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {i.tiles.map((t) => (
          <StatTile key={t.label} tile={t} range={range} />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <WeeksChart insights={i} />
        <TimeGrid insights={i} />
      </div>

      <WhatWorks insights={i} />
      <TopPosts posts={i.top} typical={i.typical} />

      <p className="text-xs leading-relaxed text-slate-400">
        Views come from LinkedIn. Comparisons use posts at least 2 days old, so new posts still collecting views don&apos;t pull a group down. Reposts
        don&apos;t count, and a newsletter shared more than once counts once.
      </p>
    </div>
  );
}

/** Hover or focus to read; for "why is this Best?" and "what's a typical post?". */
function InfoTip({ text, children, align = "center" }: { text: string; children?: React.ReactNode; align?: "center" | "left" }) {
  return (
    <span className="group/tip relative inline-flex items-center" tabIndex={0}>
      {children ?? <Info className="h-3.5 w-3.5 text-slate-400 group-hover/tip:text-slate-600" aria-label={text} />}
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full z-20 mt-1.5 hidden w-64 rounded-md bg-slate-900 px-3 py-2 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-white shadow-lg group-hover/tip:block group-focus/tip:block ${
          align === "left" ? "left-0" : "left-1/2 -translate-x-1/2"
        }`}
      >
        {text}
      </span>
    </span>
  );
}

/** The answer to "what do I do?": the number that matters on navy, the three moves beside it. */
function NextMoves({
  insights,
  onWiden,
  onCompose,
  newslettersHref,
}: {
  insights: Insights;
  onWiden?: () => void;
  onCompose?: () => void;
  newslettersHref?: string;
}) {
  const { typical, typicalChange } = insights;
  const up = (typicalChange ?? 0) > 0;
  return (
    <section className="grid overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
      <div className="flex flex-col p-6 text-white" style={{ background: NAVY }}>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sky-200">Your typical post</p>
        {typical !== null ? (
          <>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="text-5xl font-semibold tabular-nums tracking-[-0.03em]">{n(typical)}</span>
              <span className="text-base text-sky-100">people see it</span>
            </p>
            {typicalChange !== null && Math.abs(typicalChange) >= 5 ? (
              <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-white/20">
                {up ? <ArrowUpRight className="h-3.5 w-3.5 text-emerald-300" /> : <ArrowDownRight className="h-3.5 w-3.5 text-rose-300" />}
                {up ? "Up" : "Down"} {Math.abs(typicalChange)}% on the {insights.range} days before
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-3 text-xl font-light leading-snug">{insights.headline}</p>
        )}
        {insights.diagnosis ? <p className="mt-4 text-sm leading-relaxed text-sky-50/90">{insights.diagnosis}</p> : null}
        <Sparkline insights={insights} />
        {onWiden ? (
          <button type="button" onClick={onWiden} className="mt-3 w-fit text-left text-sm font-medium text-sky-200 underline-offset-2 hover:text-white hover:underline">
            Only {plural(insights.measured, "post")} to go on. See 12 months
          </button>
        ) : null}
      </div>

      <div className="p-6">
        <h2 className="text-base font-semibold text-slate-900">What to do next</h2>
        {insights.moves.length ? (
          <ol className="mt-2 divide-y divide-slate-100">
            {insights.moves.map((m, idx) => (
              <MoveRow key={m.id} move={m} index={idx} onCompose={onCompose} newslettersHref={newslettersHref} />
            ))}
          </ol>
        ) : (
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
            Nothing stands out yet. Keep posting and try different things: a question to open, a picture, a different day. We show you what wins once
            there are enough posts to compare.
          </p>
        )}
      </div>
    </section>
  );
}

/** Views each week in white, so the navy panel shows the trend at a glance. */
function Sparkline({ insights }: { insights: Insights }) {
  const { weeks } = insights;
  const max = Math.max(1, ...weeks.map((w) => w.views));
  if (!weeks.some((w) => w.views)) return null;
  return (
    <div className="mt-auto pt-6">
      <div className="flex h-14 items-end gap-[2px]" aria-hidden>
        {weeks.map((w) => (
          <div
            key={w.start}
            className="flex-1 rounded-t-[2px] bg-white/70"
            style={{ height: w.views ? `${Math.max(4, (w.views / max) * 100)}%` : "2px", opacity: w.views ? 1 : 0.3 }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-sky-200/80">
        <span>Views each week</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function MoveRow({ move, index, onCompose, newslettersHref }: { move: Move; index: number; onCompose?: () => void; newslettersHref?: string }) {
  const cta = "inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-50";
  return (
    <li className="flex gap-4 py-4 first:pt-3 last:pb-0">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: "#0b4d88" }}>
        {index + 1}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <h3 className="text-base font-semibold leading-snug text-slate-900">{move.title}</h3>
          {move.action === "newsletter" && newslettersHref ? (
            <Link href={newslettersHref} className={cta}>
              Plan an issue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : onCompose ? (
            <button type="button" onClick={onCompose} className={cta}>
              Write one <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">{move.detail}</p>
        <p className="mt-1.5 text-xs text-slate-400">
          {move.evidence}
          {move.example ? (
            <>
              {" · "}
              <span className="italic">Like “{move.example}”</span>
            </>
          ) : null}
        </p>
      </div>
    </li>
  );
}

function StatTile({ tile, range }: { tile: Tile; range: RangeDays }) {
  const change = tile.value !== null && tile.previous ? Math.round(((tile.value - tile.previous) / tile.previous) * 100) : null;
  const up = change !== null && change > 0;
  return (
    <div className={`${BOX} px-5 py-4`}>
      <p className="text-sm font-medium text-slate-600">{tile.label}</p>
      <div className="mt-1.5 flex items-baseline gap-2">
        <p className="text-3xl font-semibold tabular-nums tracking-[-0.02em] text-slate-900">{tile.value === null ? "–" : n(tile.value)}</p>
        {change !== null && change !== 0 ? (
          <span
            className={`inline-flex items-center text-sm font-semibold tabular-nums ${up ? "text-emerald-700" : "text-rose-700"}`}
            title={`${n(tile.previous!)} in the ${range} days before`}
          >
            {up ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowDownRight className="h-4 w-4" aria-hidden />}
            {Math.abs(change)}%
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-slate-500">{tile.hint}</p>
    </div>
  );
}

function Panel({
  title,
  info,
  note,
  className = "",
  children,
}: {
  title: string;
  info?: string;
  note?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${BOX} p-5 ${className}`}>
      <h3 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
        {title}
        {info ? <InfoTip text={info} /> : null}
      </h3>
      {note ? <p className="mt-0.5 text-sm text-slate-500">{note}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Views each week, with the number of posts under each bar. */
function WeeksChart({ insights }: { insights: Insights }) {
  const { weeks, postsPerWeek } = insights;
  const max = Math.max(1, ...weeks.map((w) => w.views));
  const dense = weeks.length > 20;
  const note =
    postsPerWeek >= 3
      ? `You post ${postsPerWeek.toFixed(1)} times a week. Keep it up.`
      : `You post ${postsPerWeek.toFixed(1)} times a week. Aim for 3.`;
  return (
    <Panel title="Views each week" note={note} className="lg:col-span-3">
      <div className="flex h-44 items-end gap-[2px]" role="list" aria-label="Views each week">
        {weeks.map((w) => (
          <div key={w.start} role="listitem" className="group relative flex h-full flex-1 flex-col justify-end">
            <div
              className={`w-full rounded-t-[4px] transition-colors ${w.posts ? "bg-sky-600 group-hover:bg-sky-800" : "bg-slate-100"}`}
              style={{ height: w.views ? `${Math.max(3, (w.views / max) * 100)}%` : "3px" }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow group-hover:block">
              Week of {shortDate(w.start)}: {n(w.views)} views, {plural(w.posts, "post")}
            </div>
          </div>
        ))}
      </div>
      {dense ? null : (
        <div className="mt-1.5 flex gap-[2px]">
          {weeks.map((w) => (
            <span key={w.start} className={`flex-1 text-center text-xs tabular-nums ${w.posts ? "text-slate-500" : "text-slate-300"}`}>
              {w.posts}
            </span>
          ))}
        </div>
      )}
      <div className="mt-1 flex justify-between text-xs text-slate-400">
        <span>{weeks[0] ? shortDate(weeks[0].start) : ""}</span>
        <span>{dense ? "Each bar is a week" : "Posts that week"}</span>
        <span>Today</span>
      </div>
    </Panel>
  );
}

/** Day by time of day: darker = more views per post. */
function TimeGrid({ insights }: { insights: Insights }) {
  const { heat, bestCell } = insights;
  const max = Math.max(1, ...heat.map((c) => c.median ?? 0));
  const note = bestCell ? `Best: ${whenWords(bestCell.day, bestCell.slot)}.` : "Post at a few different times to find yours.";
  return (
    <Panel
      title="Best time to post"
      info="Darker squares are times your posts reach more people. Hover a square for its numbers. A time needs 3 posts before it can be the best."
      note={note}
      className="lg:col-span-2"
    >
      <div className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))] gap-[3px] text-xs">
        <span />
        {SLOTS.map((s) => (
          <span key={s} className="pb-1 text-center leading-tight text-slate-400">
            {s}
          </span>
        ))}
        {DAYS.map((d, day) => (
          <Row key={d} label={d}>
            {heat
              .filter((c) => c.day === day)
              .map((c) => {
                const isBest = bestCell?.day === c.day && bestCell?.slot === c.slot;
                const strength = c.median ? 0.12 + 0.88 * (c.median / max) : 0;
                return (
                  <div key={c.slot} className="group relative">
                    <div
                      className={`h-7 rounded-[4px] ${c.count ? "" : "bg-slate-50"} ${isBest ? "ring-2 ring-amber-400 ring-offset-1" : ""}`}
                      style={c.count ? { backgroundColor: `rgba(2, 132, 199, ${strength.toFixed(2)})` } : undefined}
                    />
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow group-hover:block">
                      {c.count ? `${n(c.median ?? 0)} views a post, ${plural(c.count, "post")}` : "No posts then"}
                    </div>
                  </div>
                );
              })}
          </Row>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
        <span>Fewer views</span>
        <span className="h-2 w-16 rounded-sm" style={{ background: "linear-gradient(90deg, rgba(2,132,199,0.12), rgba(2,132,199,1))" }} />
        <span>More</span>
        <span className="ml-auto">UK time</span>
      </div>
    </Panel>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="flex items-center pr-2 text-slate-500">{label}</span>
      {children}
    </>
  );
}

function whyBest<K extends string>(g: Group<K>): string {
  const pct = g.restMedian ? Math.round((g.median / g.restMedian - 1) * 100) : 0;
  return `${g.label}: ${n(g.median)} views on a typical post. Everything else: ${n(g.restMedian ?? 0)}. That's ${pct}% more, from ${plural(g.count, "post")}.`;
}

function Bars<K extends string>({ title, groups }: { title: string; groups: Group<K>[] }) {
  const max = Math.max(1, ...groups.map((g) => g.median));
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{title}</h4>
      {groups.length ? (
        <ul className="mt-3 space-y-3">
          {groups.map((g) => (
            <li key={g.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className={`inline-flex items-center gap-1.5 ${g.best ? "font-semibold text-slate-900" : g.enough ? "text-slate-700" : "text-slate-400"}`}>
                  {g.label}
                  {g.best ? (
                    <InfoTip text={whyBest(g)} align="left">
                      <span className="inline-flex cursor-help items-center gap-1 rounded-sm bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
                        Best <Info className="h-3 w-3" aria-hidden />
                      </span>
                    </InfoTip>
                  ) : null}
                </span>
                <span className="shrink-0 tabular-nums text-slate-900">
                  {n(g.median)}{" "}
                  <span className="text-xs text-slate-400">
                    · {plural(g.count, "post")}
                    {g.enough ? "" : ", too few to judge"}
                  </span>
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-100">
                <div
                  className={`h-2 rounded-full ${g.best ? "bg-sky-600" : g.enough ? "bg-sky-300" : "bg-slate-300"}`}
                  style={{ width: `${Math.max(2, (g.median / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-400">No posts to compare yet.</p>
      )}
    </div>
  );
}

function WhatWorks({ insights }: { insights: Insights }) {
  return (
    <Panel
      title="What works"
      info="Each number is the views on a typical post of that kind: line the posts up from fewest views to most and take the one in the middle, so one lucky post can't skew it. Best shows when one kind beats everything else by at least 20%, from 4 posts or more. Hover Best to see the numbers."
      note="Views on a typical post of each kind."
    >
      <div className="grid gap-8 md:grid-cols-3">
        <Bars title="What's in the post" groups={insights.formats} />
        <Bars title="First line" groups={insights.hooks} />
        <Bars title="Length" groups={insights.lengths} />
      </div>
    </Panel>
  );
}

function PostVisual({ post }: { post: InsightPost }) {
  const [broken, setBroken] = useState(false);
  if (post.image_url && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={post.image_url} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
    );
  }
  // No picture: show the first line as the card's face.
  return (
    <div className="flex h-full w-full items-center p-4" style={{ background: NAVY }}>
      <p className="line-clamp-4 text-sm font-semibold leading-snug text-white">{post.firstLine || "Post"}</p>
    </div>
  );
}

function TopPosts({ posts, typical }: { posts: InsightPost[]; typical: number | null }) {
  if (!posts.length) return null;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-900">Your top posts</h3>
        <p className="text-sm text-slate-500">What these have in common is worth doing again.</p>
      </div>
      <ol className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {posts.map((p, idx) => {
          const times = typical ? p.impressions / typical : null;
          return (
            <li key={p.id}>
              <a
                href={p.share_url ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="group flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.25)]"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                  <PostVisual post={p} />
                  <span className="absolute left-2 top-2 rounded-md bg-white/95 px-1.5 py-0.5 text-xs font-bold tabular-nums text-slate-900 shadow-sm">#{idx + 1}</span>
                </div>
                <div className="flex flex-1 flex-col p-3.5">
                  <p className="flex items-baseline gap-1.5">
                    <span className="text-xl font-semibold tabular-nums tracking-[-0.02em] text-slate-900">{n(p.impressions)}</span>
                    <span className="text-sm text-slate-500">views</span>
                    {times && times >= 1.5 ? (
                      <span className="ml-auto rounded-sm bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700" title="Against your typical post">
                        {times >= 10 ? Math.round(times) : times.toFixed(1)}× usual
                      </span>
                    ) : null}
                  </p>
                  {p.image_url ? <p className="mt-1.5 line-clamp-2 text-sm leading-snug text-slate-700">{p.firstLine || "Post"}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {[FORMAT_LABEL[p.format], HOOK_LABEL[p.hook].replace("Opens with", "Opens:"), whenWords(p.day, p.slot).replace(/s before/, " before").replace(/s$/, "")].map((t) => (
                      <span key={t} className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                        {t}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto flex items-center gap-3 pt-3 text-xs tabular-nums text-slate-500">
                    <span className="inline-flex items-center gap-1" title={plural(p.reactions, "reaction")}>
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden /> {p.reactions}
                    </span>
                    <span className="inline-flex items-center gap-1" title={plural(p.comments, "comment")}>
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden /> {p.comments}
                    </span>
                    <span className="ml-auto">{shortDate(p.posted_at)}</span>
                  </div>
                </div>
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
