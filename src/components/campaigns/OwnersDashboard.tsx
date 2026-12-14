"use client";

import { ExternalLink, Rss, Star, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import type { InsightGroup, InsightPerson, OwnersInsights } from "@/lib/pool/ownersInsights";
import type { PoolPerson } from "@/lib/pool/poolPeople";
import { OwnerPostFeed } from "./OwnerPostFeed";
import { Switch } from "./OwnersDashboardParts";
import { OwnersMap } from "./OwnersMap";
import { SizeLookupLine, SizeLookupOffer, useSizeLookup } from "./SizeLookup";
import { isVipPerson, usePeopleCard, type PeopleFilter } from "./usePeopleCard";

/**
 * Connected owners at a glance: where they are, what they do, how big, how
 * long connected, and who is active. Follows the list's own filters. Hover any
 * part to see the people in it, and filter the list to them.
 */

/** One blue, light to dark: bigger firms are darker. */
const SIZE_FILL = ["#b9dcf6", "#7dbdec", "#3390d6", "#0c5a98", "#07335c"];
const BAR = "#0c5a98";

const n = (value: number) => value.toLocaleString("en-GB");
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

type Bind = ReturnType<typeof usePeopleCard>["bind"];
type Loaded = { key: string; data: OwnersInsights };

/** The last dashboard, so going to the list and back doesn't wait again. */
let last: (Loaded & { at: number }) | null = null;
const KEEP_MS = 5 * 60_000;
/** Sizes are saved just after a look-up ends. */
const SAVING_MS = 60_000;

export function OwnersDashboard({ people, onFilter }: { people: PoolPerson[]; onFilter: (filter: PeopleFilter) => void }) {
  const [error, setError] = useState<string | null>(null);
  const key = useMemo(() => people.map((p) => p.id).join(","), [people]);
  const [loaded, setLoaded] = useState<Loaded | null>(() => (last?.key === key ? last : null));
  const data = loaded?.data ?? null;

  // The counts point at places in the list as it was asked about, which may be a moment behind the list now.
  const loadedKey = loaded?.key ?? "";
  const rows = useMemo(() => {
    if (loadedKey === key) return people;
    const byId = new Map(people.map((p) => [p.id, p]));
    return loadedKey.split(",").map((id) => byId.get(id)!);
  }, [loadedKey, key, people]);
  // New company sizes came in after these counts were made: count again.
  const [recount, setRecount] = useState(0);
  const sizes = useSizeLookup(
    useCallback((endedAt: string) => {
      if (!last || last.at > Date.parse(endedAt) + SAVING_MS) return;
      last = null;
      setRecount((n) => n + 1);
    }, [])
  );
  // Dismissed: leave them out of the kept counts too, so they don't come back with the list. Undo reads again.
  const onDismissed = useCallback((id: string, undone: boolean) => {
    if (undone) {
      last = null;
      setRecount((n) => n + 1);
    } else if (last) {
      const people = last.data.waiting.people.filter((p) => p.id !== id);
      last = { ...last, data: { ...last.data, waiting: { count: people.length, people } } };
    }
  }, []);
  const { bind, card, openIn } = usePeopleCard(rows, data?.total ?? 0, onFilter, (kind, label) =>
    kind === "Staff size" && label === "Not known" ? <SizeLookupOffer lookup={sizes} /> : null
  );

  const vips = useMemo(() => people.filter(isVipPerson).map((p) => p.id), [people]);

  useEffect(() => {
    let cancelled = false;
    const kept = last?.key === key && Date.now() - last.at < KEEP_MS ? last : null;
    const load = async () => {
      const headers = await getCoachAuthHeaders();
      if (!headers) throw new Error("Please sign in again.");
      const res = await fetch("/api/coach/pool/insights", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ ids: key ? key.split(",") : [] }),
      });
      const body = (await res.json().catch(() => null)) as (OwnersInsights & { error?: string }) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load the dashboard.");
      if (cancelled) return;
      last = { key, data: body, at: Date.now() };
      setLoaded(last);
      setError(null);
    };
    const start = async () => {
      if (kept) {
        await null;
        if (!cancelled) setLoaded(kept);
        return;
      }
      // One more go if the connection dropped.
      await load().catch(() => new Promise((wait) => setTimeout(wait, 1500)).then(load));
    };
    start()
      // Then read who liked or commented, as Today does (at most every 15 minutes), and count again.
      .then(async () => {
        const headers = cancelled || kept || !key ? null : await getCoachAuthHeaders();
        if (!headers) return;
        const res = await fetch("/api/coach/today?refresh=1", { headers }).catch(() => null);
        if (res?.ok && !cancelled) await load();
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the dashboard.");
      });
    return () => {
      cancelled = true;
    };
  }, [key, recount]);

  if (error && !data) return <p className="p-6 text-ui text-rose-700">{error}</p>;
  if (!data) return <Loading />;
  if (!data.total) return <p className="p-6 text-ui text-slate-600">Nobody on this list yet, so there&apos;s nothing to show.</p>;

  return (
    <div className="space-y-4 bg-slate-50 p-4 sm:p-5">
      <Band data={data} />
      <div className="grid gap-4 xl:grid-cols-12">
        <OwnersMap data={data} bind={bind} openLabel={openIn("County", "State", "Country", "Place")} />
        <Panel title="Company size" hint="Number of staff" className="xl:col-span-5">
          <SizeDonut data={data} bind={bind} openLabel={openIn("Staff size")} />
          <SizeLookupLine lookup={sizes} />
        </Panel>
        <Panel title="How long you've been connected" className="xl:col-span-5">
          <AgeColumns data={data} bind={bind} openLabel={openIn("Time connected")} />
        </Panel>
        <Panel title="What they do" className="xl:col-span-12">
          <TypeBars data={data} bind={bind} openLabel={openIn("Business type")} />
        </Panel>
      </div>
      <Active data={data} vips={vips} onDismissed={onDismissed} />
      <p className="text-caption text-slate-500">
        Map: Office for National Statistics and OpenStreetMap. Places: GeoNames.
      </p>
      {card}
    </div>
  );
}

