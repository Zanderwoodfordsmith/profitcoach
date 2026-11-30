"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";

import type { ActivityItem } from "@/lib/launch/jobActivity";

import { ListPlan } from "./ListPlan";
import { usePractice } from "./PracticeProvider";

type Released = ActivityItem & { imported: { label: string; list: string; count: number | null }[] };
type ListsData = { admin: boolean; released: Released | null; waiting: ActivityItem | null };

/**
 * The Blueprint's Lead lists page (job 248, 21 Nov). Coaches see the lists we
 * built for them: how each one searches LinkedIn and how many people came in,
 * so it can be talked through. Ava's plan waiting for BCA is checked and
 * imported in the coach's Prospects now (job 322); this page links there.
 */
export function LeadListsPage() {
  const { authHeaders, sample, coachName } = usePractice();
  const [data, setData] = useState<ListsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const first = coachName.split(/\s+/)[0] || "the coach";

  const fetchLists = useCallback(async (): Promise<ListsData | { error: string }> => {
    const headers = await authHeaders();
    const res = await fetch("/api/coach/practice/lists", { headers: headers ?? {} }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as (ListsData & { error?: string }) | null;
    if (!res?.ok || !body) return { error: body?.error ?? "Could not load the lists." };
    return body;
  }, [authHeaders]);

  useEffect(() => {
    if (sample) return;
    let alive = true;
    void fetchLists().then((result) => {
      if (!alive) return;
      if ("error" in result) setError(result.error);
      else setData(result);
    });
    return () => {
      alive = false;
    };
  }, [fetchLists, sample]);

  if (sample) return <p className="text-read text-[var(--bp-muted)]">Your lists show here once we have built them.</p>;
  if (error) return <p className="text-sm text-rose-700">{error}</p>;
  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--bp-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading the lists…
      </p>
    );
  }

  const { waiting, released } = data;
  const coachId = waiting?.coach_id ?? released?.coach_id ?? null;

  return (
    <div className="space-y-10">
      {waiting && coachId ? (
        // Checked and imported in Prospects now, where the lists live (job 322, 29 Nov).
        <div className="bp-no-print flex max-w-[62ch] flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm leading-relaxed text-slate-800">
            Ava&apos;s lists for {first} are waiting. Check and import them in {first}&apos;s Prospects. Only BCA sees this.
          </p>
          {/* A full load, so "impersonate=" switches to this coach. */}
          <a
            href={`/coach/contacts?impersonate=${coachId}`}
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-sky-700 hover:text-sky-800"
          >
            Open Contacts
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      ) : null}

      {released ? (
        <section className="space-y-4">
                    <ListPlan item={released} busy={false} readOnly imported={released.imported} />
        </section>
      ) : !waiting ? (
        <p className="text-read text-[var(--bp-muted)]">
          We&apos;re building your lists of owners. They show here once they&apos;re in, with how we found each one on LinkedIn.
        </p>
      ) : null}
    </div>
  );
}
