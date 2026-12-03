/**
 * The Today list (job 329): what a coach should do today, fitted to the
 * minutes they have and to what is in their account. Pure, so it can be
 * tested; loadTodayState.ts gathers the inputs.
 *
 * Order (3 Dec 2026): people waiting first (always shown, whatever the time),
 * then VIP messages, other hand-sent messages, tagging when lists run low,
 * likes and comments on VIPs' posts (which also lift SSI), posts and the
 * newsletter, and one weekly job. What doesn't fit goes under "If you have more
 * time". VIP is never sent for them: when time is short, fewer VIPs today, not
 * automation.
 *
 * Content: BCA writes the coach's posts and newsletters for the first 12 weeks
 * after launch, so then the coach only approves drafts (and BCA is told when
 * there are none). After that, the coach writes them with Ava.
 */

export const MINUTE_CHOICES = [15, 30, 45, 60, 90] as const;
export const DEFAULT_MINUTES = 30;

/** Minutes each kind of action takes, roughly, done properly. */
export const MINUTES_EACH = {
  reply: 2,
  call: 5,
  vip: 3, // read their profile, send, 20-second voice note
  handSend: 2,
  tag: 5, // a batch of 10 tags
  introducerTag: 5,
  comments: 10, // five thoughtful comments
  vipPost: 2, // read it, like or leave one real comment
  approvePosts: 3, // each draft
  post: 10,
  newsletter: 20,
  introducerCall: 15,
  weekReview: 10,
} as const;

export const VIP_AIM = 50;
/** Personal VIP messages a day at most (3 Dec: about 10 personal touches a day, done well). */
export const VIP_PER_DAY = 10;
export const INTRODUCER_AIM = 10;
export const SSI_FOR_40_A_DAY = 70;
export const POSTS_A_WEEK = 3;
/** BCA writes posts and newsletters for this long after launch (Posts for 12 weeks, 6 newsletters). */
export const BCA_WRITES_DAYS = 84;

export type TodayPerson = {
  id: string;
  name: string;
  detail?: string | null;
  href?: string | null;
  when?: string | null;
  avatar?: string | null;
  /** The campaign this person came from; null = not from a campaign. */
  source?: { label: string; kind: string } | null;
  interested?: boolean;
};

export type TodayCall = { id: string; name: string; start: string; end: string | null };

export type TodayContent = {
  /** Before launch and for 12 weeks after: BCA writes the content. */
  bcaWrites: boolean;
  /** Posted or scheduled this week (Monday to Sunday). */
  postsThisWeek: number;
  /** Drafts waiting for the coach to approve. */
  draftPosts: number;
  /** Scheduled to go out in the next 7 days. */
  postsScheduledNextWeek: number;
  hasNewsletter: boolean;
  /** Next issue's due date (last issue + the cadence); null if none sent yet. */
  nextNewsletterAt: string | null;
  /** The number of the next issue (1 = the first). */
  newsletterNumber: number;
  /** Due within 3 days, or overdue. */
  newsletterDueSoon: boolean;
  newsletterDrafts: number;
};

export type TodayState = {
  firstName: string | null;
  /** Calls booked today (fixed blocks in the time view). */
  callsToday: TodayCall[];
  /** 0 = Sunday … 6 = Saturday, in the coach's time zone. */
  weekday: number;
  minutes: number;
  minutesSet: boolean;
  linkedInConnected: boolean;
  /** Replies Ava marked interested: always shown. */
  repliesWaiting: TodayPerson[];
  /** Friendly or unsorted replies (thanks, hello): fitted to the time. Pitches and "no thanks" are left out. */
  friendlyReplies: TodayPerson[];
  callsDue: TodayPerson[];
  vipDue: TodayPerson[];
  vipLater: number;
  /** People still working through a VIP campaign (not finished). */
  vipActive: number;
  hasVipCampaign: boolean;
  otherDue: TodayPerson[];
  vipTagged: number;
  introducersTagged: number;
  referralOff: boolean;
  recentAccepts: TodayPerson[];
  daysSincePost: number | null;
  postScheduledSoon: boolean;
  ssi: number | null;
  invitesThisWeek: number;
  weeklyInviteCap: number;
  /** People who commented on the coach's own posts and haven't had a reply. */
  postComments: TodayPerson[];
  /** VIPs' recent posts not yet commented on or marked done. */
  vipPosts: number;
  content: TodayContent;
};

export type TodayTask = {
  id: string;
  title: string;
  why: string;
  minutes: number;
  href?: string;
  people?: TodayPerson[];
  /** How many more people are behind the ones shown. */
  morePeople?: number;
};

