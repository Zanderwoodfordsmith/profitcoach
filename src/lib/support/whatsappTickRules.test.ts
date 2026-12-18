import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDoneReaction, reactionFromBca, reactionFromBcaOnMessage } from "./whatsappTickRules";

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

describe("reactionFromBcaOnMessage", () => {
  // Pam's ✅ on her own message to Andrew Hayward (18 Dec): WhatsApp sent only a hidden id.
  const pam = "55143202615535@lid";
  const andrew = "99887766554433@lid";
  const pamsMessage = { is_sender: 1, sender_id: pam, sender_attendee_id: "pamAttendee" };

  it("knows BCA's tick on its own message", () => {
    const message = { ...pamsMessage, reactions: [{ value: "✅", is_sender: true, sender_id: pam }] };
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_provider_id: pam } }, "✅", message), true);
    assert.equal(reactionFromBcaOnMessage({}, "✅️", message), true);
  });
  it("knows the coach's reaction on BCA's message", () => {
    const message = { ...pamsMessage, reactions: [{ value: "👍", is_sender: false, sender_id: andrew }] };
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_provider_id: andrew } }, "👍", message), false);
    assert.equal(reactionFromBcaOnMessage({}, "👍", message), false);
  });
  it("tells two of the same emoji apart by who sent it", () => {
    const message = {
      ...pamsMessage,
      reactions: [
        { value: "✅", is_sender: false, sender_id: andrew },
        { value: "✅", is_sender: true, sender_id: pam },
      ],
    };
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_provider_id: pam } }, "✅", message), true);
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_provider_id: andrew } }, "✅", message), false);
    assert.equal(reactionFromBcaOnMessage({}, "✅", message), null);
  });
  it("knows BCA taking its own tick off", () => {
    const message = { ...pamsMessage, reactions: [] };
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_provider_id: pam } }, "", message), true);
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_id: "pamAttendee" } }, "", message), true);
  });
  it("can't tell when nothing matches", () => {
    assert.equal(reactionFromBcaOnMessage({ reaction_sender: { attendee_provider_id: andrew } }, "", pamsMessage), null);
    assert.equal(reactionFromBcaOnMessage({}, "✅", {}), null);
  });
});
