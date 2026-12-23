import type { HistoryPostItem } from "./loadHistory";

/**
 * Turns a coach's imported LinkedIn posts into a few plain moves ("post on
 * Tuesday mornings", "add a picture") with the numbers behind each, for the
 * Insights tab. Pure: no fetching, `now` passed in.
 *
 * Rules that keep it honest:
 * - Reposts don't count; one newsletter shared several times counts once.
 * - Comparisons use posts at least 2 days old with a view count, so new posts
 *   still collecting views don't drag a group down.
 * - A group needs MIN_GROUP posts before it can win; a move needs a 20% edge.
 */

export type RangeDays = 30 | 90 | 365;

export type FormatKey = "text" | "image" | "document" | "video" | "newsletter";
export type HookKey = "question" | "number" | "statement";
export type LengthKey = "short" | "medium" | "long";

export const FORMAT_LABEL: Record<FormatKey, string> = {
  text: "Words only",
  image: "With a picture",
  document: "With a document",
  video: "With a video",
  newsletter: "Newsletter",
};
export const HOOK_LABEL: Record<HookKey, string> = {
  question: "Opens with a question",
  number: "Opens with a number",
  statement: "Opens with a statement",
};
export const LENGTH_LABEL: Record<LengthKey, string> = {
  short: "Short, under 120 words",
  medium: "Medium, 120 to 250 words",
  long: "Long, over 250 words",
};
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const SLOTS = ["Before 9am", "9am to 12", "12 to 5pm", "After 5pm"] as const;

/** "Post on Tuesday mornings", "Post on Mondays before 9am". */
export function whenWords(day: number, slot: number): string {
  const d = DAY_NAMES[day]!;
  return slot === 0 ? `${d}s before 9am` : `${d} ${["", "mornings", "afternoons", "evenings"][slot]}`;
}

/** Posts a group must have before it can win a comparison. */
const MIN_GROUP = 4;
/** A time slot is narrower, so it may win on fewer posts. */
const MIN_CELL = 3;
const MIN_LIFT = 1.2;
const SETTLE_MS = 2 * 86_400_000;
const DAY_MS = 86_400_000;

export type InsightPost = HistoryPostItem & {
  format: FormatKey;
  hook: HookKey;
  length: LengthKey;
  firstLine: string;
  day: number;
  slot: number;
  /** Old enough, with a view count: used in comparisons. */
  measured: boolean;
};

/** `enough`: has MIN_GROUP posts, so it can be judged. `best`: wins clearly over the rest. */
export type Group<K extends string> = {
  key: K;
  label: string;
  median: number;
  count: number;
  enough: boolean;
  best: boolean;
  /** Typical views of every other post, to say why this one wins. */
  restMedian: number | null;
};
export type HeatCell = { day: number; slot: number; median: number | null; count: number };
export type WeekBar = { start: number; posts: number; views: number };
/** `action`: where the move's button goes. */
export type Move = { id: string; title: string; detail: string; evidence: string; example?: string; lift: number; action: "compose" | "newsletter" };
export type Tile = { label: string; value: number | null; previous: number | null; hint: string };

export type Insights = {
  range: RangeDays;
  posts: number;
  measured: number;
  headline: string;
  /** Typical views per post and its change on the period before (%), when there's data. */
  typical: number | null;
  typicalChange: number | null;
  /** One line on what changed and what it means. */
  diagnosis: string | null;
  moves: Move[];
  tiles: Tile[];
  weeks: WeekBar[];
  postsPerWeek: number;
  heat: HeatCell[];
  bestCell: HeatCell | null;
  formats: Group<FormatKey>[];
  hooks: Group<HookKey>[];
  lengths: Group<LengthKey>[];
  top: InsightPost[];
  lastPostDays: number | null;
};

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
}

/** LinkedIn bold/italic letters are maths symbols; NFKC turns them back into plain ones. */
export function plainFirstLine(text: string): string {
  const line = text.normalize("NFKC").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  return line.length > 110 ? `${line.slice(0, 107).trimEnd()}…` : line;
}

