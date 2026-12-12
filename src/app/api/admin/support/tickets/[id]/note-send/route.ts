import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { sendInternalNoteToStaff, type NoteChannel } from "@/lib/support/internalNoteSend";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Send an internal note you just saved to the BCA people mentioned in it. Never to the coach. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth.error || !auth.userId) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }
  const { id: reportId } = await context.params;
  const body = ((await request.json().catch(() => null)) ?? {}) as { noteId?: string; channels?: string[] };
  const channels = (["whatsapp", "email"] as NoteChannel[]).filter((c) => body.channels?.includes(c));
  if (!body.noteId || !channels.length) {
    return NextResponse.json({ error: "Which note, and how?" }, { status: 400 });
  }
  const sent = await sendInternalNoteToStaff({
    reportId,
    noteId: body.noteId,
    authorId: auth.userId,
    channels,
    request,
  });
  if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: 400 });
  return NextResponse.json(sent);
}
