import { after, NextResponse } from "next/server";

import { loadChatActions } from "@/lib/agent/actions";
import { resolveAgentActor } from "@/lib/agent/auth";
import { createChat, loadChat, type AgentChatRow } from "@/lib/agent/chatStore";
import { loadAgentCoach } from "@/lib/agent/coaches";
import { runAgentTurn, type AgentTurnInput } from "@/lib/agent/runTurn";
import { AGENT_PEOPLE_MAX, type AgentPeople, type AgentStreamEvent } from "@/lib/agent/types";
import { isUuid } from "@/lib/agent/tools/util";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 300;

const MESSAGE_MAX = 8_000;

/** People picked on Contacts, and whose list it is. Null when there are none or the list isn't theirs. */
async function pickedPeople(value: unknown, onlyCoachId: string | null): Promise<{ people: AgentPeople; coachId: string } | null> {
  const v = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  if (!v || typeof v.listId !== "string" || !isUuid(v.listId) || !Array.isArray(v.itemIds)) return null;
  const itemIds = v.itemIds.filter((id): id is string => typeof id === "string" && isUuid(id)).slice(0, AGENT_PEOPLE_MAX);
  if (!itemIds.length) return null;
  const { data } = await supabaseAdmin.from("coach_lead_lists").select("coach_id").eq("id", v.listId).maybeSingle();
  const coachId = (data?.coach_id as string | undefined) ?? null;
  if (!coachId || (onlyCoachId && coachId !== onlyCoachId)) return null;
  const listName = typeof v.listName === "string" ? v.listName.replace(/[\s<>]+/g, " ").trim().slice(0, 120) : "";
  return { people: { listId: v.listId, listName: listName || "Contacts", itemIds }, coachId };
}

/**
 * One agent turn, streamed as NDJSON (one AgentStreamEvent per line).
 * Body: { chatId?, message } for a new message, or { chatId, actionId } to
 * carry on after a confirmation card was confirmed or cancelled.
 */
export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Ava isn't available right now. Please try again in a few minutes." }, { status: 500 });
  }
  const auth = await resolveAgentActor(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { actor } = auth;

  const body = (await request.json().catch(() => ({}))) as {
    chatId?: unknown;
    message?: unknown;
    actionId?: unknown;
    screenPath?: unknown;
    spoken?: unknown;
    people?: unknown;
  };
  const screenPath =
    typeof body.screenPath === "string" && body.screenPath.startsWith("/")
      ? body.screenPath.slice(0, 200)
      : null;

  let chat: AgentChatRow | null = null;
  if (typeof body.chatId === "string" && body.chatId) {
    chat = await loadChat(body.chatId, actor.actorUserId);
    if (!chat) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    if (chat.mode !== actor.mode) {
      return NextResponse.json({ error: "Start a new chat." }, { status: 403 });
    }
  }

  let input: AgentTurnInput;
  if (typeof body.actionId === "string" && body.actionId) {
    if (!chat) return NextResponse.json({ error: "Missing chat." }, { status: 400 });
    const action = (await loadChatActions(chat.id)).get(body.actionId);
    if (!action || action.status === "pending" || action.status === "running") {
      return NextResponse.json({ error: "That action has not finished." }, { status: 409 });
    }
    input = { kind: "action", action };
  } else {
    const text = typeof body.message === "string" ? body.message.trim() : "";
    if (!text) return NextResponse.json({ error: "Type a message." }, { status: 400 });
    input = { kind: "message", text: text.slice(0, MESSAGE_MAX) };
  }

  const picked = await pickedPeople(body.people, actor.mode === "coach" ? actor.actorUserId : null);

  if (!chat) {
    let coachId: string | null = actor.mode === "coach" ? actor.actorUserId : null;
    // Picked people: the coach whose list they're on.
    const onCoachId = picked?.coachId ?? actor.impersonatedCoachId;
    if (actor.mode === "admin" && onCoachId) {
      coachId = (await loadAgentCoach(onCoachId))?.id ?? null;
    }
    chat = await createChat({ actorUserId: actor.actorUserId, mode: actor.mode, coachId });
  }

  const turnChat = chat;
  // A long chat is shortened after the reply, so nobody waits for it.
  let turnOver: (shorten: (() => Promise<void>) | null) => void = () => {};
  const turn = new Promise<(() => Promise<void>) | null>((resolve) => (turnOver = resolve));
  after(async () => (await turn)?.());
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (event: AgentStreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false;
        }
      };
      let shorten: (() => Promise<void>) | null = null;
      try {
        shorten = await runAgentTurn({ actor, chat: turnChat, input, screenPath, people: picked?.people ?? null, spoken: body.spoken === true, emit });
      } finally {
        turnOver(shorten);
        open = false;
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Chat-Id": turnChat.id,
    },
  });
}
