import assert from "node:assert/strict";
import { test } from "node:test";

import { groupCoaches, launchFacts, launchGroup } from "./launchGroup";

const today = "2026-12-07";

test("sorts itself when nothing is set", () => {
  assert.equal(launchGroup({ launching: true, connect_live: true }, today), "sending");
  assert.equal(launchGroup({ launching: true, connect_live: false }, today), "ours");
  assert.equal(launchGroup({ launching: false, connect_live: true }, today), "none");
});

test("waiting and later come back to us on their day", () => {
  assert.equal(launchGroup({ launching: true, launch_move: "coach", launch_check_on: "2026-12-10" }, today), "coach");
  assert.equal(launchGroup({ launching: true, launch_move: "coach", launch_check_on: "2026-12-07" }, today), "ours");
  assert.equal(launchGroup({ launching: true, launch_move: "review", launch_check_on: "2026-12-10" }, today), "review");
  assert.equal(launchGroup({ launching: true, launch_move: "review", launch_check_on: "2026-12-07" }, today), "ours");
  assert.equal(launchGroup({ launching: true, launch_move: "later", launch_check_on: "2026-12-01" }, today), "ours");
  assert.equal(launchGroup({ launching: true, launch_move: "later" }, today), "later");
});

test("a sending coach can be set back to BCA to do", () => {
  assert.equal(launchGroup({ launching: true, connect_live: true, launch_move: "ours" }, today), "ours");
});

test("groups in order, due coaches first, the rest in the order given", () => {
  const list = [
    { id: "sending", launching: true, connect_live: true },
    { id: "first", launching: true },
    { id: "waiting", launching: true, launch_move: "coach" as const, launch_check_on: "2026-12-10" },
    { id: "second", launching: true },
    { id: "due", launching: true, launch_move: "coach" as const, launch_check_on: "2026-12-06" },
  ];
  assert.deepEqual(groupCoaches(list, today).map((c) => c.id), ["due", "first", "second", "waiting", "sending"]);
});

test("the live line says only what the app can see", () => {
  const ready = { launching: true, linkedin_connected: true, sales_navigator: true };
  assert.deepEqual(launchFacts(ready, []), []);
  assert.deepEqual(launchFacts(ready, ["Profile", "Campaigns"]), ["Check: Profile, Campaigns"]);
  assert.deepEqual(launchFacts({ ...ready, sales_navigator: false }, []), ["No Sales Navigator yet"]);
  assert.deepEqual(launchFacts({ ...ready, sales_navigator: null }, []), []);
  assert.deepEqual(launchFacts({ ...ready, linkedin_connected: false, sales_navigator: null }, []), ["LinkedIn not connected"]);
  assert.deepEqual(launchFacts({ ...ready, launching: false, linkedin_connected: false }, []), []);
  const answered = { ...ready, about_you_done_at: "2026-11-26T17:59:25Z" };
  assert.deepEqual(launchFacts(answered, []), ["About You done 26 Nov"]);
  assert.deepEqual(launchFacts(answered, ["Profile"]), ["Check: Profile"]);
  assert.deepEqual(launchFacts({ ...answered, connect_live: true }, []), []);
});
