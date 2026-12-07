import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchesReplyDate, normalizeReplyDateFilter } from "./replyDateFilter";

const NOW = new Date("2026-12-07T12:00:00").getTime();
const at = (local: string) => new Date(local).toISOString();

describe("matchesReplyDate", () => {
  it("lets everyone through when no date is chosen", () => {
    assert.equal(matchesReplyDate(null, "all", NOW), true);
    assert.equal(matchesReplyDate(null, "..", NOW), true);
  });
  it("keeps recent replies and drops old or undated ones", () => {
    assert.equal(matchesReplyDate(at("2026-12-03T09:00:00"), "7d", NOW), true);
    assert.equal(matchesReplyDate(at("2026-11-20T09:00:00"), "7d", NOW), false);
    assert.equal(matchesReplyDate(at("2026-11-20T09:00:00"), "30d", NOW), true);
    assert.equal(matchesReplyDate(null, "30d", NOW), false);
  });
  it("includes both end days of a range", () => {
    const range = "2026-12-01..2026-12-03";
    assert.equal(matchesReplyDate(at("2026-12-01T00:00:00"), range, NOW), true);
    assert.equal(matchesReplyDate(at("2026-12-03T23:30:00"), range, NOW), true);
    assert.equal(matchesReplyDate(at("2026-12-04T00:10:00"), range, NOW), false);
    assert.equal(matchesReplyDate(at("2026-12-06T00:10:00"), "2026-12-04..", NOW), true);
  });
});

describe("normalizeReplyDateFilter", () => {
  it("falls back to all for anything unknown", () => {
    assert.equal(normalizeReplyDateFilter(undefined), "all");
    assert.equal(normalizeReplyDateFilter("nope"), "all");
    assert.equal(normalizeReplyDateFilter("2026-12-01.."), "2026-12-01..");
  });
});
