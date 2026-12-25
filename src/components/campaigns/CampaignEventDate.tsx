"use client";

import { useId, useState } from "react";
import { CalendarClock } from "lucide-react";
import { fieldClass } from "@/components/ui/Field";
import {
  DEFAULT_CAMPAIGN_TZ,
  fromDateTimeLocal,
  timeZoneName,
  toDateTimeLocal,
} from "@/lib/campaigns/scheduledStart";
import { waitEventSide } from "@/lib/unipile/campaignStepTypes";
import { campaignEventFrom, eventIsOver, type TimedStep } from "@/lib/unipile/eventWait";

/** The date a campaign's reminders and follow-ups are timed from, at the top of its steps. */
export function CampaignEventDate({
  steps,
  eventAt,
  timeZone,
  onSave,
}: {
  steps: TimedStep[];
  eventAt: string | null;
  timeZone: string | null;
  onSave: (iso: string) => void;
}) {
  const inputId = useId();
  const zone = timeZone || DEFAULT_CAMPAIGN_TZ;
  const saved = eventAt ? toDateTimeLocal(new Date(eventAt), zone) : "";
  const [draft, setDraft] = useState(saved);
  // The saved date changed (a save came back, or was refused): show it.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setDraft(saved);
  }
  const [inPast, setInPast] = useState(false);
  const [now] = useState(() => Date.now());
  const event = campaignEventFrom({ event_at: eventAt, timezone: zone });
  const over = event != null && eventIsOver(steps, event, new Date(now));
  const started = event != null && event.at.getTime() <= now;
  const hasAfter = steps.some((s) => s.step_type === "wait" && waitEventSide(s.config) === "after");

  function commit() {
    if (!draft || draft === saved) return;
    const at = fromDateTimeLocal(draft, zone);
    const past = eventIsOver(steps, { at, timeZone: zone }, new Date());
    setInPast(past);
    if (!past) onSave(at.toISOString());
  }

  return (
    <div
      className={`mb-3 rounded-lg border px-4 py-3 ${
        eventAt && !over ? "border-slate-200 bg-white" : "border-amber-200 bg-amber-50"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <CalendarClock className="h-4 w-4 shrink-0 text-[#0c5290]" aria-hidden />
        <label htmlFor={inputId} className="text-sm font-semibold text-slate-900">
          Webinar or event date
        </label>
        <input
          id={inputId}
          type="datetime-local"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setInPast(false);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
          className={fieldClass("input", "normal", "w-auto")}
        />
        <span className="text-xs text-slate-500">{timeZoneName(zone)}</span>
      </div>
      <p className={`mt-2 text-xs leading-snug ${inPast ? "text-rose-700" : "text-slate-600"}`}>
        {inPast
          ? "Pick a date that hasn't passed yet."
          : !eventAt
            ? "Set the date your steps are timed from. They don't go out until you do."
            : over
              ? "This date has passed. Set a new one for your next event."
              : started
                ? "This date has passed, but follow-ups are still to come. Change it and they move to the new date. For a new event, duplicate this campaign instead."
                : "If the date moves, change it here. Everyone still waiting moves with it, and nobody gets the same message twice."}
        {hasAfter && !inPast && !over && !started ? " \u201cAfter the date\u201d counts from the start time." : ""}
      </p>
    </div>
  );
}
