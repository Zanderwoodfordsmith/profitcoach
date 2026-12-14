"use client";

import { useEffect, useMemo, useState } from "react";
import { UK_COUNTIES } from "@/lib/geo/ukCounties";
import type { MapShapes } from "@/lib/geo/mapShapes";
import type { InsightGroup, OwnersInsights } from "@/lib/pool/ownersInsights";
import { Switch } from "./OwnersDashboardParts";
import type { usePeopleCard } from "./usePeopleCard";

/**
 * Where a coach's owners are: UK by county, USA by state, or the world by
 * country. The UK is tall, so its list sits beside it; the other two are wide,
 * so theirs goes underneath.
 */

/** One blue, light to dark: more people is darker. */
const HEAT = ["#7dbdec", "#4a9fdd", "#1f80c8", "#0c5a98", "#07335c"];
const NONE = "#e6ebf1";
/** Abroad, but we can't tell which country. */
const SOMEWHERE = "Somewhere else";

type Bind = ReturnType<typeof usePeopleCard>["bind"];
type View = "uk" | "us" | "world";

/** Round a step to a number people would pick: 1, 2, 3, 5, 10, 20... */
function tidy(value: number): number {
  const size = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return Math.round([1, 2, 3, 5, 10].map((s) => s * size).reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a)));
}

/** Where each shade starts. Counts bunch up low with one or two big places, so the steps grow. */
function heatSteps(max: number): number[] {
  const steps = [1];
  for (let i = 1; i < HEAT.length; i++) {
    const next = Math.max(steps[i - 1]! + 1, tidy(max ** (i / HEAT.length)));
    if (next > max) break;
    steps.push(next);
  }
  return steps;
}

const merge = (label: string, groups: InsightGroup[]): InsightGroup => {
  const at = groups.flatMap((g) => g.at).sort((a, b) => a - b);
  return { label, count: at.length, at };
};

