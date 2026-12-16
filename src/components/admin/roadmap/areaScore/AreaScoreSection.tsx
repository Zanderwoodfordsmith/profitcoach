"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { AppWindow, HeartHandshake, Lock, Megaphone, Settings2, type LucideIcon } from "lucide-react";
import type { Department, RoadmapArea } from "@/lib/roadmap/projectTypes";
import { areaHref, roadmapAuthHeaders } from "../useRoadmapData";
import { AreaBalanceSheet } from "./AreaBalanceSheet";
import { AreaScoreBar } from "./AreaScoreBar";
import { AreaWheel } from "./AreaWheel";
import { defaultWeight, formatUpdated, totalScore } from "./areaScoreMath";
import "./areaScore.css";

/**
 * Area Score (16 Dec): Stryv's Life Score wheel, weighting and draggable bars,
 * for the roadmap areas. Score each area 0–10 on its bar, press Save. The
 * scales button sets each area's share of the wheel.
 */

/** Area colours on the wheel: the brand blues, slate for Operations, teal for Personal. */
const AREA_COLOR: Record<Department, string> = {
  Acquisition: "#062649",
  Product: "#1a8fd4",
  "Client Success": "#0c5290",
  Operations: "#64748b",
  Personal: "#0d9488",
};

const AREA_ICON: Record<Department, LucideIcon> = {
  Acquisition: Megaphone,
  Product: AppWindow,
  "Client Success": HeartHandshake,
  Operations: Settings2,
  Personal: Lock,
};

async function putScores(body: { scores?: Record<string, number>; weights?: Record<string, number> }) {
  const headers = await roadmapAuthHeaders();
  const res = headers
    ? await fetch("/api/admin/roadmap/areas", { method: "PUT", headers, body: JSON.stringify(body) }).catch(() => null)
    : null;
  const json = (await res?.json().catch(() => null)) as { saved_at?: string; error?: string } | null;
  return res?.ok ? { savedAt: json?.saved_at ?? new Date().toISOString() } : { error: json?.error ?? "That didn't save. Try again." };
}

