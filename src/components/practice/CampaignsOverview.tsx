"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2 } from "lucide-react";

import { FOUR_CAMPAIGNS, type FourCampaign } from "@/lib/campaigns/fourCampaigns";

import { usePractice } from "./PracticeProvider";

type Counts = { running: number; paused: number; draft: number };
type CampaignsData = {
  kinds: Partial<Record<FourCampaign["kind"], Counts>>;
  vipTagged: number;
  introducersTagged: number;
  referralOff: boolean;
};

type Status = { label: string; tone: "on" | "paused" | "off" };

function statusOf(campaign: FourCampaign, data: CampaignsData): Status {
  if (campaign.kind === "referral" && data.referralOff) return { label: "Turned off for now", tone: "off" };
  const counts = data.kinds[campaign.kind];
  if (counts?.running) return { label: counts.running > 1 ? `On · ${counts.running} running` : "On", tone: "on" };
  if (counts?.paused) return { label: "Paused", tone: "paused" };
  if (counts?.draft) return { label: "Ready, not on yet", tone: "off" };
  return { label: "Not set up yet", tone: "off" };
}

function tagLine(campaign: FourCampaign, data: CampaignsData): string | null {
  const people = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "person" : "people"}`;
  if (campaign.kind === "vip") return `${people(data.vipTagged)} tagged VIP`;
  if (campaign.kind === "referral" && !data.referralOff) return `${people(data.introducersTagged)} tagged Introducer`;
  return null;
}

const TONE: Record<Status["tone"], string> = {
  on: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  paused: "bg-amber-50 text-amber-800 ring-amber-200",
  off: "bg-slate-100 text-slate-600 ring-slate-200",
};

const OPEN = "bp-no-print inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:text-sky-800";

/**
 * The Blueprint's Campaigns page (job 331, 3 Dec): the four campaigns in plain
 * words, whether each is on, and a link to Campaigns, where they run.
 */
export function CampaignsOverview() {
  const { authHeaders, sample, coachId } = usePractice();
  const [data, setData] = useState<CampaignsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sample) return;
    let alive = true;
    void (async () => {
      const headers = await authHeaders();
      const res = await fetch("/api/coach/practice/campaigns", { headers: headers ?? {} }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as (CampaignsData & { error?: string }) | null;
      if (!alive) return;
      if (!res?.ok || !body) setError(body?.error ?? "Could not load the campaigns.");
      else setData(body);
    })();
    return () => {
      alive = false;
    };
  }, [authHeaders, sample]);

  return (
    <div className="space-y-4">
      <p className="text-read max-w-[62ch] text-[var(--bp-muted)]">
        Four campaigns start conversations with owners. They run in Campaigns, where you can read every message and see who it goes to.
      </p>
      <ol className="divide-y divide-[var(--bp-rule)] overflow-hidden rounded-lg border border-[var(--bp-rule)] bg-white">
        {FOUR_CAMPAIGNS.map((campaign, index) => {
          const status = data ? statusOf(campaign, data) : null;
          const tags = data ? tagLine(campaign, data) : null;
          return (
            <li key={campaign.kind} className="flex gap-4 px-5 py-4">
              <span className="bp-num mt-0.5 w-5 shrink-0 text-sm font-semibold text-[var(--bp-sky)]">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-base font-semibold text-[var(--bp-ink)]">{campaign.name}</h3>
                  {status ? (
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[status.tone]}`}>
                      {status.label}
                    </span>
                  ) : !error && !sample ? (
                    <Loader2 className="size-3.5 animate-spin text-[var(--bp-muted)]" aria-label="Loading" />
                  ) : null}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{campaign.line}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  <span className="font-medium text-[var(--bp-ink)]">You: </span>
                  {campaign.you}
                </p>
                {tags ? <p className="bp-num mt-1.5 text-xs text-[var(--bp-muted)]">{tags}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      {coachId ? (
        // BCA looking at a coach: a full load, so "impersonate=" opens that coach's Campaigns.
        <a href={`/coach/campaigns?impersonate=${coachId}`} className={OPEN}>
          Open Campaigns
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </a>
      ) : (
        <Link href="/coach/campaigns" className={OPEN}>
          Open Campaigns
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}
