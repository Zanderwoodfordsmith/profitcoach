import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { wordDiff } from "./wordDiff";

const before = (parts: ReturnType<typeof wordDiff>) => parts.filter((p) => p.kind !== "new").map((p) => p.text).join("");
const after = (parts: ReturnType<typeof wordDiff>) => parts.filter((p) => p.kind !== "old").map((p) => p.text).join("");

describe("wordDiff", () => {
  it("shows a swap as the old words, then the new", () => {
    assert.deepEqual(wordDiff("cutting out the doubling up.", "cutting out the overlap."), [
      { text: "cutting out the ", kind: "same" },
      { text: "doubling up.", kind: "old" },
      { text: "overlap.", kind: "new" },
    ]);
  });
  it("loses nothing from either side", () => {
    for (const [a, b] of [
      ["Hi {first_name},\n\nOne two three.", "Hi {first_name},\n\nTwo three\nfour five."],
      ["", "New words here"],
      ["All of it goes", ""],
      ["I ask because that's how we did it: prices", "I ask because at TGW we grew revenue from $4.5M to $8M: prices"],
    ]) {
      assert.equal(before(wordDiff(a, b)), a);
      assert.equal(after(wordDiff(a, b)), b);
    }
  });
});
