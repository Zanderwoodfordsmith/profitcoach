import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { connectHeld, inCheckOrder, launchJobsFor, nextToCheck, unfilledGaps, wordsIntoSteps, type LaunchJobFacts } from "./jobs";

const released = { state: "released" as const, note: "Released" };
const facts = (over: Partial<LaunchJobFacts> = {}): LaunchJobFacts => ({
  connect_live: false,
  launch_move: null,
  launch_check_on: null,
  linkedin_connected: true,
  sales_navigator: true,
  good_people: 500,
  about_done: true,
  chain: { "ideal-client": released, voice: released, market: released, linkedin: released, lists: released, campaigns: released },
  pages: { linkedin: "done" },
  sections: { "campaigns:messaging": "done" },
  released: [],
  open: [],
  working: {},
  failed: {},
  ...over,
});
const today = "2026-12-07";
const job = (f: LaunchJobFacts, id: string) => launchJobsFor(f, today).find((j) => j.id === id);

describe("launch jobs", () => {
  it("leads to Go live, which waits for the lists and the Connect words", () => {
    assert.deepEqual(job(facts(), "go-live"), { id: "go-live", title: "Go live", column: "todo", note: "Add the people and switch it on" });
    const waiting = job(facts({ sections: {}, chain: { lists: { state: "next", note: "Ava plans these next" }, campaigns: { state: "next", note: "" } } }), "go-live");
    assert.equal(waiting?.blocked, true);
    assert.equal(waiting?.note, "Waiting on Prospect lists, Connect campaign");
    assert.equal(job(facts({ connect_live: true }), "go-live")?.column, "done");
  });

  it("shows a job as Working while Ava is on it, even with a draft open", () => {
    const f = facts({ open: [{ job_key: "page:linkedin", kind: "draft", sections: ["linkedin:rewrite"] }], working: { "page:linkedin": "Ava is on it" } });
    assert.equal(job(f, "linkedin")?.column, "working");
    assert.equal(job({ ...f, working: {} }, "linkedin")?.column, "check");
  });

  it("asks nobody to check an old Existing connections draft", () => {
    const f = facts({ open: [{ job_key: "page:campaigns", kind: "draft", sections: ["campaigns:conversation"] }] });
    assert.equal(job(f, "existing"), undefined);
    assert.equal(job(f, "connect")?.column, "done");
  });

  it("keeps a job in Your check until the message to the coach is sent", () => {
    const f = facts({ sections: { "campaigns:messaging": "coach" }, open: [{ job_key: "page:campaigns", kind: "message", sections: [] }] });
    assert.equal(job(f, "connect")?.send, true);
    assert.equal(job({ ...f, open: [] }, "connect")?.column, "coach");
  });

  it("holds Go live with the coach until the chase date", () => {
    assert.equal(job(facts({ launch_move: "coach", launch_check_on: "2026-12-10" }), "go-live")?.column, "coach");
    assert.equal(job(facts({ launch_move: "coach", launch_check_on: "2026-12-07" }), "go-live")?.column, "todo");
  });

  it("doesn't count old contacts as lists unless enough are a good fit", () => {
    const chain = { ...facts().chain, lists: { state: "released" as const, note: "1,073 already in their Pool" } };
    assert.equal(job(facts({ chain, good_people: 12 }), "lists")?.column, "todo");
    assert.equal(job(facts({ chain, good_people: 300 }), "lists")?.column, "done");
    assert.equal(job(facts({ sales_navigator: false }), "setup")?.column, "done");
    assert.equal(job(facts({ sales_navigator: false, chain, good_people: 12 }), "setup")?.note, "Get Sales Navigator");
  });

  it("never shows a failed or running import as done", () => {
    const lists = (note: string, over = {}) => job(facts({ chain: { ...facts().chain, lists: { state: "released" as const, note } }, ...over }), "lists");
    assert.deepEqual([lists("The import failed")?.column, lists("The import failed")?.note], ["todo", "The import failed"]);
    assert.deepEqual([lists("Importing now")?.column, lists("Importing now")?.blocked], ["todo", true]);
    assert.equal(lists("Imported", { good_people: 0 })?.column, "done");
    assert.equal(lists("The import failed", { connect_live: true })?.column, "done");
  });

  it("goes to the next one to check, round to the top", () => {
    const at = (column: "check" | "done") => ({ title: "", note: "", column });
    const coaches = [
      { coach_id: "a", name: "A", avatar_url: null, slug: null, sending: false, jobs: [{ id: "voice" as const, ...at("check") }, { id: "lists" as const, ...at("done") }] },
      { coach_id: "b", name: "B", avatar_url: null, slug: null, sending: false, jobs: [{ id: "voice" as const, ...at("check") }] },
    ];
    assert.deepEqual(nextToCheck(coaches, { coachId: "a", jobId: "voice" }), { coachId: "b", jobId: "voice" });
    assert.deepEqual(nextToCheck(coaches, { coachId: "b", jobId: "voice" }), { coachId: "a", jobId: "voice" });
    assert.equal(nextToCheck(coaches.map((c) => ({ ...c, jobs: c.jobs.filter((j) => j.id === "lists") })), null), null);
  });

  it("finishes one coach before the next, extras after everyone", () => {
    const check = (id: "connect" | "voice" | "linkedin" | "offer") => ({ id, title: id, column: "check" as const, note: "" });
    const coach = (id: string) => ({ coach_id: id, name: id, avatar_url: null, slug: null, sending: false, jobs: [check("linkedin"), check("connect"), check("voice"), check("offer")] });
    const order = inCheckOrder([coach("a"), coach("b")]).map((x) => `${x.coach.coach_id} ${x.job.id}`);
    assert.deepEqual(order, ["a connect", "a linkedin", "a voice", "b connect", "b linkedin", "b voice", "a offer", "b offer"]);
  });

  it("only shows Working on the card BCA commented on", () => {
    const open = [
      { job_key: "page:campaigns", kind: "draft", sections: ["campaigns:messaging", "campaigns:conversation"] },
      { job_key: "page:linkedin", kind: "draft", sections: ["linkedin:rewrite"] },
    ];
    assert.equal(job(facts({ open, working: { connect: "x" } }), "connect")?.column, "working");
    assert.equal(job(facts({ open, working: { connect: "x" } }), "linkedin")?.column, "check");
    assert.equal(job(facts({ open, working: { "page:campaigns": "x" } }), "connect")?.column, "working");
  });

  it("says what came of a comment", () => {
    const open = [{ job_key: "page:campaigns", kind: "draft", sections: ["campaigns:messaging"] }];
    assert.equal(job(facts({ open, back: { connect: "changed" } }), "connect")?.note, "Changed as you asked");
    assert.equal(job(facts({ open, back: { connect: "answered" } }), "connect")?.note, "Ava answered, nothing changed");
    // Agreed since: only the message to the coach is left.
    assert.equal(job(facts({ open: [{ job_key: "page:campaigns", kind: "message", sections: [] }], back: { connect: "changed" } }), "connect")?.note, "Message to the coach");
  });

  it("keeps a campaign with blanks out of Your check", () => {
    const draft = (n: number) => facts({ open: [{ job_key: "page:campaigns", kind: "draft", sections: ["campaigns:messaging", "campaigns:conversation"], blanks: { "campaigns:messaging": n, "campaigns:conversation": 0 } }] });
    assert.equal(job(draft(4), "connect")?.column, "todo");
    assert.equal(job(draft(4), "connect")?.note, "Not ready: 4 blanks in it");
    assert.equal(job(draft(0), "connect")?.column, "check");
  });

  it("holds a Connect campaign with no commercial achievement, and Go live with it", () => {
    const f = facts({ sections: {}, open: [{ job_key: "page:campaigns", kind: "draft", sections: ["campaigns:messaging"], held: true }] });
    assert.equal(job(f, "connect")?.column, "todo");
    assert.equal(job(f, "connect")?.note, "Not ready: no commercial achievement yet");
    assert.equal(job(f, "go-live")?.note, "Waiting on Connect campaign");
    assert.equal(connectHeld([{ key: "campaigns:messaging", blocks: [{ type: "callout" }] }]), true);
    assert.equal(connectHeld([{ key: "campaigns:messaging", blocks: [{ type: "message" }] }]), false);
    assert.equal(connectHeld([{ key: "campaigns:conversation", blocks: [] }]), false);
  });

  it("only says the coach is checking an offer BCA released", () => {
    const written = { pages: { linkedin: "done", offer: "coach_review" } } as const;
    assert.equal(job(facts(written), "offer"), undefined);
    assert.equal(job(facts({ ...written, released: ["page:offer"] }), "offer")?.column, "coach");
  });
});

