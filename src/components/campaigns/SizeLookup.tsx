"use client";

import { Loader2, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { lookAgainFrom, sizeLookupProgress, type SizeLookup } from "@/lib/pool/companySizes";

/**
 * Finding the company sizes we don't know: the coach's connections are read
 * again on their own Sales Navigator, one size at a time.
 */

const PATH = "/api/coach/pool/company-sizes";
const POLL_MS = 5_000;

const day = (date: string | Date) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

async function call(method: "GET" | "POST"): Promise<SizeLookup> {
  const headers = await getCoachAuthHeaders();
  if (!headers) throw new Error("Please sign in again.");
  const res = await fetch(PATH, { method, headers });
  const body = (await res.json().catch(() => null)) as (SizeLookup & { error?: string }) | null;
  if (!res.ok || !body) throw new Error(body?.error ?? "That didn't work. Please try again.");
  return body;
}

export type SizeLookupState = ReturnType<typeof useSizeLookup>;

/** `onEnded` gets the time the last look-up ended: when one ends, and once when the page opens. */
export function useSizeLookup(onEnded: (at: string) => void) {
  const [status, setStatus] = useState<SizeLookup | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = Boolean(status?.running);

  useEffect(() => {
    let cancelled = false;
    const look = async () => {
      // A missed look doesn't matter: the next one catches up.
      const next = await call("GET").catch(() => null);
      if (cancelled || !next) return;
      setStatus(next);
      if (!running && !next.running && next.last) onEnded(next.last.at);
    };
    if (!running) void look();
    const timer = running ? window.setInterval(() => void look(), POLL_MS) : undefined;
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [running, onEnded]);

  const start = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      setStatus(await call("POST"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't start. Please try again.");
    } finally {
      setStarting(false);
    }
  }, []);

  return { status, starting, error, start };
}

/** How far it's got, under the chart, for when the card is closed. */
export function SizeLookupLine({ lookup }: { lookup: SizeLookupState }) {
  const running = lookup.status?.running;
  if (!running) return null;
  return (
    <p className="mt-4 flex items-center gap-2 text-caption text-slate-600" aria-live="polite">
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-600 motion-reduce:animate-none" aria-hidden />
      {sizeLookupProgress(running)}
    </p>
  );
}

/** In the "Not known" card: what we can do about it. */
export function SizeLookupOffer({ lookup }: { lookup: SizeLookupState }) {
  const { status, starting, error, start } = lookup;
  if (!status) return null;
  const { running, last } = status;
  const again = lookAgainFrom(last);

  const words = running
    ? `${sizeLookupProgress(running)} You can leave this page.`
    : again
      ? `We looked these up on ${day(last!.at)}. LinkedIn had no company size for the people left. You can look again from ${day(again)}.`
      : last?.result === "done"
        ? `We last looked on ${day(last.at)}. People you've connected with since may have a size now.`
        : last?.result === "no_sales_nav"
          ? "LinkedIn said this account has no Sales Navigator, which this needs. Once you have it, try again."
          : last
            ? `The look-up on ${day(last.at)} stopped before the end. We kept any sizes it found.`
            : "LinkedIn doesn't tell us company size when you connect. We can look up all your connected owners on your Sales Navigator. Nothing is sent to them.";

  return (
    <div className="border-t border-slate-100 px-4 py-3">
      <p className="text-caption text-slate-600" aria-live="polite">
        {words}
      </p>
      {error ? <p className="mt-1.5 text-caption text-rose-700">{error}</p> : null}
      {running || again ? null : (
        <button type="button" onClick={() => void start()} disabled={starting} className={buttonClass("second", "small", "mt-2.5 w-full")}>
          {starting ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Search className="h-3.5 w-3.5" aria-hidden />}
          {starting ? "Starting..." : last?.result === "done" ? "Look again" : last ? "Try again" : "Find their company sizes"}
        </button>
      )}
    </div>
  );
}
