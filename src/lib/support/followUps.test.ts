import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dueLabel, followUpFor } from "./followUps";

const now = new Date(2026, 11, 7, 15);
const ago = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
const task = (due_on: string, body = "Send the plan") => ({ id: due_on, report_id: "r", body, due_on });
const base = { tasks: [], waitingOnCoach: true, lastActivityAt: ago(1), bcaSinceCoach: [ago(1)], now };

describe("followUpFor", () => {
  it("brings a chat back on the day its task is due, whatever its status", () => {
    const due = { ...base, waitingOnCoach: false, tasks: [task("2026-12-07")] };
    assert.deepEqual(followUpFor(due), { kind: "task", text: "Send the plan" });
    assert.equal(followUpFor({ ...due, tasks: [task("2026-12-08")] }), null);
  });
  it("shows the oldest task first", () => {
    assert.equal(followUpFor({ ...base, tasks: [task("2026-12-07", "b"), task("2026-12-05", "a")] })?.text, "a");
  });
  it("brings back a coach who hasn't answered for five days", () => {
    assert.equal(followUpFor({ ...base, lastActivityAt: ago(4.9) }), null);
    assert.equal(followUpFor({ ...base, lastActivityAt: ago(5.1) })?.text, "No reply for 5 days");
    assert.equal(followUpFor({ ...base, lastActivityAt: ago(9), waitingOnCoach: false }), null);
  });
  it("brings back a promise on its day, after any real task, and still chases before it", () => {
    const promised = { ...task("2026-12-06", "Send the video"), suggested: true };
    assert.equal(followUpFor({ ...base, tasks: [promised] })?.text, "Promised: Send the video");
    assert.equal(followUpFor({ ...base, tasks: [promised, task("2026-12-07")] })?.text, "Send the plan");
    const later = { ...promised, due_on: "2026-12-20" };
    assert.equal(followUpFor({ ...base, lastActivityAt: ago(6), tasks: [later] })?.kind, "quiet");
  });
  it("waits for a later task instead of chasing", () => {
    assert.equal(followUpFor({ ...base, lastActivityAt: ago(9), tasks: [task("2026-12-20")] }), null);
  });
  it("says to call after two unanswered chases, not after messages in a row", () => {
    const quiet = { ...base, lastActivityAt: ago(5.5) };
    assert.equal(followUpFor({ ...quiet, bcaSinceCoach: [ago(5.5), ago(11), ago(17)] })?.text, "Gone quiet, try calling");
    assert.equal(followUpFor({ ...quiet, bcaSinceCoach: [ago(5.5), ago(5.6), ago(5.7)] })?.text, "No reply for 5 days");
  });
});

describe("dueLabel", () => {
  it("reads plainly", () => {
    assert.deepEqual(
      ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-14"].map((d) => dueLabel(d, now)),
      ["2 days late", "1 day late", "Today", "Tomorrow", "14 Dec"]
    );
  });
});
