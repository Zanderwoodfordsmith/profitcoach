import Anthropic, { type ClientOptions } from "@anthropic-ai/sdk";
import { noDashes, noDashesDeep } from "@/lib/writing/noDashes";

/**
 * The Anthropic client every part of the app uses, so nothing Ava writes
 * reaches anyone with an em dash or a dash on its own in a sentence (writing
 * rule 1). Replies from create() come back already cleaned: text and tool
 * inputs. Streams are cleaned where they are read, with dashStreamCleaner
 * and cleanMessage.
 */
export function anthropicClient(options?: ClientOptions): Anthropic {
  const client = new Anthropic(options);
  cleanCreate(client.messages);
  cleanCreate(client.beta.messages);
  return client;
}

/** Writing rule 1 on a finished reply: its text and its tool inputs. Thinking is left as it is. */
export function cleanMessage<T>(message: T): T {
  const m = message as { content?: unknown };
  if (!m || !Array.isArray(m.content)) return message;
  m.content = m.content.map((block: { type?: string; text?: string; input?: unknown }) => {
    if (block?.type === "text" && typeof block.text === "string") return { ...block, text: noDashes(block.text) };
    if (block?.type === "tool_use") return { ...block, input: noDashesDeep(block.input) };
    return block;
  });
  return message;
}

/** Every AI feature fails the same way when the credit runs out, so BCA hears about it from here. */
async function tellIfOutOfCredit(err: unknown): Promise<never> {
  const { alertIfOutOfCredit } = await import("./creditAlert");
  await alertIfOutOfCredit(err);
  throw err;
}

function cleanCreate(api: { create: unknown }) {
  const create = (api.create as (...args: unknown[]) => Promise<unknown>).bind(api);
  api.create = (params: { stream?: boolean }, ...rest: unknown[]) => {
    const reply = create(params, ...rest);
    return params?.stream ? reply : reply.then(cleanMessage, tellIfOutOfCredit);
  };
}
