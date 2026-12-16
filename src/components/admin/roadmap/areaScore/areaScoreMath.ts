/** Area Score sums (16 Dec), the same as Stryv's Life Score. */

/** Equal share per area, e.g. 20 for five areas. */
export function defaultWeight(count: number): number {
  return Math.round((100 / count) * 10) / 10;
}

/** Split 100% evenly across areas, fixing rounding on the last one. */
export function equalWeights(count: number): number[] {
  const each = defaultWeight(count);
  const weights = Array.from({ length: count }, () => each);
  const drift = Math.round((100 - each * count) * 10) / 10;
  if (drift !== 0) weights[count - 1] = Math.round((weights[count - 1]! + drift) * 10) / 10;
  return weights;
}

export function formatWeightPct(weight: number): string {
  const rounded = Math.round(weight * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function weightsTotal(weights: number[]): number {
  return Math.round(weights.reduce((sum, weight) => sum + weight, 0) * 10) / 10;
}

export function weightsBalanced(weights: number[]): boolean {
  return Math.abs(weightsTotal(weights) - 100) < 0.05;
}

/** The overall score in %: each area's 0–10 score, weighted when weights are set. */
export function totalScore(areas: Array<{ score: number | null; weight: number }>, weighted: boolean): number {
  if (areas.length === 0) return 0;
  if (weighted) {
    const weightSum = areas.reduce((sum, area) => sum + area.weight, 0);
    if (weightSum <= 0) return 0;
    const scoreSum = areas.reduce((sum, area) => sum + (area.score ?? 0) * area.weight, 0);
    return Math.round((scoreSum / weightSum) * 10);
  }
  const scoreSum = areas.reduce((sum, area) => sum + (area.score ?? 0), 0);
  return Math.round((scoreSum / areas.length) * 10);
}

/** "Today", "Yesterday", "3d ago", else "16 Dec". */
export function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  let text: string;
  if (days <= 0) text = "today";
  else if (days === 1) text = "yesterday";
  else if (days < 7) text = `${days}d ago`;
  else text = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}
