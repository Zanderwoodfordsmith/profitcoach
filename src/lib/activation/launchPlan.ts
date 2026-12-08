import { ENOUGH_PEOPLE, PEOPLE_GOAL } from "@/lib/launch/jobs";
import { LAUNCH_NEWSLETTERS, LAUNCH_POSTS, LAUNCH_VIPS } from "@/lib/launch/launchProgress";

/**
 * The launch in plain words (job 174, 8 Dec): four days that matter, who gets
 * which message, and what fully launched means. Written to the coach, so the
 * pictures in src/components/launchPlan can be shown to coaches as they are.
 * How BCA runs the calls, and the days between them, is in launchCalls.ts.
 */

export type LaunchCallId = "kickoff" | "launch" | "check-in";

/** The four days. `then` is what happens between this one and the next. */
export const LAUNCH_DAYS: {
  day: number;
  title: string;
  minutes?: number;
  text: string;
  call?: LaunchCallId;
  then?: { title: string; items: { name?: string; text: string }[] };
}[] = [
  {
    day: 1,
    title: "You join",
    text: "Welcome to BCA.",
    then: { title: "You get set up", items: [{ text: "Talk to Ava for 30 minutes" }, { text: "Connect LinkedIn and Sales Navigator" }, { text: "Connect your calendar" }] },
  },
  {
    day: 3,
    title: "Kick-off call",
    minutes: 45,
    call: "kickoff",
    text: "We choose who you help.",
    then: {
      title: "We get it ready",
      items: [{ text: "Your LinkedIn profile" }, { text: "Your lists: new owners, and owners you already know" }, { text: "Your Connect campaign" }, { text: "Your first newsletter" }, { text: "You check it all in Support" }],
    },
  },
  {
    day: 17,
    title: "Launch call",
    minutes: 45,
    call: "launch",
    text: "You switch Connect on, get your newsletter and message your first VIP.",
    then: {
      title: "Your campaigns run",
      items: [
        { name: "Connect", text: "sends by itself" },
        { name: "VIP", text: "you message owners you know" },
        { name: "Interested", text: "Ava helps you answer anyone who says yes" },
      ],
    },
  },
  { day: 47, title: "Check-in call", minutes: 30, call: "check-in", text: "We look at your results, change one thing and answer your questions." },
];

/** The same launch week by week (8 Dec, after Brian's install picture). Day 17 is in week 3; day 47 is in week 7. */
export type WeekWho = "you" | "bca" | "together";
export type WeekIcon = "ava" | "connect" | "write" | "list" | "send" | "call" | "profile" | "star" | "message" | "reply" | "news" | "improve";
export type WeekStep = { who: WeekWho; icon: WeekIcon; text: string; call?: LaunchCallId };

export const WEEK_WHO: Record<WeekWho, string> = { bca: "Done for you", together: "Done together", you: "You do it" };

export const LAUNCH_MONTHS: { title: string; focus: string; weeks: { label: string; steps: WeekStep[] }[] }[] = [
  {
    title: "Month 1",
    focus: "Build it and go live",
    weeks: [
      {
        label: "Week 1",
        steps: [
          { who: "you", icon: "ava", text: "Talk to Ava" },
          { who: "you", icon: "connect", text: "Connect LinkedIn and calendar" },
          { who: "together", icon: "call", text: "Kick-off call", call: "kickoff" },
          { who: "bca", icon: "write", text: "Profile and Connect campaign written" },
        ],
      },
      {
        label: "Week 2",
        steps: [
          { who: "bca", icon: "list", text: "Lists finished" },
          { who: "bca", icon: "news", text: "First newsletter written" },
          { who: "you", icon: "reply", text: "Check it all in Support" },
          { who: "you", icon: "profile", text: "Update your LinkedIn" },
        ],
      },
      {
        label: "Week 3",
        steps: [
          { who: "together", icon: "call", text: "Launch call", call: "launch" },
          { who: "bca", icon: "send", text: "First invites go out" },
          { who: "you", icon: "news", text: "Newsletter goes out" },
        ],
      },
      {
        label: "Week 4",
        steps: [
          { who: "you", icon: "star", text: "Choose and message your VIPs" },
          { who: "you", icon: "reply", text: "Answer replies" },
        ],
      },
    ],
  },
  {
    title: "Month 2",
    focus: "Get conversations going",
    weeks: [
      { label: "Weeks 5 and 6", steps: [{ who: "bca", icon: "write", text: "Posts written" }] },
      {
        label: "Weeks 7 and 8",
        steps: [
          { who: "together", icon: "call", text: "Check-in call", call: "check-in" },
          { who: "bca", icon: "improve", text: "One thing improved" },
        ],
      },
    ],
  },
  { title: "Month 3", focus: "Keep going", weeks: [{ label: "Weeks 9 to 12", steps: [{ who: "you", icon: "reply", text: "Keep talking to owners" }] }] },
];

