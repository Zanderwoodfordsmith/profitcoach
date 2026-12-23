"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, Sparkles, Users } from "lucide-react";
import { LinkedInMark } from "@/components/icons/LinkedInMark";
import { Button } from "@/components/ui/Button";
import type { FindLeadsCompanyResponse, FoundCompany } from "@/lib/aleads/types";
import { focusRing, formatNumber, shortWebsite } from "@/components/findLeads/findLeadsApi";
import { Pager } from "@/components/findLeads/PeopleResults";

const rowAction = `inline-flex items-center gap-1 rounded px-1.5 py-1 text-caption font-medium text-[#0c5290] hover:bg-sky-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent ${focusRing}`;

function teamSizeLabel(company: FoundCompany): string | null {
  if (company.teamSize) return company.teamSize.replace(/ (employees|staff)$/i, "");
  if (company.headcount) return `${formatNumber(company.headcount)} staff`;
  return null;
}

/**
 * Company search results. Pick firms, then find the people at them, or open
 * companies like one. `searchKey` changes on each new search to clear picks.
 */
export function CompanyResults({
  result,
  searchKey,
  searching,
  similarName,
  onPage,
  onFindPeople,
  onSimilar,
  onBack,
  aside,
}: {
  result: FindLeadsCompanyResponse;
  searchKey: number;
  searching: boolean;
  similarName: string | null;
  onPage: (page: number) => void;
  onFindPeople: (companies: FoundCompany[]) => void;
  onSimilar: (company: FoundCompany) => void;
  onBack: () => void;
  aside?: ReactNode;
}) {
  const [picked, setPicked] = useState<Map<string, FoundCompany>>(new Map());
  useEffect(() => setPicked(new Map()), [searchKey]);

  const ids = result.companies.map((c) => c.id);
  const allOnPage = ids.length > 0 && ids.every((id) => picked.has(id));
  const reachable = result.viewable ? Math.min(result.total, result.viewable) : result.total;
  const pageCount = Math.max(1, Math.ceil(reachable / Math.max(1, result.pageSize)));

  const toggle = (company: FoundCompany) =>
    setPicked((current) => {
      const next = new Map(current);
      if (next.has(company.id)) next.delete(company.id);
      else next.set(company.id, company);
      return next;
    });

  const toggleAll = () =>
    setPicked((current) => {
      const next = new Map(current);
      for (const company of result.companies) {
        if (allOnPage) next.delete(company.id);
        else next.set(company.id, company);
      }
      return next;
    });

  return (
    <>
      {similarName ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            onClick={onBack}
            className={`inline-flex items-center gap-1 rounded text-sm font-medium text-slate-500 hover:text-[#0c5290] ${focusRing}`}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Back to your search
          </button>
          <h2 className="text-sm font-semibold text-slate-900">Companies like {similarName}</h2>
        </div>
      ) : null}

      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        {picked.size ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-700">
              <span className="font-semibold tabular-nums text-slate-900">{formatNumber(picked.size)}</span> picked
            </span>
            <button
              type="button"
              onClick={() => setPicked(new Map())}
              className={`rounded text-sm font-medium text-[#0c5290] hover:underline ${focusRing}`}
            >
              Clear
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            <span className="font-semibold tabular-nums text-slate-900">{formatNumber(result.total)}</span>{" "}
            {result.total === 1 ? "company" : "companies"}
            {result.viewable && result.total > result.viewable ? (
              <span
                className="text-slate-500"
                title={`You can page through the first ${formatNumber(result.viewable)}. Narrow the search to reach the rest.`}
              >
                {" "}
                · first {formatNumber(result.viewable)} shown
              </span>
            ) : null}
            <span className="text-slate-500"> · pick some, then see who runs them</span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {picked.size ? (
            <Button size="small" onClick={() => onFindPeople([...picked.values()])} disabled={searching}>
              <Users className="h-3.5 w-3.5" aria-hidden />
              Find people at {picked.size === 1 ? "this company" : `these ${formatNumber(picked.size)} companies`}
            </Button>
          ) : null}
          {aside}
        </div>
      </div>

      {result.companies.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 sm:px-10">
          <h2 className="text-subhead text-slate-900">No companies match</h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600">
            Try fewer company keywords, another industry, or more team sizes.
          </p>
        </div>
      ) : (
        <div
          className={`overflow-hidden rounded-lg border border-slate-200 bg-white transition-opacity ${searching ? "opacity-60" : ""}`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed border-separate border-spacing-0">
              <colgroup>
                <col style={{ width: 44 }} />
                <col style={{ width: "28%" }} />
                <col style={{ width: "18%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "27%" }} />
                <col style={{ width: 160 }} />
              </colgroup>
              <thead className="bg-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-1 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={allOnPage}
                      onChange={toggleAll}
                      aria-label="Pick every company on this page"
                      className="rounded border-slate-300 text-[#0c5290]"
                    />
                  </th>
                  <th className="py-2 pr-3 pl-1">Company</th>
                  <th className="px-3 py-2">Industry</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2">Based in</th>
                  <th className="px-3 py-2">What they do</th>
                  <th className="px-3 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.companies.map((company) => {
                  const on = picked.has(company.id);
                  const site = shortWebsite(company.domain ?? company.website);
                  const size = teamSizeLabel(company);
                  return (
                    <tr key={company.id} className={on ? "bg-sky-50/70" : "hover:bg-slate-50/80"}>
                      <td className="border-t border-slate-100 px-1 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggle(company)}
                          aria-label={`Pick ${company.name}`}
                          className="rounded border-slate-300 text-[#0c5290]"
                        />
                      </td>
                      <td className="border-t border-slate-100 py-2.5 pr-3 pl-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-slate-900" title={company.name}>
                            {company.name}
                          </p>
                          {company.linkedinUrl ? (
                            <a
                              href={company.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`shrink-0 rounded p-0.5 text-slate-400 hover:text-[#0a66c2] ${focusRing}`}
                              aria-label={`${company.name} on LinkedIn`}
                            >
                              <LinkedInMark className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </div>
                        {site ? (
                          <a
                            href={company.website ?? `https://${site}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-caption text-slate-500 hover:text-[#0c5290] hover:underline"
                          >
                            {site}
                          </a>
                        ) : null}
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        <p className="truncate text-sm text-slate-700" title={company.industry ?? undefined}>
                          {company.industry ?? "—"}
                        </p>
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        <p className="truncate text-sm text-slate-700 tabular-nums">{size ?? "—"}</p>
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        <p className="truncate text-sm text-slate-600" title={company.hq ?? undefined}>
                          {company.hq ?? "—"}
                        </p>
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        {company.keywords.length ? (
                          <p
                            className="truncate text-sm text-slate-600 first-letter:uppercase"
                            title={company.keywords.join(", ")}
                          >
                            {company.keywords.join(", ")}
                          </p>
                        ) : (
                          <span className="text-sm text-slate-300">—</span>
                        )}
                      </td>
                      <td className="border-t border-slate-100 py-2.5 pr-2 pl-1">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => onFindPeople([company])}
                            disabled={searching}
                            className={rowAction}
                            title="Find the people who run this company"
                          >
                            <Users className="h-3.5 w-3.5" aria-hidden />
                            People
                          </button>
                          <button
                            type="button"
                            onClick={() => onSimilar(company)}
                            disabled={searching}
                            className={rowAction}
                            title="Find companies like this one"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden />
                            Similar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={result.page} pageCount={pageCount} disabled={searching} onPage={onPage} />
        </div>
      )}
    </>
  );
}
