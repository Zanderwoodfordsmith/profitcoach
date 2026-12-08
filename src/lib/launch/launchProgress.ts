import { cardPoints, type BoardCard } from "@/lib/practiceKnowledge/blueprintBoard";
import type { CoachOutputFacts } from "@/lib/practiceKnowledge/boardData";

import { PEOPLE_GOAL } from "./jobs";

/**
 * How far a coach's launch is (7 Dec), from what's really there rather than
 * Blueprint pages. Stage 1 is getting set up and the three campaigns (Connect,
 * VIP, Interested), stage 2 is content. Every piece counts the same. Referral
 * isn't part of a launch. A coach who can't market openly has no stage 2.
 * Browser-safe.
 */

export const LAUNCH_VIPS = 50;
export const LAUNCH_NEWSLETTERS = 6;
/** Three a week for 12 weeks. */
export const LAUNCH_POSTS = 36;
/** The 12 weeks of content, in days. */
export const LAUNCH_CONTENT_DAYS = 84;

export type LaunchPiece = {
  id: string;
  label: string;
  stage: 1 | 2;
  /** 0 to 1. */
  share: number;
  note: string;
};

export type LaunchProgressFacts = {
  linkedin_connected: boolean;
  sales_navigator?: boolean | null;
  connect_live: boolean;
  voice: "check" | "released" | "none";
  cards: Record<string, Pick<BoardCard, "column" | "tag" | "note">>;
  outputs: Pick<CoachOutputFacts, "campaigns" | "calendar_connected" | "booking_pages" | "tagged" | "content" | "reply_alerts" | "discreet"> & {
    lists: Pick<CoachOutputFacts["lists"], "fit">;
  };
};

const upTo = (n: number, aim: number) => Math.min(1, n / aim);

export function launchPieces(c: LaunchProgressFacts): LaunchPiece[] {
  const o = c.outputs;
  const page = (slug: string) => (c.cards[slug] ? cardPoints(c.cards[slug]) / 5 : 0);
  const pageNote = (slug: string) => c.cards[slug]?.note ?? "Not started";
  const running = (kind: "vip" | "interested") => o.campaigns[kind].some((x) => x.status === "running");
  const good = o.lists.fit?.good ?? 0;
  const calendar = o.calendar_connected && o.booking_pages > 0;
  const out: LaunchPiece[] = [
    {
      id: "linkedin",
      label: "LinkedIn",
      stage: 1,
      share: !c.linkedin_connected ? 0 : c.sales_navigator === false ? 0.5 : 1,
      note: !c.linkedin_connected ? "Not connected" : c.sales_navigator === false ? "No Sales Navigator" : "Connected",
    },
    { id: "calendar", label: "Calendar", stage: 1, share: calendar ? 1 : 0, note: calendar ? "Connected" : o.calendar_connected ? "No booking page" : "Not connected" },
    { id: "about", label: "About You", stage: 1, share: page("about"), note: pageNote("about") },
    { id: "market", label: "Ideal Client", stage: 1, share: page("market"), note: pageNote("market") },
    {
      id: "voice",
      label: "Voice guide",
      stage: 1,
      share: c.voice === "released" ? 1 : c.voice === "check" ? 0.6 : 0,
      note: c.voice === "released" ? "Released" : c.voice === "check" ? "Ava's draft to check" : "Not written",
    },
    { id: "profile", label: "LinkedIn profile", stage: 1, share: page("linkedin"), note: pageNote("linkedin") },
    {
      id: "prospects",
      label: "Prospects",
      stage: 1,
      share: c.connect_live ? 1 : upTo(good, PEOPLE_GOAL),
      note: `${good.toLocaleString("en-GB")} good fit, goal ${PEOPLE_GOAL.toLocaleString("en-GB")}`,
    },
    {
      id: "connect",
      label: "Connect campaign",
      stage: 1,
      // Written and agreed is most of it; the rest is switching it on.
      share: c.connect_live ? 1 : Math.min(0.8, page("campaigns")),
      note: c.connect_live ? "Sending" : "Not sending yet",
    },
    {
      id: "vip",
      label: "VIP campaign",
      stage: 1,
      // Half ours (the campaign is on), half the coach's (who goes in it).
      share: (running("vip") ? 0.5 : 0) + upTo(o.tagged.vip, LAUNCH_VIPS) / 2,
      note: `${running("vip") ? "On" : "Off"}, ${o.tagged.vip} of ${LAUNCH_VIPS} tagged`,
    },
    {
      id: "interested",
      label: "Interested",
      stage: 1,
      share: (running("interested") ? 0.5 : 0) + (o.reply_alerts ? 0.5 : 0),
      note: `Follow-up ${running("interested") ? "on" : "off"}, alerts ${o.reply_alerts ? "on" : "off"}`,
    },
  ];
  if (o.discreet) return out;
  const { newsletters, posts } = o.content;
  out.push(
    { id: "newsletters", label: "Newsletters", stage: 2, share: upTo(newsletters, LAUNCH_NEWSLETTERS), note: `${newsletters} of ${LAUNCH_NEWSLETTERS}` },
    { id: "posts", label: "Posts", stage: 2, share: upTo(posts, LAUNCH_POSTS), note: `${posts} of ${LAUNCH_POSTS}` }
  );
  return out;
}

/** The whole launch as a percentage: 100 only when every piece is finished. */
export function launchPercent(pieces: LaunchPiece[]): number {
  if (!pieces.length) return 0;
  const exact = (pieces.reduce((sum, p) => sum + p.share, 0) / pieces.length) * 100;
  return pieces.every((p) => p.share >= 1) ? 100 : Math.min(99, Math.round(exact));
}
