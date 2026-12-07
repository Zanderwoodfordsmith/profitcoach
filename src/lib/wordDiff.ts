export type DiffPart = { text: string; kind: "same" | "new" | "old" };

/** What changed between two short texts, word by word, spaces and line breaks kept. Browser-safe. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.match(/\s+|[^\s]+/g) ?? [];
  const b = after.match(/\s+|[^\s]+/g) ?? [];
  const common: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  }
  const raw: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      raw.push({ text: a[i], kind: "same" });
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || common[i + 1][j] >= common[i][j + 1])) raw.push({ text: a[i++], kind: "old" });
    else raw.push({ text: b[j++], kind: "new" });
  }
  // A run of changes reads as one swap: the old words, then the new ones, not word about.
  const out: DiffPart[] = [];
  let old = "";
  let fresh = "";
  const flush = () => {
    if (old) out.push({ text: old, kind: "old" });
    if (fresh) out.push({ text: fresh, kind: "new" });
    old = fresh = "";
  };
  raw.forEach((part, n) => {
    // A lone space between two changed words belongs to the change.
    const inside = part.kind === "same" && /^[^\S\n]+$/.test(part.text) && (old || fresh) && raw[n + 1] && raw[n + 1].kind !== "same";
    if (part.kind === "same" && !inside) {
      flush();
      const last = out.at(-1);
      if (last?.kind === "same") last.text += part.text;
      else out.push({ ...part });
      return;
    }
    if (part.kind !== "new") old += part.text;
    if (part.kind !== "old") fresh += part.text;
  });
  flush();
  return out;
}
