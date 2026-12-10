"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { AddClientComposer } from "@/components/clients/AddClientComposer";
import { ClientBulkImport } from "@/components/clients/ClientBulkImport";
import { ClientRows } from "@/components/clients/ClientRows";
import { ClientsRail } from "@/components/clients/ClientsRail";
import { ClientsWeek, type CalendarState } from "@/components/clients/ClientsWeek";
import { PlanCallDialog, type PlanTarget } from "@/components/clients/PlanCallDialog";
import { ContentWithRail, ContentWithRailAside, ContentWithRailMain } from "@/components/layout";
import { buttonClass } from "@/components/ui/Button";
import { callsCalendarsHref } from "@/lib/booking/callsCalendarsPath";
import { clientWorkspacePath } from "@/lib/clientCoaching/defaults";
import { callTimes, CLIENT_GAPS, clientGaps, mergeCalls, weekStart, type ClientCall, type ClientGap } from "@/lib/clientRoster/calls";
import type { RosterClientRow } from "@/lib/clientRoster/load";

const WEEKS_BACK = 4;
const WEEKS_AHEAD = 8;

function addWeeks(monday: Date, weeks: number): Date {
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + weeks * 7);
}

/**
 * Keep Clients → Clients: where a coach runs their coaching (job 87). The week's
 * client calls, every client with what's next for them, and what still needs
 * doing. Admins see the same page for one coach at a time; `authHeaders` says whose.
 */
