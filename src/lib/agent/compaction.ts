import type { StoredMessage } from "./chatStore";

/**
 * Long chats. Every message re-sends the whole chat to the model, so one long
 * chat costs more with each reply (one reached 420,000 tokens and about $2 a
 * message). Past COMPACT_AT_TOKENS, Claude writes a summary of the older part
 * (compaction on demand, beta compact-2026-09-04). From then on Ava is sent the
 * summary, then the latest messages word for word.
 *
 * api_messages keeps the full chat, for the panel, her memory and BCA's reviews.
 */

export const COMPACT_BETA = "compact-2026-09-04";

/** Replayed on December's chats: 100k halves Ava's cost, and going lower saves little more. */
export const COMPACT_AT_TOKENS = 100_000;

/** Whole turns kept word for word after the summary, up to about 15,000 tokens. */
export const KEEP_CHARS = 60_000;

export type ChatCompaction = {
  /** How many messages of api_messages, from the start, the summary covers. */
  up_to: number;
  /** Claude's signed compaction block. Must go back exactly as it came. */
  block: unknown;
};

/** What the model is sent: the summary first, then every message after it. */
export function messagesToSend(messages: StoredMessage[], compaction: ChatCompaction | null): StoredMessage[] {
  if (!compaction) return messages;
  return [
    { role: "assistant", content: [compaction.block] } as unknown as StoredMessage,
    ...messages.slice(compaction.up_to),
  ];
}

/** A turn starts where the person writes (or presses a card) after a finished reply. */
function startsTurn(messages: StoredMessage[], index: number): boolean {
  const message = messages[index];
  return (
    message?.role === "user" &&
    messages[index - 1]?.role === "assistant" &&
    Array.isArray(message.content) &&
    message.content.some((block) => block.type === "text")
  );
}

/**
 * Where to cut: messages before this go into the summary, the rest stay word for
 * word. Always between turns, so a tool call never loses its result. When even
 * the last turn is too big to keep, everything is summarised.
 */
export function cutPoint(messages: StoredMessage[], compaction: ChatCompaction | null): number {
  const from = compaction?.up_to ?? 0;
  let cut = messages.length;
  let size = 0;
  for (let i = messages.length - 1; i > from; i--) {
    size += JSON.stringify(messages[i]).length;
    if (size > KEEP_CHARS) break;
    if (startsTurn(messages, i)) cut = i;
  }
  return cut;
}

/** Whether this exact text is still in front of the model (a skill's instructions may be in the summarised part). */
export function stillSent(sent: StoredMessage[], text: string): boolean {
  return sent.some(
    (message) =>
      message.role === "user" &&
      Array.isArray(message.content) &&
      message.content.some((block) =>
        block.type === "text"
          ? block.text.includes(text)
          : block.type === "tool_result" && typeof block.content === "string" && block.content.includes(text)
      )
  );
}
