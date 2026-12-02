import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchesCampaignWording } from "./campaignWordingMatch";

const HILARY =
  "Hi {{first_name}}. It's always great to come across female entrepreneurs inspiring the next generation of women - I'd love to connect. Thanks, Hilary";

describe("matchesCampaignWording", () => {
  it("matches the sent note with merge fields filled", () => {
    assert.equal(
      matchesCampaignWording(
        HILARY,
        "Hi Charlotte-anne. It’s always great to come across female entrepreneurs inspiring the next generation of women - I'd love to connect. Thanks, Hilary"
      ),
      true
    );
  });

  it("does not match a message the coach typed by hand", () => {
    assert.equal(
      matchesCampaignWording(
        HILARY,
        "Thanks for connecting, Charlotte-Anne! It's great to see people like you"
      ),
      false
    );
  });

  it("ignores line breaks and spacing differences", () => {
    assert.equal(
      matchesCampaignWording(
        "Hi {{first_name}},\n\nI see you are leader of an IT Services business at {{company}}.",
        "Hi Ralph,  I see you are leader of an IT Services business at Acme."
      ),
      true
    );
  });

  it("a short template never swallows a longer hand-written message", () => {
    assert.equal(
      matchesCampaignWording(
        "Thanks for connecting, {{first_name}}.",
        "Thanks for connecting, Charlotte-Anne! It's great to see people like you building something. Shall we grab a call next week."
      ),
      false
    );
  });

  it("never matches a template that is nearly all merge fields", () => {
    assert.equal(matchesCampaignWording("Hi {{first_name}}", "Hi Ralph"), false);
  });
});
