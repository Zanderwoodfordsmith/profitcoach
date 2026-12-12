"use client";

import { ChevronDown, FileText, Phone, Video } from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
import { SupportTicketBookCall } from "@/components/support/SupportTicketBookCall";
import type { CoachCall } from "@/lib/support/coachCalls";
import { buttonClass } from "@/components/ui/Button";
import { supabaseClient } from "@/lib/supabaseClient";

type Loaded = { calls: CoachCall[]; calendarsRead: boolean; loadedAt: number };

const PAST_SHOWN = 5;

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(thisYear ? {} : { year: "numeric" }),
    timeZone: "Europe/London",
  });
}

function timeLabel(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" })
    .replace(":00", "")
    .replace(" ", "");
}

function CallRow({ call, coming }: { call: CoachCall; coming: boolean }) {
  const isNotes = call.link?.startsWith("/");
  return (
    <li className="flex min-h-9 items-center gap-2 py-1.5 text-xs">
      <span className="shrink-0 font-medium text-slate-900">
        {dayLabel(call.startsAt)}
        {call.dayOnly ? "" : `, ${timeLabel(call.startsAt)}`}
      </span>
      <span className="min-w-0 flex-1 truncate text-slate-500">
        {call.label}
        {coming && call.reply === "yes" ? <span className="text-emerald-700">{call.label ? " · " : ""}Accepted</span> : null}
        {coming && call.reply === "no" ? <span className="text-rose-700">{call.label ? " · " : ""}Declined</span> : null}
      </span>
      {call.link ? (
        <a
          href={call.link}
          target="_blank"
          rel="noopener noreferrer"
          title={isNotes ? "Open the notes" : "Watch the recording"}
          aria-label={isNotes ? "Open the notes" : "Watch the recording"}
          className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-sky-700 hover:bg-sky-50"
        >
          {isNotes ? <FileText className="h-4 w-4" aria-hidden /> : <Video className="h-4 w-4" aria-hidden />}
        </a>
      ) : null}
      {call.hosts.length ? (
        <span className="flex shrink-0 -space-x-1.5" title={`With ${call.hosts.map((h) => h.name).join(" and ")}`}>
          {call.hosts.map((h) =>
            h.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={h.name} src={h.avatarUrl} alt={h.name} referrerPolicy="no-referrer" className="h-6 w-6 rounded-full object-cover ring-2 ring-white" />
            ) : (
              <span key={h.name} className="grid h-6 w-6 place-items-center rounded-full bg-slate-200 text-caption font-semibold text-slate-700 ring-2 ring-white">
                {h.name[0]}
              </span>
            )
          )}
        </span>
      ) : null}
    </li>
  );
}

/** Calls with this coach, coming and past (12 Dec). Book a call opens under Coming up. */
export function SupportTicketCalls(props: Omit<ComponentProps<typeof SupportTicketBookCall>, "open" | "onOpenChange">) {
  const { ticketId, onBooked } = props;
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [booking, setBooking] = useState(false);
  const [pastOpen, setPastOpen] = useState(true);
  const [allPast, setAllPast] = useState(false);
  const [bookedCount, setBookedCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      const res = session?.access_token
        ? await fetch(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}/calls${bookedCount ? "?fresh=1" : ""}`, {
            headers: { Authorization: `Bearer ${session.access_token}` },
          }).catch(() => null)
        : null;
      const body = res?.ok ? ((await res.json().catch(() => null)) as Omit<Loaded, "loadedAt"> | null) : null;
      if (cancelled) return;
      setFailed(!body);
      if (body) setLoaded({ ...body, loadedAt: Date.now() });
    })();
    return () => {
      cancelled = true;
    };
  }, [ticketId, bookedCount]);

  const now = loaded?.loadedAt ?? 0;
  const calls = loaded?.calls ?? [];
  const coming = calls.filter((c) => Date.parse(c.endsAt ?? c.startsAt) >= now).reverse();
  const past = calls.filter((c) => Date.parse(c.endsAt ?? c.startsAt) < now);
  const next = coming[0];
  const summary = next
    ? `${dayLabel(next.startsAt)}${next.dayOnly ? "" : `, ${timeLabel(next.startsAt)}`}`
    : loaded
      ? "None booked"
      : failed
        ? ""
        : "Checking…";
  const heading = "text-ui font-semibold text-slate-900";

  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
      >
        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Calls
        <span className={`ml-auto truncate font-medium ${next ? "text-sky-700" : "text-slate-400"}`}>{summary}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div className="border-t border-slate-200">
          <div className="px-3 pb-3 pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className={heading}>Coming up</p>
              <button
                type="button"
                aria-expanded={booking}
                onClick={() => setBooking((current) => !current)}
                className={buttonClass(booking ? "quiet" : "main", "small")}
              >
                {booking ? "Cancel" : "Book a call"}
              </button>
            </div>
            <div className={booking ? "py-3" : ""}>
              <SupportTicketBookCall
                {...props}
                open={booking}
                onOpenChange={setBooking}
                onBooked={() => {
                  setBookedCount((n) => n + 1);
                  onBooked();
                }}
              />
            </div>
            {failed ? <p className="mt-2 text-xs text-rose-700">Couldn&apos;t load calls.</p> : null}
            {!loaded && !failed ? <p className="mt-2 text-xs text-slate-500">Checking both calendars…</p> : null}
            {loaded && !loaded.calendarsRead ? (
              <p className="mt-2 text-xs text-amber-800">A calendar couldn&apos;t be read, so some calls may be missing.</p>
            ) : null}
            {coming.length ? (
              <ul className="mt-1.5">{coming.map((c) => <CallRow key={c.id} call={c} coming />)}</ul>
            ) : loaded ? (
              <p className="mt-2 text-xs text-slate-500">Nothing booked.</p>
            ) : null}
          </div>
          {past.length ? (
            <div className="border-t border-slate-100 px-3 py-3">
              <button
                type="button"
                aria-expanded={pastOpen}
                onClick={() => setPastOpen((current) => !current)}
                className="flex w-full items-center gap-1.5 text-left"
              >
                <span className={heading}>Past</span>
                <span className="text-xs tabular-nums text-slate-500">{past.length}</span>
                <ChevronDown
                  className={`ml-auto h-3.5 w-3.5 text-slate-400 transition-transform ${pastOpen ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {pastOpen ? (
                <>
                  <ul className="mt-1.5">
                    {(allPast ? past : past.slice(0, PAST_SHOWN)).map((c) => (
                      <CallRow key={c.id} call={c} coming={false} />
                    ))}
                  </ul>
                  {past.length > PAST_SHOWN && !allPast ? (
                    <button type="button" onClick={() => setAllPast(true)} className="mt-1 text-xs font-medium text-sky-700 hover:underline">
                      Show all {past.length}
                    </button>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