export function ClientsDashboard({
  clients: unsorted,
  authHeaders,
  admin = false,
  onChanged,
}: {
  clients: RosterClientRow[];
  /** Keep it stable: the calls load again when it changes. */
  authHeaders: () => Promise<Record<string, string> | null>;
  admin?: boolean;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date());
  const [monday, setMonday] = useState(() => weekStart(new Date()));
  const [saved, setSaved] = useState<ClientCall[] | null>(null);
  const [callsError, setCallsError] = useState<string | null>(null);
  const [fromCalendar, setFromCalendar] = useState<ClientCall[]>([]);
  const [calendar, setCalendar] = useState<CalendarState>("loading");
  const [gap, setGap] = useState<ClientGap | null>(null);
  const [planning, setPlanning] = useState<PlanTarget | null>(null);
  const [adding, setAdding] = useState<"one" | "many" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const clients = useMemo(() => [...unsorted].sort((a, b) => a.full_name.localeCompare(b.full_name, "en-GB")), [unsorted]);
  const hasClients = clients.length > 0;
  const firstWeek = weekStart(now).getTime();
  const weeks = useMemo(
    () => ({ first: addWeeks(new Date(firstWeek), -WEEKS_BACK), last: addWeeks(new Date(firstWeek), WEEKS_AHEAD) }),
    [firstWeek]
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!hasClients) return;
    let cancelled = false;
    const range = new URLSearchParams({ from: weeks.first.toISOString(), to: addWeeks(weeks.last, 1).toISOString() });
    void (async () => {
      const headers = await authHeaders();
      if (!headers || cancelled) return;
      // The calendar is asked for on its own: it can take a few seconds and the page shouldn't wait.
      void (async () => {
        const res = await fetch(`/api/coach/clients/calls/calendar?${range}`, { headers, cache: "no-store" }).catch(() => null);
        const body = (await res?.json().catch(() => null)) as { calls?: ClientCall[]; connected?: boolean; failed?: boolean } | null;
        if (cancelled) return;
        setFromCalendar(body?.calls ?? []);
        setCalendar(!res?.ok || !body || body.failed ? "failed" : body.connected ? "on" : "off");
      })();
      const res = await fetch(`/api/coach/clients/calls?${range}`, { headers, cache: "no-store" }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { calls?: ClientCall[]; error?: string } | null;
      if (cancelled) return;
      setCallsError(res?.ok ? null : (body?.error ?? "Your calls didn't load. Refresh to try again."));
      setSaved(body?.calls ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [authHeaders, hasClients, weeks]);

  const calls = useMemo(() => mergeCalls(saved ?? [], fromCalendar), [saved, fromCalendar]);
  const checking = saved === null || calendar === "loading";

  const { gapsById, gapCounts } = useMemo(() => {
    const byId = new Map<string, ClientGap[]>();
    const counts = new Map<ClientGap, number>();
    for (const client of clients) {
      const gaps = clientGaps(client, callTimes(calls, client.id, now), now);
      byId.set(client.id, gaps);
      for (const id of gaps) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return { gapsById: byId, gapCounts: counts };
  }, [calls, clients, now]);

  const timesFor = useCallback(
    (client: RosterClientRow) => {
      const { next, last } = callTimes(calls, client.id, now);
      // The row knows calls from before the weeks loaded here.
      const lastAt = [last?.startsAt, client.last_session_at].filter((at): at is string => Boolean(at)).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
      return { next, lastAt: lastAt ?? null };
    },
    [calls, now]
  );

  const clientHref = (contactId: string) => clientWorkspacePath(contactId, undefined, { admin });

  function added(contactId: string, problem?: string) {
    if (!problem) {
      router.push(clientHref(contactId));
      return;
    }
    setNotice(problem);
    setAdding(null);
    onChanged();
  }

  function callSaved(next: ClientCall | null, before: ClientCall | null) {
    setSaved((list) => [...(list ?? []).filter((call) => call.id !== before?.id), ...(next ? [next] : [])]);
    if (next) setMonday(weekStart(new Date(next.startsAt)));
    setPlanning(null);
  }

  const bulk = adding === "many" ? <ClientBulkImport authHeaders={authHeaders} onDone={onChanged} onClose={() => setAdding(null)} /> : null;

  if (!hasClients) {
    return (
      <div className="flex max-w-3xl flex-col gap-4 pt-6">
        {bulk ?? <AddClientComposer prominent authHeaders={authHeaders} onReady={added} />}
        {bulk ? null : (
          <button type="button" data-tour="clients-add-many" onClick={() => setAdding("many")} className={buttonClass("quiet", "small", "self-start")}>
            Got several? Paste them in from a sheet
          </button>
        )}
      </div>
    );
  }

  // Once the last one is sorted the filter lets go by itself.
  const activeGap = gap && gapCounts.get(gap) ? gap : null;
  const shown = activeGap ? clients.filter((client) => gapsById.get(client.id)?.includes(activeGap)) : clients;

  return (
    <ContentWithRail className="pt-6">
      <ContentWithRailMain className="flex flex-col gap-4">
        {notice || callsError ? (
          <p role="alert" className="text-ui text-rose-700">
            {notice ?? callsError}
          </p>
        ) : null}
        {bulk}
        {adding === "one" ? <AddClientComposer prominent={false} authHeaders={authHeaders} onClose={() => setAdding(null)} onReady={added} /> : null}
        <ClientsWeek
          monday={monday}
          now={now}
          calls={calls}
          clients={clients}
          calendar={calendar}
          connectHref={admin ? null : callsCalendarsHref(false)}
          weeks={weeks}
          onWeek={setMonday}
          onPlan={(day) => setPlanning({ contactId: null, day: day ?? null })}
          onOpenPlanned={(call) => setPlanning({ call })}
          clientHref={clientHref}
        />
        <ClientRows
          clients={shown}
          total={clients.length}
          timesFor={timesFor}
          checking={checking}
          admin={admin}
          filter={activeGap ? (CLIENT_GAPS.find(([id]) => id === activeGap)?.[1] ?? null) : null}
          onClearFilter={() => setGap(null)}
          onPlan={(contactId) => setPlanning({ contactId, day: null })}
          actions={
            <>
              <button type="button" data-tour="clients-add-many" onClick={() => setAdding("many")} className={buttonClass("quiet", "small", "scroll-mt-20")}>
                Add many
              </button>
              <button type="button" data-tour="clients-add" onClick={() => setAdding("one")} className={buttonClass("main", "small", "scroll-mt-20")}>
                <Plus className="size-4" aria-hidden />
                Add client
              </button>
            </>
          }
        />
      </ContentWithRailMain>
      <ContentWithRailAside className="lg:top-[4.75rem]">
        <ClientsRail clients={clients} gapCounts={gapCounts} checking={checking} gap={activeGap} onGap={setGap} authHeaders={authHeaders} />
      </ContentWithRailAside>

      {planning ? (
        <PlanCallDialog
          target={planning}
          clients={clients}
          calls={calls}
          now={now}
          authHeaders={authHeaders}
          clientHref={clientHref}
          onClose={() => setPlanning(null)}
          onSaved={callSaved}
        />
      ) : null}
    </ContentWithRail>
  );
}
