"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, CircleHelp } from "lucide-react";
import { fetchHubJson, peekHubJson } from "@/lib/getClients/cachedHubJson";
import { cardClass } from "@/components/ui/Card";
import { DEMO_PREVIEW_SSI } from "@/lib/campaigns/demoPreview";
import { BOSS_PRO_RING_TRACK } from "@/lib/bossProDialGradients";

export const SSI_PATH = "/api/coach/linkedin-outreach/ssi";

type SsiPillar = {
  id: string;
  label: string;
  score: number;
  max: number;
};

type SsiResponse = {
  available?: boolean;
  reason?: "not_connected" | "unavailable";
  message?: string;
  score?: number;
  industry_top?: number | null;
  network_top?: number | null;
  pillars?: SsiPillar[];
};

const PILLAR_META: Record<string, { color: string; info: string }> = {
  brand: {
    color: "#E65901",
    info: "Complete your profile with the customer in mind. Become a thought-leader by publishing meaningful posts.",
  },
  people: {
    color: "#827AE7",
    info: "Identify better prospects in less time using efficient search and research tools.",
  },
  engagement: {
    color: "#0A7885",
    info: "Discover and share conversation-worthy updates to create and grow relationships.",
  },
  relationships: {
    color: "#0591CD",
    info: "Strengthen your network by finding and establishing trust with decision makers.",
  },
};

function PillarInfoButton({ label, text }: { label: string; text: string }) {
  const panelId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(event: MouseEvent) {
      if (wrapRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className="inline-flex shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-m-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40 aria-expanded:bg-slate-100 aria-expanded:text-slate-700"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`${label} info`}
      >
        <CircleHelp className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </button>
      {open ? (
        <span
          id={panelId}
          role="tooltip"
          className="absolute bottom-full left-0 z-30 mb-1.5 w-64 max-w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-lg"
        >
          <span className="block text-sm font-semibold leading-snug text-slate-900">
            {label}
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-slate-800">
            {text}
          </span>
        </span>
      ) : null}
    </span>
  );
}

function SsiSpeedDial({
  score,
  compact = false,
}: {
  score: number | null;
  compact?: boolean;
}) {
  const cx = 120;
  const cy = 126;
  const r = 92;
  const stroke = 16;
  const pct = score == null ? 0 : Math.min(1, Math.max(0, score / 100));
  const track = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const length = Math.PI * r;
  const filled = `${pct * length} ${length}`;
  const label = score == null ? "—" : String(Math.round(score));

  return (
    <div
      className={`relative ${compact ? "w-[10.25rem]" : "mx-auto w-[13.5rem]"}`}
      role="img"
      aria-label={
        score == null
          ? "Social Selling Index unavailable"
          : `Social Selling Index ${Math.round(score)} of 100`
      }
    >
      <svg viewBox="0 0 240 148" className="h-auto w-full" aria-hidden>
        <path
          d={track}
          fill="none"
          stroke={BOSS_PRO_RING_TRACK}
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {pct > 0 ? (
          <path
            d={track}
            fill="none"
            stroke="#0c5290"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={filled}
          />
        ) : null}
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-col items-center">
        <p
          className={`font-semibold leading-none tabular-nums tracking-tight text-slate-900 ${
            compact ? "text-title" : "text-display"
          }`}
        >
          {label}
        </p>
        <p className="mt-1 text-caption font-medium text-slate-500">of 100</p>
      </div>
    </div>
  );
}

