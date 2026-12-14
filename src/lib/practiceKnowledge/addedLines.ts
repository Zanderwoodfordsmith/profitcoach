/**
 * Lines Ava added to a list the coach had started (14 Dec, Zander). The
 * coach's own lines always stay, first and word for word; hers are marked
 * "Added by Ava" until the coach keeps them. Safe for the browser.
 */

/** A list with fewer lines than this is thin, so Ava adds to it. */
export const THIN_LINES = 3;
/** The most lines a list ends up with once she has. */
export const MOST_LINES = 7;

/** The same line, whatever bullet or capital it starts with (the list boxes give every line a capital). */
function lineKey(line: string): string {
  const text = line.replace(/^\s*[-•*]\s*/, "").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The same words, whatever the punctuation: Ava repeating a coach's line isn't a new line. */
function wordsKey(line: string): string {
  return line.toLowerCase().replace(/[^\p{L}\p{N}£$€%]+/gu, " ").trim() || line.trim();
}

/** The coach's lines exactly as they wrote them, then Ava's new ones. */
export function withAvaLines(own: string[], drafted: string[]): string[] {
  const seen = new Set(own.map(wordsKey));
  const out = [...own];
  for (const line of drafted.map(lineKey)) {
    if (out.length >= Math.max(MOST_LINES, own.length)) break;
    if (!line || seen.has(wordsKey(line))) continue;
    seen.add(wordsKey(line));
    out.push(line);
  }
  return out;
}

/**
 * What an added-to list says now, and which lines aren't the coach's.
 * `own` is what the coach had when Ava wrote the draft, `saved` what they have
 * today. If they've changed it since, their list today comes first, whole.
 */
export function addedToList(draft: string[], own: string[], saved: string[]): { lines: string[]; added: string[] } {
  const theirs = new Map(saved.map((line) => [lineKey(line), line]));
  const before = new Set(own.map(lineKey));
  const fresh = draft.filter((line) => line.trim() && !theirs.has(lineKey(line)));
  const unchanged = own.length === saved.length && own.every((line, i) => line === saved[i]);
  if (unchanged) return { lines: draft.filter((line) => line.trim()).map((line) => theirs.get(lineKey(line)) ?? line), added: fresh };
  const added = fresh.filter((line) => !before.has(lineKey(line)));
  return { lines: [...saved, ...added], added };
}

/** Which of `marked` are still in the list. A line the coach reworded is theirs, so its mark goes. */
export function linesStillThere(marked: string[] | undefined, lines: string[]): string[] {
  const keys = new Set((marked ?? []).map(lineKey));
  return lines.filter((line) => line.trim() && keys.has(lineKey(line)));
}
