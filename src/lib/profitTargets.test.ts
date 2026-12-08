import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { labelRows } from "./profitTargets";

describe("target labels", () => {
  it("moves a label up a line when two targets sit close together", () => {
    // Need £990k and Great £1.3M against Amazing £2M: Great fits beside Amazing, Need goes up.
    assert.deepEqual(labelRows([0.495, 0.65, 1], 0.3), [1, 0, 0]);
    assert.deepEqual(labelRows([0.2, 0.6, 1], 0.3), [0, 0, 0]);
  });
});
