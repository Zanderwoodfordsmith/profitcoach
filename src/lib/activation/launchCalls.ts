import type { LaunchCallId } from "./launchPlan";

/**
 * How BCA runs the launch: the three calls and what happens between them
 * (job 174, from Zander and Pam's call on 8 Dec). BCA only: Admin → Coaches →
 * Journey → SOPs. Button and page names are the ones in the app, so change
 * them here when they change there.
 * Text in `say` is spoken to the coach. {first} and [square brackets] are for
 * whoever sends the message to fill in.
 */

export type GuideLink = { label: string; href: string };
export type GuideStep = { text: string; link?: GuideLink };
export type CallPart = { minutes: string; title: string; text: string; say?: string };
export type GuideMessage = { when: string; text: string };

export type CallGuide = {
  kind: "call";
  id: LaunchCallId;
  name: string;
  when: string;
  minutes: number;
  /** One line for the overview. */
  what: string;
  doneWhen: string;
  before: GuideStep[];
  parts: CallPart[];
  after: GuideStep[];
  messages: GuideMessage[];
};

export type BetweenWho = "BCA" | "Ava" | "Coach";
export type BetweenStep = { day: string; who: BetweenWho; title: string; text: string; link?: GuideLink };

export type BetweenGuide = {
  kind: "between";
  id: "getting-ready" | "first-month";
  name: string;
  when: string;
  what: string;
  doneWhen: string;
  /** What `day` counts from. */
  from: string;
  steps: BetweenStep[];
  messages: GuideMessage[];
};

export type LaunchSop = CallGuide | BetweenGuide;

const JOBS: GuideLink = { label: "Launch Jobs", href: "/admin?view=jobs" };
const SUPPORT: GuideLink = { label: "Support", href: "/admin/support" };
/** Where each call is marked held, with its recording (9 Dec). */
const CALLS: GuideLink = { label: "Launch view", href: "/admin?view=launch" };