export function hookOf(firstLine: string): HookKey {
  if (firstLine.includes("?")) return "question";
  if (/[0-9£%$]/.test(firstLine)) return "number";
  return "statement";
}

function formatOf(p: HistoryPostItem): FormatKey {
  if (p.kind === "newsletter" || p.kind === "article") return "newsletter";
  return p.media ?? "text";
}

function lengthOf(chars: number): LengthKey {
  return chars < 700 ? "short" : chars <= 1500 ? "medium" : "long";
}

/** Day (0 = Monday) and time slot in UK time, where our coaches post. */
function ukDaySlot(iso: string): { day: number; slot: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(
    new Date(iso)
  );
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  const day = Math.max(0, DAYS.indexOf(wd.slice(0, 3) as (typeof DAYS)[number]));
  const slot = hour < 9 ? 0 : hour < 12 ? 1 : hour < 17 ? 2 : 3;
  return { day, slot };
}

/** Drop reposts; keep one row per newsletter issue (the share that reached most people). */
export function cleanPosts(posts: HistoryPostItem[], now: number): InsightPost[] {
  const byKey = new Map<string, HistoryPostItem>();
  for (const p of posts) {
    if (p.kind === "repost") continue;
    const key =
      p.kind === "newsletter" || p.kind === "article"
        ? `nl:${p.article_id || p.text.normalize("NFKC").slice(0, 80)}`
        : `p:${p.id}`;
    const had = byKey.get(key);
    if (!had || p.impressions > had.impressions) byKey.set(key, had ? { ...p, posted_at: had.posted_at < p.posted_at ? had.posted_at : p.posted_at } : p);
  }
  return [...byKey.values()]
    .map((p) => {
      const firstLine = plainFirstLine(p.text);
      return {
        ...p,
        format: formatOf(p),
        hook: hookOf(firstLine),
        length: lengthOf(p.text_length ?? p.text.length),
        firstLine,
        ...ukDaySlot(p.posted_at),
        measured: p.impressions > 0 && now - Date.parse(p.posted_at) >= SETTLE_MS,
      };
    })
    .sort((a, b) => b.posted_at.localeCompare(a.posted_at));
}

function groups<K extends string>(posts: InsightPost[], keyOf: (p: InsightPost) => K, labels: Record<K, string>): Group<K>[] {
  const out = (Object.keys(labels) as K[])
    .map((key) => {
      const views = posts.filter((p) => keyOf(p) === key).map((p) => p.impressions);
      return {
        key,
        label: labels[key],
        median: median(views) ?? 0,
        count: views.length,
        enough: views.length >= MIN_GROUP,
        best: false,
        restMedian: median(posts.filter((p) => keyOf(p) !== key).map((p) => p.impressions)),
      };
    })
    .filter((g) => g.count > 0);
  const eligible = out.filter((g) => g.enough);
  if (eligible.length >= 2) {
    const top = eligible.reduce((a, b) => (b.median > a.median ? b : a));
    if (top.restMedian && top.median / top.restMedian >= MIN_LIFT) top.best = true;
  }
  return out;
}

/** Best group against the rest of the posts, if it wins clearly. */
function winner<K extends string>(posts: InsightPost[], gs: Group<K>[], keyOf: (p: InsightPost) => K) {
  const best = gs.find((g) => g.best);
  if (!best) return null;
  const rest = posts.filter((p) => keyOf(p) !== best.key).map((p) => p.impressions);
  const restMedian = median(rest);
  if (rest.length < MIN_GROUP || !restMedian) return null;
  const lift = best.median / restMedian;
  if (lift < MIN_LIFT) return null;
  const example = posts.filter((p) => keyOf(p) === best.key).sort((a, b) => b.impressions - a.impressions)[0];
  return { best, restMedian, lift, example };
}

