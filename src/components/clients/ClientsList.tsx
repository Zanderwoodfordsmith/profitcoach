"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { BossMark, ClientAvatar, tidyText } from "@/components/clients/clientBits";
import { fieldClass } from "@/components/ui/Field";
import { clientWorkspacePath } from "@/lib/clientCoaching/defaults";
import { formatClientTenure, formatGbp, formatJoinDate, rosterShortSummary } from "@/lib/clientRoster/format";
import type { RosterClientRow, RosterCoach } from "@/lib/clientRoster/load";
import { formatShortDate } from "@/lib/formatShortDate";
import { bossProHubPath } from "@/lib/isBossWorkshopPath";

const UNASSIGNED: RosterCoach = { id: "", name: "No coach yet", avatarUrl: null, slug: null };

const TH = "sticky top-[53px] z-10 border-b border-slate-200 bg-white px-3 py-2.5 text-caption font-medium text-slate-500";
const GROUP_FILL = "border-b border-slate-100 bg-slate-50";

function bossScore(client: RosterClientRow): number | null {
  return client.boss_score_premium ?? client.boss_score ?? null;
}

/**
 * The Clients list (job 87): a face, who they are, how the business is doing and
 * what they're worth to the coach. A row opens the client's own page. Admins pass
 * `coaches` and get everyone's clients, grouped by coach.
 */