export const LAUNCH_SOPS: LaunchSop[] = [
  {
    kind: "call",
    id: "kickoff",
    name: "Kick-off call",
    when: "Within 3 days of joining",
    minutes: 45,
    what: "Choose who they help, get to know that owner, and pick the first newsletter.",
    doneWhen: "They've chosen one market, the Ideal Client page is right, the first newsletter has a topic, and the Launch call is booked.",
    before: [
      { text: "Find them on Launch Jobs. Set up should say Connected, About You done. If it doesn't, send the first message below.", link: JOBS },
      { text: "Open their Ideal Client card and press Start Ava. Allow 10 minutes. She fills in Ideal Client, then makes a rough start on the rest." },
      { text: "Read the Ideal Client card, so you know what you'd change. Leave the other cards alone until after the call. If you change one now, Ava won't rewrite it when the market changes." },
    ],
    parts: [
      {
        minutes: "0 to 5",
        title: "Show them round, then the plan",
        text: "Three minutes at most. Open Academy and point at the tabs along the top: Community, Classroom, Calls and Resources. Show them how to message us in Support. Then share the Timeline, full screen.",
        say: "Today we choose who you help. Then we build everything, and in two weeks you switch it on with me.",
      },
      {
        minutes: "5 to 20",
        title: "Pick one market",
        text: "One type of business, in one country, that we can search for on LinkedIn. Best fit: run by the founder, 11 to 50 staff, £1m to £10m turnover. Torn between two? Take the one where they have a result with a number.",
        say: "Who did you get your best result for? Would you like ten more like them?",
      },
      {
        minutes: "20 to 35",
        title: "Get to know that owner",
        text: "This is the avatar. Share their Ideal Client card and go down it together: who they are, what they want less of and more of, what they say, what makes them act, and why they'd pick this coach. Change it as you talk.",
        say: "What does this owner say when they're fed up?",
      },
      {
        minutes: "35 to 40",
        title: "Choose the first newsletter",
        text: "Pick one problem from what they want less of. Get one true story or result that goes with it. Ava writes it after the call.",
        say: "Which of these would they stop and read about?",
      },
      {
        minutes: "40 to 45",
        title: "Book the Launch call",
        text: "Two weeks from today, 45 minutes, in both diaries before you hang up. In Support, open their chat, then Calls on the right, and press Book a call. The invite says support call, so tell them it's their Launch call.",
        say: "Over the next two weeks we'll send you your profile and your messages to check. Answer those quickly and we launch on time.",
      },
    ],
    after: [
      { text: "Give Ava the call first, so she writes from it. Open the coach in All coaches, go to Sources, press Add a source and paste the Zoom transcript.", link: { label: "All coaches", href: "/admin" } },
      { text: "On their Ideal Client card, finish any changes and press Good. Ava then writes the rest from what you agreed." },
      { text: "On the Launch view, under Calls, mark their Kick-off held and paste the Zoom recording link.", link: CALLS },
      { text: "Send the second message below." },
    ],
    messages: [
      {
        when: "Before the call",
        text: "Hi {first}, I'm looking forward to our Kick-off call. By the end of it we'll have chosen who you're going after.\n\nFour things to do before then:\n1. Finish About You with Ava. It takes about 30 minutes.\n2. Connect LinkedIn and your calendar in Settings.\n3. Get Sales Navigator, LinkedIn's paid search. You can have two months free: search \"Sales Navigator free\" in Support, under Help.\n4. Watch How To Choose Your Core Client in the Classroom.\n\nStuck on any of them? Reply here and I'll help.\n\nPam",
      },
      {
        when: "The same day, after the call",
        text: "Great call today, {first}. Here's where we are.\n\nYour market: [market]\nYour first newsletter: [topic]\nWhat we're doing now: your LinkedIn profile, your lists of owners, your Connect campaign and your newsletter.\nWhat you do: check what we send you, and copy your new profile across to LinkedIn.\nNext: your Launch call on [day and time]. That's when you switch it on.\n\nPam",
      },
    ],
  },
  {
    kind: "between",
    id: "getting-ready",
    name: "Getting ready",
    when: "The two weeks after Kick-off",
    what: "Ava writes it, we check it, and the coach agrees it in Support.",
    doneWhen: "The coach has agreed the profile, campaign and newsletter, their LinkedIn is updated, and there are people in the campaign. The only thing left is to switch it on.",
    from: "Days count from the Kick-off call.",
    steps: [
      {
        day: "Day 1",
        who: "Ava",
        title: "Writes everything",
        text: "The LinkedIn profile, the lists of new owners and the Connect campaign, all from the market you agreed. She brings in the coach's LinkedIn connections too.",
      },
      {
        day: "Days 1 to 3",
        who: "BCA",
        title: "Check it",
        text: "Read each card under Your check. Type what to change and press Send to Ava. When it's right, press Good. On Prospect lists, tick the ones with the best scores and press Good, import them.",
        link: JOBS,
      },
      {
        day: "Days 2 to 4",
        who: "BCA",
        title: "Send it to the coach",
        text: "After Good, Ava has a message ready for the coach. Read it and press Send. Ask for all their changes in one go, and give them a day to answer by.",
      },
      {
        day: "Days 2 to 5",
        who: "BCA",
        title: "Write the newsletter with Ava",
        text: "Use as the coach, open Get Calls, Newsletter, and ask Ava to write the first issue on the topic they chose. Give her their story. Read it before you save it, because the coach can see it once it's saved.",
      },
      {
        day: "By day 7",
        who: "Coach",
        title: "Agrees it and updates LinkedIn",
        text: "They tell us in Support what they'd change, then copy their new profile across to LinkedIn.",
      },
      {
        day: "By day 9",
        who: "BCA",
        title: "Make their changes",
        text: "Tell Ava the same day they ask. If it goes back and forth more than twice, Pam rings them.",
        link: SUPPORT,
      },
      {
        day: "By day 10",
        who: "BCA",
        title: "Put people in the campaign",
        text: "Open their Connect campaign, go to Prospects and press Add prospects. Add everyone marked Good. 300 is the least, and the goal is 1,000. Leave the campaign switched off.",
      },
    ],
    messages: [
      {
        when: "If they haven't answered after three days",
        text: "Hi {first}, your [profile and campaign messages] are ready for you to check. It takes about 10 minutes.\n\nCould you tell me by [day] what you'd change? If you're happy with it, just say yes. Then we're on track for your Launch call on [day and time].\n\nPam",
      },
    ],
  },
  {
    kind: "call",
    id: "launch",
    name: "Launch call",
    when: "Two weeks after Kick-off",
    minutes: 45,
    what: "They switch Connect on, get their newsletter, and message their first VIP.",
    doneWhen: "Connect is sending, they know how to use their newsletter, they've messaged one VIP, and the Check-in call is booked.",
    before: [
      { text: "Check their cards. Prospect lists and Connect campaign should both say Done, and the campaign should have at least 300 people in it.", link: JOBS },
      { text: "Check their new profile is on LinkedIn, and that they've connected a calendar with a booking page." },
      { text: "Read their first newsletter once more." },
      { text: "If the people or the messages aren't ready, fix it today or move the call by a day or two. Never run it with nothing to switch on." },
      { text: "Send the first message below." },
    ],
    parts: [
      {
        minutes: "0 to 5",
        title: "Look at their profile",
        text: "They share their screen for this whole call. Open their LinkedIn and check the headline and About are the new ones. Every invite sends people there.",
      },
      {
        minutes: "5 to 12",
        title: "They switch Connect on",
        text: "Get Calls, Campaigns, open Connect. On Prospects, show them who's in it. Go back to Campaigns and let them flip the switch themselves.",
        say: "This is the moment. Go on, switch it on.",
      },
      {
        minutes: "12 to 18",
        title: "Show them what to do with a reply",
        text: "Settings, Profile, Ava reply alerts. Choose Copilot, pick where Ava tells them, and send a test.",
        say: "When someone replies, your phone tells you and Ava has an answer ready. Read it, change it if you like, and send it the same day.",
      },
      {
        minutes: "18 to 30",
        title: "Give them their newsletter",
        text: "Get Calls, Newsletter. Read it together and agree the day it goes out. Then show them how to keep going: ask Ava for the next issue, and ask her to turn this one into a post and a message.",
        say: "You'll never be stuck for something to say. Each newsletter gives you posts and messages too.",
      },
      {
        minutes: "30 to 40",
        title: "Message one VIP together",
        text: "Get Calls, Contacts, Connected owners. They tag a few people VIP, then pick one. Write it together: something personal, then one question, and no selling. They send it themselves. They carry on to 50 VIPs in their own time.",
        say: "Who here would you most like to help?",
      },
      {
        minutes: "40 to 45",
        title: "Say what happens now",
        text: "Book the Check-in call for 30 days from today, 30 minutes.",
        say: "It starts quiet on purpose, to keep your LinkedIn account safe. About 30 invites this week, building up to about 100 a week by week four.",
      },
    ],
    after: [
      { text: "Check their Go live card says Sending.", link: JOBS },
      { text: "On the Launch view, under Calls, mark their Launch call held and paste the Zoom recording link. Their Check-in then shows as due in 30 days.", link: CALLS },
      { text: "Send the second message below." },
    ],
    messages: [
      {
        when: "The day before",
        text: "Hi {first}, tomorrow you go live.\n\nPlease check two things before we speak: your new profile is on LinkedIn, and you can share your screen on Zoom.\n\nSee you at [time].\n\nPam",
      },
      {
        when: "Straight after the call",
        text: "You're live, {first}. Well done.\n\nAbout 30 invites go out this week. That builds up to about 100 a week by week four, which keeps your LinkedIn account safe. A quiet start is normal.\n\nYour three jobs:\n1. Answer anyone who replies the same day. Ava tells you and has an answer ready.\n2. Keep choosing your VIPs until you have 50, and message a few each week.\n3. Put your newsletter out on [day].\n\nWe'll look at how it's going on [day and time]. If you need anything before then, message us here.\n\nPam",
      },
    ],
  },
  {
    kind: "between",
    id: "first-month",
    name: "First month live",
    when: "The 30 days after Launch",
    what: "Connect sends by itself, the coach answers people, and we watch for problems.",
    doneWhen: "About 280 invites have gone out, nobody who replied is still waiting, and we know what to look at on the Check-in call.",
    from: "Days count from the Launch call.",
    steps: [
      {
        day: "All month",
        who: "Ava",
        title: "Sends the invites",
        text: "About 30 in week one, then 60, 90 and 100. Follow-up messages go by themselves. When someone replies, she tells the coach and has an answer ready.",
      },
      {
        day: "Every day",
        who: "Coach",
        title: "Answers replies",
        text: "The same day. When someone's interested, they offer two times to talk.",
      },
      {
        day: "Every week",
        who: "Coach",
        title: "Messages a few VIPs",
        text: "By hand, one at a time, while they carry on choosing until they have 50.",
      },
      {
        day: "Every two weeks",
        who: "Coach",
        title: "Puts out a newsletter",
        text: "Ava writes the next issue with them in about 20 minutes.",
      },
      {
        day: "Day 7",
        who: "BCA",
        title: "Take a quick look",
        text: "Open their Connect campaign. Are invites going out? Is anyone waiting for an answer? If so, message the coach.",
      },
      {
        day: "Day 14",
        who: "BCA",
        title: "Act if it's quiet",
        text: "If nobody has shown interest, Ava drafts a message to the coach for us to approve. Look at who's accepting and change something now. Don't wait for the Check-in call.",
        link: { label: "Ava's nudges", href: "/admin/ava/nudges" },
      },
      {
        day: "Any time",
        who: "BCA",
        title: "Answer their questions",
        text: "In Support, within 24 hours. If it needs talking through, send them the link to book a support call.",
        link: SUPPORT,
      },
    ],
    messages: [],
  },
  {
    kind: "call",
    id: "check-in",
    name: "Check-in call",
    when: "30 days after Launch",
    minutes: 30,
    what: "Look at the results, change one thing, and answer their questions.",
    doneWhen: "They know how it's going, we've agreed one change, and they've chosen what to do next.",
    before: [
      { text: "Open their Connect campaign and read the Overview: invites sent, how many accepted, how many replied. Then check how many calls were booked." },
      { text: "Read every reply they've had. Look for anyone still waiting for an answer." },
      { text: "Decide the one thing you'd change, using the checks in Look at the results." },
    ],
    parts: [
      {
        minutes: "0 to 5",
        title: "Start with a win",
        text: "Name someone who accepted or replied. Then ask how they're finding it.",
        say: "What's going well? What's on your mind?",
      },
      {
        minutes: "5 to 15",
        title: "Look at the results",
        text: "Answer anyone who's waiting first. Then change one thing:\nFew people accept (the average is about 17 in 100): look at who we're asking, and their profile.\nPeople accept but don't reply: change the messages.\nPeople reply but don't book: look at how they answer.",
      },
      {
        minutes: "15 to 25",
        title: "Their questions",
        text: "This part is theirs, and there's no fixed agenda. If they have nothing to ask, look at their VIPs and their newsletter.",
        say: "What do you want to make sure we cover?",
      },
      {
        minutes: "25 to 30",
        title: "They choose what's next",
        text: "Let them pick one thing for the next month and say it out loud. People do what they chose themselves.",
        say: "If you did one thing this month, what would help most?",
      },
    ],
    after: [
      { text: "Make the change with Ava the same day." },
      { text: "On the Launch view, under Calls, mark their Check-in held.", link: CALLS },
      { text: "Send the message below." },
      { text: "If it isn't working, tell Zander that day, with the numbers." },
      { text: "From here they use the group calls and Support." },
    ],
    messages: [
      {
        when: "The same day",
        text: "Good to catch up, {first}.\n\nWhat we changed: [one thing]\nWhat you chose to do next: [their words]\n\nIf you get stuck, message us here. You don't need to wait for a call.\n\nPam",
      },
    ],
  },
];

