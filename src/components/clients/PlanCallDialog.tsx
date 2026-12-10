"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { errorMessage, Field, readError } from "@/components/clients/AddClientComposer";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { callEnd, suggestCallTime, type ClientCall } from "@/lib/clientRoster/calls";
import type { RosterClientRow } from "@/lib/clientRoster/load";

const LENGTHS = [30, 45, 60, 90, 120];
const two = (n: number) => String(n).padStart(2, "0");
const dateValue = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const timeValue = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;

/** A ready-filled Google Calendar event, so the coach can add their client and send it themselves. */
function googleCalendarHref(name: string, start: Date, end: Date, email: string | null): string {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const params = new URLSearchParams({ action: "TEMPLATE", text: `Coaching call with ${name}`, dates: `${stamp(start)}/${stamp(end)}` });
  if (email) params.set("add", email);
  return `https://calendar.google.com/calendar/render?${params}`;
}

export type PlanTarget = { call: ClientCall } | { contactId: string | null; day: Date | null };

/** Plan a client call, or move or remove one planned earlier. */
export function PlanCallDialog({
  target,
  clients,
  calls,
  now,
  authHeaders,
  clientHref,
  onClose,
  onSaved,
}: {
  target: PlanTarget;
  clients: RosterClientRow[];
  calls: ClientCall[];
  now: Date;
  authHeaders: () => Promise<Record<string, string> | null>;
  clientHref: (contactId: string) => string;
  onClose: () => void;
  /** The call as it is now, or null once it's removed. */
  onSaved: (next: ClientCall | null, before: ClientCall | null) => void;
}) {
  const existing = "call" in target ? target.call : null;
  const day = "day" in target ? target.day : null;
  const startFor = (id: string) => {
    if (existing) return new Date(existing.startsAt);
    const suggested = suggestCallTime(calls, id, now);
    if (!day) return suggested;
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), suggested.getHours(), suggested.getMinutes());
  };

  const [contactId, setContactId] = useState(existing?.contactId ?? ("contactId" in target ? target.contactId : null) ?? (clients.length === 1 ? clients[0].id : ""));
  const [date, setDate] = useState(() => dateValue(startFor(contactId)));
  const [time, setTime] = useState(() => timeValue(startFor(contactId)));
  const [length, setLength] = useState(() => (existing ? Math.round((callEnd(existing) - Date.parse(existing.startsAt)) / 60_000) : 60));
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const client = clients.find((row) => row.id === contactId) ?? null;
  const start = new Date(`${date}T${time}`);
  const end = new Date(start.getTime() + length * 60_000);
  const timed = !Number.isNaN(start.getTime());

  function pickClient(id: string) {
    setContactId(id);
    const at = startFor(id);
    setDate(dateValue(at));
    setTime(timeValue(at));
  }

  async function send(method: "POST" | "PATCH" | "DELETE", body?: object): Promise<Response> {
    const headers = await authHeaders();
    if (!headers) throw new Error("Sign in again, then retry.");
    const base = `/api/coach/contacts/${encodeURIComponent(contactId)}/sessions`;
    const res = await fetch(existing ? `${base}/${encodeURIComponent(existing.id)}` : base, {
      method,
      headers: { ...headers, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(await readError(res, "That didn't save. Try again."));
    return res;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!client) return setError("Pick a client.");
    if (!timed) return setError("Pick a day and a time.");
    setBusy("save");
    try {
      const times = { startsAt: start.toISOString(), endsAt: end.toISOString() };
      const res = await send(existing ? "PATCH" : "POST", times);
      const { session } = (await res.json()) as { session: { id: string } };
      onSaved({ id: session.id, contactId, ...times, source: "planned", hasNotes: existing?.hasNotes ?? false }, existing);
    } catch (err) {
      setError(errorMessage(err, "That didn't save. Try again."));
      setBusy(null);
    }
  }

  async function remove() {
    setError(null);
    setBusy("remove");
    try {
      await send("DELETE");
      onSaved(null, existing);
    } catch (err) {
      setError(errorMessage(err, "That didn't come off. Try again."));
      setBusy(null);
    }
  }

  return (
    <Modal open glass onClose={onClose} busy={busy !== null} title={existing ? `Call with ${client?.full_name ?? "your client"}` : "Plan a call"} maxWidthClassName="max-w-lg" overlayClassName="z-[80]">
      <form onSubmit={save} className="space-y-5 px-10 pb-9 pt-4">
        {existing ? null : (
          <Field label="Client" htmlFor="plan-call-client">
            <select id="plan-call-client" value={contactId} onChange={(e) => pickClient(e.target.value)} className={fieldClass("select")}>
              {contactId ? null : <option value="">Pick a client</option>}
              {clients.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.full_name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_7.5rem_7.5rem]">
          <div className="max-sm:col-span-2">
            <Field label="Day" htmlFor="plan-call-day">
              <input id="plan-call-day" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass("input")} />
            </Field>
          </div>
          <Field label="Time" htmlFor="plan-call-time">
            <input id="plan-call-time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass("input")} />
          </Field>
          <Field label="Length" htmlFor="plan-call-length">
            <select id="plan-call-length" value={length} onChange={(e) => setLength(Number(e.target.value))} className={fieldClass("select")}>
              {[...new Set([...LENGTHS, length])].sort((a, b) => a - b).map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} min
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p className="text-ui text-slate-600">
          This only saves it here. Your client doesn&apos;t get an invite.
          {existing && client && timed ? (
            <>
              {" "}
              <a href={googleCalendarHref(client.full_name, start, end, client.email)} target="_blank" rel="noreferrer" className="font-medium text-[#0c5290] hover:underline">
                Put it in Google Calendar
              </a>
            </>
          ) : null}
        </p>
        {error ? (
          <p role="alert" className="text-ui text-rose-700">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy !== null} className={buttonClass("main")}>
            {busy === "save" ? "Saving…" : existing ? "Save" : "Plan call"}
          </button>
          {existing ? (
            <>
              <button type="button" disabled={busy !== null} onClick={() => void remove()} className={buttonClass("second")}>
                {busy === "remove" ? "Removing…" : "Remove call"}
              </button>
              <Link href={clientHref(existing.contactId)} className={buttonClass("quiet", "normal", "ml-auto")}>
                Open client
              </Link>
            </>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
