"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Gauge, Loader2, X } from "lucide-react";
import { DashboardPageSection, StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { EMAIL_CREDITS, PHONE_CREDITS, type FindLeadsUsage } from "@/lib/aleads/allowance";
import {
  cleanWebsite,
  defaultFindLeadsFilters,
  hasAnyCompanyFilter,
  hasAnyFilter,
  type FindLeadsFilters,
} from "@/lib/aleads/filters";
import type {
  FindLeadsCompanyResponse,
  FindLeadsMode,
  FindLeadsSearchResponse,
  FoundCompany,
} from "@/lib/aleads/types";
import { CompanyResults } from "@/components/findLeads/CompanyResults";
import { FilterPanel } from "@/components/findLeads/FilterPanel";
import { PeopleResults } from "@/components/findLeads/PeopleResults";
import {
  findLeadsApi,
  focusRing,
  formatNumber,
  resetDay,
  type Notice,
} from "@/components/findLeads/findLeadsApi";

const FILTERS_KEY = "find-leads:filters:v1";

type CompanyQuery = { filters: FindLeadsFilters; similar: { id: string; name: string } | null };

function loadSavedFilters(): FindLeadsFilters {
  if (typeof window === "undefined") return defaultFindLeadsFilters();
  try {
    const saved = JSON.parse(window.localStorage.getItem(FILTERS_KEY) ?? "null");
    if (saved && typeof saved === "object" && Array.isArray(saved.titles)) {
      return { ...defaultFindLeadsFilters(), ...saved } as FindLeadsFilters;
    }
  } catch {
    /* fall back to BCA's search */
  }
  return defaultFindLeadsFilters();
}

function UsageLine({ label, used, limit, note }: { label: string; used: number; limit: number; note: string }) {
  const share = Math.min(1, used / Math.max(1, limit));
  const low = limit - used < Math.min(250, limit * 0.05);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-slate-800">{label}</span>
        <span className="tabular-nums text-slate-600">
          {formatNumber(used)} of {formatNumber(limit)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${low ? "bg-amber-500" : "bg-[#0c5290]"}`}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className="mt-1 text-caption text-slate-500">{note}</p>
    </div>
  );
}

/** Credits stay out of the way: a quiet Usage button that opens the numbers. */
function UsageButton({ usage }: { usage: FindLeadsUsage | null }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  if (!usage) return null;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-slate-500 hover:bg-white hover:text-slate-800 ${focusRing}`}
      >
        <Gauge className="h-4 w-4" aria-hidden />
        Usage
      </button>
      {open ? (
        <div className="absolute top-full right-0 z-30 mt-1 w-72 space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-lg">
          <UsageLine
            label="This week"
            used={usage.week.used}
            limit={usage.week.limit}
            note={`Starts again ${resetDay(usage.week.resetsAt)}`}
          />
          <UsageLine
            label="This month"
            used={usage.month.used}
            limit={usage.month.limit}
            note={`Starts again ${resetDay(usage.month.resetsAt)}`}
          />
          {usage.bca ? (
            <UsageLine label="All of BCA this month" used={usage.bca.used} limit={usage.bca.limit} note="Only admins see this" />
          ) : null}
          <p className="border-t border-slate-100 pt-3 text-caption leading-relaxed text-slate-500">
            Searching is free. An email costs {EMAIL_CREDITS} credit and a phone {PHONE_CREDITS}, only when we find one.
            Getting the same person again costs nothing.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Shown while results refresh: a bar that runs along the top and a small pill.
 * It waits a moment before showing, so a quick search from our store doesn't flash.
 */
function Refreshing({ mode }: { mode: FindLeadsMode }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20" role="status" aria-live="polite">
      <style>{`
        @keyframes fl-run { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
        @keyframes fl-show { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
        .fl-run { animation: fl-run 1.1s ease-in-out infinite; }
        .fl-show { opacity: 0; animation: fl-show 200ms ease-out 250ms forwards; }
        @media (prefers-reduced-motion: reduce) { .fl-run { animation: none; width: 100%; opacity: .5; } }
      `}</style>
      <div className="fl-show h-0.5 overflow-hidden rounded-full bg-sky-100">
        <div className="fl-run h-full w-1/3 rounded-full bg-sky-600" />
      </div>
      <div className="fl-show sticky top-20 mt-14 flex justify-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-lg">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden />
          {mode === "people" ? "Finding your next clients" : "Finding companies that fit"}
        </span>
      </div>
    </div>
  );
}

function EmptyPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 sm:px-10">
      <h2 className="text-subhead text-slate-900">{title}</h2>
      <div className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600">{children}</div>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white" aria-busy="true" aria-label="Searching">
      <div className="h-8 bg-slate-100" />
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 border-t border-slate-100 px-4 py-3">
          <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-40 animate-pulse rounded bg-slate-100" />
            <div className="h-2.5 w-28 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-3 w-32 animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function FindLeadsPage() {
  const pathname = usePathname() ?? "";
  const prefix = pathname.startsWith("/admin") ? "/admin" : "/coach";

  const [mode, setMode] = useState<FindLeadsMode>("people");
  const [filters, setFilters] = useState<FindLeadsFilters>(defaultFindLeadsFilters);
  const [loaded, setLoaded] = useState(false);
  const [usage, setUsage] = useState<FindLeadsUsage | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [searching, setSearching] = useState(false);

  const [people, setPeople] = useState<FindLeadsSearchResponse | null>(null);
  const [peopleQuery, setPeopleQuery] = useState<FindLeadsFilters | null>(null);
  const [peopleKey, setPeopleKey] = useState(0);

  const [companies, setCompanies] = useState<FindLeadsCompanyResponse | null>(null);
  const [companyQuery, setCompanyQuery] = useState<CompanyQuery | null>(null);
  const [companyKey, setCompanyKey] = useState(0);
  // The company search to go back to from "Companies like X".
  const [companyBack, setCompanyBack] = useState<{ result: FindLeadsCompanyResponse; query: CompanyQuery } | null>(null);

  // Results follow the filters: only the newest search may show, and the same
  // filters never run twice in a row.
  const searchSeq = useRef(0);
  const lastRun = useRef<{ people: string | null; companies: string | null }>({ people: null, companies: null });

  useEffect(() => {
    setFilters(loadSavedFilters());
    setLoaded(true);
    findLeadsApi<{ connected: boolean; usage: FindLeadsUsage }>("/api/coach/find-leads")
      .then((res) => {
        setConnected(res.connected);
        setUsage(res.usage);
      })
      .catch((e: Error) => {
        setConnected(false);
        setError(e.message);
      });
  }, []);

  const saveFilters = (next: FindLeadsFilters) => {
    try {
      window.localStorage.setItem(FILTERS_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };

  const updateFilters = (patch: Partial<FindLeadsFilters>) => {
    setFilters((current) => {
      const next = { ...current, ...patch };
      saveFilters(next);
      return next;
    });
  };

  const runPeople = async (page: number, use: FindLeadsFilters, fresh: boolean) => {
    const id = ++searchSeq.current;
    if (fresh) lastRun.current.people = JSON.stringify(use);
    setSearching(true);
    setError(null);
    try {
      const res = await findLeadsApi<FindLeadsSearchResponse>("/api/coach/find-leads/search", { filters: use, page });
      if (id !== searchSeq.current) return;
      setPeople(res);
      setPeopleQuery(use);
      if (fresh) setPeopleKey((k) => k + 1);
    } catch (e) {
      if (id !== searchSeq.current) return;
      if (fresh) lastRun.current.people = null;
      setError(e instanceof Error ? e.message : "The search didn't work.");
    } finally {
      if (id === searchSeq.current) setSearching(false);
    }
  };

  const runCompanies = async (page: number, query: CompanyQuery, fresh: boolean) => {
    const id = ++searchSeq.current;
    if (fresh && !query.similar) lastRun.current.companies = JSON.stringify(query.filters);
    setSearching(true);
    setError(null);
    try {
      const res = await findLeadsApi<FindLeadsCompanyResponse>("/api/coach/find-leads/companies", {
        filters: query.filters,
        page,
        similar_to: query.similar?.id,
      });
      if (id !== searchSeq.current) return;
      setCompanies(res);
      setCompanyQuery(query);
      if (fresh) setCompanyKey((k) => k + 1);
    } catch (e) {
      if (id !== searchSeq.current) return;
      if (fresh && !query.similar) lastRun.current.companies = null;
      setError(e instanceof Error ? e.message : "The company search didn't work.");
    } finally {
      if (id === searchSeq.current) setSearching(false);
    }
  };

  const ready = mode === "people" ? hasAnyFilter(filters) : hasAnyCompanyFilter(filters);

  // Search as the filters change, like A-Leads does: straight away on the first
  // look, then a short pause so a run of clicks is one search.
  useEffect(() => {
    if (!loaded || connected !== true || !ready) return;
    const key = JSON.stringify(filters);
    if (lastRun.current[mode] === key) return;
    const first = mode === "people" ? !people : !companies;
    const timer = window.setTimeout(
      () => {
        setNotice(null);
        if (mode === "people") {
          void runPeople(0, filters, true);
        } else {
          setCompanyBack(null);
          void runCompanies(0, { filters, similar: null }, true);
        }
      },
      first ? 0 : 600
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on filter, mode or connection changes only
  }, [filters, mode, loaded, connected, ready]);

  /** Pin the people search to the companies picked, then show who runs them. */
  const findPeopleAt = (picked: FoundCompany[]) => {
    const withSite = picked
      .map((c) => cleanWebsite(c.domain ?? c.website ?? ""))
      .filter((site): site is string => Boolean(site));
    const sites = [...new Set(withSite)];
    const next: FindLeadsFilters = sites.length
      ? { ...filters, websites: sites, companies: [] }
      : { ...filters, websites: [], companies: picked.map((c) => c.name) };
    setFilters(next);
    saveFilters(next);
    setMode("people");
    const left = sites.length ? picked.length - withSite.length : 0;
    const who = picked.length === 1 ? picked[0]!.name : `the ${formatNumber(picked.length)} companies you picked`;
    setNotice({
      tone: left ? "warn" : "ok",
      text: `Showing people at ${who}.${
        left ? ` ${formatNumber(left)} had no website, so they're left out.` : ""
      } Clear them under Specific companies to search everyone again.`,
    });
    void runPeople(0, next, true);
  };

  const showSimilar = (company: FoundCompany) => {
    if (companies && companyQuery && !companyQuery.similar) setCompanyBack({ result: companies, query: companyQuery });
    setNotice(null);
    void runCompanies(0, { filters, similar: { id: company.id, name: company.name } }, true);
  };

  const backFromSimilar = () => {
    if (companyBack) {
      setCompanies(companyBack.result);
      setCompanyQuery(companyBack.query);
      setCompanyKey((k) => k + 1);
      setCompanyBack(null);
    } else {
      setCompanies(null);
      setCompanyQuery(null);
    }
  };

  const isAdmin = Boolean(usage?.bca);

  return (
    <DashboardPageSection
      contentMaxWidthClass="max-w-[1400px]"
      header={
        <StickyPageHeader
          title="Get Calls"
          description="Build lists of the owners you want, then run LinkedIn campaigns that message them for you. Replies land in Conversations."
          tabs={<CoachToolsHubTabs hub="get-clients" />}
        />
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {loaded ? (
          <div className="lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:overscroll-contain lg:pb-4">
            <FilterPanel
              mode={mode}
              onMode={(next) => {
                setMode(next);
                setNotice(null);
              }}
              filters={filters}
              update={updateFilters}
              isAdmin={isAdmin}
            />
          </div>
        ) : (
          <div className="h-[32rem] animate-pulse rounded-lg border border-slate-200 bg-white" aria-hidden />
        )}

        <section className="relative min-w-0 space-y-3" aria-label="Results">
          {searching && ready && connected === true ? <Refreshing mode={mode} /> : null}
          {(mode === "people" ? !people : !companies) || connected !== true || !ready ? (
            <div className="flex min-h-9 items-center justify-end">
              <UsageButton usage={usage} />
            </div>
          ) : null}
          {error ? (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} aria-label="Close" className="text-red-400 hover:text-red-700">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ) : null}

          {notice ? (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                notice.tone === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              <span>
                {notice.text}{" "}
                {notice.link ? (
                  <Link href={`${prefix}/contacts`} className="font-medium underline underline-offset-2">
                    Open Contacts
                  </Link>
                ) : null}
              </span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Close" className="opacity-50 hover:opacity-100">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ) : null}

          {connected === false && !error ? (
            <EmptyPanel title="Find Leads isn't switched on yet">
              The A-Leads key isn&apos;t set. Add ALEADS_API_KEY to .env.local (and to Vercel before it goes live), then
              reload.
            </EmptyPanel>
          ) : !ready ? (
            mode === "people" ? (
              <EmptyPanel title="Add something to search for">
                Add a job title, seniority, industry or a few words about what the company does. The results show here
                as you go.
              </EmptyPanel>
            ) : (
              <EmptyPanel title="Start with the companies">
                <p>
                  Add an industry, a few words about what they do, or a company type. The firms show here as you go.
                  Then pick the ones you like and see the people who run them, or open companies like one you know is a
                  good fit.
                </p>
              </EmptyPanel>
            )
          ) : !(mode === "people" ? people : companies) && (searching || connected === null) ? (
            <TableSkeleton />
          ) : null}

          {people && connected !== false ? (
            <div hidden={mode !== "people" || !ready} className="space-y-3">
              <PeopleResults
                result={people}
                searchKey={peopleKey}
                searching={searching}
                onPage={(page) => peopleQuery && void runPeople(page, peopleQuery, false)}
                onUsage={setUsage}
                onNotice={setNotice}
                onError={setError}
                aside={<UsageButton usage={usage} />}
              />
            </div>
          ) : null}

          {companies && connected !== false ? (
            <div hidden={mode !== "companies" || !ready} className="space-y-3">
              <CompanyResults
                result={companies}
                searchKey={companyKey}
                searching={searching}
                similarName={companyQuery?.similar?.name ?? null}
                onPage={(page) => companyQuery && void runCompanies(page, companyQuery, false)}
                onFindPeople={findPeopleAt}
                onSimilar={showSimilar}
                onBack={backFromSimilar}
                aside={<UsageButton usage={usage} />}
              />
            </div>
          ) : null}
        </section>
      </div>
    </DashboardPageSection>
  );
}