function Loading() {
  return (
    <div className="space-y-4 bg-slate-50 p-4 sm:p-5" aria-busy="true" aria-label="Loading the dashboard">
      <div className="h-36 animate-pulse rounded-lg bg-slate-200/70 motion-reduce:animate-none" />
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="h-[34rem] animate-pulse rounded-lg bg-slate-200/50 motion-reduce:animate-none xl:col-span-7" />
        <div className="h-[34rem] animate-pulse rounded-lg bg-slate-200/50 motion-reduce:animate-none xl:col-span-5" />
      </div>
    </div>
  );
}

function Panel({ title, hint, className = "", children }: { title: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white p-5 ${className}`}>
      <h3 className="text-subhead font-semibold text-slate-900">{title}</h3>
      {hint ? <p className="mt-0.5 text-caption text-slate-500">{hint}</p> : null}
      <div className="mt-4 flex-1">{children}</div>
    </section>
  );
}

function Band({ data }: { data: OwnersInsights }) {
  const sized = data.total - data.sizeUnknown.count;
  const bigger = data.sizes.filter((s) => s.label !== "Self-employed" && s.label !== "1 to 10").reduce((sum, s) => sum + s.count, 0);
  const placed = data.total - data.placeUnknown.count;
  const topType = data.types[0];
  const topPlace = data.us.total > data.uk.total ? data.us.states[0] : data.uk.counties[0];
  const facts = [
    { label: "In the UK", value: placed ? `${pct(data.uk.total, placed)}%` : "Not known", note: `of ${n(placed)} with a place` },
    { label: "Over 10 staff", value: sized ? `${pct(bigger, sized)}%` : "Not known", note: `of ${n(sized)} with a size` },
    { label: "Connected 5 years or more", value: `${pct(data.fiveYears, data.total - data.ageUnknown.count)}%`, note: `${n(data.fiveYears)} people` },
  ];
  return (
    <section className="grid gap-6 rounded-lg bg-[linear-gradient(120deg,#051e36_0%,#0c5290_62%,#1a8fd4_100%)] p-6 text-white lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div>
        <p className="text-display font-semibold">
          {n(data.total)} <span className="font-light">connected {data.total === 1 ? "owner" : "owners"}</span>
        </p>
        {topType || topPlace ? (
          <p className="mt-2 max-w-xl text-read text-sky-100">
            {topType ? `Most often in ${topType.label[0]!.toLowerCase()}${topType.label.slice(1)}` : ""}
            {topType && topPlace ? ", with the most people in " : topPlace ? "The most people are in " : ""}
            {topPlace?.label}.
          </p>
        ) : null}
      </div>
      <dl className="grid grid-cols-3 gap-x-6 gap-y-4 sm:gap-x-10">
        {facts.map((fact) => (
          <div key={fact.label} className="flex flex-col">
            <dt className="text-caption text-sky-100">{fact.label}</dt>
            <dd className="mt-1 text-heading font-semibold">{fact.value}</dd>
            <dd className="mt-0.5 text-caption text-sky-200">{fact.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

type ChartProps = { data: OwnersInsights; bind: Bind; openLabel: string | null };

function SizeDonut({ data, bind, openLabel }: ChartProps) {
  const [over, setOver] = useState<string | null>(null);
  const parts = [
    ...data.sizes.map((s, i) => ({ ...s, fill: SIZE_FILL[i]! })),
    { ...data.sizeUnknown, fill: "#d5dce5" },
  ].filter((p) => p.count > 0);
  const biggest = [...parts].filter((p) => p.label !== "Not known").sort((a, b) => b.count - a.count)[0] ?? parts[0]!;
  const lit = over ?? openLabel;
  const shown = parts.find((p) => p.label === lit) ?? biggest;

  const r = 70;
  const around = 2 * Math.PI * r;
  const starts = parts.map((_, i) => (parts.slice(0, i).reduce((sum, p) => sum + p.count, 0) / data.total) * around);
  const gap = parts.length > 1 ? 2 : 0;

  return (
    <div data-people-anchor="" className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <svg viewBox="0 0 180 180" className="h-52 w-52 shrink-0" role="img" aria-label={parts.map((p) => `${p.label}: ${n(p.count)}`).join(", ")}>
        <g transform="rotate(-90 90 90)">
          {parts.map((part, i) => (
            <circle
              key={part.label}
              cx={90}
              cy={90}
              r={r}
              fill="none"
              stroke={part.fill}
              strokeWidth={lit === part.label ? 26 : 22}
              strokeDasharray={`${Math.max(1, (part.count / data.total) * around - gap)} ${around}`}
              strokeDashoffset={-starts[i]!}
              className="cursor-pointer transition-[stroke-width] duration-150 motion-reduce:transition-none"
              {...bind("Staff size", part)}
              onMouseEnter={() => setOver(part.label)}
              onMouseLeave={() => setOver(null)}
            />
          ))}
        </g>
        <text x={90} y={92} textAnchor="middle" className="fill-slate-900 text-[28px] font-semibold">
          {pct(shown.count, data.total)}%
        </text>
        <text x={90} y={110} textAnchor="middle" className="fill-slate-500 text-[12px]">
          {shown.label}
        </text>
      </svg>
      <ul className="min-w-[10rem] flex-1">
        {parts.map((part) => (
          <li key={part.label}>
            <button
              type="button"
              {...bind("Staff size", part)}
              onMouseEnter={() => setOver(part.label)}
              onMouseLeave={() => setOver(null)}
              className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 py-1 text-left text-ui ${lit === part.label ? "bg-slate-100" : ""}`}
            >
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: part.fill }} aria-hidden />
              <span className="flex-1 text-slate-700">{part.label}</span>
              <span className="font-medium tabular-nums text-slate-900">{n(part.count)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The same bands, short enough for a phone. */
const AGE_SHORT = ["<3 mths", "3-6 mths", "6-12 mths", "1-2 yrs", "2-3 yrs", "3-5 yrs", "5-8 yrs", "8+ yrs"];

function AgeColumns({ data, bind, openLabel }: ChartProps) {
  const max = Math.max(1, ...data.ages.map((a) => a.count));
  return (
    <>
      <ol data-people-anchor="" className="grid min-w-0 grid-cols-8">
        {data.ages.map((age, i) => (
          <li key={age.label} className="min-w-0">
            <button
              type="button"
              {...bind("Time connected", age)}
              disabled={!age.count}
              aria-label={`${age.label}: ${n(age.count)} people`}
              className={`flex w-full flex-col items-center rounded-t-md enabled:hover:bg-slate-100 ${openLabel === age.label ? "bg-slate-100" : ""}`}
            >
            <span className="flex h-48 w-full flex-col items-center justify-end">
              <span className="mb-1 text-caption font-medium text-slate-900">{n(age.count)}</span>
              <span
                className="w-full max-w-6 rounded-t-[4px]"
                style={{ height: `${(age.count / max) * 82}%`, minHeight: age.count ? 2 : 0, background: BAR }}
              />
            </span>
            <span className="w-full border-t border-slate-200 px-0.5 pt-1.5 text-center text-kicker leading-tight tracking-normal text-slate-600">
              <span className="sm:hidden">{AGE_SHORT[i]}</span>
              <span className="hidden sm:inline">{age.label}</span>
            </span>
            </button>
          </li>
        ))}
      </ol>
      <NotKnown kind="Time connected" group={data.ageUnknown} bind={bind} />
    </>
  );
}

function TypeBars({ data, bind, openLabel }: ChartProps) {
  const max = Math.max(1, ...data.types.map((t) => t.count));
  const known = data.total - data.typeUnknown.count;
  return (
    <>
      <ol className="grid gap-x-10 gap-y-1 lg:grid-flow-col lg:grid-cols-2" style={{ gridTemplateRows: `repeat(${Math.ceil(data.types.length / 2)}, auto)` }}>
        {data.types.map((type) => (
          <li key={type.label}>
            <button
              type="button"
              {...bind("Business type", type)}
              className={`-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-3 rounded-md px-2 py-1 text-left text-ui hover:bg-slate-100 sm:grid-cols-[14rem_minmax(0,1fr)] ${openLabel === type.label ? "bg-slate-100" : ""}`}
            >
            <span className="text-slate-700 sm:truncate">{type.label}</span>
            <span className="flex items-center gap-2">
              <span className="h-3.5 rounded-r-[4px]" style={{ width: `${(type.count / max) * 86}%`, minWidth: 2, background: BAR }} />
              <span className="font-medium tabular-nums text-slate-900">{n(type.count)}</span>
            </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-4 border-t border-slate-100 pt-1">
        <p className="mt-2 text-caption text-slate-500">From LinkedIn&apos;s own industry, which we have for {n(known)}.</p>
        <NotKnown kind="Business type" group={data.typeUnknown} bind={bind} />
      </div>
    </>
  );
}

function NotKnown({ kind, group, bind }: { kind: string; group: InsightGroup; bind: Bind }) {
  if (!group.count) return null;
  return (
    <button type="button" {...bind(kind, group)} className="-mx-1.5 mt-1.5 rounded-md px-1.5 py-0.5 text-caption text-slate-500 hover:bg-slate-100 hover:text-slate-900">
      Not known for {n(group.count)}
    </button>
  );
}

type Audience = "all" | "vip";

/** Who to speak to today, and what they've been posting. */
function Active({ data, vips, onDismissed }: { data: OwnersInsights; vips: string[]; onDismissed: OnDismissed }) {
  const [audience, setAudience] = useState<Audience>("all");
  const [feed, setFeed] = useState<Audience | null>(null);
  const close = useCallback(() => setFeed(null), []);
  const vipIds = useMemo(() => new Set(vips), [vips]);
  const posting = audience === "vip" ? data.posted.people.filter((p) => vipIds.has(p.id)) : data.posted.people;
  // For VIPs, those we know post come first, then the rest: a VIP is worth a look either way.
  const postingIds = posting.map((p) => p.id);
  const toRead = audience === "vip" ? [...postingIds, ...vips.filter((id) => !postingIds.includes(id))] : postingIds;

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Waiting people={data.waiting.people} vips={vipIds} onDismissed={onDismissed} />
        <People
          title="Liked or commented"
          hint="On your posts, in the last 90 days"
          people={data.engaged.people}
          vips={vipIds}
          empty="Nobody yet. This fills up as people react to your posts."
        />
        <People
          key={audience}
          title="Posting on LinkedIn"
          hint="Had recent posts on the day we last looked"
          people={posting}
          vips={vipIds}
          empty={
            audience === "all"
              ? "We haven't seen any of them post."
              : vips.length
                ? "We haven't seen your VIPs post yet. Open their posts to look again."
                : "Nobody here is tagged VIP yet. Tick people on the list, then Tag, VIP."
          }
        >
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Switch
              label="Who to show"
              value={audience}
              options={[
                { value: "all", label: "Everyone" },
                { value: "vip", label: "VIPs" },
              ]}
              onChange={(next) => {
                setAudience(next);
                if (feed) setFeed(next);
              }}
            />
            {toRead.length ? (
              <button type="button" aria-expanded={feed !== null} onClick={() => setFeed(feed ? null : audience)} className={buttonClass("main", "small")}>
                <Rss className="h-3.5 w-3.5" aria-hidden />
                {feed ? "Hide their posts" : "See their posts"}
              </button>
            ) : null}
          </div>
        </People>
      </div>
      {feed && toRead.length ? (
        <OwnerPostFeed key={feed} title={feed === "vip" ? "What your VIPs are posting" : "What your owners are posting"} people={toRead} vips={vipIds} onClose={close} />
      ) : null}
    </>
  );
}

type OnDismissed = (id: string, undone: boolean) => void;

/** The same as Done on Today: off both until they write again. The chat stays in Conversations. */
async function setDismissed(person: InsightPerson, dismissed: boolean): Promise<void> {
  const headers = await getCoachAuthHeaders();
  if (!headers) throw new Error("Please sign in again.");
  for (const id of person.chats ?? []) {
    const res = await fetch("/api/coach/today-plan/action", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: dismissed ? "done" : "undo", id }),
    });
    if (!res.ok) throw new Error("That didn't save. Try again.");
  }
}

