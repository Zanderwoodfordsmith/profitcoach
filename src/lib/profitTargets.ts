/** Targets, statuses and number formats shared by Profit levers and the Scoreboard. */

/** A target from the one number: Close is the 20% just short of it. The same rule as the BCA Targets tab. */
export type TargetLine = { good: number; poor: number };
export const CLOSE_SHARE = 0.2;

export function lineFor(good: number, lower: boolean): TargetLine {
  return { good, poor: lower ? good * (1 + CLOSE_SHARE) : good * (1 - CLOSE_SHARE) };
}

export type Status = "good" | "close" | "below" | "none";

export function lineStatus(value: number | null, line: TargetLine, lower: boolean): Status {
  if (value === null) return "none";
  const e = 1e-9;
  if (lower) return value <= line.good + e ? "good" : value <= line.poor + e ? "close" : "below";
  return value >= line.good - e ? "good" : value >= line.poor - e ? "close" : "below";
}

/** The next round number up: 1, 2 or 5 times a power of ten. */
export function niceCeil(value: number): number {
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  for (const m of [1, 2, 5, 10]) if (value <= m * power) return m * power;
  return 10 * power;
}

/** Two significant figures: £990k is £1M, £1.27M is £1.3M. For the starting £ targets. */
export function roundTarget(value: number): number {
  if (value <= 0) return 0;
  const power = Math.pow(10, Math.floor(Math.log10(value)) - 1);
  return Math.round(value / power) * power;
}

/** £7,700, then £146k, then £1.2M. */
export function pounds(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${sign}£${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 2).replace(/\.?0+$/, "")}M`;
  if (abs >= 10_000) return `${sign}£${Math.round(abs / 1000).toLocaleString("en-GB")}k`;
  return `${sign}£${Math.round(abs).toLocaleString("en-GB")}`;
}

/** One decimal under ten (2.6), whole numbers above (623). */
export function amount(value: number): string {
  if (value > 0 && value < 10) return value.toFixed(1).replace(/\.0$/, "");
  return Math.round(value).toLocaleString("en-GB");
}

/** 62%, or 6.3% under ten. */
export function percent(value: number): string {
  const points = value * 100;
  if (points > 0 && points < 10) return `${points.toFixed(1).replace(/\.0$/, "")}%`;
  return `${Math.round(points)}%`;
}

/**
 * Which line each target's label sits on (0 the usual one, 1 just above it), so labels of targets close together
 * don't print over each other. `gap` is how far apart, as a share of the bar, two labels on one line must be.
 */
export function labelRows(fractions: number[], gap: number): number[] {
  const order = fractions.map((fraction, i) => ({ fraction, i })).sort((a, b) => b.fraction - a.fraction);
  const last = [Infinity, Infinity];
  const rows = new Array<number>(fractions.length).fill(0);
  for (const { fraction, i } of order) {
    const row = last[0] - fraction >= gap ? 0 : 1;
    rows[i] = row;
    last[row] = fraction;
  }
  return rows;
}