export function ClientsList({
  clients,
  coaches,
  actions,
  panel,
  footer,
}: {
  clients: RosterClientRow[];
  /** Admin only: the coaches these clients belong to. */
  coaches?: RosterCoach[];
  /** Buttons at the right of the toolbar. */
  actions?: ReactNode;
  /** Opens under the toolbar, above the list (Add client, Add many). */
  panel?: ReactNode;
  /** Under the list. */
  footer?: ReactNode;
}) {
  const router = useRouter();
  const admin = coaches !== undefined;
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);

  const groups = useMemo(() => {
    const byId = new Map((coaches ?? []).map((coach) => [coach.id, coach]));
    const query = search.trim().toLowerCase();
    const shown = clients
      .filter((client) => {
        if (!query) return true;
        const coach = client.coach_id ? byId.get(client.coach_id)?.name : null;
        return [client.full_name, client.business_name, client.job_title, client.client_sector, coach]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "en-GB"));
    if (!admin) return [{ coach: null, rows: shown }];
    const rowsByCoach = new Map<string, RosterClientRow[]>();
    for (const client of shown) {
      const key = client.coach_id ?? "";
      rowsByCoach.set(key, [...(rowsByCoach.get(key) ?? []), client]);
    }
    return [...rowsByCoach]
      .map(([id, rows]) => ({ coach: byId.get(id) ?? UNASSIGNED, rows }))
      .sort((a, b) => a.coach.name.localeCompare(b.coach.name, "en-GB"));
  }, [admin, clients, coaches, search]);

  const matching = groups.reduce((sum, group) => sum + group.rows.length, 0);
  // Sessions only earn a column once someone has one.
  const showSessions = clients.some((client) => client.last_session_at || client.next_session_at);

  const closeSearch = () => {
    setSearch("");
    setSearching(false);
  };

  function openClient(event: MouseEvent, href: string) {
    // Links inside the row look after themselves.
    if ((event.target as HTMLElement).closest("a")) return;
    if (event.metaKey || event.ctrlKey) window.open(href, "_blank", "noopener");
    else router.push(href);
  }

  return (
    <div className="-mx-4 -mb-6 min-h-[calc(100dvh-53px)] bg-white md:-mx-8">
      <div className="flex min-h-13 flex-wrap items-center gap-2 px-4 py-2 md:px-8">
        <p data-tour="clients-summary" className="mr-auto scroll-mt-20 text-ui text-slate-600">
          {search.trim() ? `${matching} of ${clients.length} clients` : rosterShortSummary(clients.map((c) => ({ feeAmount: c.client_fee_amount, joinedOn: c.client_joined_on })))}
        </p>
        {searching ? (
          <span className="relative block w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="text"
              autoFocus
              enterKeyHint="search"
              aria-label="Search clients"
              placeholder={admin ? "Client, business or coach" : "Name or business"}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
              }}
              onBlur={() => {
                if (!search.trim()) setSearching(false);
              }}
              className={fieldClass("input", "small", "px-8")}
            />
            <button
              type="button"
              aria-label="Close search"
              onMouseDown={(e) => e.preventDefault()}
              onClick={closeSearch}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ) : (
          <button
            type="button"
            aria-label="Search clients"
            title="Search"
            onClick={() => setSearching(true)}
            className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <Search className="size-4" aria-hidden />
          </button>
        )}
        {actions}
      </div>

      {panel ? <div className="px-4 pb-4 md:px-8">{panel}</div> : null}

      <table data-tour="clients-table" className="w-full table-fixed scroll-mt-20 border-separate border-spacing-0 text-left text-ui">
        <caption className="sr-only">{admin ? "Every coach's clients" : "Your clients"}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} pl-4 md:pl-8`}>Client</th>
            <th scope="col" className={`${TH} max-lg:hidden`}>Business</th>
            <th scope="col" className={`${TH} w-40 max-sm:pr-4`}>BOSS Score</th>
            {showSessions ? <th scope="col" className={`${TH} w-32 max-md:hidden`}>Sessions</th> : null}
            <th scope="col" className={`${TH} w-40 max-md:hidden`}>Client for</th>
            <th scope="col" className={`${TH} w-36 pr-4 text-right max-sm:hidden md:pr-8`}>Price a month</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(({ coach, rows }) => (
            <Fragment key={coach?.id ?? "mine"}>
              {coach ? (
                // A cell per column, not one across them all: a span still counts the columns a phone hides.
                <tr>
                  <th scope="rowgroup" className="border-b border-slate-100 bg-slate-50 py-2 pl-4 font-normal md:pl-8">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ClientAvatar name={coach.name} photoUrl={coach.avatarUrl} size="group" />
                      {coach.slug ? (
                        <Link href={`/admin/coaches/${encodeURIComponent(coach.slug)}`} className="truncate font-medium text-slate-900 hover:text-[#0c5290] hover:underline">
                          {coach.name}
                        </Link>
                      ) : (
                        <span className="truncate font-medium text-slate-900">{coach.name}</span>
                      )}
                      <span className="tabular-nums text-slate-500">{rows.length}</span>
                    </span>
                  </th>
                  <td className={`${GROUP_FILL} max-lg:hidden`} />
                  <td className={GROUP_FILL} />
                  {showSessions ? <td className={`${GROUP_FILL} max-md:hidden`} /> : null}
                  <td className={`${GROUP_FILL} max-md:hidden`} />
                  <td className={`${GROUP_FILL} max-sm:hidden`} />
                </tr>
              ) : null}
              {rows.map((client) => {
                const href = clientWorkspacePath(client.id, undefined, { admin });
                const business = tidyText(client.business_name);
                const role = tidyText(client.job_title);
                const score = bossScore(client);
                const tenure = formatClientTenure(client.client_joined_on);
                const cell = "border-b border-slate-100 px-3 py-2.5 align-middle";
                return (
                  <tr
                    key={client.id}
                    data-tour="clients-row"
                    onClick={(e) => openClient(e, href)}
                    className="group cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className={`${cell} pl-4 md:pl-8`}>
                      <span className="flex min-w-0 items-center gap-3">
                        <ClientAvatar name={client.full_name} photoUrl={client.photo_url} />
                        <span className="min-w-0">
                          <Link
                            href={href}
                            className="block truncate rounded-sm font-medium text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40"
                          >
                            {client.full_name}
                          </Link>
                          {role ? <span className="block truncate text-caption text-slate-500 max-lg:hidden">{role}</span> : null}
                          {business ? <span className="block truncate text-caption text-slate-500 lg:hidden">{business}</span> : null}
                        </span>
                      </span>
                    </td>
                    <td className={`${cell} truncate text-slate-700 max-lg:hidden`}>{business}</td>
                    <td className={`${cell} max-sm:pr-4`}>
                      {score != null || !admin ? (
                        <Link
                          href={bossProHubPath(client.id, { admin })}
                          data-tour="clients-boss"
                          title={score != null ? "Open their BOSS Score" : undefined}
                          aria-label={score != null ? `Open ${client.full_name}'s BOSS Score, ${Math.round(score)} out of 100` : `Run a BOSS Score with ${client.full_name}`}
                          className="rounded-sm text-slate-500 hover:text-[#0c5290] hover:underline"
                        >
                          {score != null ? <BossMark score={score} /> : "Run"}
                        </Link>
                      ) : null}
                    </td>
                    {showSessions ? (
                      <td className={`${cell} whitespace-nowrap text-slate-700 max-md:hidden`}>
                        {client.next_session_at
                          ? `Next ${formatShortDate(client.next_session_at)}`
                          : client.last_session_at
                            ? `Last ${formatShortDate(client.last_session_at)}`
                            : null}
                      </td>
                    ) : null}
                    <td
                      className={`${cell} whitespace-nowrap text-slate-700 max-md:hidden`}
                      title={client.client_joined_on ? `Joined ${formatJoinDate(client.client_joined_on)}` : undefined}
                    >
                      {tenure ?? <Prompt>Add join date</Prompt>}
                    </td>
                    <td className={`${cell} whitespace-nowrap pr-4 text-right tabular-nums text-slate-900 max-sm:hidden md:pr-8`}>
                      {client.client_fee_amount != null ? formatGbp(client.client_fee_amount) : <Prompt>Add price</Prompt>}
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
      {matching === 0 ? <p className="px-4 py-12 text-center text-ui text-slate-500">No clients match that search.</p> : null}

      {footer ? <div className="px-4 py-8 md:px-8">{footer}</div> : null}
    </div>
  );
}

/** What's missing, only while you're on that row, so blanks stay quiet. */
function Prompt({ children }: { children: ReactNode }) {
  return <span className="text-slate-500 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">{children}</span>;
}
