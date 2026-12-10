"use client";

import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ClientAvatar } from "@/components/clients/clientBits";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { ConnectGateIcon, ConnectNudge } from "@/components/ui/ConnectGate";
import { callEnd, weekStart, type ClientCall } from "@/lib/clientRoster/calls";
import type { RosterClientRow } from "@/lib/clientRoster/load";
import { formatShortTime } from "@/lib/formatShortDate";

const ARROW =
  "inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30";

const dayName = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const fullDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

/** "7 to 13 Dec", or "28 Dec to 3 Jan". */
function weekLabel(monday: Date, sunday: Date): string {
  return monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()} to ${dayMonth.format(sunday)}`
    : `${dayMonth.format(monday)} to ${dayMonth.format(sunday)}`;
}

export type CalendarState = "loading" | "on" | "off" | "failed";

/** The week's client calls, a column a day. Click a day to plan one, or a planned call to move it. */
export function ClientsWeek({
  monday,
  now,
  calls,
  clients,
  calendar,
  connectHref,
  weeks,
  onWeek,
  onPlan,
  onOpenPlanned,
  clientHref,
}: {
  monday: Date;
  now: Date;
  calls: ClientCall[];
  clients: RosterClientRow[];
  calendar: CalendarState;
  /** Where the coach connects a calendar; null when an admin is looking. */
  connectHref: string | null;
  /** The first and last Monday there are calls loaded for. */
  weeks: { first: Date; last: Date };
  onWeek: (monday: Date) => void;
  onPlan: (day?: Date) => void;
  onOpenPlanned: (call: ClientCall) => void;
  clientHref: (contactId: string) => string;
}) {
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const byDay = days.map((day) => calls.filter((call) => new Date(call.startsAt).toDateString() === day.toDateString()));
  // Weekends only show when there's something on them, or it's one now.
  const shown = days
    .map((day, i) => ({ day, calls: byDay[i] }))
    .filter(({ day, calls: own }, i) => i < 5 || own.length > 0 || day.getTime() === today.getTime());
  const count = byDay.flat().length;
  const thisWeek = monday.getTime() === weekStart(now).getTime();
  const step = (by: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + by * 7);
  const nameOf = new Map(clients.map((client) => [client.id, client]));

  return (
    <section data-tour="clients-week" aria-label="Client calls this week" className={cardClass("plain", "@container overflow-hidden")}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 px-5 py-3">
        <h2 className="text-ui font-semibold text-slate-900">{thisWeek ? "This week" : "Week of"}</h2>
        <span className="text-ui tabular-nums text-slate-500">{weekLabel(days[0], days[6])}</span>
        <div className="ml-auto flex items-center gap-1">
          {thisWeek ? null : (
            <button type="button" onClick={() => onWeek(weekStart(now))} className={buttonClass("quiet", "small")}>
              This week
            </button>
          )}
          <button type="button" aria-label="Week before" disabled={monday <= weeks.first} onClick={() => onWeek(step(-1))} className={ARROW}>
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button type="button" aria-label="Week after" disabled={monday >= weeks.last} onClick={() => onWeek(step(1))} className={ARROW}>
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button type="button" onClick={() => onPlan()} className={buttonClass("second", "small", "ml-1")}>
            Plan a call
          </button>
        </div>
      </div>

      <ol
        className="grid grid-cols-1 border-t border-slate-200 @lg:grid-cols-(--week)"
        style={{ "--week": `repeat(${shown.length}, minmax(0, 1fr))` } as React.CSSProperties}
      >
        {shown.map(({ day, calls: own }) => {
          const isToday = day.getTime() === today.getTime();
          const past = day < today;
          return (
            <li
              key={day.getTime()}
              className={`group/day flex min-w-0 gap-3 border-slate-100 px-5 py-2.5 not-first:border-t ${count ? "@lg:min-h-34" : "@lg:min-h-26"} @lg:flex-col @lg:gap-2 @lg:px-2 @lg:py-2.5 @lg:not-first:border-t-0 @lg:not-first:border-l ${
                own.length || isToday ? "" : "@max-lg:hidden"
              } ${isToday ? "bg-sky-50/70" : ""}`}
            >
              <p className={`w-12 shrink-0 text-caption @max-lg:pt-1.5 @lg:w-auto @lg:px-1 ${isToday ? "font-semibold text-[#0c5290]" : past ? "text-slate-500" : "text-slate-700"}`}>
                {dayName.format(day)} <span className="tabular-nums">{day.getDate()}</span>
              </p>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {own.map((call) => {
                  const client = nameOf.get(call.contactId);
                  if (!client) return null;
                  const over = callEnd(call) <= now.getTime();
                  const look = `flex w-full min-w-0 gap-x-3 gap-y-1 rounded-md @max-lg:items-center @lg:flex-col px-2 py-1.5 text-left transition-colors ${
                    over ? "bg-slate-100 hover:bg-slate-200/70" : "bg-sky-100 hover:bg-sky-200/70"
                  }`;
                  const inside = (
                    <>
                      <span className={`shrink-0 text-caption tabular-nums @max-lg:w-14 ${over ? "text-slate-600" : "text-[#0c5290]"}`}>{formatShortTime(call.startsAt)}</span>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <ClientAvatar name={client.full_name} photoUrl={client.photo_url} size="crumb" />
                        <span className="truncate text-caption font-medium text-slate-900">{client.full_name}</span>
                      </span>
                    </>
                  );
                  return call.source === "planned" && !over ? (
                    <button key={call.id} type="button" onClick={() => onOpenPlanned(call)} title={`Move or remove the call with ${client.full_name}`} className={look}>
                      {inside}
                    </button>
                  ) : (
                    <Link key={call.id} href={clientHref(client.id)} title={`Open ${client.full_name}`} className={look}>
                      {inside}
                    </Link>
                  );
                })}
                {isToday && !own.length ? <p className="pt-1.5 text-caption text-slate-500 @lg:hidden">No client calls</p> : null}
                {past ? null : (
                  <button
                    type="button"
                    aria-label={`Plan a call on ${fullDay.format(day)}`}
                    onClick={() => onPlan(day)}
                    className={`flex min-h-8 flex-1 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-[#0c5290] focus-visible:opacity-100 group-hover/day:opacity-100 @max-lg:hidden ${own.length ? "opacity-0" : ""}`}
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {calendar === "off" && connectHref ? (
        <div className="border-t border-slate-200 p-3">
          <ConnectNudge
            dismissKey="clients-calendar-nudge-dismissed"
            icon={
              <ConnectGateIcon>
                <CalendarDays className="h-4 w-4" strokeWidth={2} />
              </ConnectGateIcon>
            }
            title="Connect your calendar"
            description="Calls with your clients then show here by themselves."
            action={{ label: "Connect calendar", href: connectHref }}
            details="We look for your client's full name in the title, or their email on the invite. Nothing else in your calendar shows here."
          />
        </div>
      ) : (
        <p className="border-t border-slate-100 px-5 py-2.5 text-caption text-slate-500">
          {calendar === "loading"
            ? "Checking the calendar for client calls…"
            : calendar === "failed"
              ? "The calendar didn't load, so only calls planned here show. Refresh to try again."
              : calendar === "off"
                ? "No calendar connected yet, so only calls planned here show."
                : count
                  ? `${count} client ${count === 1 ? "call" : "calls"} ${thisWeek ? "this week" : "that week"}`
                  : "No client calls. Put a client's full name or email on the calendar event and it shows here by itself."}
        </p>
      )}
    </section>
  );
}