export type TodayPlan = {
  budget: number;
  planned: number;
  waiting: TodayTask[];
  today: TodayTask[];
  later: TodayTask[];
  /** Shown when there's nothing to plan (e.g. LinkedIn not connected). */
  blocker: string | null;
  /** Things BCA needs to do for this coach (no drafts ready). Shown to admins only. */
  forBca: string[];
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function clampMinutes(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MINUTES;
  return Math.min(240, Math.max(5, Math.round(n)));
}

export function buildTodayPlan(s: TodayState): TodayPlan {
  const budget = clampMinutes(s.minutes);
  const waiting: TodayTask[] = [];
  const today: TodayTask[] = [];
  const later: TodayTask[] = [];
  const forBca: string[] = [];

  if (s.repliesWaiting.length) {
    const n = s.repliesWaiting.length;
    waiting.push({
      id: "replies",
      title: `Reply to ${plural(n, "interested person", "interested people")}`,
      why: "Ava has a reply drafted for each, offering two times. Answer within the hour: a yes left overnight goes cold.",
      minutes: n * MINUTES_EACH.reply,
      href: "/coach/conversations",
      people: s.repliesWaiting.slice(0, 5),
      morePeople: Math.max(0, n - 5),
    });
  }
  if (s.callsDue.length) {
    const n = s.callsDue.length;
    waiting.push({
      id: "calls",
      title: `Phone ${plural(n, "interested person", "interested people")}`,
      why: "They said yes. A call today books far more meetings than a message.",
      minutes: n * MINUTES_EACH.call,
      href: "/coach/campaigns",
      people: s.callsDue.slice(0, 5),
      morePeople: Math.max(0, n - 5),
    });
  }
  if (s.postComments.length) {
    const n = s.postComments.length;
    waiting.push({
      id: "post-comments",
      title: `Reply to ${plural(n, "comment")} on your posts`,
      why: "Reply under their comment on LinkedIn. It keeps your post going, and it's an easy way to start a conversation.",
      minutes: n * MINUTES_EACH.reply,
      people: s.postComments.slice(0, 5),
      morePeople: Math.max(0, n - 5),
    });
  }

  let left = budget - waiting.reduce((sum, t) => sum + t.minutes, 0);
  const fit = (task: TodayTask) => {
    if (task.minutes <= left) {
      today.push(task);
      left -= task.minutes;
    } else {
      later.push(task);
    }
  };

  // Friendly replies: real conversations come before new outreach.
  if (s.friendlyReplies.length) {
    const canDo = Math.min(s.friendlyReplies.length, Math.max(0, Math.floor(left / MINUTES_EACH.reply)));
    if (canDo > 0) {
      today.push({
        id: "friendly",
        title: `Answer ${plural(canDo, "friendly reply", "friendly replies")}`,
        why: "Thanks and hellos. End each reply with a question so the conversation keeps going.",
        minutes: canDo * MINUTES_EACH.reply,
        href: "/coach/conversations",
        people: s.friendlyReplies.slice(0, Math.min(canDo, 5)),
        morePeople: Math.max(0, canDo - 5),
      });
      left -= canDo * MINUTES_EACH.reply;
    }
    const rest = s.friendlyReplies.length - canDo;
    if (rest > 0) {
      later.push({
        id: "friendly-more",
        title: `${plural(rest, "more friendly reply", "more friendly replies")}`,
        why: "Not urgent. Get to them this week.",
        minutes: rest * MINUTES_EACH.reply,
        href: "/coach/conversations",
      });
    }
  }

  // VIP: as many as the time allows; the rest wait for tomorrow.
  if (s.vipDue.length) {
    const canDo = Math.min(s.vipDue.length, VIP_PER_DAY, Math.max(0, Math.floor(left / MINUTES_EACH.vip)));
    if (canDo > 0) {
      today.push({
        id: "vip",
        title: `Send ${plural(canDo, "VIP message")}`,
        why: "Owners you already know. Send each one yourself and add a short voice note: that's what makes it personal.",
        minutes: canDo * MINUTES_EACH.vip,
        href: "/coach/campaigns",
        people: s.vipDue.slice(0, canDo).slice(0, 5),
        morePeople: Math.max(0, canDo - 5),
      });
      left -= canDo * MINUTES_EACH.vip;
    }
    const rest = s.vipDue.length - canDo;
    if (rest > 0) {
      later.push({
        id: "vip-more",
        title: `${plural(rest, "more VIP message")}`,
        why: "They'll still be here tomorrow. Better a few done well than all of them rushed.",
        minutes: rest * MINUTES_EACH.vip,
        href: "/coach/campaigns",
      });
    }
  }

  if (s.otherDue.length) {
    const n = s.otherDue.length;
    fit({
      id: "hand-sends",
      title: `Send ${plural(n, "message")} waiting for you`,
      why: "Steps in your campaigns set to send by hand.",
      minutes: n * MINUTES_EACH.handSend,
      href: "/coach/campaigns",
      people: s.otherDue.slice(0, 5),
      morePeople: Math.max(0, n - 5),
    });
  }

  // Tagging, only when the VIP list is short or everyone on it has been messaged.
  const vipRunDry = s.hasVipCampaign && s.vipActive === 0 && s.vipDue.length === 0 && s.vipLater === 0;
  if (s.vipTagged < VIP_AIM || vipRunDry) {
    fit({
      id: "tag-vip",
      title: "Tag 10 owners you know as VIP",
      why: vipRunDry
        ? `Everyone on your VIP list has had their messages (${s.vipTagged} tagged). Add 10 more so VIP keeps going.`
        : `You have ${s.vipTagged} VIP${s.vipTagged === 1 ? "" : "s"}. Aim for ${VIP_AIM}. Look in Connected owners for people you'd love as clients.`,
      minutes: MINUTES_EACH.tag,
      href: "/coach/contacts",
    });
  }
  if (!s.referralOff && s.introducersTagged < INTRODUCER_AIM) {
    fit({
      id: "tag-introducers",
      title: "Tag 5 people who could introduce you",
      why: `Accountants, solicitors, suppliers, old colleagues. You have ${s.introducersTagged}; aim for ${INTRODUCER_AIM}.`,
      minutes: MINUTES_EACH.introducerTag,
      href: "/coach/contacts",
    });
  }

  const lowSsi = s.ssi != null && s.ssi < SSI_FOR_40_A_DAY;
  const ssiNote = lowSsi
    ? ` It also lifts your SSI (now ${Math.round(s.ssi!)}): at ${SSI_FOR_40_A_DAY} LinkedIn lets you send 40 invites a day instead of 20.`
    : "";
  if (s.vipPosts > 0) {
    const n = Math.min(s.vipPosts, 5);
    fit({
      id: "vip-posts",
      title: `Like or comment on ${plural(n, "VIP post")}`,
      why: `Your VIPs posted this week. One real comment makes your next message feel familiar.${ssiNote}`,
      minutes: n * MINUTES_EACH.vipPost,
      href: "#today-vips",
    });
  } else {
    fit({
      id: "comments",
      title: "Comment on 5 owners' posts",
      why: `Start with people who just accepted, so your name is familiar before your next message lands.${ssiNote}`,
      minutes: MINUTES_EACH.comments,
      people: s.recentAccepts.slice(0, 5),
    });
  }

  const c = s.content;
  const issue = `newsletter ${c.newsletterNumber}`;
  if (c.bcaWrites) {
    // BCA writes; the coach approves. Nothing ready = BCA's job, not the coach's.
    if (c.draftPosts > 0) {
      fit({
        id: "approve-posts",
        title: `Approve ${plural(c.draftPosts, "post")}`,
        why: "BCA wrote them for you. Read each one, change anything that doesn't sound like you, then approve it.",
        minutes: Math.min(15, c.draftPosts * MINUTES_EACH.approvePosts),
        href: "/coach/content",
      });
    } else if (c.postsScheduledNextWeek === 0) {
      forBca.push("No posts drafted or scheduled for the next 7 days.");
    }
    if (c.newsletterDueSoon || !c.hasNewsletter) {
      if (c.newsletterDrafts > 0) {
        fit({
          id: "approve-newsletter",
          title: `Approve ${issue}`,
          why: "BCA wrote it for you. Read it through and change anything that doesn't sound like you.",
          minutes: 10,
          href: "/coach/newsletters",
        });
      } else {
        forBca.push(c.hasNewsletter ? `Newsletter ${c.newsletterNumber} is due and isn't drafted.` : "No newsletter drafted yet.");
      }
    }
  } else {
    if (c.postsThisWeek < POSTS_A_WEEK && !s.postScheduledSoon && (s.daysSincePost == null || s.daysSincePost >= 2)) {
      fit({
        id: "post",
        title: "Write this week's post with Ava",
        why: `${c.postsThisWeek} of ${POSTS_A_WEEK} this week. Ava writes the first draft in your voice; add one line of your own.`,
        minutes: MINUTES_EACH.post,
        href: "/coach/content",
      });
    }
    if (c.hasNewsletter && c.newsletterDueSoon) {
      fit({
        id: "newsletter",
        title: `Write ${issue} with Ava`,
        why: "It goes to everyone who subscribed. Ava drafts it from your last posts; you check it and add a story.",
        minutes: MINUTES_EACH.newsletter,
        href: "/coach/newsletters",
      });
    }
  }

  if (s.weekday === 3 && !s.referralOff) {
    fit({
      id: "introducer-call",
      title: "Phone one person who could introduce you",
      why: "Once a week. Ask: \"Who do you know who's stretched too thin?\" A call works better than a message.",
      minutes: MINUTES_EACH.introducerCall,
    });
  }
  if (s.weekday === 5) {
    fit({
      id: "week-review",
      title: "Look back at your week with Ava",
      why: "Invites, accepts, replies, calls. Spot what to change for next week.",
      minutes: MINUTES_EACH.weekReview,
    });
  }

  return {
    budget,
    planned: waiting.concat(today).reduce((sum, t) => sum + t.minutes, 0),
    waiting,
    today,
    later,
    blocker: s.linkedInConnected ? null : "Connect LinkedIn so your campaign messages and replies show up here.",
    forBca,
  };
}