function SsiPillarBars({ pillars }: { pillars: SsiPillar[] }) {
  return (
    <ul className="space-y-3.5">
      {pillars.map((pillar) => {
        const max = pillar.max > 0 ? pillar.max : 25;
        const width = Math.min(100, Math.max(0, (pillar.score / max) * 100));
        const meta = PILLAR_META[pillar.id];
        const color = meta?.color ?? "#0591CD";
        return (
          // The tip sits on the whole row, not on the ?, so a short label
          // can't push it off the card's left edge (SUP-0746, as SUP-0734).
          <li key={pillar.id} className="relative">
            <div className="mb-1.5 flex min-w-0 items-center gap-1.5">
              <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                {pillar.score}
              </p>
              <p className="min-w-0 truncate text-sm font-medium text-slate-800">
                {pillar.label}
              </p>
              {meta?.info ? (
                <PillarInfoButton label={pillar.label} text={meta.info} />
              ) : null}
            </div>
            <div className="h-2.5 overflow-hidden rounded-sm bg-[#e1e8ee]">
              <div
                className="h-full rounded-sm"
                style={{ width: `${width}%`, background: color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function CampaignSsiCard({
  preview = false,
  linkedInConnected,
}: {
  preview?: boolean;
  /** `undefined` while accounts are still loading. */
  linkedInConnected?: boolean;
}) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [ssi, setSsi] = useState<SsiResponse | null>(
    preview ? DEMO_PREVIEW_SSI : peekHubJson<SsiResponse>(SSI_PATH) ?? null
  );

  useEffect(() => {
    if (preview) {
      setSsi(DEMO_PREVIEW_SSI);
      return;
    }
    if (linkedInConnected !== true) {
      setSsi(
        linkedInConnected === false
          ? { available: false, reason: "not_connected" }
          : peekHubJson<SsiResponse>(SSI_PATH) ?? null
      );
      return;
    }
    let cancelled = false;
    const cached = peekHubJson<SsiResponse>(SSI_PATH);
    if (cached) setSsi(cached);
    void (async () => {
      try {
        // SSI changes slowly; a minute-old answer is fine.
        const body = await fetchHubJson<SsiResponse>(SSI_PATH, { staleMs: 60_000 });
        if (!cancelled) setSsi(body);
      } catch {
        if (cancelled || cached) return;
        setSsi({
          available: false,
          reason: "unavailable",
          message: "Couldn't load SSI right now.",
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, linkedInConnected]);

  const disconnected =
    !preview && (linkedInConnected === false || ssi?.reason === "not_connected");
  const loading = !preview && !disconnected && ssi == null;
  const unavailable = ssi?.reason === "unavailable";
  const score = typeof ssi?.score === "number" ? ssi.score : null;
  const pillars = (ssi?.pillars ?? []).filter(
    (p) => typeof p.score === "number" && p.max > 0
  );
  const canBreakdown =
    pillars.length > 0 && !unavailable && !loading && !disconnected;

  return (
    <section data-tour="campaigns-ssi" className={cardClass("plain", "relative z-10 shrink-0 overflow-visible")}>
      <div className="flex items-center gap-4 py-4 pl-5 pr-5">
        <div className="min-w-0 flex-1">
          <h2 className="min-w-0 text-lg font-semibold leading-snug tracking-tight text-slate-900">
            Social Selling Index
          </h2>
          {canBreakdown ? (
            <button
              type="button"
              aria-expanded={breakdownOpen}
              onClick={() => setBreakdownOpen((open) => !open)}
              className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-[#0c5290] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40"
            >
              Breakdown
              <ChevronDown
                className={`h-4 w-4 transition ${
                  breakdownOpen ? "rotate-180" : ""
                }`}
                aria-hidden
              />
            </button>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              {disconnected ? "Connect LinkedIn to load this" : "LinkedIn score"}
            </p>
          )}
        </div>
        {loading ? (
          <div className="h-[5.75rem] w-[10.25rem] rounded-t-full bg-slate-100" aria-hidden />
        ) : unavailable ? (
          <p className="max-w-[10rem] text-right text-xs text-slate-500">
            {ssi?.message || "Couldn't load SSI right now."}
          </p>
        ) : (
          <SsiSpeedDial score={disconnected ? null : score} compact />
        )}
      </div>

      {breakdownOpen && canBreakdown ? (
        <div className="border-t border-slate-100 px-4 py-3.5">
          <SsiPillarBars pillars={pillars} />
        </div>
      ) : null}
    </section>
  );
}