/** What Zander and Pam decided on 8 Dec, and what they left open. */
export const LAUNCH_DECISIONS: { decided: string[]; open: string[] } = {
  decided: [
    "Every coach gets three one-to-one calls, and Pam runs them.",
    "The first call covers the ideal client, the avatar and the newsletter topic. Showing them round takes three minutes at most.",
    "Ava writes it, Pam or Zander checks it, then the coach sees it.",
    "The coach agrees as much as possible in Support before the Launch call. Switching it on happens live, with us there.",
    "Every coach picks one type of business. We can't build a list from a skill, and choosing by area hasn't worked for us yet.",
    "Coaches don't build their own lists. Ava finds the new owners, and their connections come in by themselves.",
    "Zander and Pam check campaigns together until Pam can do it alone.",
    "A short video before each call, so the coach knows what's coming. The first one shows the whole launch (9 Dec).",
    "The Launch call is 14 days after the Kick-off, and the Check-in 30 days after the Launch call (9 Dec).",
  ],
  open: [
    "Should Ava draft the Ideal Client before the Kick-off call, or wait until after it? For now she does it before, and you change it together on the call.",
    "The video that shows new coaches round. Zander makes it over Christmas, from a recording of how Pam does it.",
    "The three short videos, one before each call. None is made yet.",
    "Are posts part of the main package? For now the timeline says \"If they're in your package\".",
  ],
};

