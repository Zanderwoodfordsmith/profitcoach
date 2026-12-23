import assert from "node:assert/strict";
import { describe, it } from "node:test";

import Anthropic from "@anthropic-ai/sdk";

import { isOutOfCredit } from "@/lib/ai/creditAlert";
import { addCompactionUsage, addUsage, emptyTally } from "@/lib/ai/usageLog";

import { displayItems, type StoredMessage } from "./chatStore";
import { cutPoint, KEEP_CHARS, messagesToSend, stillSent } from "./compaction";

/** One turn: the person writes, Ava uses a tool, reads the result, replies. */
function turn(n: number, resultChars = 100): StoredMessage[] {
  return [
    { role: "user", content: [{ type: "text", text: `question ${n}` }] },
    { role: "assistant", content: [{ type: "tool_use", id: `t${n}`, name: "read_list", input: {} }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: `t${n}`, content: "x".repeat(resultChars) }] },
    { role: "assistant", content: [{ type: "text", text: `answer ${n}` }] },
  ];
}
const chat = (turns: number, resultChars?: number) => Array.from({ length: turns }, (_, i) => turn(i + 1, resultChars)).flat();
const block = { type: "compaction", content: "Summary", signature: "sig" };

describe("long chats", () => {
  it("sends the whole chat until there is a summary", () => {
    const messages = chat(3);
    assert.equal(messagesToSend(messages, null), messages);
  });

  it("sends the summary first, then only the messages after it", () => {
    const sent = messagesToSend(chat(3), { up_to: 8, block });
    assert.deepEqual(sent[0], { role: "assistant", content: [block] });
    assert.deepEqual(sent.slice(1), turn(3));
  });

  it("cuts between turns, and keeps the latest turns within the limit", () => {
    const messages = chat(10, 20_000);
    const cut = cutPoint(messages, null);
    assert.equal(cut % 4, 0);
    assert.deepEqual(messages[cut].content, [{ type: "text", text: `question ${cut / 4 + 1}` }]);
    const kept = messages.slice(cut).reduce((sum, m) => sum + JSON.stringify(m).length, 0);
    assert.ok(kept > 0 && kept <= KEEP_CHARS);
  });

  it("summarises everything when the last turn alone is too big to keep", () => {
    const messages = chat(3, KEEP_CHARS + 1);
    assert.equal(cutPoint(messages, null), messages.length);
  });

  it("cuts after the last summary the second time", () => {
    const messages = chat(12, 20_000);
    const first = { up_to: 16, block };
    assert.ok(cutPoint(messages, first) > first.up_to);
  });

  it("knows a skill's instructions have gone into the summary", () => {
    const messages: StoredMessage[] = [
      { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "# Capability: Lists" }] },
      ...chat(2),
    ];
    assert.equal(stillSent(messages, "# Capability: Lists"), true);
    assert.equal(stillSent(messagesToSend(messages, { up_to: 5, block }), "# Capability: Lists"), false);
  });

  it("never shows the summary in the panel", () => {
    const items = displayItems(messagesToSend(chat(2), { up_to: 4, block }), "coach", new Map());
    assert.ok(!JSON.stringify(items).includes("Summary"));
  });
});

describe("what it costs", () => {
  it("prices a cache read on Opus 5.5 at $0.20 per million", () => {
    const tally = emptyTally();
    addUsage(tally, "claude-opus-5-5", { cache_read_input_tokens: 1_000_000 });
    assert.equal(tally.costUsd.toFixed(4), "0.2000");
  });

  it("counts a summary from its own line, as its totals are zero", () => {
    const tally = emptyTally();
    addCompactionUsage(tally, "claude-opus-5-5", {
      input_tokens: 0,
      output_tokens: 0,
      iterations: [{ type: "compaction", input_tokens: 100_000, output_tokens: 4_000 }],
    });
    assert.equal(tally.modelCalls, 1);
    assert.equal(tally.costUsd.toFixed(2), "0.48");
  });

  it("spots an empty account, and nothing else", () => {
    const make = (message: string) => Anthropic.APIError.generate(400, { error: { message } }, message, new Headers());
    assert.equal(isOutOfCredit(make("Your credit balance is too low to access the Anthropic API.")), true);
    assert.equal(isOutOfCredit(make("max_tokens is too large")), false);
    assert.equal(isOutOfCredit(new Error("credit balance is too low")), false);
  });
});
