import assert from "node:assert/strict";
import { test } from "node:test";

import { launchPercent, launchPieces, type LaunchProgressFacts } from "./launchProgress";

const done = { column: "done" as const, tag: null, note: "Done" };
const campaign = (status: string) => [{ id: "1", name: "x", status }];

function facts(over: Partial<LaunchProgressFacts> = {}, outputs: Partial<LaunchProgressFacts["outputs"]> = {}): LaunchProgressFacts {
  return {
    linkedin_connected: true,
    sales_navigator: true,
    connect_live: true,
    voice: "released",
    cards: { about: done, market: done, linkedin: done, campaigns: done },
    outputs: {
      campaigns: { connect: campaign("running"), vip: campaign("running"), interested: campaign("running"), referral: [], nurture: [] },
      calendar_connected: true,
      booking_pages: 1,
      tagged: { vip: 50, referral: 0 },
      content: { newsletters: 6, posts: 36 },
      reply_alerts: true,
      discreet: false,
      lists: { fit: { good: 500, ok: 0, bad: 0, unchecked: 0 } },
      ...outputs,
    },
    ...over,
  };
}
const share = (f: LaunchProgressFacts, id: string) => launchPieces(f).find((p) => p.id === id)?.share;

test("everything on is 100, with no Referral campaign", () => {
  assert.equal(launchPercent(launchPieces(facts())), 100);
});

test("content holds back an open coach, not one who can't market openly", () => {
  const none = { content: { newsletters: 0, posts: 0 } };
  // 9 of 11 pieces: the voice guide stopped counting (9 Dec).
  assert.equal(launchPercent(launchPieces(facts({}, none))), 82);
  assert.equal(launchPercent(launchPieces(facts({}, { ...none, discreet: true }))), 100);
  assert.equal(share(facts({}, { content: { newsletters: 3, posts: 90 } }), "newsletters"), 0.5);
  assert.equal(share(facts({}, { content: { newsletters: 3, posts: 90 } }), "posts"), 1);
});

test("prospects fill up to 1,000 good fit, and are in once Connect is sending", () => {
  const fit = { good: 250, ok: 900, bad: 0, unchecked: 0 };
  assert.equal(share(facts({ connect_live: false }, { lists: { fit } }), "prospects"), 0.25);
  assert.equal(share(facts({ connect_live: true }, { lists: { fit } }), "prospects"), 1);
});

test("an agreed Connect campaign that isn't sending is never finished", () => {
  assert.equal(share(facts({ connect_live: false }), "connect"), 0.8);
});

test("VIP is half the campaign and half who the coach tags; Interested is the follow-up and the alerts", () => {
  const f = facts({}, { campaigns: { connect: [], vip: campaign("paused"), interested: campaign("draft"), referral: [], nurture: [] }, tagged: { vip: 88, referral: 0 } });
  assert.equal(share(f, "vip"), 0.5);
  assert.equal(share(f, "interested"), 0.5);
});