/** What keeps running, and the column of LAUNCH_MONTHS' weeks it starts in (from 1). */
export const LAUNCH_RUNNING: { name: string; text: string; from: number }[] = [
  { name: "Connect", text: "sends by itself", from: 3 },
  { name: "Interested", text: "when someone says yes, Ava has a reply ready", from: 3 },
  { name: "VIP", text: "you message owners you know", from: 3 },
  { name: "Newsletter", text: "one every two weeks", from: 3 },
  { name: "Posts", text: "three a week", from: 5 },
];

/** Who gets which campaign. */
export const AUDIENCES: { who: string; what: string; campaign: string; how: string }[] = [
  { who: "Owners you don't know", what: "We find them in Sales Navigator by industry, staff, place and job title.", campaign: "Connect", how: "Sends by itself" },
  { who: "Your VIPs", what: `The ${LAUNCH_VIPS} owners you know and would most like to help. You choose them.`, campaign: "VIP", how: "You send each one" },
  { who: "Anyone who says yes", what: "From Connect or VIP.", campaign: "Interested", how: "Ava writes a reply, you send it" },
];

/**
 * What fully launched means. Covers every piece the Launch page counts
 * (launchPieces in launchProgress.ts) except the voice guide, which Ava writes
 * for herself, plus the connections import. The 1,000
 * (PEOPLE_GOAL) is all their lists added together: about 12 weeks of invites
 * at 100 a week after the warm-up, to match the 12 weeks of content.
 */
export type ChecklistRow = { text: string; note?: string; later?: boolean };
export type ChecklistPart = { title: string; rows: ChecklistRow[] };
export const LAUNCH_CHECKLIST: { title: string; hint: string; parts: ChecklistPart[] }[] = [
  {
    title: "Set up",
    hint: "So we can start",
    parts: [
      { title: "Connected", rows: [{ text: "LinkedIn" }, { text: "Sales Navigator" }, { text: "Calendar, with a booking page" }] },
      { title: "About them", rows: [{ text: "About You finished" }, { text: "Ideal Client agreed" }] },
    ],
  },
  {
    title: "Private",
    hint: "Only the people they message see it",
    parts: [
      {
        title: "Lists",
        rows: [
          { text: `New owners: ${PEOPLE_GOAL.toLocaleString("en-GB")} good ones`, note: `All their lists added together. ${ENOUGH_PEOPLE} is the least to go live.` },
          { text: "Connections brought in", note: "Connected owners fills itself from these" },
          { text: `VIPs: ${LAUNCH_VIPS} chosen`, later: true },
        ],
      },
      {
        title: "Campaigns",
        rows: [{ text: "Connect campaign sending" }, { text: "VIP campaign on", later: true }, { text: "Interested campaign on", later: true }, { text: "Reply alerts on their phone" }],
      },
    ],
  },
  {
    title: "Public",
    hint: "Anyone on LinkedIn can see it",
    parts: [
      { title: "Profile", rows: [{ text: "LinkedIn profile updated" }] },
      {
        title: "12 weeks of content",
        rows: [
          { text: `${LAUNCH_NEWSLETTERS} newsletters`, note: "One every two weeks", later: true },
          { text: `${LAUNCH_POSTS} posts`, note: "Three a week", later: true },
        ],
      },
    ],
  },
];
