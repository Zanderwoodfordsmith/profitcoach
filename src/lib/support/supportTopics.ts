/** The plain topics for support tickets. Safe in the browser: the sorting itself is in ticketTopics.ts (server only). */
export const SUPPORT_TOPICS = [
  { key: "access", label: "Login and access", hint: "passwords, logging in, VA or second logins, changing email, locked out" },
  { key: "billing", label: "Billing", hint: "payments, invoices, Stripe, membership fees, direct debits" },
  { key: "boss", label: "BOSS Score and Pro", hint: "scorecard, BOSS Score, BOSS Pro, assessments, results pages, score landing pages" },
  { key: "campaigns", label: "LinkedIn and campaigns", hint: "campaigns, LinkedIn sync, Connect AI, Sales Navigator, outreach messages" },
  { key: "prospects", label: "Prospects and contacts", hint: "prospect list, pool, importing contacts, CRM, Google Maps import, do not contact" },
  { key: "blueprint", label: "Blueprint and launch", hint: "Blueprint, LinkedIn profile, website, brand kit, logo, launch steps, sending documents or details for their profile" },
  { key: "calls", label: "Calls and calendar", hint: "booking calls, calendar sync, Zoom, BOSS review bookings, events" },
  { key: "inbox", label: "Inbox and email", hint: "Conversations inbox, email connection, Outlook, Gmail, notifications" },
  { key: "training", label: "Training and coaching", hint: "Classroom, lessons, resources, simulators, coaching method, certification" },
  { key: "ava", label: "Ava", hint: "Ava, the in-app AI assistant: how to use her, her answers" },
  { key: "community", label: "Community", hint: "community feed, posts, map, reactions" },
  { key: "other", label: "Other", hint: "anything else" },
] as const;

export type SupportTopicKey = (typeof SUPPORT_TOPICS)[number]["key"];

export function supportTopicLabel(key: string | null | undefined): string {
  return SUPPORT_TOPICS.find((t) => t.key === key)?.label ?? "Not sorted yet";
}
