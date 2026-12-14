import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { withScoreLink } from "./scoreLink";

const LINK = "https://theprofitcoach.com/score/jo";

describe("withScoreLink", () => {
  it("adds the link as the last line when the writer left it out", () => {
    assert.ok(withScoreLink("Hook.\n\nIt's in my Featured section.", LINK).endsWith(`\n${LINK}`));
  });
  it("leaves an About that already has it, with or without https or www", () => {
    for (const url of [LINK, "theprofitcoach.com/score/jo", "https://www.theprofitcoach.com/score/jo"]) {
      assert.equal(withScoreLink(`Hook.\n${url}`, LINK), `Hook.\n${url}`);
    }
  });
  it("adds nothing for a discreet coach (no link)", () => {
    assert.equal(withScoreLink("Hook.", ""), "Hook.");
  });
  it("stays inside LinkedIn's 2,600 and keeps the link", () => {
    const out = withScoreLink(Array(60).fill("A line of fifty characters or so, for the length.").join("\n"), LINK);
    assert.ok(out.length <= 2600);
    assert.ok(out.endsWith(LINK));
  });
});
