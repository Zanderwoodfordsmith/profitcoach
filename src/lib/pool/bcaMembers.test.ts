import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBcaMember, linkedInMemberNumber } from "./bcaMembers";
import { createEmptyPoolFilters, normalizePoolFilters, poolRowMatchesFilters } from "./poolFilters";
import type { PoolPerson } from "./poolPeople";

describe("linkedInMemberNumber", () => {
  it("reads the same number from a profile code and a Sales Navigator code", () => {
    const profile = linkedInMemberNumber("ACoAAA1ii7AB1pdYYK006ZAyi0BY5GdVmucvask");
    assert.equal(profile, 0x0d628bb0);
    assert.equal(linkedInMemberNumber("https://www.linkedin.com/in/ACwAAA1ii7ABsomeOtherTail123/"), profile);
  });

  it("ignores ordinary profile names", () => {
    assert.equal(linkedInMemberNumber("https://www.linkedin.com/in/acacia-smith-12345678/"), null);
    assert.equal(linkedInMemberNumber("https://www.linkedin.com/in/theprofitcoach/"), null);
    assert.equal(linkedInMemberNumber(null), null);
  });
});

describe("isBcaMember", () => {
  const index = {
    bySlug: new Map([["jo-coach", "jo"]]),
    byNumber: new Map([[0x0d628bb0, "jo"]]),
  };

  it("matches the normal link, a coded link, or a LinkedIn id on its own", () => {
    assert.equal(isBcaMember(index, "me", "https://www.linkedin.com/in/Jo-Coach/"), true);
    assert.equal(isBcaMember(index, "me", "https://www.linkedin.com/in/ACwAAA1ii7ABsomeOtherTail123/"), true);
    assert.equal(isBcaMember(index, "me", null, "ACoAAA1ii7AB1pdYYK006ZAyi0BY5GdVmucvask"), true);
  });

  it("leaves out everyone else, and your own profile", () => {
    assert.equal(isBcaMember(index, "me", "https://www.linkedin.com/in/someone-else/"), false);
    assert.equal(isBcaMember(index, "me", null), false);
    assert.equal(isBcaMember(index, "jo", "https://www.linkedin.com/in/jo-coach/"), false);
  });
});

describe("the BCA members filter", () => {
  const shows = (bcaFilter: string, bca_member?: boolean) =>
    poolRowMatchesFilters({ bca_member } as PoolPerson, {
      ...createEmptyPoolFilters(),
      bcaFilter: normalizePoolFilters({ bcaFilter }).bcaFilter,
    });

  it("shows everyone, only members, or everyone but members", () => {
    assert.deepEqual([shows("all", true), shows("all")], [true, true]);
    assert.deepEqual([shows("only", true), shows("only")], [true, false]);
    assert.deepEqual([shows("hide", true), shows("hide")], [false, true]);
    assert.deepEqual([shows("nonsense", true), shows("nonsense")], [true, true]);
  });
});
