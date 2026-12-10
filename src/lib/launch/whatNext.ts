/**
 * What Ava tells a coach once BCA releases a page to them (16 Nov): what's
 * ready, what to check, and what to do next. It waits in the page's chat for
 * 15 minutes so BCA can change it, then sends itself, into the chat and by
 * email (a campaign's goes into a chat about that campaign, 7 Dec). Null for
 * pages the coach doesn't check (About You's voice guide is for the writers only).
 */
const MESSAGES: Record<string, (first: string) => string> = {
  market: (first) =>
    `Hi ${first},\n\nYour Ideal Client is ready on your Blueprint. It's the one owner every message is written to, and who goes on your prospect list.\n\nHave a read and check three things: does it sound like the owners you work best with, are the job titles and business size right, and is there anyone on it you'd rather leave out?\n\nChange anything that's off, or tell us in the chat and we'll change it.`,
  offer: (first) =>
    `Hi ${first},\n\nYour offer is ready to check on your Blueprint: what you help with, the steps, and your price.\n\nRead it as if you were the owner. Does the first result sound like something they'd pay for, and are you happy to say the price out loud?\n\nChange the numbers to suit you, then press Sign off this page.`,
  linkedin: (first) =>
    `Hi ${first},\n\nYour new LinkedIn profile is ready on your Blueprint. Read it and change anything that doesn't sound like you. Start with the headline, as it's the line owners see next to your name.\n\nWhen you're happy, copy each part across to LinkedIn, then press It's on my LinkedIn at the top of the page.`,
  campaigns: (first) =>
    `Hi ${first},\n\nYour Connect campaign is ready to check: the connection request and the follow-ups that go out in your name.\n\nRead them as if you were the owner getting them. Would you accept, and would you reply?\n\nChange anything that's off, then tell us in the chat and we'll switch it on.`,
};

export function whatNextMessage(slug: string, first: string): string | null {
  return MESSAGES[slug]?.(first) ?? null;
}