/** What BCA says about dates and results, so every coach hears the same. */
export const PROMISES: { say: string[]; dont: string[] } = {
  say: [
    "We'll have you live within 30 days of joining, and sooner if you do your part quickly.",
    "We agree your messages with you before anything goes out.",
    "The first few weeks are quiet on purpose.",
    "1,000 invites bring one or two booked calls, as a rough guide. That's why your VIPs matter so much.",
  ],
  dont: ["\"It'll all be done tomorrow.\"", "A date for their posts. Ava can't write the full 12 weeks yet.", "How many calls or clients they'll get, or by when."],
};

export const WHEN_STUCK: { problem: string; answer: string; link?: GuideLink }[] = [
  { problem: "About You isn't finished", answer: "Message them the day before. If it's still not done, finish it together on the call and book the Kick-off call again within two days." },
  {
    problem: "No Sales Navigator",
    answer: "Send them the two months free answer. You can still run the Kick-off call. Without it they can't send many invites, so get it sorted before the Launch call.",
    link: { label: "Two months free", href: "/coach/support?tab=help&a=sales-nav-free" },
  },
  { problem: "LinkedIn won't connect", answer: "It's nearly always the password. Send them this answer.", link: { label: "LinkedIn won't connect", href: "/coach/support?tab=help&a=linkedin-connect-password" } },
  { problem: "They can't choose a market", answer: "Take the one where they have the best result with a number. It's the market for this campaign, and they can change it later." },
  { problem: "They have a skill, not an industry", answer: "Still pick one type of business to go after first. We can't search LinkedIn for owners who want help with marketing. They can say yes to anyone else who comes along." },
  { problem: "They did their avatar with Pam before", answer: "Copy it from Google Drive into Sources before you press Start Ava, and she works from it. After that, the Ideal Client page is the only copy." },
  { problem: "They change market after you've pressed Good", answer: "Ava doesn't rewrite work that's already saved. Tell Zander before you change anything." },
  { problem: "No result with a number", answer: "Ava won't write the Connect messages without one. Results from their own career count. Ask: \"What got better because you were there? What was the number before, and after?\"" },
  { problem: "Their owners aren't on LinkedIn much", answer: "Trades, hospitality and care are the usual ones. Tell Zander before you build the list." },
  { problem: "Their employer mustn't find out", answer: "No posts and no newsletter. Tell Zander before the Launch call." },
];
