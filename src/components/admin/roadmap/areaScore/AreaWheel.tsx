"use client";

/**
 * Area Score wheel (16 Dec): copied from Stryv's Life Score wheel (itself from the BOSS wheel
 * design), for the roadmap areas scored 0–10. Wedge size = the area's weight.
 */

const WHEEL_CX = 482;
const WHEEL_CY = 482;
const WHEEL_R_INNER = 0;
const WHEEL_R_RING_INNER = 386;
const WHEEL_R_RING_OUTER = 444;

const LABEL_R = (WHEEL_R_RING_INNER + WHEEL_R_RING_OUTER) / 2;
// Small offset to nudge upper/lower text further toward center of arch band
const LABEL_OFFSET = 5;
// Tighter arc (more curve) + outward shift to keep labels centered in the band
const LABEL_CURVE = 30;

import type { LucideIcon } from "lucide-react";

export type AreaWheelItem = {
  id: string;
  label: string;
  /** Shown in a badge when the wedge is too thin for a label. */
  icon: LucideIcon;
  color: string;
  score: number | null;
  /** Relative wedge size. Omit (or pass equal values) for equal segments. */
  weight?: number;
};

// Strictly below 3%: icon badge on the outer ring edge. Otherwise arc if it fits, else stacked.
const CALLOUT_MAX_FRACTION = 0.03;
const ARC_LABEL_FONT = 21;
const STACKED_LABEL_FONT = 14;
const STACKED_ARC_GAP = 7;
const WHEEL_ICON_BADGE = 33;
const WHEEL_ICON_SIZE = 24;

type LabelMode = "arc" | "stacked" | "icon";

/** Stable SVG numbers — avoids server/client float hydration mismatches. */
function svgNum(value: number): number {
  return Math.round(value * 100) / 100;
}

