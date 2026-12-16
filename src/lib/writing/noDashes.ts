/**
 * Writing rule 1, enforced in code on everything Ava writes: no em dashes,
 * ever, and no dash standing on its own in a sentence ("it works – mostly",
 * "fast - and cheap"). Coaches have asked for it by name, because both read
 * as AI-written. The prompt asks; this makes sure.
 *
 * Kept: ranges (10–50, £1m–£5m), words joined by a dash (well-run,
 * Monday–Friday), bullets at the start of a line, and plain hyphens.
 * A dash on its own becomes a comma. An em dash range or bullet keeps its
 * shape with the en dash or hyphen instead.
 */

const EM = "\u2014\u2015\u2E3A\u2E3B";
const SHORT = "\\-\u2012\u2013";
const PAUSE = "\u0000";

const MAYBE = /[\u2014\u2015\u2E3A\u2E3B]|[ \t][-\u2012\u2013]|[-\u2012\u2013][ \t]/;
const EM_RANGE = new RegExp(`(\\d[a-zA-Z%]{0,3})([ \\t]*)[${EM}]+([ \\t]*)(?=[£$€]?\\d)`, "g");
const EM_BULLET = new RegExp(`^([ \\t]*)[${EM}]+[ \\t]+`, "gm");
const EM_ANY = new RegExp(`[ \\t]*[${EM}]+[ \\t]*`, "g");
// A short dash with space both sides, after a word on the same line.
const LONE = new RegExp(`(?<=\\S)[ \\t]+[${SHORT}][ \\t]+(?=\\S)`, "g");
// A short dash ending a line after a word: "Cheers –".
const LONE_END = new RegExp(`(?<=\\S)[ \\t]+[${SHORT}][ \\t]*$`, "gm");

function isRange(text: string, start: number, end: number): boolean {
  return /\d[a-zA-Z%]{0,3}$/.test(text.slice(Math.max(0, start - 4), start)) && /^[£$€]?\d/.test(text.slice(end));
}

export function noDashes(text: string): string {
  if (!MAYBE.test(text)) return text;
  return (
    text
      .replace(EM_RANGE, "$1$2\u2013$3")
      .replace(EM_BULLET, "$1- ")
      .replace(EM_ANY, PAUSE)
      .replace(LONE, (m, offset: number, s: string) => (isRange(s, offset, offset + m.length) ? m : PAUSE))
      .replace(LONE_END, "")
      // A pause becomes a comma, unless punctuation or the edge of a line is already there.
      .replace(/\u0000+(?=[,.;:!?)]|$)/gm, "")
      .replace(/(^[ \t]*|[(])\u0000+/gm, "$1")
      .replace(/\u0000+/g, ", ")
  );
}

/** noDashes on every string inside a value (model JSON, a tool's input, a saved draft). */
export function noDashesDeep<T>(value: T): T {
  if (typeof value === "string") return noDashes(value) as T;
  if (Array.isArray(value)) return value.map((v) => noDashesDeep(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = noDashesDeep(v);
    return out as T;
  }
  return value;
}

/**
 * The same rule for text that streams in a piece at a time. Anything that
 * could still turn into a dash pattern is held back until the next piece.
 */
export function dashStreamCleaner(): { push(delta: string): string; flush(): string } {
  let raw = "";
  let sent = 0;
  const out = (upTo: number) => {
    const clean = noDashes(raw.slice(0, upTo));
    const next = clean.slice(sent);
    sent = clean.length;
    return next;
  };
  return {
    push(delta) {
      raw += delta;
      const tail = raw.match(/[\s\-\u2012-\u2015\u2E3A\u2E3B£$€]*$/)?.[0].length ?? 0;
      return out(raw.length - tail);
    },
    flush() {
      return out(raw.length);
    },
  };
}
