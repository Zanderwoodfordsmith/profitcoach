/** LinkedIn names can hold null bytes or half an emoji, which Postgres refuses. */
export function cleanText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const out = value
    .replace(/\u0000/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    .trim();
  return out || null;
}
