"use client";

/** Draggable 0–10 score bar (16 Dec), copied from Stryv's Life Score bar. */
import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

// Horizontal movement (px) before we claim the gesture from page scroll
const DRAG_THRESHOLD = 6;
// Vertical movement (px) after which we hand the gesture back to scrolling
const ABANDON_THRESHOLD = 10;

type AreaScoreBarProps = {
  score: number | null;
  color: string;
  label: string;
  /** Fires as the finger crosses integer boundaries during a drag (null = cancelled, revert preview). */
  onLiveChange: (score: number | null) => void;
  /** Fires once on release with the snapped score and the pre-drag score for error revert. */
  onCommit: (next: number, prev: number | null) => void;
};

type GestureState = {
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
  startScore: number | null;
  lastScore: number;
};

export function AreaScoreBar({
  score,
  color,
  label,
  onLiveChange,
  onCommit,
}: AreaScoreBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<GestureState | null>(null);
  const [dragPct, setDragPct] = useState<number | null>(null);

  const fillPct = dragPct ?? (score ?? 0) * 10;

  function pctFromClientX(clientX: number): number {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
  }

  function scoreFromPct(pct: number): number {
    return Math.max(0, Math.min(10, Math.round(pct / 10)));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      startScore: score,
      lastScore: score ?? 0,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;

    if (!g.active) {
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      if (Math.abs(dy) > ABANDON_THRESHOLD && Math.abs(dy) > Math.abs(dx)) {
        gesture.current = null;
        return;
      }
      if (Math.abs(dx) < DRAG_THRESHOLD || Math.abs(dx) <= Math.abs(dy)) {
        return;
      }
      g.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    const pct = pctFromClientX(event.clientX);
    setDragPct(pct);
    const next = scoreFromPct(pct);
    if (next !== g.lastScore) {
      g.lastScore = next;
      onLiveChange(next);
    }
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;
    gesture.current = null;
    if (!g.active) return;

    setDragPct(null);
    if (event.type === "pointercancel") {
      onLiveChange(g.startScore);
      return;
    }
    onCommit(g.lastScore, g.startScore);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      next = Math.min(10, (score ?? 0) + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      next = Math.max(0, (score ?? 1) - 1);
    }
    if (next == null) return;
    event.preventDefault();
    if (next !== score) {
      onCommit(next, score);
    }
  }

  return (
    <div
      className={`area-progress area-progress--goal life-score-bar${
        dragPct != null ? " is-dragging" : ""
      }`}
      style={
        {
          "--area-color": color,
          "--progress": `${fillPct}%`,
        } as CSSProperties
      }
      role="slider"
      tabIndex={0}
      aria-label={`${label} score`}
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={score ?? undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
    >
      <div className="area-progress-track" ref={trackRef}>
        <div className="area-progress-fill" />
      </div>
      <span className="life-score-nub" aria-hidden="true" />
    </div>
  );
}
