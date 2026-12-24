import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { deadAddresses, v1WebhookBody, type V2Event, type V2EventLookups } from "@/lib/unipile/v2/events";
import { isSignedByUnipile } from "@/lib/unipile/v2/signature";

const chat = {
  id: "2-abc",
  provider: "linkedin",
  user: { id: "ACoAjane", display_name: "Jane Smith", public_identifier: "jane-smith" },
};
const look = (over: Partial<V2EventLookups> = {}): V2EventLookups => ({
  chat: async () => chat,
  account: async () => null,
  folderRole: async () => (id) => ({ in: "INBOX", out: "SENT", old: "ARCHIVE" })[id],
  ...over,
});
const event = (type: string, payload: Record<string, unknown>, provider = "linkedin"): V2Event => ({
  id: "evt_1",
  type,
  account_id: "acc_1",
  account_provider: provider,
  payload,
});

test("a new message says who it is from, as v1 did", async () => {
  const body = await v1WebhookBody(
    event("message.new", {
      id: "m1",
      chat_id: "CLASSIC_2-abc",
      text: "Hi there",
      sender_id: "ACoAjane",
      is_sender: false,
    }),
    look()
  );
  assert.equal(body?.event, "message_received");
  assert.equal(body?.account_id, "acc_1");
  assert.equal(body?.account_type, "LINKEDIN");
  assert.equal(body?.chat_id, "acc_1:CLASSIC_2-abc");
  assert.equal(body?.message_id, "acc_1:m1");
  assert.equal(body?.message, "Hi there");
  const sender = body?.sender as Record<string, unknown>;
  assert.equal(sender.attendee_provider_id, "ACoAjane");
  assert.equal(sender.attendee_name, "Jane Smith");
});

test("hidden messages and group notices are left out", async () => {
  const base = { id: "m1", chat_id: "2-abc", sender_id: "ACoAjane", is_sender: false };
  assert.equal(await v1WebhookBody(event("message.new", { ...base, is_hidden: true }), look()), null);
  assert.equal(
    await v1WebhookBody(event("message.new", { ...base, is_event: true, event_type: "group_renamed" }), look()),
    null
  );
});

test("an email only counts when it arrives or is sent", async () => {
  const email = { id: "18f0aa", subject: "Hello", from: { email: "jane@example.com" } };
  const as = (folder_id: string) => v1WebhookBody(event("email.new", { folder_id, email }, "google"), look());
  assert.equal((await as("in"))?.event, "mail_received");
  assert.equal((await as("out"))?.event, "mail_sent");
  assert.equal((await as("in"))?.email_id, "18f0aa");
  assert.equal(await as("old"), null);
});

test("a new connection carries the person's LinkedIn id", async () => {
  const body = await v1WebhookBody(
    event("relation.new", { user: { id: "ACoAjane", display_name: "Jane Smith" } }),
    look()
  );
  assert.equal(body?.event, "new_relation");
  assert.equal(body?.user_provider_id, "ACoAjane");
});

test("events we don't use are ignored", async () => {
  assert.equal(await v1WebhookBody(event("calendar.event.new", {}), look()), null);
});

test("only Unipile's own, recent signature is let in", () => {
  const secret = "s3cret";
  const rawBody = '{"id":"evt_1"}';
  const now = 1_800_000_000_000;
  const t = now / 1000;
  const sig = (at: number, body = rawBody, key = secret) =>
    `t=${at},v0=${createHmac("sha256", key).update(`${at}.${body}`).digest("hex")}`;
  const check = (header: string | null, key = secret) =>
    isSignedByUnipile({ header, rawBody, secret: key, now });

  assert.equal(check(sig(t)), true);
  assert.equal(check(sig(t).replace(",", ", ")), true);
  assert.equal(check(sig(t, '{"id":"evt_2"}')), false);
  assert.equal(check(sig(t, rawBody, "other")), false);
  assert.equal(check(sig(t - 3600)), false);
  assert.equal(check(null), false);
  assert.equal(check("t=abc,v0=00"), false);
  assert.equal(check(sig(t, rawBody, ""), ""), false);
});

test("only an address nobody is at counts as bounced", () => {
  const addresses = "Jane@Example.com, bob@example.co.uk";
  assert.deepEqual(deadAddresses({ type: "no_such_recipient", addresses }), ["jane@example.com", "bob@example.co.uk"]);
  assert.deepEqual(deadAddresses({ code: 550, type: "action_not_taken", addresses: "<jane@example.com>" }), ["jane@example.com"]);
  assert.deepEqual(deadAddresses({ code: "550", type: "spam_content", addresses }), []);
  assert.deepEqual(deadAddresses({ code: "552", type: "mailbox_over_quota", addresses }), []);
  assert.deepEqual(deadAddresses({ code: "450", type: "rate_limited", addresses }), []);
  assert.deepEqual(deadAddresses({ type: "no_such_recipient" }), []);
});