describe("words into Get Calls", () => {
  const plan = [
    { position: 0, step_type: "invite", body: "New A", variants: [{ key: "A", label: "A", body: "New A" }, { key: "B", label: "B", body: "New B" }] },
    { position: 1, step_type: "wait", wait_hours: 24 },
    { position: 2, step_type: "message", body: "New 1", send_mode: "auto" as const },
  ];
  it("changes only the words when the sequence is the same length", () => {
    const current = [
      { position: 0, step_type: "invite", body: "Old", variants: [], config: { open_profile_inmail: true } },
      { position: 1, step_type: "wait", wait_hours: 5 },
      { position: 2, step_type: "message", body: "Old 1", send_mode: "remind" as const },
    ];
    const next = wordsIntoSteps(current, plan);
    assert.equal(next[0].body, "New A");
    assert.equal(next[0].variants?.[1].body, "New B");
    assert.deepEqual(next[0].config, { open_profile_inmail: true });
    assert.equal(next[1].wait_hours, 5);
    assert.deepEqual([next[2].body, next[2].send_mode], ["New 1", "remind"]);
  });
  it("uses the written sequence when it isn't", () => {
    assert.equal(wordsIntoSteps([{ position: 0, step_type: "invite", body: "Old" }], plan).length, 3);
  });
  it("finds gaps that must never go out", () => {
    assert.deepEqual(unfilledGaps("from [-£loss figure] to [+£profit figure] for {first_name}"), ["[-£loss figure]", "[+£profit figure]"]);
  });
});