const n = (v: number) => Math.round(v).toLocaleString("en-GB");

type Wording = { move: string; who: string };
const FORMAT_MOVE: Record<FormatKey, Wording> = {
  image: { move: "Add a picture to your posts", who: "Posts with a picture" },
  document: { move: "Turn more posts into documents", who: "Posts with a document" },
  video: { move: "Post more videos", who: "Posts with a video" },
  text: { move: "Try posts with words only", who: "Posts with words only" },
  newsletter: { move: "Share more newsletter issues", who: "Newsletter posts" },
};
const HOOK_MOVE: Record<HookKey, Wording> = {
  question: { move: "Open with a question", who: "Posts that open with a question" },
  number: { move: "Open with a number", who: "Posts that open with a number" },
  statement: { move: "Open with a bold statement", who: "Posts that open with a statement" },
};
const LENGTH_MOVE: Record<LengthKey, Wording> = {
  short: { move: "Keep posts short", who: "Posts under 120 words" },
  medium: { move: "Aim for 120 to 250 words", who: "Posts of 120 to 250 words" },
  long: { move: "Write longer posts", who: "Posts over 250 words" },
};

export function buildInsights(allPosts: HistoryPostItem[], range: RangeDays, now: number = Date.now()): Insights {
  const clean = cleanPosts(allPosts, now);
  const from = now - range * DAY_MS;
  const prevFrom = now - 2 * range * DAY_MS;
  const inRange = clean.filter((p) => Date.parse(p.posted_at) >= from);
  const prev = clean.filter((p) => Date.parse(p.posted_at) >= prevFrom && Date.parse(p.posted_at) < from);
  const measured = inRange.filter((p) => p.measured);
  const prevMeasured = prev.filter((p) => p.measured);
  const lastPostDays = clean[0] ? Math.floor((now - Date.parse(clean[0].posted_at)) / DAY_MS) : null;

  // Weeks, oldest first, ending today.
  const weekCount = Math.ceil(range / 7);
  const weeks: WeekBar[] = Array.from({ length: weekCount }, (_, i) => ({ start: now - (weekCount - i) * 7 * DAY_MS, posts: 0, views: 0 }));
  for (const p of inRange) {
    const idx = weekCount - 1 - Math.floor((now - Date.parse(p.posted_at)) / (7 * DAY_MS));
    const w = weeks[idx];
    if (w) {
      w.posts += 1;
      w.views += p.impressions;
    }
  }
  const postsPerWeek = inRange.length / (range / 7);

  // When.
  const heat: HeatCell[] = [];
  for (let day = 0; day < 7; day++)
    for (let slot = 0; slot < 4; slot++) {
      const views = measured.filter((p) => p.day === day && p.slot === slot).map((p) => p.impressions);
      heat.push({ day, slot, median: median(views), count: views.length });
    }
  const overall = median(measured.map((p) => p.impressions)) ?? 0;

  // Newsletters are their own thing; formats compare ordinary posts.
  const ordinary = measured.filter((p) => p.format !== "newsletter");
  const newsletters = measured.filter((p) => p.format === "newsletter");
  const formats = groups(ordinary, (p) => p.format, FORMAT_LABEL);
  const hooks = groups(measured, (p) => p.hook, HOOK_LABEL);
  const lengths = groups(ordinary, (p) => p.length, LENGTH_LABEL);

  const moves: Move[] = [];

  // A long gap beats everything else.
  if (lastPostDays !== null && lastPostDays >= 7) {
    moves.push({
      id: "gap",
      title: "Post this week",
      detail: `Your last post was ${lastPostDays} days ago. People forget you fast. One post this week gets you back in their feed.`,
      evidence: `Last post ${lastPostDays} days ago`,
      lift: 99,
      action: "compose",
    });
  }

  // How often.
  const full = weeks.filter((w) => w.posts >= 3);
  const thin = weeks.filter((w) => w.posts > 0 && w.posts < 3);
  if (full.length >= 2 && thin.length >= 2) {
    const a = full.reduce((s, w) => s + w.views, 0) / full.length;
    const b = thin.reduce((s, w) => s + w.views, 0) / thin.length;
    if (b > 0 && a / b >= MIN_LIFT && postsPerWeek < 3)
      moves.push({
        id: "rhythm",
        title: "Post 3 times a week",
        detail: `Weeks you post 3 or more times get ${n(a)} views. Other weeks get ${n(b)}. You post ${postsPerWeek.toFixed(1)} times a week now.`,
        evidence: `From ${full.length + thin.length} weeks`,
        lift: a / b,
        action: "compose",
      });
  } else if (postsPerWeek < 2 && inRange.length > 0 && !moves.some((m) => m.id === "gap")) {
    moves.push({
      id: "rhythm",
      title: "Post 3 times a week",
      detail: `You post ${postsPerWeek.toFixed(1)} times a week. Each post is another chance for a business owner to see you.`,
      evidence: `${inRange.length} posts in ${range} days`,
      lift: 1.25,
      action: "compose",
    });
  }

  // When to post.
  const cells = heat.filter((c) => c.count >= MIN_CELL && c.median !== null);
  const bestCell = cells.length >= 2 ? cells.reduce((a, b) => (b.median! > a.median! ? b : a)) : null;
  if (bestCell && overall > 0 && bestCell.median! / overall >= MIN_LIFT) {
    moves.push({
      id: "time",
      title: `Post on ${whenWords(bestCell.day, bestCell.slot)}`,
      detail: `Your posts then get ${n(bestCell.median!)} views. Your usual post gets ${n(overall)}.`,
      evidence: `From ${bestCell.count} posts at that time`,
      lift: bestCell.median! / overall,
      action: "compose",
    });
  } else {
    const days = DAYS.map((_, day) => {
      const views = measured.filter((p) => p.day === day).map((p) => p.impressions);
      return { day, median: median(views) ?? 0, count: views.length };
    }).filter((d) => d.count >= MIN_CELL);
    const bestDay = days.length >= 2 ? days.reduce((a, b) => (b.median > a.median ? b : a)) : null;
    if (bestDay && overall > 0 && bestDay.median / overall >= MIN_LIFT)
      moves.push({
        id: "time",
        title: `Post on ${DAY_NAMES[bestDay.day]}s`,
        detail: `Your posts then get ${n(bestDay.median)} views. Your usual post gets ${n(overall)}.`,
        evidence: `From ${bestDay.count} posts on that day`,
        lift: bestDay.median / overall,
        action: "compose",
      });
  }

  const pushWinner = <K extends string>(
    id: string,
    gs: Group<K>[],
    keyOf: (p: InsightPost) => K,
    words: Record<K, Wording>,
    pool: InsightPost[]
  ) => {
    const w = winner(pool, gs, keyOf);
    if (!w) return;
    moves.push({
      id,
      title: words[w.best.key].move,
      detail: `${words[w.best.key].who} get ${n(w.best.median)} views each. Your other posts get ${n(w.restMedian)}.`,
      evidence: `From ${w.best.count} posts like this`,
      example: w.example?.firstLine || undefined,
      lift: w.lift,
      action: "compose",
    });
  };
  // Newsletters against ordinary posts.
  const nlMedian = median(newsletters.map((p) => p.impressions));
  const postMedian = median(ordinary.map((p) => p.impressions));
  if (nlMedian && postMedian && newsletters.length >= MIN_GROUP && ordinary.length >= MIN_GROUP && nlMedian / postMedian >= MIN_LIFT) {
    const example = [...newsletters].sort((a, b) => b.impressions - a.impressions)[0];
    moves.push({
      id: "newsletter",
      title: FORMAT_MOVE.newsletter.move,
      detail: `${FORMAT_MOVE.newsletter.who} get ${n(nlMedian)} views each. Your other posts get ${n(postMedian)}.`,
      evidence: `From ${newsletters.length} newsletter posts`,
      example: example?.firstLine || undefined,
      lift: nlMedian / postMedian,
      action: "newsletter",
    });
  }
  pushWinner("format", formats, (p) => p.format, FORMAT_MOVE, ordinary);
  pushWinner("hook", hooks, (p) => p.hook, HOOK_MOVE, measured);
  pushWinner(
    "length",
    lengths,
    (p) => p.length,
    LENGTH_MOVE,
    ordinary
  );

  moves.sort((a, b) => b.lift - a.lift);

  const sum = (ps: InsightPost[], f: (p: InsightPost) => number) => ps.reduce((s, p) => s + f(p), 0);
  const prevMedian = median(prevMeasured.map((p) => p.impressions));
  const hasPrev = prev.length > 0;
  const tiles: Tile[] = [
    { label: "Posts", value: inRange.length, previous: hasPrev ? prev.length : null, hint: `${postsPerWeek.toFixed(1)} a week` },
    { label: "Total views", value: sum(inRange, (p) => p.impressions), previous: hasPrev ? sum(prev, (p) => p.impressions) : null, hint: "Everyone who saw a post" },
    {
      label: "Reactions",
      value: sum(inRange, (p) => p.reactions),
      previous: hasPrev ? sum(prev, (p) => p.reactions) : null,
      hint: inRange.length ? `${(sum(inRange, (p) => p.reactions) / inRange.length).toFixed(1)} a post` : "None yet",
    },
    {
      label: "Comments",
      value: sum(inRange, (p) => p.comments),
      previous: hasPrev ? sum(prev, (p) => p.comments) : null,
      hint: "These spread a post furthest",
    },
  ];

  const postsChange = hasPrev && prev.length ? Math.round(((inRange.length - prev.length) / prev.length) * 100) : null;
  const typicalChange = measured.length && prevMedian ? Math.round(((overall - prevMedian) / prevMedian) * 100) : null;
  let diagnosis: string | null = null;
  if (postsChange !== null && typicalChange !== null) {
    const more = postsChange >= 15, fewer = postsChange <= -15, wider = typicalChange >= 15, narrower = typicalChange <= -15;
    diagnosis =
      more && narrower
        ? "You post more than before, but each post reaches fewer people. Make each one count."
        : more && wider
          ? "You post more and each post goes further. Keep going."
          : fewer && wider
            ? "You post less, but each post goes further. Post more of what works."
            : fewer && narrower
              ? "You post less and each post reaches fewer people. Start with the first move."
              : more
                ? "You post more than before. Reach per post holds steady."
                : fewer
                  ? "You post less than before. Reach per post holds steady."
                  : wider
                    ? "Same number of posts, and each one goes further."
                    : narrower
                      ? "Same number of posts, but each one reaches fewer people."
                      : `Much the same as the ${range} days before.`;
  }

  let headline: string;
  if (!inRange.length) headline = `No posts in the last ${range} days.`;
  else if (!measured.length) headline = `${inRange.length} posts in the last ${range} days. Views show here once LinkedIn counts them.`;
  else {
    const change = prevMedian ? Math.round(((overall - prevMedian) / prevMedian) * 100) : null;
    headline = `Your typical post reaches ${n(overall)} people${
      change === null || Math.abs(change) < 5 ? "." : change > 0 ? `, up ${change}% on the ${range} days before.` : `, down ${-change}% on the ${range} days before.`
    }`;
  }

  return {
    range,
    posts: inRange.length,
    measured: measured.length,
    headline,
    typical: measured.length ? overall : null,
    typicalChange,
    diagnosis,
    moves: moves.slice(0, 3),
    tiles,
    weeks,
    postsPerWeek,
    heat,
    bestCell,
    formats,
    hooks,
    lengths,
    top: [...measured].sort((a, b) => b.impressions - a.impressions || b.reactions - a.reactions).slice(0, 5),
    lastPostDays,
  };
}
