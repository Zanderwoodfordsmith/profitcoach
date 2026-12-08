import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizePayloadPatch } from "./sanitize";

describe("long Blueprint answers", () => {
  it("keeps long lines, long answers and long lists in full", () => {
    const line = "a".repeat(1_500);
    const lines = Array.from({ length: 40 }, (_, i) => `${i} ${line}`);
    const story = "b".repeat(9_000);
    const patch = sanitizePayloadPatch(
      { proof: { proudest: { value: lines }, uniqueness: { value: story } } },
      "coach_edit"
    );
    assert.deepEqual(patch.proof?.proudest?.value, lines);
    assert.equal(patch.proof?.uniqueness?.value, story);
  });
});