export function OwnersMap({ data, bind, openLabel }: { data: OwnersInsights; bind: Bind; openLabel: string | null }) {
  const [picked, setPicked] = useState<View | null>(null);
  const options: { value: View; label: string }[] = [
    { value: "uk", label: "UK" },
    ...(data.us.total ? [{ value: "us" as const, label: "USA" }] : []),
    ...(data.abroad.total ? [{ value: "world" as const, label: "World" }] : []),
  ];
  const fallback: View = data.us.total > data.uk.total ? "us" : "uk";
  const view = options.some((o) => o.value === picked) ? picked! : fallback;

  // The bigger two maps load when first opened.
  const [wide, setWide] = useState<Partial<Record<View, MapShapes>>>({});
  useEffect(() => {
    if (view === "uk" || wide[view]) return;
    let cancelled = false;
    void (view === "us" ? import("@/lib/geo/usStates").then((m) => m.US_STATES) : import("@/lib/geo/worldCountries").then((m) => m.WORLD_COUNTRIES)).then((shapes) => {
      if (!cancelled) setWide((all) => ({ ...all, [view]: shapes }));
    });
    return () => {
      cancelled = true;
    };
  }, [view, wide]);

  const uk = useMemo(() => merge("United Kingdom", [...data.uk.counties, data.uk.noCounty]), [data]);
  const elsewhere = data.abroad.countries.find((c) => c.label === SOMEWHERE) ?? null;
  const places = useMemo(
    () => (view === "uk" ? data.uk.counties : view === "us" ? data.us.states : [...(uk.count ? [uk] : []), ...data.abroad.countries.filter((c) => c !== elsewhere)].sort((a, b) => b.count - a.count)),
    [view, data, uk, elsewhere]
  );
  const kind = view === "uk" ? "County" : view === "us" ? "State" : "Country";
  const extras = [view === "uk" ? data.uk.noCounty : view === "us" ? data.us.noState : elsewhere].filter((g): g is InsightGroup => Boolean(g?.count));
  const shapes = view === "uk" ? UK_COUNTIES : wide[view];
  const props = { kind, places, extras, unknown: data.placeUnknown, bind, openLabel };

  return (
    <section className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7 xl:row-span-2">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
        <h3 className="text-subhead font-semibold text-slate-900">Where they are</h3>
        {options.length > 1 ? <Switch label="Map" value={view} options={options} onChange={setPicked} /> : null}
      </div>
      {view === "uk" ? (
        <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <Shaded key={view} {...props} shapes={shapes} className="mx-auto w-full max-w-[23rem]" />
          <div className="min-w-0">
            <PlaceList key={view} {...props} first={10} columns="" title="Top counties" />
            {data.abroad.total ? (
              <button type="button" onClick={() => setPicked("world")} className="mt-3 flex w-full items-baseline justify-between gap-3 text-ui font-medium text-[#0c5290] hover:underline">
                <span>See {data.abroad.countries.length === 1 ? "the other country" : `${data.abroad.countries.length} other countries`}</span>
                <span className="tabular-nums">{data.abroad.total.toLocaleString("en-GB")}</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <Shaded key={view} {...props} shapes={shapes} className="mx-auto w-full max-w-[42rem]" />
          <div className="mt-5">
            <PlaceList key={view} {...props} first={12} columns="sm:columns-2" title={view === "us" ? "Top states" : "Top countries"} />
          </div>
        </div>
      )}
    </section>
  );
}

type PlaceProps = { kind: string; places: InsightGroup[]; extras: InsightGroup[]; unknown: InsightGroup; bind: Bind; openLabel: string | null };

function useHeat(places: InsightGroup[]) {
  return useMemo(() => {
    const steps = heatSteps(places[0]?.count ?? 0);
    const fills = steps.length === HEAT.length ? HEAT : HEAT.slice(-steps.length);
    return { steps, fills, fill: (count: number) => (count ? fills[steps.filter((s) => count >= s).length - 1]! : NONE) };
  }, [places]);
}

function Shaded({ kind, places, bind, openLabel, shapes, className }: PlaceProps & { shapes: MapShapes | undefined; className: string }) {
  const { steps, fills, fill } = useHeat(places);
  const byName = useMemo(() => new Map(places.map((p) => [p.label, p])), [places]);
  const [over, setOver] = useState<string | null>(null);
  if (!shapes) return <div className="h-80 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none" aria-hidden />;
  const lit = shapes.areas.find((a) => a.name === (openLabel ?? over));
  const edge = shapes.width / 340;
  const n = (value: number) => value.toLocaleString("en-GB");
  return (
    <div>
      <svg
        data-people-anchor=""
        viewBox={`-4 -4 ${shapes.width + 8} ${shapes.height + 8}`}
        className={`block h-auto ${className}`}
        role="img"
        aria-label={`Map by ${kind.toLowerCase()}. The most people are in ${places[0]?.label ?? "nowhere yet"}. The list has every number.`}
      >
        {shapes.areas.map((area) => {
          const group = byName.get(area.name);
          const handlers = group ? bind(kind, group) : {};
          return (
            <path
              key={area.name}
              d={area.d}
              fill={fill(group?.count ?? 0)}
              stroke="#fff"
              strokeWidth={edge / 1.6}
              strokeLinejoin="round"
              className={group ? "cursor-pointer" : undefined}
              {...handlers}
              onMouseEnter={() => setOver(group ? area.name : null)}
              onMouseLeave={() => setOver(null)}
            >
              {group ? null : <title>{`${area.name}: nobody`}</title>}
            </path>
          );
        })}
        {lit ? <path d={lit.d} fill="none" stroke="#051e36" strokeWidth={edge * 1.3} strokeLinejoin="round" pointerEvents="none" /> : null}
      </svg>
      {places.length ? (
        <ul className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-1 text-caption text-slate-600" aria-label="What the shades mean">
          {steps.map((from, i) => (
            <li key={from} className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm" style={{ background: fills[i] }} aria-hidden />
              {i === steps.length - 1 ? `${n(from)}+` : steps[i + 1]! - 1 === from ? n(from) : `${n(from)} to ${n(steps[i + 1]! - 1)}`}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PlaceList({ kind, places, extras, unknown, bind, openLabel, first, columns, title }: PlaceProps & { first: number; columns: string; title: string }) {
  const { fill } = useHeat(places);
  const [showAll, setShowAll] = useState(false);
  const row = (group: InsightGroup, dot: string | null, faint = false) => (
    <li key={group.label} className="break-inside-avoid">
      <button
        type="button"
        {...bind(group === unknown ? "Place" : kind, group)}
        className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 py-1 text-left text-ui hover:bg-slate-100 ${openLabel === group.label ? "bg-slate-100" : ""}`}
      >
        {dot ? <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: dot }} aria-hidden /> : null}
        <span className={`min-w-0 flex-1 truncate ${faint ? "text-slate-500" : "text-slate-700"}`}>{group.label}</span>
        <span className={`tabular-nums ${faint ? "text-slate-500" : "font-medium text-slate-900"}`}>{group.count.toLocaleString("en-GB")}</span>
      </button>
    </li>
  );
  return (
    <>
      <h4 className="text-caption font-medium text-slate-500">{title}</h4>
      {places.length ? (
        <ol
          tabIndex={showAll ? 0 : undefined}
          aria-label={title}
          // Opened up, it scrolls in its own space so the cards beside it don't stretch.
          className={`mt-1 gap-x-10 ${columns} ${showAll ? "-mx-2 max-h-80 overflow-y-auto overscroll-contain px-2" : ""}`}
        >
          {(showAll ? places : places.slice(0, first)).map((place) => row(place, fill(place.count)))}</ol>
      ) : (
        <p className="mt-1 text-ui text-slate-600">No places yet.</p>
      )}
      {places.length > first ? (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-1 text-ui font-medium text-[#0c5290] hover:underline">
          {showAll ? "Show fewer" : `Show all ${places.length}`}
        </button>
      ) : null}
      {extras.length || unknown.count ? (
        <ul className={`mt-3 gap-x-10 border-t border-slate-100 pt-3 ${columns}`}>
          {extras.map((group) => row(group, null))}
          {unknown.count ? row(unknown, null, true) : null}
        </ul>
      ) : null}
    </>
  );
}
