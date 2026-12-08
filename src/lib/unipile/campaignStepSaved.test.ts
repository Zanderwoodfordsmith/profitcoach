import assert from "node:assert/strict";
import { test } from "node:test";
import { applySavedSteps, keepUnsavedSteps } from "./campaignStepSaved";

type Step = { id?: string; body: string };

test("nothing typed since the save: the saved copy is used", () => {
  const sent: Step[] = [{ body: "a" }];
  const saved: Step[] = [{ id: "1", body: "a" }];
  assert.equal(applySavedSteps(sent, sent, saved), saved);
});

test("words typed while saving are kept, and a new step still gets its id", () => {
  const first: Step = { id: "1", body: "a" };
  const sent: Step[] = [first, { body: "b" }];
  const current: Step[] = [first, { body: "b and more" }];
  const saved: Step[] = [{ id: "1", body: "a" }, { id: "2", body: "b" }];
  assert.deepEqual(applySavedSteps(current, sent, saved), [
    { id: "1", body: "a" },
    { id: "2", body: "b and more" },
  ]);
});

test("a step deleted while saving stays deleted", () => {
  const a: Step = { id: "1", body: "a" };
  const b: Step = { id: "2", body: "b" };
  assert.deepEqual(applySavedSteps([b], [a, b], [{ ...a }, { ...b }]), [b]);
});

test("Ava's steps show, but a message being typed keeps its words", () => {
  const mine = [
    { id: "1", step_type: "invite", body: "old" },
    { id: "2", step_type: "message", body: "half typed" },
  ];
  const hers = [
    { id: "8", step_type: "invite", body: "new" },
    { id: "9", step_type: "message", body: "new too" },
  ];
  assert.deepEqual(keepUnsavedSteps(mine, hers, new Set([1])), [hers[0], { id: "9", step_type: "message", body: "half typed" }]);
  assert.deepEqual(keepUnsavedSteps(mine, hers, new Set()), hers);
  assert.deepEqual(keepUnsavedSteps(mine, [hers[1]!], new Set([1])), [hers[1]]);
});
