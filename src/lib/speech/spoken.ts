/** Turning Ava's written reply into something to say, a sentence at a time. */

/** The words only: no markdown, links or symbols a voice would trip over. */
export function forSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(?:[-*•]|\d+[.)]|#{1,6}|>)\s+/gm, "")
    .replace(/[*_`~#|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Long enough that one request covers a breath, short enough to start quickly. */
const PIECE_MAX = 220;

/**
 * The next pieces ready to say from `text`, and how much of it they used. A
 * sentence counts once something follows it, so "£1.5m" and a half-written line
 * wait; `done` lets the last one go.
 */
export function speechPieces(text: string, done: boolean): { pieces: string[]; used: number } {
  const ends = [...text.matchAll(/[.!?…]["'”’)]*(?=\s)|\n+/g)].map((m) => m.index + m[0].length);
  if (done && ends.at(-1) !== text.length) ends.push(text.length);
  const pieces: string[] = [];
  let used = 0;
  for (const end of ends) {
    const said = forSpeech(text.slice(used, end));
    used = end;
    if (!/[\p{L}\p{N}]/u.test(said)) continue;
    const last = pieces.length - 1;
    // The first goes alone so she starts sooner; the rest join up.
    if (last > 0 && pieces[last].length + said.length < PIECE_MAX) pieces[last] += ` ${said}`;
    else pieces.push(said);
  }
  return { pieces, used };
}

/**
 * Her words this turn. A line she has moved on from (to look something up) is
 * finished, so "Let me check" is said while she checks, not with the answer.
 */
export function replySoFar(items: { type: string; text?: string }[]): string {
  return items.map((item, i) => (item.type === "assistant" ? `${item.text ?? ""}${i < items.length - 1 ? "\n" : ""}` : "")).join("");
}

/** "That's all, thanks": they've finished talking, so don't send it as a question. */
export function isGoodbye(text: string): boolean {
  const words = text.toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
  return /^(ok |okay |right |great |thanks |thank you )*(goodbye|bye|bye bye|bye ava|goodbye ava|stop listening|end call|end the call|that's all|that's all for now|that's everything)( thanks| thank you| ava)*$/.test(words);
}

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];

/** Said while listening, not to take over. */
const NODS = new Set("ok okay yeah yes yep right mm mmm mhm hmm hm uh huh um ah oh sure great good cool nice fine got it i see".split(" "));

/** "Checking" comes back through a speaker as "check in": the start of the word is enough. */
const stem = (word: string) => (word.length > 4 ? word.slice(0, 4) : word);

/**
 * They're talking over her, and mean it. A cough, "okay" or "mm" isn't enough,
 * and neither is her own voice coming back through the microphone.
 */
export function isInterrupting(said: string, hers: string): boolean {
  const words = wordsOf(said);
  const her = new Set(wordsOf(hers).map(stem));
  const fresh = words.filter((w) => !her.has(stem(w)) && !NODS.has(w));
  if (fresh.some((w) => w === "stop" || w === "wait")) return true;
  return words.length >= 2 && fresh.length / words.length > 0.4;
}
