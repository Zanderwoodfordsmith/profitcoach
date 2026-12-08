import assert from "node:assert/strict";
import { it } from "node:test";
import { messageWithQuote } from "./promiseQuote";

it("finds who said it, and nothing when nobody did", () => {
  const messages = [
    { text: "I’ll send it over – early next week!", at: "2026-12-01T10:00:00Z" },
    { text: "Thanks", at: "2026-12-02T10:00:00Z" },
  ];
  assert.equal(messageWithQuote(messages, "I'll send it over - early next week")?.at, "2026-12-01T10:00:00Z");
  assert.equal(messageWithQuote(messages, "will you send me an invite?"), null);
  assert.equal(messageWithQuote(messages, "..."), null);
});