/** They wrote last. Not all of them are prospects, so anyone can be dismissed. */
function Waiting({ people, vips, onDismissed }: { people: InsightPerson[]; vips: Set<string>; onDismissed: OnDismissed }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [undo, setUndo] = useState<InsightPerson | null>(null);
  const [error, setError] = useState<string | null>(null);

  const change = async (person: InsightPerson, dismissed: boolean) => {
    const hide = (on: boolean) => setHidden((ids) => (on ? [...ids, person.id] : ids.filter((id) => id !== person.id)));
    setError(null);
    setUndo(dismissed ? person : null);
    hide(dismissed);
    try {
      await setDismissed(person, dismissed);
      onDismissed(person.id, !dismissed);
    } catch (err) {
      hide(!dismissed);
      setUndo(dismissed ? null : person);
      setError(err instanceof Error ? err.message : "That didn't save. Try again.");
    }
  };

  return (
    <People
      title="Waiting for your reply"
      hint="They wrote last on LinkedIn"
      people={people.filter((p) => !hidden.includes(p.id))}
      vips={vips}
      empty="Nobody is waiting on you."
      onDismiss={(person) => void change(person, true)}
    >
      {error ? <p className="mt-3 text-caption text-rose-700">{error}</p> : null}
      {undo ? (
        <div role="status" className="mt-3 flex items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-2">
          <span className="text-caption text-slate-600">
            <span className="font-medium text-slate-900">{undo.name}</span> is off this list. They&apos;ll come back if they write again.
          </span>
          <button type="button" onClick={() => void change(undo, false)} className="shrink-0 text-caption font-medium text-[#0c5290] hover:underline">
            Undo
          </button>
        </div>
      ) : null}
    </People>
  );
}

