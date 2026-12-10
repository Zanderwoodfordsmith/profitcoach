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

/**
 * The launch as one checklist in time order (9 Dec, Zander: "a really nice
 * checklist timeline"): a short video before each call, then what gets done,
 * warm and cold outreach made ready before the Launch call. Days come from
 * LAUNCH_DAYS. Written to the coach.
 */
export type StageRow = { text: string; video?: boolean; note?: string };
export type LaunchStage = { when: string; title: string; text: string; minutes?: number; call?: LaunchCallId; groups: { title?: string; rows: StageRow[] }[] };

const callDay = (id: LaunchCallId) => LAUNCH_DAYS.find((d) => d.call === id)?.day ?? 0;
const VIDEO_FIRST: StageRow = { text: "Watch the short video before the call", video: true };

export const LAUNCH_STAGES: LaunchStage[] = [
  {
    when: "Day 1",
    title: "You join",
    text: "Your part, about an hour.",
    groups: [
      {
        rows: [
          { text: "Talk to Ava for 30 minutes" },
          { text: "Connect LinkedIn and Sales Navigator" },
          { text: "Connect your calendar" },
        ],
      },
    ],
  },
  {
    when: `Day ${callDay("kickoff")}`,
    title: "Kick-off call",
    minutes: 45,
    call: "kickoff",
    text: "We choose who you help.",
    groups: [
      {
        rows: [
          { ...VIDEO_FIRST, note: "It shows the whole launch" },
          { text: "Choose one market" },
          { text: "Get to know that owner" },
          { text: "Pick your first newsletter topic" },
          { text: "Book your Launch call" },
        ],
      },
    ],
  },
  {
    when: `Days ${callDay("kickoff")} to ${callDay("launch")}`,
    title: "We get it ready",
    text: "We build it, then you check it.",
    groups: [
      { title: "Warm: owners you know", rows: [{ text: "Your LinkedIn connections brought in" }, { text: "The owners among them, ready for your VIPs" }] },
      {
        title: "Cold: new owners",
        rows: [
          { text: "Your new LinkedIn profile" },
          { text: `Lists of new owners: ${PEOPLE_GOAL.toLocaleString("en-GB")} good ones`, note: `${ENOUGH_PEOPLE} at least` },
          { text: "Your Connect campaign" },
          { text: "Your first newsletter" },
        ],
      },
      { title: "You", rows: [{ text: "Check it all in Support" }, { text: "Copy your new profile to LinkedIn" }] },
    ],
  },
  {
    when: `Day ${callDay("launch")}`,
    title: "Launch call",
    minutes: 45,
    call: "launch",
    text: `${callDay("launch") - callDay("kickoff")} days after Kick-off. You switch it on.`,
    groups: [
      {
        rows: [
          VIDEO_FIRST,
          { text: "You switch Connect on" },
          { text: "Reply alerts on your phone" },
          { text: "Your first newsletter, ready to go out" },
          { text: "Your first VIP message" },
          { text: "Book your Check-in call" },
        ],
      },
    ],
  },
  {
    when: `Days ${callDay("launch")} to ${callDay("check-in")}`,
    title: "Get going",
    text: "Connect sends by itself. You talk to people.",
    groups: [
      {
        title: "You",
        rows: [
          { text: "Answer replies the same day" },
          { text: `Message a few VIPs each week, up to ${LAUNCH_VIPS}` },
          { text: "A newsletter every two weeks", note: "Ava writes it with you" },
        ],
      },
      { title: "Done for you", rows: [{ text: "Invites and follow-ups, a few more each week" }, { text: "Posts, three a week", note: "If they're in your package" }] },
    ],
  },
  {
    when: `Day ${callDay("check-in")}`,
    title: "Check-in call",
    minutes: 30,
    call: "check-in",
    text: `${callDay("check-in") - callDay("launch")} days after launch.`,
    groups: [{ rows: [VIDEO_FIRST, { text: "Look at your results" }, { text: "Change one thing" }, { text: "Choose what's next" }] }],
  },
];
