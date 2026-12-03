"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { AREA_EXPLAINERS, PILLAR_EXPLAINERS } from "@/lib/profitSystemCopy";
import {
  ACCELERATORS,
  PILLARS,
  type Accelerator,
  type PillarKey,
} from "./profitSystemData";

/**
 * The nine-step roadmap as a snake: a ribbon runs left to right through
 * Vision, bends down, runs right to left through Velocity, bends again and
 * leaves through Value as an arrow. Names come from bossData via
 * ACCELERATORS, so the graphic never drifts from the live areas.
 *
 * Drawn on a fixed 1200 × 860 grid and scaled with container units.
 *
 * `interactive`: for screens. Cards rise in along the path when scrolled
 * into view, and hovering (or tapping) a step or pillar opens a white card
 * explaining it. Leave it off for slides, print and image exports.
 */

const W = 1200;
const H = 860;

const ROWS: { pillar: PillarKey; steps: number[]; chevron: "right" | "left" }[] = [
  { pillar: "vision", steps: [1, 2, 3], chevron: "right" },
  { pillar: "velocity", steps: [6, 5, 4], chevron: "left" },
  { pillar: "value", steps: [7, 8, 9], chevron: "right" },
];

const COL_X = [184, 498, 812];
const CARD = 227;
const BAND_Y = [137, 422, 707]; // band centre per row
const BAND_HALF = 40;
const BEND_INNER = (BAND_Y[1] - BAND_Y[0]) / 2 - BAND_HALF;
const BEND_OUTER = BEND_INNER + BAND_HALF * 2;
const RIGHT_BEND_X = 960;
const LEFT_BEND_X = 92 + BEND_OUTER;

const pctX = (x: number) => `${(x / W) * 100}%`;
const pctY = (y: number) => `${(y / H) * 100}%`;

type Active = { kind: "step"; n: number } | { kind: "pillar"; p: PillarKey } | null;

function bendHalf(
  cx: number,
  cy: number,
  side: "right" | "left",
  half: "top" | "bottom"
) {
  const dir = side === "right" ? 1 : -1;
  const o = BEND_OUTER;
  const i = BEND_INNER;
  // sweep: right side clockwise going down, left side counter-clockwise
  const sweepOut = side === "right" ? 1 : 0;
  const sweepIn = side === "right" ? 0 : 1;
  if (half === "top") {
    return `M ${cx} ${cy - o} A ${o} ${o} 0 0 ${sweepOut} ${cx + dir * o} ${cy} L ${cx + dir * i} ${cy} A ${i} ${i} 0 0 ${sweepIn} ${cx} ${cy - i} Z`;
  }
  return `M ${cx + dir * o} ${cy} A ${o} ${o} 0 0 ${sweepOut} ${cx} ${cy + o} L ${cx} ${cy + i} A ${i} ${i} 0 0 ${sweepIn} ${cx + dir * i} ${cy} Z`;
}

