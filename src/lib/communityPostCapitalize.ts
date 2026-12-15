/**
 * Uppercases the first Unicode letter in `text`. Preserves leading whitespace
 * and any non-letters before the first letter (e.g. markdown `#`, `>`, `*`).
 */
export function capitalizeFirstUnicodeLetter(text: string): string {
  for (let i = 0; i < text.length; ) {
    const codePoint = text.codePointAt(i)!;
    const ch = String.fromCodePoint(codePoint);
    const charLen = ch.length;
    if (/^\p{L}$/u.test(ch)) {
      const upper = ch.toLocaleUpperCase();
      return text.slice(0, i) + upper + text.slice(i + charLen);
    }
    i += charLen;
  }
  return text;
}

/** Words that keep their own capitals when a shouted title is calmed down. */
const KEEP_WORDS = new Map(
  [
    "VIP", "BOSS", "BCA", "UK", "USA", "AI", "CEO", "CFO", "COO", "MD", "FD",
    "HR", "KPI", "KPIs", "ROI", "SME", "SMEs", "ICP", "CRM", "VAT", "HMRC",
    "NHS", "QSR", "P&L", "Q&A", "FAQ", "PDF", "OK", "LinkedIn", "WhatsApp",
    "Christmas", "Academy", "Ava", "Zoom", "Monday", "Tuesday", "Wednesday",
    "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March",
    "April", "June", "July", "August", "September", "October", "November",
    "December",
  ].map((w) => [w.toUpperCase(), w]),
);

/** A dotted acronym like T.W.A.T., or a word (apostrophes and & allowed inside). */
const TITLE_TOKEN = /\p{L}(?:\.\p{L})+\.?|[\p{L}\p{N}](?:[\p{L}\p{N}'’&]*[\p{L}\p{N}])?/gu;

/**
 * A title typed entirely in capitals (two or more words, no lowercase letter)
 * becomes sentence case: capital at the start of each sentence, known acronyms
 * and names kept. Titles with only some words in capitals are left alone.
 */
export function calmShoutingTitle(title: string): string {
  if (/\p{Ll}/u.test(title)) return title;
  const tokens = [...title.matchAll(TITLE_TOKEN)];
  if (tokens.filter((t) => /\p{L}/u.test(t[0])).length < 2) return title;

  let out = "";
  let last = 0;
  let sentenceStart = true;
  for (const t of tokens) {
    const gap = title.slice(last, t.index);
    if (/[.!?]/.test(gap)) sentenceStart = true;
    out += gap;
    last = t.index + t[0].length;

    const word = t[0];
    const keep = KEEP_WORDS.get(word);
    let next: string;
    if (!/\p{L}/u.test(word) || word.includes(".")) next = word;
    else if (keep) next = keep;
    else if (/^I(['’](M|VE|LL|D))?$/.test(word)) next = word.toLowerCase().replace(/^i/, "I");
    else if (/^\d+(AM|PM)$/.test(word)) next = word.toLowerCase();
    else if (/\p{N}/u.test(word)) next = word;
    else {
      next = word.toLowerCase();
      if (sentenceStart) next = next.charAt(0).toUpperCase() + next.slice(1);
    }
    out += next;
    sentenceStart = false;
  }
  return out + title.slice(last);
}

/** Every community post title goes through this when shown and when saved. */
export function tidyCommunityPostTitle(title: string): string {
  return calmShoutingTitle(capitalizeFirstUnicodeLetter(title));
}
