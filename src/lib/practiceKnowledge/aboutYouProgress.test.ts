import assert from "node:assert/strict";
import { test } from "node:test";

import { withinReplyDays } from "./aboutYouProgress";

test("the thank you stays up for 2 working days, weekends not counted", () => {
  const on = (day: string) => withinReplyDays("2026-12-04T16:00:00Z", new Date(`${day}T12:00:00Z`)); // a Friday
  assert.deepEqual(["2026-12-04", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"].map(on), [true, true, true, true, false]);
});
