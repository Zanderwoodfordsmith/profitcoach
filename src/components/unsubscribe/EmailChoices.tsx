"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { EMAIL_TOPIC_COPY, EMAIL_TOPICS, type EmailTopic } from "@/lib/email/emailTopics";

/** Stop everything in one press, or pick from the list. */
export function EmailChoices({
  token,
  email,
  coachName,
  initialOptedOut,
}: {
  token: string;
  email: string;
  coachName: string;
  initialOptedOut: EmailTopic[];
}) {
  const [saved, setSaved] = useState(initialOptedOut);
  const [off, setOff] = useState(initialOptedOut);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allOff = saved.length === EMAIL_TOPICS.length;
  const changed = EMAIL_TOPICS.some((t) => off.includes(t) !== saved.includes(t));

  async function save(optedOut: EmailTopic[]) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/email-preferences/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optedOut }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { optedOut?: EmailTopic[]; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !body?.optedOut) {
      setError(body?.error ?? "That didn't save. Check your connection and try again.");
      return;
    }
    setSaved(body.optedOut);
    setOff(body.optedOut);
    setDone(true);
  }

  return (
    <div className={cardClass("plain", "w-full max-w-md p-6 sm:p-8")}>
      <h1 className="text-xl font-semibold text-slate-900">
        {allOff ? "You're unsubscribed" : `Emails from ${coachName}`}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {allOff ? (
          <>
            {coachName} won&apos;t send any more automatic emails to <span className="inline-block max-w-full break-words font-medium text-slate-900">{email}</span>.
          </>
        ) : (
          <>
            Choose what we send to <span className="inline-block max-w-full break-words font-medium text-slate-900">{email}</span>.
          </>
        )}
      </p>

      {allOff ? null : (
        <button type="button" disabled={busy} onClick={() => void save([...EMAIL_TOPICS])} className={buttonClass("main", "normal", "mt-6 w-full justify-center")}>
          Stop all emails
        </button>
      )}

      <fieldset className="mt-6 border-t border-slate-200 pt-5" disabled={busy}>
        <legend className="sr-only">Emails you get</legend>
        <p className="text-sm font-medium text-slate-900">{allOff ? "Changed your mind? Tick what you want." : "Or keep only the ones you want"}</p>
        <div className="mt-3 space-y-3">
          {EMAIL_TOPICS.map((topic) => (
            <label key={topic} className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={!off.includes(topic)}
                onChange={(e) => {
                  setDone(false);
                  setOff(e.target.checked ? off.filter((t) => t !== topic) : [...off, topic]);
                }}
              />
              <span>
                <span className="block text-sm font-medium text-slate-900">{EMAIL_TOPIC_COPY[topic].label}</span>
                <span className="block text-sm text-slate-500">{EMAIL_TOPIC_COPY[topic].detail}</span>
              </span>
            </label>
          ))}
        </div>
        <button type="button" disabled={busy || !changed} onClick={() => void save(off)} className={buttonClass("second", "normal", "mt-5 w-full justify-center")}>
          Save my choices
        </button>
      </fieldset>

      <p className="mt-3 min-h-5 text-center text-sm" aria-live="polite">
        {error ? (
          <span className="text-rose-600">{error}</span>
        ) : busy ? (
          <span className="text-slate-500">Saving…</span>
        ) : done ? (
          <span className="text-green-700">Saved</span>
        ) : null}
      </p>
      <p className="text-xs leading-relaxed text-slate-500">
        If you book a call, you still get the emails about that call.
      </p>
    </div>
  );
}
