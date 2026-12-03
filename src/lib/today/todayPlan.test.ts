import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTodayPlan, type TodayContent, type TodayPerson, type TodayState } from "./todayPlan";

const people = (n: number, prefix = "p"): TodayPerson[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, name: `Person ${i}` }));

const content = (over: Partial<TodayContent> = {}): TodayContent => ({
  bcaWrites: false,
  postsThisWeek: 1,
  draftPosts: 0,
  postsScheduledNextWeek: 0,
  hasNewsletter: true,
  nextNewsletterAt: null,
  newsletterNumber: 4,
  newsletterDueSoon: false,
  newsletterDrafts: 0,
  ...over,
});

const base = (over: Partial<TodayState> = {}): TodayState => ({
  firstName: "Octave",
  callsToday: [],
  weekday: 2,
  minutes: 30,
  minutesSet: true,
  linkedInConnected: true,
  repliesWaiting: [],
  friendlyReplies: [],
  callsDue: [],
  vipDue: [],
  vipLater: 0,
  vipActive: 0,
  hasVipCampaign: true,
  otherDue: [],
  vipTagged: 80,
  introducersTagged: 20,
  referralOff: false,
  recentAccepts: people(3, "a"),
  daysSincePost: 1,
  postScheduledSoon: false,
  ssi: 75,
  invitesThisWeek: 40,
  weeklyInviteCap: 100,
  postComments: [],
  vipPosts: 0,
  content: content(),
  ...over,
});

const ids = (tasks: { id: string }[]) => tasks.map((t) => t.id);

describe("buildTodayPlan", () => {
  it("always shows people waiting, even past the time budget", () => {
    const plan = buildTodayPlan(base({ minutes: 15, repliesWaiting: people(10), callsDue: people(2) }));
    assert.deepEqual(ids(plan.waiting), ["replies", "calls"]);
    assert.equal(plan.waiting[0].people?.length, 5);
    assert.equal(plan.waiting[0].morePeople, 5);
    assert.equal(plan.today.length, 0);
  });

  it("fits fewer VIP messages into less time, and never drops the rest", () => {
    const short = buildTodayPlan(base({ minutes: 15, vipDue: people(20) }));
    assert.equal(short.today[0].id, "vip");
    assert.equal(short.today[0].minutes, 15); // 5 messages at 3 minutes
    assert.ok(short.later.some((t) => t.id === "vip-more" && t.title.startsWith("15 more")));

    const long = buildTodayPlan(base({ minutes: 90, vipDue: people(20) }));
    assert.equal(long.today[0].minutes, 30); // 10 a day at most
    assert.ok(long.later.some((t) => t.id === "vip-more" && t.title.startsWith("10 more")));
  });

  it("asks for VIP tags when the list is short or has run dry", () => {
    assert.ok(ids(buildTodayPlan(base({ vipTagged: 12 })).today).includes("tag-vip"));
    const dry = buildTodayPlan(base({ vipTagged: 80, vipActive: 0, vipDue: [], vipLater: 0 }));
    assert.ok(dry.today.find((t) => t.id === "tag-vip")?.why.includes("Everyone on your VIP list"));
    assert.ok(!ids(buildTodayPlan(base({ vipTagged: 80, vipActive: 30 })).today).includes("tag-vip"));
  });

  it("skips introducer work when referrals are off", () => {
    const plan = buildTodayPlan(base({ introducersTagged: 0, referralOff: true, weekday: 3, minutes: 90 }));
    assert.ok(!ids(plan.today).includes("tag-introducers"));
    assert.ok(!ids(plan.today).includes("introducer-call"));
  });

  it("explains SSI only when it is under 70", () => {
    const low = buildTodayPlan(base({ ssi: 47 })).today.find((t) => t.id === "comments");
    assert.match(low!.why, /SSI \(now 47\)/);
    const high = buildTodayPlan(base({ ssi: 75 })).today.find((t) => t.id === "comments");
    assert.doesNotMatch(high!.why, /SSI/);
  });

  it("asks for this week's post only when under 3, after two quiet days, nothing scheduled", () => {
    const post = buildTodayPlan(base({ daysSincePost: 4 })).today.find((t) => t.id === "post");
    assert.equal(post?.title, "Write this week's post with Ava");
    assert.match(post!.why, /^1 of 3 this week/);
    assert.ok(!ids(buildTodayPlan(base({ daysSincePost: 4, postScheduledSoon: true })).today).includes("post"));
    assert.ok(!ids(buildTodayPlan(base({ daysSincePost: 1 })).today).includes("post"));
    assert.ok(!ids(buildTodayPlan(base({ daysSincePost: 4, content: content({ postsThisWeek: 3 }) })).today).includes("post"));
  });

  it("asks for the newsletter with Ava when it's due", () => {
    const plan = buildTodayPlan(base({ minutes: 90, content: content({ newsletterDueSoon: true }) }));
    assert.equal(plan.today.find((t) => t.id === "newsletter")?.title, "Write newsletter 4 with Ava");
    assert.ok(!ids(buildTodayPlan(base({ minutes: 90 })).today).includes("newsletter"));
  });

  it("while BCA writes, the coach approves drafts and BCA hears when there are none", () => {
    const drafts = buildTodayPlan(base({ minutes: 90, daysSincePost: 9, content: content({ bcaWrites: true, draftPosts: 4 }) }));
    assert.equal(drafts.today.find((t) => t.id === "approve-posts")?.title, "Approve 4 posts");
    assert.ok(!ids(drafts.today).includes("post"));
    assert.deepEqual(drafts.forBca, []);

    const none = buildTodayPlan(
      base({ minutes: 90, daysSincePost: 9, content: content({ bcaWrites: true, newsletterDueSoon: true }) })
    );
    assert.ok(!ids(none.today).some((id) => id.startsWith("approve") || id === "post" || id === "newsletter"));
    assert.equal(none.forBca.length, 2);
  });

  it("puts comments on the coach's posts with the people waiting", () => {
    const plan = buildTodayPlan(base({ minutes: 15, postComments: people(2, "c") }));
    assert.deepEqual(ids(plan.waiting), ["post-comments"]);
    assert.equal(plan.waiting[0].title, "Reply to 2 comments on your posts");
  });

  it("VIPs' posts take the place of the general comments task", () => {
    const plan = buildTodayPlan(base({ vipPosts: 3 }));
    assert.ok(ids(plan.today).includes("vip-posts"));
    assert.ok(!ids(plan.today).includes("comments"));
    assert.equal(plan.today.find((t) => t.id === "vip-posts")?.minutes, 6);
  });

  it("fits friendly replies before VIP and leaves the rest for later", () => {
    const plan = buildTodayPlan(base({ minutes: 15, friendlyReplies: people(10), vipDue: people(5) }));
    assert.equal(plan.today[0].id, "friendly");
    assert.equal(plan.today[0].minutes, 14); // 7 replies
    assert.ok(plan.later.some((t) => t.id === "friendly-more"));
    assert.ok(plan.later.some((t) => t.id === "vip-more"));
  });

  it("puts what doesn't fit under later and counts planned minutes", () => {
    const plan = buildTodayPlan(base({ minutes: 15, vipTagged: 10, introducersTagged: 0, daysSincePost: 5 }));
    assert.ok(plan.planned <= 15);
    assert.ok(plan.later.length > 0);
  });
});
