"use client";

import { Check } from "lucide-react";
import { BestClientsCard } from "@/components/clients/BestClientsCard";
import { cardClass } from "@/components/ui/Card";
import { CLIENT_GAPS, type ClientGap } from "@/lib/clientRoster/calls";
import { averageTenureMonths, formatGbp, formatMonths } from "@/lib/clientRoster/format";
import type { RosterClientRow } from "@/lib/clientRoster/load";

/** Beside the clients: who needs something, what they bring in, and who the best ones are. */
export function ClientsRail({
  clients,
  gapCounts,
  checking,
  gap,
  onGap,
  authHeaders,
}: {
  clients: RosterClientRow[];
  gapCounts: Map<ClientGap, number>;
  checking: boolean;
  gap: ClientGap | null;
  onGap: (next: ClientGap | null) => void;
  authHeaders: () => Promise<Record<string, string> | null>;
}) {
  const open = CLIENT_GAPS.filter(([id]) => (gapCounts.get(id) ?? 0) > 0 && !(id === "call" && checking));
  const prices = clients.map((client) => client.client_fee_amount).filter((fee): fee is number => fee != null);
  const monthly = prices.reduce((sum, fee) => sum + fee, 0);
  const stay = averageTenureMonths(clients.map((client) => client.client_joined_on));

  return (
    <div className="flex flex-col gap-4">
      <section data-tour="clients-todo" aria-label="Needs doing" className={cardClass("plain", "p-2")}>
        <h2 className="px-3 pb-1.5 pt-2 text-ui font-semibold text-slate-900">Needs doing</h2>
        {open.length ? (
          <ul>
            {open.map(([id, label]) => {
              const on = gap === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => onGap(on ? null : id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-ui transition-colors ${
                      on ? "bg-sky-600 font-medium text-white" : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                    <span className={`tabular-nums ${on ? "text-white" : "font-semibold text-slate-900"}`}>{gapCounts.get(id)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : checking ? (
          <p className="px-3 pb-2 text-ui text-slate-500">Checking the calendar…</p>
        ) : (
          <p className="flex gap-2 px-3 pb-2 text-ui text-slate-600">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
            Nothing. Every client has a call, a plan, a score and a price.
          </p>
        )}
      </section>

      <section data-tour="clients-summary" aria-label="Your numbers" className={cardClass("plain", "scroll-mt-20 p-5")}>
        <h2 className="text-ui font-semibold text-slate-900">Your numbers</h2>
        {prices.length || stay != null ? (
          <dl className="mt-3 space-y-2 text-ui">
            {prices.length ? (
              <>
                <Line label="Coming in a month" value={formatGbp(monthly)} strong />
                <Line label="Average client pays" value={formatGbp(Math.round(monthly / prices.length))} />
              </>
            ) : null}
            {stay != null ? <Line label="Average client stays" value={formatMonths(stay)} /> : null}
          </dl>
        ) : (
          <p className="mt-1 text-ui text-slate-600">Open a client and add what they pay and when they joined. Your monthly income shows here.</p>
        )}
        {prices.length && prices.length < clients.length ? (
          <p className="mt-3 text-caption text-slate-500">
            From the {prices.length === 1 ? "1 client" : `${prices.length} clients`} with a price, out of {clients.length}.
          </p>
        ) : null}
      </section>

      <BestClientsCard rail authHeaders={authHeaders} refreshKey={String(clients.length)} />
    </div>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`text-right tabular-nums text-slate-900 ${strong ? "text-subhead font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}
