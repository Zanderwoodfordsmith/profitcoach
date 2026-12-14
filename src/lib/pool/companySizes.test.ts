import assert from "node:assert/strict";
import { test } from "node:test";
import { toSalesNavImportProgressView } from "../salesNavigator/activeImportView";
import { lookAgainFrom, sizeLookupProgress } from "./companySizes";

const NOW = Date.parse("2026-12-14T12:00:00Z");

test("they can look again a week after one that finished, and straight away after one that broke", () => {
  assert.equal(lookAgainFrom(null, NOW), null);
  assert.equal(lookAgainFrom({ at: "2026-12-10T12:00:00Z", result: "done" }, NOW)?.toISOString(), "2026-12-17T12:00:00.000Z");
  assert.equal(lookAgainFrom({ at: "2026-12-07T11:00:00Z", result: "done" }, NOW), null);
  assert.equal(lookAgainFrom({ at: "2026-12-14T11:00:00Z", result: "stopped" }, NOW), null);
});

test("progress names the size being read", () => {
  const view = (label: string, over = {}) =>
    toSalesNavImportProgressView({ id: "1", status: "running", segment_index: 1, segment_total: 9, segment_plan: [{ label: "Self-employed" }, { label }], ...over });
  assert.equal(sizeLookupProgress(view("11-50 · 1–2 yrs")), "Looking up sizes: 11 to 50 staff (2 of 9).");
  assert.equal(sizeLookupProgress(view("Self-employed")), "Looking up sizes: self-employed (2 of 9).");
  assert.equal(sizeLookupProgress(view("1-10", { status: "pending" })), "Starts when your other import has finished.");
  assert.equal(sizeLookupProgress(view("1-10", { status: "succeeded", saved_to_list: false })), "Saving the sizes we found.");
});
