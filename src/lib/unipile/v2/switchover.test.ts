import assert from "node:assert/strict";
import { test } from "node:test";
import { withoutTwins } from "@/lib/unipile/liveAccounts";
import { readConnectState, signConnectState } from "@/lib/unipile/v2/connect";
import { v1StyleError } from "@/lib/unipile/v2/errors";
import { isPausedNow } from "@/lib/unipile/pause";
import { v2Path } from "@/lib/unipile/v2/http";
import { chatIdOnV2, isSameNumber, matchIds, pairIds } from "@/lib/unipile/v2/switchAccount";
import { emailReplyId, isAlreadyHeld, type HeldMessage } from "@/lib/unipile/v2/switchover";

const at = Date.parse("2026-12-28T10:00:00Z");
const V1 = "aBcDeFgHiJkLmNoPqRsTuV";

test("a message v1 already brought in is not taken again", () => {
  const held: HeldMessage[] = [{ direction: "inbound", text: "Sounds good,\n thanks", at, unipileId: V1 }];
  const same = { direction: "inbound" as const, text: "Sounds good, thanks", at: at + 30_000 };
  assert.equal(isAlreadyHeld(same, held), true);
  assert.equal(isAlreadyHeld({ ...same, direction: "outbound" }, held), false);
  assert.equal(isAlreadyHeld({ ...same, text: "No thanks" }, held), false);
  assert.equal(isAlreadyHeld({ ...same, at: at + 10 * 60_000 }, held), false);
});

test("saying the same thing twice on v2 keeps both", () => {
  const held: HeldMessage[] = [{ direction: "inbound", text: "Yes", at, unipileId: "2-MTc2OTk5long-v2-id==" }];
  assert.equal(isAlreadyHeld({ direction: "inbound", text: "Yes", at: at + 5_000 }, held), false);
});

test("an account on both versions shows once: the one in use", () => {
  const v1 = [{ id: V1 }, { id: "zzzzzzzzzzzzzzzzzzzzzz" }] as never[];
  const v2 = [{ id: "acc_1", metadata: { v1_account_id: V1 } }, { id: "acc_new" }] as never[];
  const ids = (inUse: string[]) => withoutTwins(v1, v2, new Set(inUse)).map((a) => a.id);
  assert.deepEqual(ids([]), [V1, "zzzzzzzzzzzzzzzzzzzzzz", "acc_new"]);
  assert.deepEqual(ids(["acc_1"]), ["zzzzzzzzzzzzzzzzzzzzzz", "acc_1", "acc_new"]);
});

test("email replies thread on the id each version knows", () => {
  const parent = { unipile_message_id: V1, metadata: { provider_id: "18f0aa" } };
  assert.equal(emailReplyId("acc_1", parent), "18f0aa");
  assert.equal(emailReplyId(V1, parent), V1);
  assert.equal(emailReplyId("acc_1", null), undefined);
});

test("a connect link can't be changed to another coach, or used late", () => {
  process.env.UNIPILE_V2_API_KEY = "test-key";
  const state = { name: "coach-1", ok: "https://x/ok", failed: "https://x/no", until: at };
  const signed = signConnectState(state);
  assert.deepEqual(readConnectState(signed, at), state);
  assert.equal(readConnectState(signed, at + 2 * 3600_000), null);
  const forged = Buffer.from(JSON.stringify({ ...state, name: "coach-2" })).toString("base64url");
  assert.equal(readConnectState(`${forged}.${signed.split(".")[1]}`, at), null);
  assert.equal(readConnectState("rubbish", at), null);
  assert.equal(readConnectState(null, at), null);
  delete process.env.UNIPILE_V2_API_KEY;
});

test("v2 refusals read as v1's, so the sender reacts the same way", () => {
  assert.equal(
    v1StyleError(401, { type: "provider/invalid_authorization" }).type,
    "errors/disconnected_account"
  );
  assert.match(v1StyleError(422, { type: "provider/usage_limit_reached" }).error, /^Usage limit set by the provider/);
  assert.match(v1StyleError(429, { type: "api/too_many_requests" }).error, /^Too many requests/);
  assert.match(
    v1StyleError(400, { detail: "Note is over the maximum number of characters" }).error,
    /connection note exceeds the character limit/
  );
  assert.equal(v1StyleError(500, null, "bad gateway").error, "bad gateway");
});

test("v1's lists pair old ids with new ones, either way round", () => {
  const items = [{ id: V1, provider_id: "2-abc" }, { id: "x", provider_id: null }, { provider_id: "2-z" }];
  assert.deepEqual([...pairIds(items, true)], [[V1, "2-abc"]]);
  assert.deepEqual([...pairIds(items, false)], [["2-abc", V1]]);
});

test("a LinkedIn chat's v2 id has its inbox in front, and ours the account", () => {
  const on = (folder: string[], more = {}) =>
    chatIdOnV2({ id: V1, provider_id: "2-abc", folder: ["INBOX", ...folder], ...more }, "LINKEDIN", "acc_1");
  assert.equal(on(["INBOX_LINKEDIN_CLASSIC"]), "acc_1:CLASSIC_2-abc");
  assert.equal(on(["INBOX_LINKEDIN_SALES_NAVIGATOR"]), "acc_1:SALES_NAVIGATOR_2-abc");
  assert.equal(on(["INBOX_LINKEDIN_ORGANIZATION"], { mailbox_id: "77" }), "acc_1:COMPANY_77_2-abc");
  assert.equal(on([]), "");
  assert.equal(chatIdOnV2({ provider_id: "555" }, "INSTAGRAM", "acc_1"), "acc_1:555");
});

test("v2 is asked for its own id, without the account we put in front", () => {
  assert.equal(v2Path("acc_1", "chats", "acc_1:CLASSIC_2-a=="), "/acc_1/chats/CLASSIC_2-a%3D%3D");
  assert.equal(v2Path("acc_1", "chats", "acc_2:CLASSIC_2-a"), "/acc_1/chats/acc_2%3ACLASSIC_2-a");
});

test("a chat with no match, or a second copy of one, is reported and left alone", () => {
  const pairs = new Map([["a", "2-a"], ["b", "2-b"], ["b2", "2-b"]]);
  assert.deepEqual(matchIds(["a", "b", "b2", "gone", "a"], pairs), {
    ids: { a: "2-a", b: "2-b" },
    missing: ["gone"],
    doubled: ["b2"],
  });
});

test("only the same phone takes over a WhatsApp's chats", () => {
  assert.equal(isSameNumber("447911123456", "+44 7911 123456"), true);
  assert.equal(isSameNumber("07911123456", "447911123456"), true);
  assert.equal(isSameNumber("447911123456", "447911999999"), false);
  assert.equal(isSameNumber("447911123456", null), true);
});

test("a pause runs out by itself", () => {
  const until = (minutes: number) => ({ until: new Date(at + minutes * 60_000).toISOString() });
  assert.equal(isPausedNow(until(20), at), true);
  assert.equal(isPausedNow(until(-1), at), false);
  assert.equal(isPausedNow(until(600), at), false);
  assert.equal(isPausedNow(null, at), false);
});
