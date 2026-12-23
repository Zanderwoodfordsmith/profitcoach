"use client";

import { useCallback, useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";

type SenderState = {
  emailAccount: string | null;
  callName: string;
};

/**
 * Lead magnet settings (job 214): who emails people after they take the
 * BOSS Score or BOSS Pro. The app always sends, from the coach's own email.
 */
export function LeadMagnetSettingsButton({
  impersonatingCoachId,
  prefix,
}: {
  impersonatingCoachId: string | null;
  prefix: "/coach" | "/admin";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-tour="magnets-settings" onClick={() => setOpen(true)} className={buttonClass("second", "small")}>
        <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" strokeWidth={2.25} aria-hidden />
        Settings
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Lead magnet settings"
        subtitle="These apply to every lead magnet."
        maxWidthClassName="max-w-lg"
      >
        {open ? <ScorecardEmailSender impersonatingCoachId={impersonatingCoachId} prefix={prefix} /> : null}
      </Modal>
    </>
  );
}

function ScorecardEmailSender({
  impersonatingCoachId,
  prefix,
}: {
  impersonatingCoachId: string | null;
  prefix: "/coach" | "/admin";
}) {
  const [state, setState] = useState<SenderState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) return;
    const res = await fetch("/api/coach/scorecard-email-sender", { headers });
    if (res.ok) setState((await res.json()) as SenderState);
    else setError("Could not load your settings.");
  }, [impersonatingCoachId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!state) {
    return <p className="px-5 py-4 text-sm text-slate-500">{error ?? "Loading…"}</p>;
  }

  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      <h3 className="text-sm font-semibold text-slate-900">Who emails people after they take one?</h3>
      <p className="text-sm text-slate-600">
        {state.emailAccount
          ? `This app sends their report straight away, then the follow-ups in each lead magnet's Sequences tab, from ${state.emailAccount}. Each email offers your ${state.callName}. The emails stop when they book or reply.`
          : "This app sends their report straight away from our support address, in your name. Connect your email so the report and the follow-ups come from you."}
      </p>
      {!state.emailAccount ? (
        <a
          href={`${prefix}/settings?tab=integrations`}
          className="w-fit text-sm font-medium text-[#0c5290] hover:underline"
        >
          Connect your email
        </a>
      ) : null}
      <p className="text-xs text-slate-500">
        The call is named after your booking calendar.{" "}
        <a
          href={`${prefix}/calls?tab=settings&calendar=discovery`}
          className="font-medium text-[#0c5290] hover:underline"
        >
          Rename it
        </a>
      </p>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </div>
  );
}
