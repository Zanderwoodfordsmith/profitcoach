/**
 * Pressing a button on LinkedIn can send a message in the person's name:
 * - Accept on an InMail: "Hi Bruce, Thanks for reaching out. I'd like to learn more."
 * - Accept on an invite: "I'm happy to connect, Amit"
 * They typed nothing, so it isn't a reply (SUP-0759). LinkedIn's own message
 * type can't tell us: it marks typed answers INMAIL_ACCEPT too. Only the exact
 * wording counts, so anything the person adds makes it a real reply.
 */
const ACCEPT_BUTTON_TEXTS = [
  /^hi [^,]{1,60}, thanks for reaching out\. i'd like to learn more\.?$/i,
  /^i'm happy to connect(, [^\s,.!?]{1,40})?\.?$/i,
];

export function isAcceptButtonText(text: string | null | undefined): boolean {
  const clean = (text || "").replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  return ACCEPT_BUTTON_TEXTS.some((re) => re.test(clean));
}

/** Saved as metadata.kind, so reply dates skip these messages. */
export const ACCEPT_BUTTON_KIND = "accept_button";
