import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDoneReaction, reactionFromBca } from "./whatsappTickRules";

const own = "447700900123@s.whatsapp.net";
const coach = "447700900999@s.whatsapp.net";

describe("isDoneReaction", () => {
  it("is only the ✅", () => {
    assert.equal(isDoneReaction("✅"), true);
    assert.equal(isDoneReaction("✅️"), true);
    assert.equal(isDoneReaction("👍"), false);
    assert.equal(isDoneReaction("✔️"), false);
    assert.equal(isDoneReaction(""), false);
    assert.equal(isDoneReaction(null), false);
  });
});

describe("reactionFromBca", () => {
  it("knows BCA's phone from the account id", () => {
    const body = { account_info: { user_id: own }, reaction_sender: { attendee_provider_id: own } };
    assert.equal(reactionFromBca(body, null), true);
  });
  it("knows the coach", () => {
    const body = { account_info: { user_id: own }, reaction_sender: { attendee_provider_id: coach } };
    assert.equal(reactionFromBca(body, null), false);
  });
  it("falls back to the line's phone", () => {
    const body = { reaction_sender: { attendee_provider_id: own } };
    assert.equal(reactionFromBca(body, "+44 7700 900123"), true);
    assert.equal(reactionFromBca({ reaction_sender: coach }, "+447700900123"), false);
  });
  it("can't tell from an opaque id", () => {
    const body = { account_info: { user_id: own }, reaction_sender: { attendee_provider_id: "12345@lid" } };
    assert.equal(reactionFromBca(body, null), null);
  });
  it("uses is_sender on a reaction sent as a message", () => {
    assert.equal(reactionFromBca({ is_sender: true }, null), true);
    assert.equal(reactionFromBca({ is_sender: false }, null), false);
    assert.equal(reactionFromBca({}, null), null);
  });
});
