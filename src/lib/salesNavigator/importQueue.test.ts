import assert from "node:assert/strict";
import { test } from "node:test";

import { isRetryableUnipileSearch } from "@/lib/unipile/salesNavImportJob";

import { nextToStart } from "./importJob";

const row = (id: string, coach_id: string, status: string) => ({ id, coach_id, status });

test("one import at a time per coach, oldest waiting first", () => {
  assert.deepEqual(nextToStart([row("1", "a", "running"), row("2", "a", "pending"), row("3", "b", "pending"), row("4", "b", "pending")]), ["3"]);
  assert.deepEqual(nextToStart([row("2", "a", "pending"), row("5", "a", "pending")]), ["2"]);
  assert.deepEqual(nextToStart([row("5", "a", "pending"), row("6", "a", "running")]), []);
});

test("a moment's outage is tried again, a refusal isn't", () => {
  for (const status of [429, 502, 503, 504, 520, 524]) assert.equal(isRetryableUnipileSearch({ ok: false, status }), true);
  for (const status of [400, 401, 403, 404, 500]) assert.equal(isRetryableUnipileSearch({ ok: false, status }), false);
  assert.equal(isRetryableUnipileSearch({ ok: true, status: 200 }), false);
});
