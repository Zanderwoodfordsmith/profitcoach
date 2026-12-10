"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { X } from "lucide-react";
import { BossMark, ClientAvatar, tidyText } from "@/components/clients/clientBits";
import { cardClass } from "@/components/ui/Card";
import type { ClientCall } from "@/lib/clientRoster/calls";
import type { RosterClientRow } from "@/lib/clientRoster/load";
import { clientWorkspacePath } from "@/lib/clientCoaching/defaults";
import { formatShortDate, formatShortTime, formatUpcomingDayLabel } from "@/lib/formatShortDate";
import { bossProHubPath } from "@/lib/isBossWorkshopPath";

const COLUMNS = "@2xl:grid-cols-[minmax(0,1fr)_9.5rem_6.5rem_8.5rem] @2xl:gap-x-4";
const BLANK = "rounded-sm text-slate-500 hover:text-[#0c5290] hover:underline";

/** Each client with their next call, how their plan is going and their BOSS Score. A row opens their page. */
export function ClientRows({
  clients,
  total,
  timesFor,
  checking,
  admin,
  filter,
  onClearFilter,
  onPlan,
  actions,
}: {
  clients: RosterClientRow[];
  total: number;
  timesFor: (client: RosterClientRow) => { next: ClientCall | null; lastAt: string | null };
  /** The coach's calendar is still loading, so a call may yet turn up. */
  checking: boolean;
  admin: boolean;
  filter: string | null;
  onClearFilter: () => void;
  onPlan: (contactId: string) => void;
  actions: ReactNode;
}) {
  const router = useRouter();

  function openClient(event: MouseEvent, href: string) {
    if ((event.target as HTMLElement).closest("a, button")) return;
    if (event.metaKey || event.ctrlKey) window.open(href, "_blank", "noopener");
    else router.push(href);
  }

  return (
    <section data-tour="clients-table" aria-label="Clients" className={cardClass("plain", "@container scroll-mt-20 overflow-hidden")}>
      <div className="flex flex-wrap items-center gap-2 px-5 py-3">
        <h2 className="text-ui font-semibold text-slate-900">Clients</h2>
        <span className="text-ui tabular-nums text-slate-500">{filter ? `${clients.length} of ${total}` : total}</span>
        {filter ? (
          <button
            type="button"
            onClick={onClearFilter}
            aria-label={`Stop showing only: ${filter}`}
            className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-1 text-caption font-medium text-[#0c5290] hover:bg-sky-200/70"
          >
            {filter}
            <X className="size-3" aria-hidden />
          </button>
        ) : null}
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      </div>

      <div aria-hidden className={`hidden border-t border-slate-100 px-5 py-2 text-caption text-slate-500 @2xl:grid ${COLUMNS}`}>
        <span>Client</span>
        <span>Next call</span>
        <span>90-day plan</span>
        <span>BOSS Score</span>
      </div>

      <ul>
        {clients.map((client) => {
          const href = clientWorkspacePath(client.id, undefined, { admin });
          const under = tidyText(client.business_name) ?? tidyText(client.job_title);
          const score = client.boss_score_premium ?? client.boss_score;
          const { next, lastAt } = timesFor(client);
          return (
            <li
              key={client.id}
              data-tour="clients-row"
              onClick={(e) => openClient(e, href)}
              className={`grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-slate-100 px-5 py-3 text-ui transition-colors hover:bg-slate-50 ${COLUMNS}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <ClientAvatar name={client.full_name} photoUrl={client.photo_url} size="card" />
                <span className="min-w-0">
                  <Link href={href} className="block truncate rounded-sm font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40">
                    {client.full_name}
                  </Link>
                  {under ? <span className="block truncate text-caption text-slate-500">{under}</span> : null}
                </span>
              </span>

              <span className="min-w-0 max-@2xl:text-right">
                {next ? (
                  <span className="block truncate text-slate-900">
                    {formatUpcomingDayLabel(next.startsAt)}, <span className="tabular-nums">{formatShortTime(next.startsAt)}</span>
                  </span>
                ) : checking ? (
                  <span className="text-slate-400">Checking…</span>
                ) : (
                  <button type="button" onClick={() => onPlan(client.id)} aria-label={`Plan a call with ${client.full_name}`} className="rounded-sm font-medium text-[#0c5290] hover:underline">
                    Plan a call
                  </button>
                )}
                {lastAt ? <span className="block truncate text-caption text-slate-500">Last seen {formatShortDate(lastAt)}</span> : null}
              </span>

              <span className="hidden min-w-0 @2xl:block">
                {client.plan ? (
                  <Link href={clientWorkspacePath(client.id, "ninety-day", { admin })} title={client.plan.focus ?? undefined} className="group/plan block">
                    <span className="block text-slate-900 group-hover/plan:underline">
                      {client.plan.done} of {client.plan.total} done
                    </span>
                    <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-slate-200">
                      <span className="block h-full rounded-full bg-sky-600" style={{ width: `${(client.plan.done / client.plan.total) * 100}%` }} />
                    </span>
                  </Link>
                ) : (
                  <Link href={clientWorkspacePath(client.id, "ninety-day", { admin })} aria-label={`Start a 90-day plan with ${client.full_name}`} className={BLANK}>
                    Start one
                  </Link>
                )}
              </span>

              <span className="hidden min-w-0 @2xl:block">
                <Link
                  href={bossProHubPath(client.id, { admin })}
                  data-tour="clients-boss"
                  aria-label={score != null ? `Open ${client.full_name}'s BOSS Score, ${Math.round(score)} out of 100` : `Run a BOSS Score with ${client.full_name}`}
                  className={BLANK}
                >
                  {score != null ? <BossMark score={score} /> : "Run one"}
                </Link>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
