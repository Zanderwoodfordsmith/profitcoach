import type { CampaignKind } from "@/lib/practiceKnowledge/boardData";

/**
 * The four campaigns every coach runs (agreed 28 Nov), in plain words. One
 * version for the Blueprint's Campaigns page, Ava's page map and anything
 * that explains them later, so coaches read the same thing everywhere.
 */
export type FourCampaign = {
  kind: Exclude<CampaignKind, "nurture">;
  name: string;
  /** Who it goes to and what it sends. */
  line: string;
  /** What the coach does. */
  you: string;
};

export const FOUR_CAMPAIGNS: FourCampaign[] = [
  {
    kind: "connect",
    name: "Connect",
    line: "New owners from your lists. A connection request with a short note, then a few follow-ups.",
    you: "It runs by itself. You answer the replies.",
  },
  {
    kind: "vip",
    name: "VIP",
    line: "Owners you already know, tagged VIP. A personal message to each one, never a connection request.",
    you: "Ava drafts each message. You send it yourself, with a voice note.",
  },
  {
    kind: "referral",
    name: "Referral",
    line: "People who know the owners you want to meet, tagged Introducer. A personal note, then you ask who they know.",
    you: "You tag who to ask. Ava drafts the note.",
  },
  {
    kind: "interested",
    name: "Interested",
    line: "Starts when someone says yes, does the BOSS Score or misses a call.",
    you: "You get an alert and Ava drafts your reply, so you can offer a call fast.",
  },
];