/** SVG wedge path for donut/ring segments. */
function wedgePath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
): string {
  const x1 = svgNum(cx + rInner * Math.cos(startAngle));
  const y1 = svgNum(cy + rInner * Math.sin(startAngle));
  const x2 = svgNum(cx + rInner * Math.cos(endAngle));
  const y2 = svgNum(cy + rInner * Math.sin(endAngle));
  const x3 = svgNum(cx + rOuter * Math.cos(endAngle));
  const y3 = svgNum(cy + rOuter * Math.sin(endAngle));
  const x4 = svgNum(cx + rOuter * Math.cos(startAngle));
  const y4 = svgNum(cy + rOuter * Math.sin(startAngle));
  const large = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${x1} ${y1} L ${x4} ${y4} A ${svgNum(rOuter)} ${svgNum(rOuter)} 0 ${large} 1 ${x3} ${y3} L ${x2} ${y2} A ${svgNum(rInner)} ${svgNum(rInner)} 0 ${large} 0 ${x1} ${y1} Z`;
}

/** Arc path for textPath — reversed on lower half so text reads right-side up. */
function arcPathForSegment(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  isUpperHalf: boolean,
): string {
  const x0 = svgNum(cx + r * Math.cos(a0));
  const y0 = svgNum(cy + r * Math.sin(a0));
  const x1 = svgNum(cx + r * Math.cos(a1));
  const y1 = svgNum(cy + r * Math.sin(a1));
  const radius = svgNum(r);
  if (isUpperHalf) {
    return `M ${x0} ${y0} A ${radius} ${radius} 0 0 1 ${x1} ${y1}`;
  }
  return `M ${x1} ${y1} A ${radius} ${radius} 0 0 0 ${x0} ${y0}`;
}

function usesWheelIcon(fraction: number): boolean {
  return fraction < CALLOUT_MAX_FRACTION;
}

function arcLabelLength(fraction: number, radius: number): number {
  return fraction * 2 * Math.PI * radius;
}

/** Rough width estimate — enough to catch clipped curved labels on narrow wedges. */
function estimateTextWidth(label: string, fontSize: number): number {
  return label.length * fontSize * 0.48;
}

function labelFitsOnArc(label: string, fraction: number, radius: number): boolean {
  return (
    estimateTextWidth(label, ARC_LABEL_FONT) <= arcLabelLength(fraction, radius) * 0.9
  );
}

function labelMode(label: string, fraction: number, radius: number): LabelMode {
  if (usesWheelIcon(fraction)) return "icon";
  if (labelFitsOnArc(label, fraction, radius)) return "arc";
  return "stacked";
}

function splitLabelLines(label: string): [string] | [string, string] {
  const parts = label.split(" & ");
  if (parts.length === 2) {
    return [parts[0] + " &", parts[1]];
  }
  const words = label.trim().split(/\s+/);
  if (words.length <= 1) return [label];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

function stackedArcRadius(
  labelArcR: number,
  lineIndex: number,
  isUpperHalf: boolean,
): number {
  const base = isUpperHalf
    ? labelArcR - LABEL_OFFSET
    : labelArcR + LABEL_OFFSET;
  // Northern (upper) wedges: line 0 toward the outer rim. Southern wedges mirror
  // visually because the arc path reverses — line 0 sits inward, line 1 outward.
  const isOuterLine = isUpperHalf ? lineIndex === 0 : lineIndex === 1;
  return base + (isOuterLine ? STACKED_ARC_GAP : -STACKED_ARC_GAP);
}

function wheelIconPosition(mid: number): { x: number; y: number } {
  return {
    x: svgNum(WHEEL_CX + LABEL_R * Math.cos(mid)),
    y: svgNum(WHEEL_CY + LABEL_R * Math.sin(mid)),
  };
}

type AreaWheelProps = {
  areas: AreaWheelItem[];
  "aria-label"?: string;
};

export function AreaWheel({ areas, "aria-label": ariaLabel }: AreaWheelProps) {
  const segmentCount = areas.length;
  if (segmentCount === 0) return null;

  const startAngle = -Math.PI / 2;
  const labelArcR = LABEL_R - LABEL_CURVE;

  // Wedge angles proportional to weight (equal when weights are absent/equal)
  const totalWeight = areas.reduce(
    (sum, area) => sum + (area.weight ?? 1),
    0,
  );
  const segments: Array<{ a0: number; a1: number; mid: number; fraction: number }> = [];
  let cursor = startAngle;
  for (const area of areas) {
    const fraction = (area.weight ?? 1) / totalWeight;
    const span = fraction * 2 * Math.PI;
    segments.push({
      a0: cursor,
      a1: cursor + span,
      mid: cursor + span / 2,
      fraction,
    });
    cursor += span;
  }

  return (
    <svg
      viewBox="34 34 897 897"
      className="life-wheel-svg"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={ariaLabel ?? "Area scores wheel"}
    >
      <circle
        cx={WHEEL_CX}
        cy={WHEEL_CY}
        r={WHEEL_R_RING_OUTER}
        fill="#ffffff"
        fillOpacity={0.5}
      />
      {/* Level rings (1–9) sit under the wedges so opaque score fills hide
          them — they only show on the unscored part of each segment */}
      {Array.from({ length: 9 }, (_, level) => {
        const radius = svgNum(
          WHEEL_R_INNER + ((level + 1) / 10) * (WHEEL_R_RING_INNER - WHEEL_R_INNER),
        );
        return (
          <circle
            key={`level-ring-${level}`}
            cx={WHEEL_CX}
            cy={WHEEL_CY}
            r={radius}
            fill="none"
            stroke="#64748b"
            strokeWidth={1}
            strokeOpacity={0.2}
          />
        );
      })}
      {areas.map((area, i) => {
        const { a0, a1 } = segments[i];
        const score = area.score ?? 0;
        const rFilled =
          score <= 0
            ? WHEEL_R_INNER
            : WHEEL_R_INNER + (score / 10) * (WHEEL_R_RING_INNER - WHEEL_R_INNER);
        const gradR = Math.max(rFilled, 1);

        return (
          <g key={area.id}>
            <defs>
              <radialGradient
                id={`area-slice-grad-${i}`}
                gradientUnits="userSpaceOnUse"
                cx={WHEEL_CX}
                cy={WHEEL_CY}
                r={gradR}
              >
                <stop offset="0%" stopColor={area.color} stopOpacity="0.6" />
                <stop offset="100%" stopColor={area.color} />
              </radialGradient>
            </defs>
            {/* No fill — the 50%-opacity base circle provides the center bg */}
            <path
              d={wedgePath(WHEEL_CX, WHEEL_CY, WHEEL_R_INNER, WHEEL_R_RING_INNER, a0, a1)}
              fill="none"
              stroke={area.color}
              strokeWidth={1}
              strokeOpacity={0.05}
            />
            {/* Solid white backing so the score gradient stays opaque while
                the unfilled center remains translucent */}
            <path
              d={wedgePath(WHEEL_CX, WHEEL_CY, WHEEL_R_INNER, rFilled, a0, a1)}
              fill="#ffffff"
            />
            <path
              d={wedgePath(WHEEL_CX, WHEEL_CY, WHEEL_R_INNER, rFilled, a0, a1)}
              fill={`url(#area-slice-grad-${i})`}
            />
            <path
              d={wedgePath(WHEEL_CX, WHEEL_CY, WHEEL_R_RING_INNER, WHEEL_R_RING_OUTER, a0, a1)}
              fill={area.color}
            />
          </g>
        );
      })}
      <defs>
        {areas.map((area, i) => {
          const { a0, a1, mid, fraction } = segments[i];
          const isUpperHalf = Math.sin(mid) < 0;
          const mode = labelMode(area.label, fraction, labelArcR);
          const singleArcR = isUpperHalf
            ? labelArcR - LABEL_OFFSET
            : labelArcR + LABEL_OFFSET;

          return (
            <g key={i}>
              <path
                id={`area-wheel-label-${i}`}
                d={arcPathForSegment(
                  WHEEL_CX,
                  WHEEL_CY,
                  singleArcR,
                  a0,
                  a1,
                  isUpperHalf,
                )}
                fill="none"
              />
              {mode === "stacked" ? (
                <>
                  <path
                    id={`area-wheel-label-${i}-0`}
                    d={arcPathForSegment(
                      WHEEL_CX,
                      WHEEL_CY,
                      stackedArcRadius(labelArcR, 0, isUpperHalf),
                      a0,
                      a1,
                      isUpperHalf,
                    )}
                    fill="none"
                  />
                  <path
                    id={`area-wheel-label-${i}-1`}
                    d={arcPathForSegment(
                      WHEEL_CX,
                      WHEEL_CY,
                      stackedArcRadius(labelArcR, 1, isUpperHalf),
                      a0,
                      a1,
                      isUpperHalf,
                    )}
                    fill="none"
                  />
                </>
              ) : null}
            </g>
          );
        })}
      </defs>
      {areas.map((area, i) => {
        const { fraction, mid } = segments[i];
        if (labelMode(area.label, fraction, labelArcR) !== "arc") return null;

        const midAngle = mid;
        const dx = svgNum(LABEL_CURVE * Math.cos(midAngle));
        const dy = svgNum(LABEL_CURVE * Math.sin(midAngle));
        return (
          <g key={area.id} transform={`translate(${dx}, ${dy})`}>
            <text
              fontSize={ARC_LABEL_FONT}
              fontWeight="500"
              fill="#ffffff"
              style={{
                textShadow: "0 1px 2px rgba(0,0,0,0.3)",
                letterSpacing: "-0.3px",
              }}
            >
              <textPath
                href={`#area-wheel-label-${i}`}
                startOffset="50%"
                textAnchor="middle"
              >
                {area.label}
              </textPath>
            </text>
          </g>
        );
      })}
      {areas.map((area, i) => {
        const { fraction, mid } = segments[i];
        if (labelMode(area.label, fraction, labelArcR) !== "stacked") return null;

        const lines = splitLabelLines(area.label);
        const midAngle = mid;
        const dx = svgNum(LABEL_CURVE * Math.cos(midAngle));
        const dy = svgNum(LABEL_CURVE * Math.sin(midAngle));
        const textStyle = {
          textShadow: "0 1px 2px rgba(0,0,0,0.35)",
          letterSpacing: "-0.2px",
        };

        if (lines.length === 1) {
          return (
            <g key={`stacked-${area.id}`} transform={`translate(${dx}, ${dy})`}>
              <text
                fontSize={STACKED_LABEL_FONT}
                fontWeight="500"
                fill="#ffffff"
                style={textStyle}
              >
                <textPath
                  href={`#area-wheel-label-${i}`}
                  startOffset="50%"
                  textAnchor="middle"
                >
                  {lines[0]}
                </textPath>
              </text>
            </g>
          );
        }

        return (
          <g key={`stacked-${area.id}`} transform={`translate(${dx}, ${dy})`}>
            <text
              fontSize={STACKED_LABEL_FONT}
              fontWeight="500"
              fill="#ffffff"
              style={textStyle}
            >
              <textPath
                href={`#area-wheel-label-${i}-0`}
                startOffset="50%"
                textAnchor="middle"
              >
                {lines[0]}
              </textPath>
            </text>
            <text
              fontSize={STACKED_LABEL_FONT}
              fontWeight="500"
              fill="#ffffff"
              style={textStyle}
            >
              <textPath
                href={`#area-wheel-label-${i}-1`}
                startOffset="50%"
                textAnchor="middle"
              >
                {lines[1]}
              </textPath>
            </text>
          </g>
        );
      })}
      {areas.map((area, i) => {
        const { fraction, mid } = segments[i];
        if (labelMode(area.label, fraction, labelArcR) !== "icon") return null;

        const pos = wheelIconPosition(mid);
        const badgeHalf = WHEEL_ICON_BADGE / 2;
        const iconHalf = WHEEL_ICON_SIZE / 2;

        return (
          <g key={`icon-${area.id}`} role="img" aria-label={area.label}>
            <rect
              x={pos.x - badgeHalf}
              y={pos.y - badgeHalf}
              width={WHEEL_ICON_BADGE}
              height={WHEEL_ICON_BADGE}
              rx={9}
              fill={area.color}
            />
            <area.icon
              x={pos.x - iconHalf}
              y={pos.y - iconHalf}
              width={WHEEL_ICON_SIZE}
              height={WHEEL_ICON_SIZE}
              color="#ffffff"
              strokeWidth={1.7}
              aria-hidden
            />
          </g>
        );
      })}
      {areas.map((area, i) => {
        if (area.score == null) return null;
        const midAngle = segments[i].mid;
        const score = area.score;
        const rFilled =
          score <= 0
            ? WHEEL_R_INNER
            : WHEEL_R_INNER + (score / 10) * (WHEEL_R_RING_INNER - WHEEL_R_INNER);
        const isLowScore = score <= 1;
        // Inside color: ~72% into filled wedge (slightly toward outer edge); low scores go outside
        const scoreR = isLowScore
          ? Math.max(rFilled, WHEEL_R_INNER + 55) + 25
          : WHEEL_R_INNER + (rFilled - WHEEL_R_INNER) * 0.72;
        const x = svgNum(WHEEL_CX + scoreR * Math.cos(midAngle));
        const y = svgNum(WHEEL_CY + scoreR * Math.sin(midAngle));
        return (
          <text
            key={`score-${area.id}`}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fill={isLowScore ? "#475569" : "rgba(255,255,255,0.85)"}
            fontSize="37"
            fontWeight="600"
            style={{
              textShadow: isLowScore
                ? "0 1px 1px rgba(255,255,255,0.5)"
                : "0 1px 2px rgba(0,0,0,0.35)",
            }}
          >
            {score}
          </text>
        );
      })}
    </svg>
  );
}
