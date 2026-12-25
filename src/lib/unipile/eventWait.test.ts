import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  campaignEventFrom,
  dueAgainstEvent,
  eventIsOver,
  eventWaitOutOfOrder,
  isAfterReminder,
  isReminderStep,
  nextSendFrom,
  reminderDeadline,
  sendsAtAnyHourNow,
  type TimedStep,
} from "./eventWait";

const DAY = 24;
const WEEK = 7 * DAY;
const before = (hours: number) => ({ step_type: "wait", wait_hours: hours, config: { before_event: true } });
const after = (hours: number) => ({ step_type: "wait", wait_hours: hours, config: { after_event: true } });
const wait = (hours: number) => ({ step_type: "wait", wait_hours: hours, config: {} });
const send = (step_type = "email") => ({ step_type });
const seq = (...steps: Omit<TimedStep, "position">[]): TimedStep[] =>
  steps.map((s, position) => ({ ...s, position }));

// Webinar: Thu 25 Feb 2027, 7pm UK.
const webinar = campaignEventFrom({ event_at: "2027-02-25T19:00:00Z", timezone: "Europe/London" })!;
const at = (iso: string) => new Date(iso);
const daysBefore = (days: number, minutes = 0) =>
  new Date(webinar.at.getTime() - days * 86_400_000 + minutes * 60_000);

// 0 "You're in", 2 three weeks, 4 two weeks, 6 one week, 8 one hour.
const reminders = seq(
  send(), before(3 * WEEK), send(), before(2 * WEEK), send(), before(WEEK), send(), before(1), send()
);

describe("nextSendFrom", () => {
  it("waits for the reminder's time before the date", () => {
    const next = nextSendFrom({ steps: reminders, position: 1, event: webinar, now: daysBefore(30) });
    assert.equal(next.position, 2);
    assert.deepEqual(next.at, daysBefore(21));
  });

  it("skips reminders whose time has gone when someone joins late", () => {
    const next = nextSendFrom({ steps: reminders, position: 1, event: webinar, now: daysBefore(10) });
    assert.equal(next.position, 6);
    assert.deepEqual(next.at, daysBefore(7));
    assert.deepEqual(next.passed.map((p) => [p.step.position, p.missed]), [[2, true], [4, true]]);
  });

  it("finishes someone who joins after it has started", () => {
    const next = nextSendFrom({ steps: reminders, position: 1, event: webinar, now: daysBefore(-1) });
    assert.equal(next.completed, true);
  });

  it("holds people at the wait until there is a date", () => {
    const next = nextSendFrom({ steps: reminders, position: 1, event: null, now: daysBefore(30) });
    assert.deepEqual([next.position, next.at, next.completed], [1, null, false]);
  });

  it("webinar put back 4 weeks: people waiting for 2 weeks stay on it, at the new date", () => {
    const later = { ...webinar, at: at("2027-03-25T19:00:00Z") };
    const now = daysBefore(15);
    const next = nextSendFrom({ steps: reminders, position: 4, event: later, now, alreadyWaiting: true });
    assert.equal(next.position, 4);
    assert.deepEqual(next.at, at("2027-03-11T19:00:00Z"));
  });

  it("webinar brought forward: people waiting for 2 weeks go on to 1 week", () => {
    const now = daysBefore(20);
    const sooner = { ...webinar, at: new Date(now.getTime() + 9 * 86_400_000) };
    const next = nextSendFrom({ steps: reminders, position: 4, event: sooner, now, alreadyWaiting: true });
    assert.equal(next.position, 6);
    assert.deepEqual(next.at, new Date(now.getTime() + 2 * 86_400_000));
  });

  it("still sends one that is a few minutes late, never one past the start", () => {
    const steps = seq(before(0.25), send());
    assert.equal(nextSendFrom({ steps, position: 0, event: webinar, now: daysBefore(0, -10) }).position, 1);
    assert.equal(nextSendFrom({ steps, position: 0, event: webinar, now: daysBefore(0, 1) }).completed, true);
  });

  it("times a follow-up for after the event, even for someone who missed the reminder", () => {
    const steps = seq(before(1), send(), wait(DAY), send());
    const next = nextSendFrom({ steps, position: 0, event: webinar, now: daysBefore(0, -20) });
    assert.equal(next.position, 3);
    assert.deepEqual(next.at, daysBefore(-1, -60));
  });

  it("never skips a connection request, and starts afresh after it", () => {
    const steps = seq(before(3 * WEEK), send("invite"), send("message"));
    const next = nextSendFrom({ steps, position: 0, event: webinar, now: daysBefore(5) });
    assert.equal(next.position, 1);
    assert.equal(isReminderStep(steps, 1), false);
    assert.equal(isReminderStep(steps, 2), false);
  });

  it("ordinary waits work as they did", () => {
    const now = daysBefore(30);
    const next = nextSendFrom({ steps: seq(send(), wait(48), send()), position: 1, event: null, now });
    assert.deepEqual([next.position, next.at], [2, new Date(now.getTime() + 48 * 3600_000)]);
  });
});

