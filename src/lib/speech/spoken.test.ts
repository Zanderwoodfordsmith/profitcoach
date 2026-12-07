import assert from "node:assert/strict";
import test from "node:test";

import { forSpeech, isGoodbye, isInterrupting, replySoFar, speechPieces } from "./spoken";

test("says the words, not the markdown", () => {
  assert.equal(forSpeech("**Jack** is next: [open it](/admin/x).\n- One\n- Two"), "Jack is next: open it. One Two");
});

test("waits for a sentence to finish while she is still writing", () => {
  assert.deepEqual(speechPieces("Jack is at £1.5", false), { pieces: [], used: 0 });
  const first = speechPieces("Jack is at £1.5m. Shall", false);
  assert.deepEqual(first.pieces, ["Jack is at £1.5m."]);
  assert.deepEqual(speechPieces("Jack is at £1.5m. Shall we?".slice(first.used), true).pieces, ["Shall we?"]);
});

test("nothing left over is nothing to say", () => {
  assert.deepEqual(speechPieces("", true).pieces, []);
  assert.deepEqual(speechPieces(" \n", true).pieces, []);
});

test("only a plain goodbye ends the conversation", () => {
  assert.ok(isGoodbye("That's all, thanks."));
  assert.ok(isGoodbye("Okay, bye Ava"));
  assert.ok(!isGoodbye("Stop the campaign"));
  assert.ok(!isGoodbye("Is that all for Jack?"));
});

test("a line before a lookup is said straight away, and once", () => {
  const before = [{ type: "assistant", text: "Let me check." }];
  assert.deepEqual(speechPieces(replySoFar(before), false).pieces, []);
  const during = [...before, { type: "tool" }];
  const first = speechPieces(replySoFar(during), false);
  assert.deepEqual(first.pieces, ["Let me check."]);
  const after = [...during, { type: "assistant", text: "You have 12." }];
  assert.deepEqual(speechPieces(replySoFar(after).slice(first.used), true).pieces, ["You have 12."]);
});

test("talking over her counts, her own echo and a cough don't", () => {
  const hers = "Kanwaldeep's campaign is on screen. Does that work for you?";
  assert.ok(isInterrupting("no, change the first", hers));
  assert.ok(isInterrupting("stop", hers));
  assert.ok(!isInterrupting("campaign is on screen", hers));
  assert.ok(!isInterrupting("mm", hers));
  assert.ok(!isInterrupting("yeah, okay", hers));
  assert.ok(!isInterrupting("check in the board now", "Checking the board now."));
});
