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

/**
 * Ava changed the steps while someone was typing in one: hers everywhere,
 * except the steps they have typed in and not saved yet (`edited`, by place),
 * which keep their words.
 */
export function keepUnsavedSteps<T extends { id?: string; step_type?: string }>(
  mine: T[],
  hers: T[],
  edited: ReadonlySet<number>
): T[] {
  return hers.map((step, i) => {
    const typed = edited.has(i) ? mine[i] : undefined;
    return typed && typed.step_type === step.step_type ? { ...typed, id: step.id } : step;
  });
}