/** Reveal once in view; instant when motion is reduced or not interactive. */
function useReveal(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(!enabled);
  useEffect(() => {
    if (!enabled || !ref.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    const el = ref.current;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [enabled]);
  return { ref, shown };
}

/** The white explainer card that opens on hover. */
function InfoCard({
  open,
  color,
  colorDark,
  eyebrow,
  title,
  text,
  footer,
  list,
  style,
}: {
  open: boolean;
  color: string;
  colorDark: string;
  eyebrow: string;
  title: string;
  text: string;
  footer?: string;
  list?: string[];
  style: CSSProperties;
}) {
  return (
    <div
      role="tooltip"
      aria-hidden={!open}
      className="pointer-events-none absolute z-30 w-[320px] overflow-hidden rounded-lg bg-white text-left shadow-[0_28px_70px_-18px_rgba(15,23,42,0.45),0_6px_16px_-6px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none"
      style={{
        opacity: open ? 1 : 0,
        transform: open ? "none" : "translateY(6px) scale(0.97)",
        ...style,
      }}
    >
      <div className="h-1.5" style={{ backgroundColor: color }} />
      <div className="px-5 pb-5 pt-4">
        <p
          className="text-[11px] font-bold uppercase tracking-[0.16em]"
          style={{ color }}
        >
          {eyebrow}
        </p>
        <p className="mt-1 text-[17px] font-bold leading-snug text-slate-900">
          {title}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
        {list ? (
          <ul className="mt-3.5 flex flex-col gap-2 border-t border-slate-100 pt-3.5">
            {list.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-sm font-semibold text-slate-800"
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {item}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {footer ? (
        <div
          className="px-5 py-2.5 text-xs font-semibold text-white"
          style={{ backgroundColor: colorDark }}
        >
          {footer}
        </div>
      ) : null}
    </div>
  );
}

// Card heights in container units, so a closed card is exactly its slot.
const CARD_H = (CARD / W) * 100; // cqw
const HEAD_H = CARD_H * 0.21;
const BODY_H = CARD_H - HEAD_H;

/**
 * A step card. With `grow`, hovering makes this same card grow: it widens
 * from its own corner, the icon and name stay where they are, and the
 * description and from → to strip wipe open underneath.
 */
function SnakeCard({
  step,
  chevron,
  color,
  colorDark,
  lifted,
  grow,
}: {
  step: Accelerator;
  chevron: "right" | "left";
  color: string;
  colorDark: string;
  lifted: boolean;
  grow?: { open: boolean; text: string; row: number; col: number };
}) {
  const Icon = step.icon;
  const Chevron = chevron === "right" ? ChevronRight : ChevronLeft;
  const open = !!grow?.open;
  const center = grow?.col === 1;
  const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
  const lift = lifted && !open ? "translateY(-0.7cqw) scale(1.03)" : "";
  return (
    <div
      className="absolute flex flex-col overflow-hidden rounded-[0.9cqw] bg-white motion-reduce:transition-none"
      style={{
        ...(grow?.row === 2 ? { bottom: 0 } : { top: 0 }),
        ...(grow?.col === 2
          ? { right: 0 }
          : center
            ? { left: "50%" }
            : { left: 0 }),
        width: open ? "max(280px, 125%)" : "100%",
        transform: `${center ? "translateX(-50%)" : ""} ${lift}`.trim() || "none",
        boxShadow: open
          ? "0 28px 70px -18px rgba(15,23,42,0.45), 0 6px 16px -6px rgba(15,23,42,0.18), 0 0 0 1px rgba(203,213,225,0.8)"
          : lifted
            ? "0 2.2cqw 3.6cqw -1.6cqw rgba(12,82,144,0.55), 0 0 0 1px rgba(226,232,240,0.7)"
            : "0 1.2cqw 2.6cqw -1.4cqw rgba(12,82,144,0.45), 0 0 0 1px rgba(226,232,240,0.7)",
        transition: `width 320ms ${ease}, transform 220ms ease-out, box-shadow 220ms ease-out`,
      }}
    >
      <div
        className="flex shrink-0 items-center justify-between"
        style={{
          backgroundColor: color,
          height: `${HEAD_H}cqw`,
          padding: "0 1.6cqw",
        }}
      >
        <span className="font-bold text-white" style={{ fontSize: "1.25cqw" }}>
          Step {step.step}
        </span>
        <Chevron
          className="text-white transition-transform duration-200"
          strokeWidth={3}
          style={{
            width: "1.4cqw",
            height: "1.4cqw",
            transform: lifted
              ? `translateX(${chevron === "right" ? "0.3cqw" : "-0.3cqw"})`
              : "none",
          }}
        />
      </div>
      <div
        className="flex shrink-0 flex-col items-center justify-center"
        style={{ height: `${BODY_H}cqw`, gap: "1.4cqw", padding: "0 1.2cqw" }}
      >
        <Icon
          className="transition-[transform,color] duration-200 ease-out"
          style={{
            width: "6.4cqw",
            height: "6.4cqw",
            strokeWidth: 1.5,
            color: lifted ? color : "#1e293b",
            transform: lifted ? "scale(1.08)" : "none",
          }}
        />
        <p
          className="text-balance text-center font-bold leading-tight text-slate-800"
          style={{ fontSize: "1.55cqw" }}
        >
          {step.name}
        </p>
      </div>
      {grow ? (
        <div
          className="grid motion-reduce:transition-none"
          style={{
            gridTemplateRows: open ? "1fr" : "0fr",
            transition: `grid-template-rows 320ms ${ease}`,
          }}
          aria-hidden={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <p
              className="text-pretty px-5 pb-4 text-center text-sm leading-relaxed text-slate-600 motion-reduce:transition-none"
              style={{
                opacity: open ? 1 : 0,
                transform: open ? "none" : "translateY(-6px)",
                transition: open
                  ? "opacity 220ms ease-out 120ms, transform 260ms ease-out 120ms"
                  : "opacity 120ms ease-out, transform 120ms ease-out",
              }}
            >
              {grow.text}
            </p>
            <div
              className="px-4 py-2.5 text-center text-xs font-semibold text-white"
              style={{ backgroundColor: colorDark }}
            >
              {step.from} → {step.to}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function NineStepSnake({
  className,
  interactive = false,
}: {
  className?: string;
  interactive?: boolean;
}) {
  const byStep = new Map(ACCELERATORS.map((a) => [a.step, a]));
  const c = (p: PillarKey) => PILLARS[p].color;
  const [active, setActive] = useState<Active>(null);
  const { ref, shown } = useReveal(interactive);

  const isActive = (a: Active) =>
    !!active &&
    !!a &&
    active.kind === a.kind &&
    (a.kind === "step"
      ? active.kind === "step" && active.n === a.n
      : active.kind === "pillar" && active.p === a.p);

  const hoverProps = (a: Active) =>
    interactive
      ? {
          tabIndex: 0,
          onMouseEnter: () => setActive(a),
          onMouseLeave: () => setActive(null),
          onFocus: () => setActive(a),
          onBlur: () => setActive(null),
          onClick: () => setActive(isActive(a) ? null : a),
        }
      : {};

  // Path order for the rise-in: 1..9 along the snake.
  const reveal = (order: number): CSSProperties =>
    interactive
      ? {
          opacity: shown ? 1 : 0,
          transform: shown ? "none" : "translateY(1.4cqw)",
          transition: "opacity 450ms ease-out, transform 450ms ease-out",
          transitionDelay: `${order * 90}ms`,
        }
      : {};

  return (
    <div
      ref={ref}
      className={className ?? "w-full"}
      style={{ containerType: "inline-size" }}
    >
      <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
        {/* Pale rail extensions, behind the ribbon */}
        {ROWS.map((row, r) => (
          <div
            key={`ext-${row.pillar}`}
            className="absolute"
            style={{
              left: pctX(82),
              width: pctX(118),
              top: pctY(BAND_Y[r] - 102),
              height: pctY(204),
              backgroundColor: c(row.pillar),
              opacity: 0.25,
            }}
          />
        ))}

        {/* The ribbon */}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="absolute inset-0 h-full w-full"
          aria-hidden
          style={
            interactive
              ? {
                  opacity: shown ? 1 : 0,
                  transition: "opacity 600ms ease-out",
                }
              : undefined
          }
        >
          <rect
            x={82}
            y={BAND_Y[0] - BAND_HALF}
            width={RIGHT_BEND_X - 82}
            height={BAND_HALF * 2}
            fill={c("vision")}
          />
          <path
            d={bendHalf(RIGHT_BEND_X, (BAND_Y[0] + BAND_Y[1]) / 2, "right", "top")}
            fill={c("vision")}
          />
          <path
            d={bendHalf(RIGHT_BEND_X, (BAND_Y[0] + BAND_Y[1]) / 2, "right", "bottom")}
            fill={c("velocity")}
          />
          <rect
            x={LEFT_BEND_X}
            y={BAND_Y[1] - BAND_HALF}
            width={RIGHT_BEND_X - LEFT_BEND_X}
            height={BAND_HALF * 2}
            fill={c("velocity")}
          />
          <path
            d={bendHalf(LEFT_BEND_X, (BAND_Y[1] + BAND_Y[2]) / 2, "left", "top")}
            fill={c("velocity")}
          />
          <path
            d={bendHalf(LEFT_BEND_X, (BAND_Y[1] + BAND_Y[2]) / 2, "left", "bottom")}
            fill={c("value")}
          />
          <rect
            x={LEFT_BEND_X}
            y={BAND_Y[2] - BAND_HALF}
            width={1132 - LEFT_BEND_X}
            height={BAND_HALF * 2}
            fill={c("value")}
          />
          <polygon
            points={`1130,${BAND_Y[2] - 62} 1196,${BAND_Y[2]} 1130,${BAND_Y[2] + 62}`}
            fill={c("value")}
          />
        </svg>

        {/* Veil: fades the rest back while something is hovered */}
        {interactive ? (
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-2 z-[15] rounded-lg bg-white/60 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none"
            style={{ opacity: active ? 1 : 0 }}
          />
        ) : null}

        {/* Pillar rails */}
        {ROWS.map((row, r) => {
          const pillar = PILLARS[row.pillar];
          const a: Active = { kind: "pillar", p: row.pillar };
          const open = isActive(a);
          return (
            <div
              key={`rail-${row.pillar}`}
              {...hoverProps(a)}
              className={`absolute outline-none ${open ? "z-30" : "z-10"}`}
              style={{
                left: pctX(5),
                width: pctX(77),
                top: pctY(BAND_Y[r] - 102),
                height: pctY(204),
              }}
            >
              <div
                className="flex h-full w-full items-center justify-center rounded-l-[0.9cqw] transition-[filter] duration-200"
                style={{
                  backgroundColor: pillar.color,
                  filter: open ? "brightness(1.12)" : "none",
                }}
              >
                <span
                  className="rotate-180 font-extrabold uppercase text-white [writing-mode:vertical-rl]"
                  style={{ fontSize: "2.1cqw", letterSpacing: "0.12em" }}
                >
                  {pillar.label}
                </span>
              </div>
              {interactive ? (
                <InfoCard
                  open={open}
                  color={pillar.color}
                  colorDark={pillar.colorDark}
                  eyebrow={`Pillar ${r + 1}`}
                  title={`${pillar.label}: ${pillar.tagline}`}
                  text={PILLAR_EXPLAINERS[row.pillar]}
                  list={row.steps
                    .slice()
                    .sort((x, y) => x - y)
                    .map((n) => `${n}. ${byStep.get(n)?.name ?? ""}`)}
                  style={{
                    left: "calc(100% + 16px)",
                    top: r === 2 ? "auto" : "0",
                    bottom: r === 2 ? "0" : "auto",
                  }}
                />
              ) : null}
            </div>
          );
        })}

        {/* Cards */}
        {ROWS.map((row, r) =>
          row.steps.map((n, col) => {
            const step = byStep.get(n);
            if (!step) return null;
            const pillar = PILLARS[row.pillar];
            const a: Active = { kind: "step", n };
            const open = isActive(a);
            const pillarOn =
              active?.kind === "pillar" && active.p === row.pillar;
            return (
              <div
                key={n}
                {...hoverProps(a)}
                className={`absolute outline-none ${open ? "z-30" : pillarOn ? "z-20" : "z-10"}`}
                style={{
                  left: pctX(COL_X[col]),
                  width: pctX(CARD),
                  top: pctY(BAND_Y[r] - CARD / 2),
                  height: pctY(CARD),
                  ...reveal(n),
                }}
              >
                <SnakeCard
                  step={step}
                  chevron={row.chevron}
                  color={pillar.color}
                  colorDark={pillar.colorDark}
                  lifted={open || pillarOn}
                  grow={
                    interactive
                      ? { open, text: AREA_EXPLAINERS[n] ?? "", row: r, col }
                      : undefined
                  }
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