export function AreaScoreSection({ areas }: { areas: RoadmapArea[] }) {
  const [scores, setScores] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(areas.map((a) => [a.name, a.score])),
  );
  const [savedScores, setSavedScores] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(areas.map((a) => [a.name, a.score])),
  );
  const [weights, setWeights] = useState<Record<string, number>>(() =>
    Object.fromEntries(areas.map((a) => [a.name, a.weight ?? defaultWeight(areas.length)])),
  );
  const [weighted, setWeighted] = useState(() => areas.length > 0 && areas.every((a) => a.weight != null));
  const [lastUpdated, setLastUpdated] = useState<string | null>(() =>
    areas.reduce<string | null>((latest, a) => (a.score_updated_at && (!latest || a.score_updated_at > latest) ? a.score_updated_at : latest), null),
  );
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const hasUnsavedChanges = useMemo(
    () => areas.some((a) => (scores[a.name] ?? null) !== (savedScores[a.name] ?? null)),
    [areas, scores, savedScores],
  );

  const liveAreas = areas.map((a) => ({
    id: a.name,
    label: a.name,
    color: AREA_COLOR[a.name],
    icon: AREA_ICON[a.name],
    score: scores[a.name] ?? null,
    weight: weighted ? weights[a.name] ?? 1 : undefined,
  }));

  const total = totalScore(
    liveAreas.map((a) => ({ score: a.score, weight: weights[a.id] ?? defaultWeight(areas.length) })),
    weighted,
  );

  async function handleSave() {
    const changed = Object.fromEntries(
      areas.flatMap((a) => {
        const next = scores[a.name] ?? null;
        return next != null && next !== (savedScores[a.name] ?? null) ? [[a.name, next]] : [];
      }),
    );
    if (!Object.keys(changed).length) return;
    setSaving(true);
    setSaveError(null);
    const result = await putScores({ scores: changed });
    setSaving(false);
    if ("error" in result) {
      setSaveError(result.error ?? null);
      return;
    }
    setSavedScores({ ...scores });
    setLastUpdated(result.savedAt);
  }

  async function handleSaveWeights(next: Record<string, number>) {
    const result = await putScores({ weights: next });
    if ("error" in result) return result.error ?? "That didn't save.";
    setWeights(next);
    setWeighted(true);
    return null;
  }

  if (areas.length === 0) return null;

  return (
    <section className="area-score-vars area-score" aria-label="Area scores">
      <button
        type="button"
        className="life-balance-trigger area-score-balance-trigger"
        onClick={() => setBalanceOpen(true)}
        aria-label="Adjust area weighting"
        title="Area weighting"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v18" />
          <path d="M5 7h14" />
          <path d="M5 7l-3 6a3.5 3.5 0 0 0 6 0z" />
          <path d="M19 7l-3 6a3.5 3.5 0 0 0 6 0z" />
          <path d="M8 21h8" />
        </svg>
      </button>

      <div className="life-score-body">
        <div className="life-wheel-section">
          <div className="life-wheel-card life-score-cascade" style={{ "--cascade-i": 0 } as CSSProperties}>
            <AreaWheel areas={liveAreas} aria-label="Area scores wheel" />
          </div>

          <div className="life-score-meta life-score-cascade" style={{ "--cascade-i": 1 } as CSSProperties}>
            <div className="life-wheel-score">
              <span className="life-wheel-score-num">
                {total}
                <span className="life-wheel-score-pct">%</span>
              </span>
              <span className="life-wheel-score-label">Area Score</span>
            </div>

            {hasUnsavedChanges ? (
              <button type="button" className="life-score-save-trigger" onClick={() => void handleSave()} disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </button>
            ) : (
              <span className="life-score-meta-spacer" aria-hidden />
            )}

            <div className="life-score-updated">
              {lastUpdated ? (
                <time className="life-score-updated-date" dateTime={lastUpdated}>
                  {formatUpdated(lastUpdated)}
                </time>
              ) : (
                <span className="life-score-updated-date">Not yet</span>
              )}
              <span className="life-score-updated-label">Updated</span>
            </div>
          </div>
          {saveError ? <p className="life-balance-error text-center">{saveError}</p> : null}
        </div>

        <div className="growth-goal-stack life-score-stack">
          {liveAreas.map((area, index) => {
            const Icon = area.icon;
            return (
              <article
                key={area.id}
                className="growth-goal-row life-score-row life-score-cascade"
                style={{ "--area-color": area.color, "--cascade-i": index + 2 } as CSSProperties}
              >
                <div className="growth-goal-row-head life-score-row-head">
                  <Link href={areaHref(area.id as Department)} className="life-score-row-link" aria-label={`Open ${area.label}`}>
                    <span className="life-score-icon" aria-hidden="true">
                      <Icon strokeWidth={1.8} />
                    </span>
                    <h3 className="growth-goal-row-title">{area.label}</h3>
                    <strong className="growth-goal-pct">
                      {area.score != null ? area.score : <span className="life-score-unset">–</span>}
                    </strong>
                    <svg className="life-score-row-chevron" viewBox="0 0 24 24" aria-hidden>
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </Link>
                </div>

                <AreaScoreBar
                  score={area.score}
                  color={area.color}
                  label={area.label}
                  onLiveChange={(score) => setScores((current) => ({ ...current, [area.id]: score }))}
                  onCommit={(next) => setScores((current) => ({ ...current, [area.id]: next }))}
                />
              </article>
            );
          })}
        </div>
      </div>

      <AreaBalanceSheet
        open={balanceOpen}
        onClose={() => setBalanceOpen(false)}
        areas={areas.map((a) => ({
          id: a.name,
          label: a.name,
          color: AREA_COLOR[a.name],
          weight: weights[a.name] ?? defaultWeight(areas.length),
        }))}
        onSave={handleSaveWeights}
      />
    </section>
  );
}