/** Names shown at most; the rest are on the list. */
const NAMES = 60;

function People({
  title,
  hint,
  people,
  vips,
  empty,
  onDismiss,
  children,
}: {
  title: string;
  hint: string;
  people: InsightPerson[];
  vips: Set<string>;
  empty: string;
  onDismiss?: (person: InsightPerson) => void;
  children?: ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const shown = people.slice(0, showAll ? NAMES : 6);
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-subhead font-semibold text-slate-900">{title}</h3>
        <span className="text-subhead font-semibold text-slate-900">{n(people.length)}</span>
      </div>
      <p className="mt-0.5 text-caption text-slate-500">{hint}</p>
      {children}
      {shown.length ? (
        <ul className="mt-3 divide-y divide-slate-100">
          {shown.map((person) => (
            <li key={person.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                {person.url ? (
                  <a href={person.url} target="_blank" rel="noreferrer" className="group inline-flex max-w-full items-center gap-1.5 text-ui font-medium text-[#0c5290] hover:underline">
                    <span className="truncate">{person.name}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Opens LinkedIn" />
                  </a>
                ) : (
                  <span className="block truncate text-ui font-medium text-slate-900">{person.name}</span>
                )}
                {person.detail ? <p className="truncate text-caption text-slate-500">{person.detail}</p> : null}
              </div>
              {vips.has(person.id) ? <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label="VIP" /> : null}
              {person.note ? <span className="shrink-0 text-caption text-slate-600">{person.note}</span> : null}
              {onDismiss ? (
                <button
                  type="button"
                  onClick={() => onDismiss(person)}
                  title="Dismiss: no reply needed"
                  aria-label={`Dismiss ${person.name}`}
                  className="-mr-1.5 shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-ui text-slate-600">{empty}</p>
      )}
      {people.length > 6 ? (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-ui font-medium text-[#0c5290] hover:underline">
          {showAll ? "Show fewer" : people.length > NAMES ? `Show the first ${NAMES}` : `Show all ${people.length}`}
        </button>
      ) : null}
    </section>
  );
}
