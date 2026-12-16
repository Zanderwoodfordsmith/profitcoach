"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { equalWeights, formatWeightPct, weightsBalanced, weightsTotal } from "./areaScoreMath";

/**
 * Area balance (16 Dec), copied from Stryv's Life balance: a battery of the
 * areas, drag one up or down to change its share of the wheel, double-tap to
 * give it what's left over. Areas can't be deleted here (Stryv's swipe is gone).
 */

const HEADROOM = 54;
const STACK_INSET = 4;
const MIN_WEIGHT = 0.5;
const ABSORB_MIN_WEIGHT = 2;
const MAX_WEIGHT = 80;
// Movement (px) before a pointer drag commits to an axis
const AXIS_THRESHOLD = 6;
const DOUBLE_TAP_MS = 400;

export type BalanceArea = {
  id: string;
  label: string;
  color: string;
  weight: number;
};

type AreaBalanceSheetProps = {
  open: boolean;
  onClose: () => void;
  areas: BalanceArea[];
  /** Save the new weights; resolves to an error message, or null when saved. */
  onSave: (weights: Record<string, number>) => Promise<string | null>;
};

function roundWeight(weight: number): number {
  return Math.round(weight * 2) / 2;
}

export function AreaBalanceSheet({ open, onClose, areas, onSave }: AreaBalanceSheetProps) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasAdjusted, setHasAdjusted] = useState(false);
  const [frameInnerHeight, setFrameInnerHeight] = useState(360);
  const touched = useRef(new Set<string>());
  const zoneRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    pointerId: number;
    areaId: string;
    startY: number;
    startX: number;
    startWeight: number;
    mode: "pending" | "weight";
  } | null>(null);
  const lastTap = useRef<{ areaId: string; time: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setDraft(Object.fromEntries(areas.map((area) => [area.id, area.weight])));
    setError(null);
    setHasAdjusted(false);
    touched.current = new Set();
    lastTap.current = null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when it opens, as in Stryv
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const zone = zoneRef.current;
    if (!zone) return;

    function measure() {
      const inner = zone!.clientHeight - HEADROOM - STACK_INSET * 2;
      setFrameInnerHeight(Math.max(200, inner));
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(zone);
    return () => observer.disconnect();
  }, [open, mounted]);

  if (!open || !mounted) return null;

  const total = weightsTotal(areas.map((area) => draft[area.id] ?? 0));
  const delta = Math.round((100 - total) * 10) / 10;
  const balanced = weightsBalanced(areas.map((area) => draft[area.id] ?? 0));
  const canSave = !saving && balanced && hasAdjusted;
  const statusLabel = balanced
    ? "Balanced"
    : delta > 0
      ? `${formatWeightPct(delta)} to place`
      : `${formatWeightPct(-delta)} over`;
  const stackHeight = (total / 100) * frameInnerHeight;
  const overflowHeight = total > 100 ? ((total - 100) / 100) * frameInnerHeight : 0;

  function setWeight(areaId: string, weight: number) {
    touched.current.add(areaId);
    setHasAdjusted(true);
    setDraft((current) => ({ ...current, [areaId]: weight }));
  }

  /** Double-tap: shift this area by the full over/under amount, clamped to min/max. */
  function absorbDeltaOnArea(areaId: string) {
    const totalNow = weightsTotal(areas.map((area) => draft[area.id] ?? 0));
    const remainder = Math.round((100 - totalNow) * 10) / 10;
    if (remainder === 0) return;

    const currentWeight = draft[areaId] ?? 0;
    const next = roundWeight(
      remainder > 0
        ? Math.min(MAX_WEIGHT, currentWeight + remainder)
        : Math.max(ABSORB_MIN_WEIGHT, currentWeight + remainder),
    );

    if (next !== currentWeight) setWeight(areaId, next);
  }

  function handlePointerDown(areaId: string, event: PointerEvent<HTMLDivElement>) {
    gesture.current = {
      pointerId: event.pointerId,
      areaId,
      startX: event.clientX,
      startY: event.clientY,
      startWeight: draft[areaId] ?? 0,
      mode: "pending",
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveId(areaId);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;

    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;

    if (g.mode === "pending") {
      if (Math.abs(dy) >= AXIS_THRESHOLD && Math.abs(dy) > Math.abs(dx)) {
        g.mode = "weight";
      } else {
        return;
      }
    }

    const deltaPct = (-dy / frameInnerHeight) * 100;
    const next = roundWeight(Math.max(MIN_WEIGHT, Math.min(MAX_WEIGHT, g.startWeight + deltaPct)));
    if (next !== draft[g.areaId]) setWeight(g.areaId, next);
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;
    gesture.current = null;
    setActiveId(null);

    if (g.mode === "weight") {
      lastTap.current = null;
      return;
    }

    const now = Date.now();
    const last = lastTap.current;
    if (last && last.areaId === g.areaId && now - last.time <= DOUBLE_TAP_MS) {
      lastTap.current = null;
      absorbDeltaOnArea(g.areaId);
      return;
    }

    lastTap.current = { areaId: g.areaId, time: now };
  }

  function balanceRemainder() {
    const untouched = areas.map((area) => area.id).filter((id) => !touched.current.has(id));
    const pool = untouched.length ? untouched : areas.map((area) => area.id);

    const next = { ...draft };
    const totalNow = weightsTotal(areas.map((a) => next[a.id] ?? 0));
    const remainingCents = Math.round((100 - totalNow) * 10);
    if (remainingCents === 0) return;

    const sign = remainingCents > 0 ? 1 : -1;
    let wholeSteps = Math.floor(Math.abs(remainingCents) / 10);
    let halfSteps = Math.abs(remainingCents) % 10 === 5 ? 1 : 0;
    let guard = 1000;
    let i = 0;

    while (wholeSteps > 0 && guard-- > 0) {
      const id = pool[i % pool.length];
      const candidate = roundWeight((next[id] ?? 0) + sign);
      if (candidate >= MIN_WEIGHT && candidate <= MAX_WEIGHT) {
        next[id] = candidate;
        wholeSteps--;
      }
      i++;
    }

    if (halfSteps > 0 && guard > 0) {
      for (let attempt = 0; attempt < pool.length && halfSteps > 0; attempt++) {
        const id = pool[attempt % pool.length];
        const candidate = roundWeight((next[id] ?? 0) + sign * 0.5);
        if (candidate >= MIN_WEIGHT && candidate <= MAX_WEIGHT) {
          next[id] = candidate;
          halfSteps--;
        }
      }
    }

    setHasAdjusted(true);
    setDraft(next);
  }

  function resetToEqual() {
    const split = equalWeights(areas.length);
    setDraft(Object.fromEntries(areas.map((area, i) => [area.id, split[i]])));
    touched.current = new Set();
    setHasAdjusted(true);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const weights = Object.fromEntries(areas.map((area) => [area.id, draft[area.id] ?? 1]));
    const failed = await onSave(weights);
    setSaving(false);
    if (failed) {
      setError(failed);
      return;
    }
    onClose();
  }

  return createPortal(
    <div className="area-score-vars life-balance-page" role="dialog" aria-modal="true" aria-label="Area balance">
      <div className="life-balance-page-inner">
        <header className="life-balance-head">
          <div className="life-balance-head-start">
            <button type="button" className="life-balance-back" onClick={onClose} aria-label="Back to the areas">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <h2>Area balance</h2>
          </div>
          <button type="button" className="life-balance-reset" onClick={resetToEqual}>
            Reset to equal
          </button>
        </header>

        <div className={`life-balance-readout life-balance-readout-row${balanced ? " is-balanced" : " is-off"}`}>
          <strong>{formatWeightPct(total)}%</strong>
          <span className="life-balance-readout-dot" aria-hidden="true">
            ·
          </span>
          <span className="life-balance-readout-label">{statusLabel}</span>
          {balanced ? null : (
            <button type="button" className="life-balance-spread" onClick={balanceRemainder}>
              {delta > 0 ? `Spread ${formatWeightPct(delta)}` : `Absorb ${formatWeightPct(-delta)}`}
            </button>
          )}
        </div>

        <div
          ref={zoneRef}
          className="life-balance-zone"
          style={{ "--headroom": `${HEADROOM}px`, "--stack-inset": `${STACK_INSET}px` } as CSSProperties}
        >
          <div className="life-balance-frame" />
          <span className="life-balance-fill-line">100%</span>
          {total <= 100 ? (
            <button
              type="button"
              className={`life-balance-save life-balance-save-float${canSave ? " is-ready" : ""}`}
              onClick={handleSave}
              disabled={!canSave}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          ) : null}
          <div
            className="life-balance-stack"
            style={{ height: `${stackHeight}px`, maxHeight: total <= 100 ? `${frameInnerHeight}px` : undefined }}
          >
            {areas.map((area) => {
              const weight = draft[area.id] ?? 0;
              const heightPx = (weight / 100) * frameInnerHeight;
              const showLabel = heightPx >= 26;
              return (
                <div
                  key={area.id}
                  className={`life-balance-segment${activeId === area.id ? " is-active" : ""}`}
                  style={
                    {
                      height: `${(weight / Math.max(total, 1)) * 100}%`,
                      "--area-color": area.color,
                    } as CSSProperties
                  }
                  onPointerDown={(event) => handlePointerDown(area.id, event)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                >
                  <div className="life-balance-segment-surface">
                    {showLabel ? (
                      <>
                        <span className="life-balance-segment-pct">{formatWeightPct(weight)}%</span>
                        <span className="life-balance-segment-name">{area.label}</span>
                      </>
                    ) : (
                      <>
                        <span
                          className={`life-balance-segment-pct ${
                            heightPx >= 10 ? "life-balance-segment-pct-sm" : "life-balance-segment-pct-only"
                          }`}
                        >
                          {formatWeightPct(weight)}%
                        </span>
                        {heightPx >= 10 ? (
                          <span className="life-balance-segment-name life-balance-segment-name-sm">{area.label}</span>
                        ) : null}
                      </>
                    )}
                    <span className="life-balance-grip" aria-hidden="true" />
                  </div>
                </div>
              );
            })}
          </div>
          {overflowHeight > 0 ? <div className="life-balance-overflow" style={{ height: `${overflowHeight}px` }} /> : null}
        </div>

        {error ? <p className="life-balance-error">{error}</p> : null}
      </div>
    </div>,
    document.body,
  );
}