describe("reminder times", () => {
  it("keeps 7pm at 7pm when the clocks change in between", () => {
    const april = campaignEventFrom({ event_at: "2027-04-01T18:00:00Z", timezone: "Europe/London" })!;
    assert.deepEqual(dueAgainstEvent(seq(before(WEEK), send()), 1, april), at("2027-03-25T19:00:00Z"));
  });

  it("a held-up reminder can go until the next one's time, the last until the start", () => {
    assert.deepEqual(reminderDeadline(reminders, 4, webinar), daysBefore(7));
    assert.deepEqual(reminderDeadline(reminders, 8, webinar), webinar.at);
    assert.equal(reminderDeadline(reminders, 0, webinar), null);
  });

  it("a thank-you after the event has no deadline", () => {
    const steps = seq(before(1), send(), wait(DAY), send());
    assert.equal(isAfterReminder(steps, 3), true);
    assert.equal(reminderDeadline(steps, 3, webinar), null);
  });
});

// 1 the hour before, 3 an hour after it starts, 5 a day after.
const around = seq(before(1), send(), after(1), send(), after(DAY), send());

describe("follow-ups after the date", () => {
  it("counts on from the date, at the same clock time for whole days", () => {
    assert.deepEqual(dueAgainstEvent(around, 3, webinar), daysBefore(0, 60));
    assert.deepEqual(dueAgainstEvent(around, 5, webinar), daysBefore(-1));
    const clocksChange = campaignEventFrom({ event_at: "2027-03-27T19:00:00Z", timezone: "Europe/London" })!;
    assert.deepEqual(dueAgainstEvent(around, 5, clocksChange), at("2027-03-28T18:00:00Z"));
  });

  it("a reminder before it still stops at the start, not at the first follow-up", () => {
    assert.deepEqual(reminderDeadline(around, 1, webinar), webinar.at);
    const next = nextSendFrom({ steps: around, position: 1, event: webinar, now: daysBefore(0, 5), alreadyWaiting: true });
    assert.deepEqual([next.position, next.at], [3, daysBefore(0, 60)]);
  });

  it("a held-up follow-up goes until the next one's time, the last at any time", () => {
    assert.deepEqual(reminderDeadline(around, 3, webinar), daysBefore(-1));
    assert.equal(reminderDeadline(around, 5, webinar), null);
  });

  it("someone added the next morning gets the one they can still use", () => {
    const morning = daysBefore(0, 14 * 60);
    const next = nextSendFrom({ steps: around, position: 0, event: webinar, now: morning });
    assert.deepEqual([next.position, next.at], [3, morning]);
    const later = nextSendFrom({ steps: around, position: 0, event: webinar, now: daysBefore(-1, 60) });
    assert.equal(later.position, 5);
    assert.equal(nextSendFrom({ steps: around, position: 0, event: webinar, now: daysBefore(-3) }).completed, true);
  });

  it("webinar put back after it should have started: nobody is thanked for coming until the new one", () => {
    const later = { ...webinar, at: at("2027-03-04T19:00:00Z") };
    const next = nextSendFrom({ steps: around, position: 3, event: later, now: daysBefore(0, 30), alreadyWaiting: true });
    assert.deepEqual([next.position, next.at], [3, at("2027-03-04T20:00:00Z")]);
  });

  it("two steps at the same time both go", () => {
    const steps = seq(after(1), send(), after(1), send("message"));
    assert.equal(reminderDeadline(steps, 1, webinar), null);
    assert.equal(nextSendFrom({ steps, position: 2, event: webinar, now: daysBefore(0, 63) }).position, 3);
  });

  it("is over once the follow-ups are too", () => {
    assert.equal(eventIsOver(around, webinar, daysBefore(1)), false);
    assert.equal(eventIsOver(around, webinar, daysBefore(-1)), false);
    assert.equal(eventIsOver(around, webinar, daysBefore(-3)), true);
    assert.equal(eventIsOver(reminders, webinar, daysBefore(0, 1)), true);
  });

  it("spots waits in the wrong order", () => {
    assert.equal(eventWaitOutOfOrder(around), null);
    assert.equal(eventWaitOutOfOrder(reminders), null);
    assert.equal(eventWaitOutOfOrder(seq(after(DAY), send(), before(1), send()))?.position, 2);
  });

  it("one held up for hours waits for the morning, unless it is about to be too late", () => {
    assert.equal(sendsAtAnyHourNow(webinar.at, null, daysBefore(0, 30)), true);
    assert.equal(sendsAtAnyHourNow(webinar.at, null, daysBefore(0, 8 * 60)), false);
    assert.equal(sendsAtAnyHourNow(daysBefore(0, -180), webinar.at, daysBefore(0, -30)), true);
  });
});
