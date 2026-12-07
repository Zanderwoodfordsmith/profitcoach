/**
 * Take a save's reply without losing what was typed while it was on its way.
 * Steps untouched since `sent` become the saved copy; edited ones stay as they
 * are, picking up only the id the save gave them.
 */
export function applySavedSteps<T extends { id?: string }>(
  current: T[],
  sent: T[],
  saved: T[]
): T[] {
  if (current === sent) return saved;
  if (saved.length !== sent.length) return current;
  const used = new Set(current.map((step) => step.id).filter(Boolean));
  return current.map((step, index) => {
    const at = sent.indexOf(step);
    if (at >= 0) return saved[at]!;
    const id = saved[index]?.id;
    if (step.id || !id || used.has(id) || current.length !== sent.length) return step;
    return { ...step, id };
  });
}
