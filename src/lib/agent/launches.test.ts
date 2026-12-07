import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { rulePartFor, rulesPrompt, rulesUnder, withRule } from "@/lib/practiceKnowledge/bcaRules";

import { campaignFromPath, launchCardFromPath, launchCardHref } from "./launchScreen";
import { nameIn } from "./tools/launches";

describe("the launch card on screen", () => {
  it("reads the card from the address the board opens", () => {
    const href = launchCardHref({ coach_id: "x", slug: "peter-fairley" }, "connect");
    assert.deepEqual(launchCardFromPath(href), { coachRef: "peter-fairley", job: "connect" });
  });

  it("is nothing on any other page", () => {
    for (const path of [null, "/admin", "/admin?view=jobs", "/admin/coaches/peter-fairley", "/admin/coaches/peter-fairley?tab=ava&job=connect", "/coach/campaigns"]) {
      assert.equal(launchCardFromPath(path), null, String(path));
    }
    assert.equal(launchCardFromPath("/admin/coaches/p?tab=getting-live&job=nonsense")?.job, null);
  });
});

describe("Connect's real campaign on screen", () => {
  const id = "3367de6d-1ab8-4f59-aae0-614650b65259";
  it("is the campaign in the coach's account, and nothing else", () => {
    assert.equal(campaignFromPath(`/coach/campaigns/${id}`), id);
    assert.equal(campaignFromPath(`/coach/campaigns/${id}?tab=steps`), id);
    for (const path of [null, "/coach/campaigns", "/coach/campaigns/invites", `/admin/campaigns/${id}`, `/coach/campaigns/${id}/more`]) assert.equal(campaignFromPath(path), null, String(path));
  });
});

describe("rules from BCA's checks", () => {
  const empty = "# Rules\n\nIntro.\n\n## Everything\n\n## Connect campaign\n\n## Pitch\n";

  it("adds a rule under its own heading, once", () => {
    const one = withRule(empty, "Connect campaign", "Say the result before the job title.");
    const two = withRule(one, "Connect campaign", "Never open with I.");
    assert.deepEqual(rulesUnder(two, "Connect campaign"), ["Say the result before the job title.", "Never open with I."]);
    assert.deepEqual(rulesUnder(two, "Everything"), []);
    assert.deepEqual(rulesUnder(two, "Pitch"), []);
    assert.equal(withRule(two, "Connect campaign", "never open with i."), two);
    assert.deepEqual(rulesUnder(withRule(two, "Pitch", "Short."), "Pitch"), ["Short."]);
  });

  it("gives a writer the rules for everything and its own part only", () => {
    const text = withRule(withRule(withRule(empty, "Everything", "For all."), "Connect campaign", "For connect."), "Pitch", "For pitch.");
    const prompt = rulesPrompt(text, "campaigns:messaging");
    assert.ok(prompt.includes("For all.") && prompt.includes("For connect.") && !prompt.includes("For pitch."));
    assert.equal(rulesPrompt(empty, "campaigns:messaging"), "");
    assert.equal(rulePartFor("market:pains"), "Ideal Client");
    assert.equal(rulePartFor("story:bio"), null);
  });

  it("spots a coach's name in a rule", () => {
    const names = ["Mark Hennessey", "Paul O'rourke-Walker"];
    assert.equal(nameIn("Use Mark's result first.", names), "Mark");
    assert.equal(nameIn("Never mention Hennessey.", names), "Hennessey");
    assert.equal(nameIn("Put the question mark at the end.", names), null);
  });
});
