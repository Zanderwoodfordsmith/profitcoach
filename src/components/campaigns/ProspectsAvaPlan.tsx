"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { campaignsHubViewForPath } from "@/lib/campaigns/hubView";
import { ChevronDown } from "lucide-react";

import { ListPlan } from "@/components/practice/ListPlan";
import { fieldClass } from "@/components/ui/Field";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import type { ActivityItem } from "@/lib/launch/jobActivity";

type Released = ActivityItem & { imported: { label: string; list: string; count: number | null }[] };
type ListsData = { admin: boolean; coachFirst: string | null; waiting: ActivityItem | null; released: Released | null };

/** Right under the top bar, edge to edge like it (the page's gap and the main column's padding cancelled). */
const FLUSH = "relative z-20 -mx-4 -mt-3 shrink-0 border-b px-4 md:-mx-8 md:px-8";

function noteFor(first: string): string {
  return `Hi ${first}, we've built your lead lists. They're coming into Contacts now, one at a time, each marked New. Have a look, and message us here if anyone looks wrong.`;
}

/**
 * Ava's list plan, checked and released where the lists live (job 322, 29 Nov).
 * BCA viewing a coach's Prospects sees a slim bar when Ava has lists waiting;
 * open it to change, check or import them. Importing marks each list New for
 * the coach and puts BCA's note in their Prospects chat. Coaches never see it.
 */
export function ProspectsAvaPlan() {
  const { impersonatingCoachId } = useImpersonation();
  const onProspects = campaignsHubViewForPath(usePathname()) === "pool";
  const [data, setData] = useState<ListsData | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showMessage, setShowMessage] = useState(false);

  const fetchLists = useCallback(async (): Promise<ListsData | null> => {
    if (!impersonatingCoachId) return null;
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) return null;
    const res = await fetch("/api/coach/practice/lists", { headers }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as ListsData | null;
    return res?.ok && body ? body : null;
  }, [impersonatingCoachId]);

  const load = useCallback(async () => {
    const next = await fetchLists();
    if (next) setData(next);
  }, [fetchLists]);

  useEffect(() => {
    let alive = true;
    void fetchLists().then((next) => {
      if (alive && next) setData(next);
    });
    return () => {
      alive = false;
    };
  }, [fetchLists]);

  const waiting = data?.admin ? data.waiting : null;
  // Nothing waiting: BCA still sees the last plan that came in, with what was checked (Zander, 30 Nov).
  const released = data?.admin ? data.released : null;
  if (!onProspects || !impersonatingCoachId || (!waiting && !released && !note)) return null;
  const first = data?.coachFirst || "the coach";
  const text = message ?? noteFor(first);

  async function act(body: Record<string, unknown>, done: string): Promise<boolean> {
    setBusy(true);
    setNote(null);
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    const res = await fetch("/api/admin/launch/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(headers ?? {}) },
      body: JSON.stringify({ coachId: impersonatingCoachId, ...body }),
    }).catch(() => null);
    const json = ((await res?.json().catch(() => null)) ?? null) as { error?: string; throttled?: boolean } | null;
    const err = res?.ok ? null : (json?.error ?? "Something went wrong. Try again.");
    setBusy(false);
    setNote(
      err ??
        (json?.throttled
          ? "LinkedIn asked us to slow down part way. Lists it didn't reach keep their last check. Press Check lists again in an hour."
          : done)
    );
    await load();
    return !err;
  }

  if (!waiting && released) {
    return (
      <div className={`${FLUSH} border-slate-200 bg-slate-50`}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center gap-3 py-2 text-left"
        >
          <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
          <span className="min-w-0 flex-1 text-ui text-slate-900">
            <span className="font-medium">Ava&apos;s lists for {first}, imported</span>
            <span className="text-slate-600"> · only BCA sees this</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-ui font-medium text-sky-700">
            {open ? "Hide" : "See them"}
            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </span>
        </button>
        {open ? (
          <div className="-mx-4 max-h-[60vh] space-y-5 overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 md:-mx-8 md:px-8">
            {note ? (
              <p className="text-ui text-slate-700" role="status">
                {note}
              </p>
            ) : null}
            <ListPlan item={released} busy={false} readOnly imported={released.imported} />
          </div>
        ) : null}
      </div>
    );
  }

  if (!waiting) {
    return (
      <div className={`${FLUSH} border-emerald-200 bg-emerald-50 py-2 text-sm text-emerald-900`} role="status">
        {note}
      </div>
    );
  }

  return (
    <div className={`${FLUSH} border-amber-200 bg-amber-50`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 py-2 text-left"
      >
        <span className="size-2 shrink-0 rounded-full bg-amber-400" aria-hidden />
        <span className="min-w-0 flex-1 text-ui text-slate-900">
          <span className="font-medium">Ava&apos;s lists for {first}, not imported</span>
          <span className="text-slate-600"> · only BCA sees this</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-ui font-medium text-sky-700">
          {open ? "Hide" : "Check them"}
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      {open ? (
        <div className="-mx-4 max-h-[60vh] space-y-5 overflow-y-auto border-t border-amber-200 bg-white px-4 py-4 md:-mx-8 md:px-8">
          {note ? (
            <p className="text-ui text-slate-700" role="status">
              {note}
            </p>
          ) : null}
          {/* One folded line, so the lists start near the top (Zander, 30 Nov). */}
          <div className="max-w-[68ch]">
            <button
              type="button"
              onClick={() => setShowMessage((v) => !v)}
              aria-expanded={showMessage}
              className="flex w-full min-w-0 items-center gap-2 text-left text-ui"
            >
              <span className="shrink-0 font-medium text-slate-900">Message to {first} when you import:</span>
              <span className="min-w-0 flex-1 truncate text-slate-500">{text.trim() || "nothing"}</span>
              <ChevronDown className={`size-4 shrink-0 text-slate-500 transition-transform ${showMessage ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {showMessage ? (
              <label className="mt-2 block">
                <span className="block text-caption text-slate-500">Goes in their Support chat about Prospects, and by email. Leave it empty to send nothing.</span>
                <textarea value={text} onChange={(e) => setMessage(e.target.value)} rows={3} className={fieldClass("textarea", "normal", "mt-1.5 w-full")} />
              </label>
            ) : null}
          </div>
          <ListPlan
            item={waiting}
            busy={busy}
            onReplan={(replan) => act({ action: "draft_searches", text: replan }, "Ava is planning the lists again. They show here when she's done.")}
            onImport={(picks) =>
              act(
                { action: "import", id: waiting.id, picks, text },
                `Importing. Each list comes into ${first}'s Prospects one at a time, marked New${text.trim() ? ", and your message went to their Prospects chat" : ""}.`
              )
            }
            onEdit={(searchIds, edit) => act({ action: "edit_search", id: waiting.id, searchIds, ...edit }, "Saved. LinkedIn counted it again and Ava checked 30 people from it.")}
            onSize={() => act({ action: "size_searches", id: waiting.id }, "Counted and checked. Lists with the most good people are now at the top. A ≈ means BCA's LinkedIn counted it, so it's rough.")}
          />
        </div>
      ) : null}
    </div>
  );
}
