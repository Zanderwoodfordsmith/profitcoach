/**
 * Some campaign messages sit in the LinkedIn chat with no send record to tie
 * them back (a connection note appears as an ordinary message once the person
 * accepts; older sends can lose their record). To tell them apart from a
 * message the coach typed by hand, match against the campaign's own wording:
 * every fixed piece of the template, in order.
 */

const TOKEN_RE = /\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g;

/** Fixed text shorter than this is too generic to call a match. */
const MIN_FIXED_CHARS = 15;

/**
 * The template's fixed words must make up at least this share of the message,
 * so a short template ("Thanks for connecting, {{first_name}}.") never swallows
 * a longer message the coach wrote that happens to start the same way.
 */
const MIN_SHARE_OF_MESSAGE = 0.5;

function normalise(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function matchesCampaignWording(template: string, text: string): boolean {
  const pieces = template
    .split(TOKEN_RE)
    .map(normalise)
    .filter(Boolean);
  const fixedChars = pieces.join("").length;
  if (fixedChars < MIN_FIXED_CHARS) return false;
  const haystack = normalise(text);
  if (fixedChars < haystack.length * MIN_SHARE_OF_MESSAGE) return false;
  let from = 0;
  for (const piece of pieces) {
    const at = haystack.indexOf(piece, from);
    if (at < 0) return false;
    from = at + piece.length;
  }
  return true;
}
