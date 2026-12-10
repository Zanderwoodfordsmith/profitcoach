import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { callTimes, clientGaps, matchCalendarEvents, mergeCalls, suggestCallTime, weekStart, type ClientCall } from "./calls";

const call = (startsAt: string, extra: Partial<ClientCall> = {}): ClientCall => ({
  id: startsAt,
  contactId: "george",
  startsAt,
  endsAt: null,
  source: "planned",
  hasNotes: false,
  ...extra,
});
const at = (title: string, attendee_emails: string[] = [], all_day = false) => ({
  title,
  attendee_emails,
  all_day,
  starts_at: "2026-12-10T14:00:00.000Z",
  ends_at: "2026-12-10T15:00:00.000Z",
});
const now = new Date("2026-12-08T12:00:00.000Z");

describe("calls found in the coach's calendar", () => {
  const clients = [
    { id: "george", full_name: "George Haynes", email: "george@haynes.co.uk" },
    { id: "jose", full_name: "José O'Neill", email: null },
    { id: "self", full_name: "Ian Finney", email: null },
    { id: "test", full_name: "Test", email: null },
  ];
  const found = (event: ReturnType<typeof at>) => matchCalendarEvents([event], clients, "Ian Finney").map((c) => c.contactId);

  it("matches a full name in the title or the client as a guest", () => {
    assert.deepEqual(found(at("Coaching: George Haynes / Ian")), ["george"]);
    assert.deepEqual(found(at("Monthly catch up", ["George@Haynes.co.uk"])), ["george"]);
    assert.deepEqual(found(at("Jose O’Neill 1:1")), ["jose"]);
  });

  it("leaves out first names, part names, single-word clients, the coach and all-day events", () => {
    assert.deepEqual(found(at("Lunch with George")), []);
    assert.deepEqual(found(at("George Haynesworth")), []);
    assert.deepEqual(found(at("Test the mic")), []);
    assert.deepEqual(found(at("Ian Finney: dentist")), []);
    assert.deepEqual(found(at("George Haynes birthday", [], true)), []);
  });

  it("drops the calendar's copy of a call planned here", () => {
    const planned = call("2026-12-10T14:00:00.000Z");
    const copy = call("2026-12-10T14:15:00.000Z", { id: "cal", source: "calendar" });
    const other = call("2026-12-17T14:00:00.000Z", { id: "cal2", source: "calendar" });
    assert.deepEqual(mergeCalls([planned], [other, copy]).map((c) => c.id), [planned.id, "cal2"]);
  });
});

describe("when a client is next seen", () => {
  it("counts a call going on now as the next one", () => {
    const calls = [call("2026-12-01T12:00:00.000Z"), call("2026-12-08T11:30:00.000Z"), call("2026-12-15T12:00:00.000Z")];
    const { next, last } = callTimes(calls, "george", now);
    assert.equal(next?.startsAt, "2026-12-08T11:30:00.000Z");
    assert.equal(last?.startsAt, "2026-12-01T12:00:00.000Z");
  });

  it("suggests the same day and time, as far apart as last time", () => {
    const weekly = [call(new Date(2026, 10, 25, 14).toISOString()), call(new Date(2026, 11, 2, 14).toISOString())];
    assert.equal(suggestCallTime(weekly, "george", new Date(2026, 11, 8, 12)).getTime(), new Date(2026, 11, 9, 14).getTime());
    assert.equal(suggestCallTime(weekly.slice(1), "george", new Date(2026, 11, 8, 12)).getTime(), new Date(2026, 11, 16, 14).getTime());
  });

  it("gives a new client 10am on the next working day", () => {
    assert.equal(suggestCallTime([], "george", new Date(2026, 11, 11, 16)).getTime(), new Date(2026, 11, 14, 10).getTime());
  });

  it("starts the week on Monday", () => {
    assert.equal(weekStart(new Date(2026, 11, 13, 23)).getDate(), 7);
    assert.equal(weekStart(new Date(2026, 11, 7)).getDate(), 7);
  });
});

describe("what a client still needs", () => {
  const full = {
    boss_score: 42,
    boss_score_premium: null,
    last_assessed_at: "2026-11-20T00:00:00.000Z",
    client_fee_amount: 1500,
    plan: { done: 1, total: 4, focus: null },
  };
  it("says nothing when it's all there", () => {
    const next = call("2026-12-10T14:00:00.000Z");
    assert.deepEqual(clientGaps(full, { next, last: call("2026-12-03T14:00:00.000Z", { hasNotes: true }) }, now), []);
  });
  it("lists what's missing, and a score over 90 days old", () => {
    const empty = { boss_score: null, boss_score_premium: null, last_assessed_at: null, client_fee_amount: null, plan: null };
    assert.deepEqual(clientGaps(empty, { next: null, last: null }, now), ["call", "plan", "score", "price"]);
    assert.deepEqual(clientGaps({ ...full, last_assessed_at: "2026-08-01T00:00:00.000Z" }, { next: call("2026-12-10T14:00:00.000Z"), last: null }, now), ["score"]);
  });
  it("asks for notes only on recent calls we can keep notes for", () => {
    const next = call("2026-12-10T14:00:00.000Z");
    assert.deepEqual(clientGaps(full, { next, last: call("2026-12-03T14:00:00.000Z") }, now), ["notes"]);
    assert.deepEqual(clientGaps(full, { next, last: call("2026-12-03T14:00:00.000Z", { source: "calendar" }) }, now), []);
    assert.deepEqual(clientGaps(full, { next, last: call("2026-11-01T14:00:00.000Z") }, now), []);
  });
});
