import { NextResponse } from "next/server";
import { parseCoachIdHeader } from "@/lib/coachId";
import { requireShareCoach } from "@/lib/shareLinks/requireShareCoach";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { commentVipPost, likeVipPost, setVipPostDone, suggestVipComment } from "@/lib/today/vipPosts";

export const runtime = "nodejs";

type Body = { action?: unknown; id?: unknown; text?: unknown };

const SENDS = new Set(["vip-like", "vip-comment"]);

/**
 * Buttons on the Today list (job 329).
 * - done / undo: a conversation needs no reply. It leaves Today and comes back when they write again.
 * - comment-done / comment-undo: a comment on the coach's post, handled.
 * - vip-like, vip-comment: sent to LinkedIn from the coach's account, only on their press.
 *   Refused while an admin is viewing as the coach, so nothing is posted in their name by someone else.
 * - vip-suggest: Ava's suggested comment. vip-done / vip-undo: hide a VIP post.
 */
export async function POST(request: Request) {
  const auth = await requireShareCoach(request);
  if (auth.error || !auth.coachId) return NextResponse.json({ error: auth.error }, { status: 401 });
  const coachId = auth.coachId;
  const body = (await request.json().catch(() => ({}))) as Body;
  const action = typeof body.action === "string" ? body.action : "";
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "Nothing picked." }, { status: 400 });

  const viewingAs = parseCoachIdHeader(request.headers.get("x-impersonate-coach-id"));
  if (SENDS.has(action) && viewingAs) {
    return NextResponse.json(
      { error: "You're viewing as this coach. Likes and comments go out from their LinkedIn, so only they can send them." },
      { status: 403 }
    );
  }

  try {
    switch (action) {
      case "done":
      case "undo": {
        const { error } = await supabaseAdmin
          .from("messaging_conversations")
          .update({ today_done_at: action === "done" ? new Date().toISOString() : null })
          .eq("coach_id", coachId)
          .eq("id", id);
        if (error) throw new Error("Could not save.");
        return NextResponse.json({ ok: true });
      }
      case "comment-done":
      case "comment-undo": {
        const { error } = await supabaseAdmin
          .from("coach_intent_signals")
          .update({ status: action === "comment-done" ? "dismissed" : "new", updated_at: new Date().toISOString() })
          .eq("coach_id", coachId)
          .eq("id", id);
        if (error) throw new Error("Could not save.");
        return NextResponse.json({ ok: true });
      }
      case "vip-done":
      case "vip-undo":
        await setVipPostDone(coachId, id, action === "vip-done");
        return NextResponse.json({ ok: true });
      case "vip-like":
        await likeVipPost(coachId, id);
        return NextResponse.json({ ok: true });
      case "vip-comment":
        await commentVipPost(coachId, id, typeof body.text === "string" ? body.text : "");
        return NextResponse.json({ ok: true });
      case "vip-suggest":
        return NextResponse.json({ text: await suggestVipComment(coachId, id) });
      default:
        return NextResponse.json({ error: "Unknown button." }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Something went wrong." }, { status: 400 });
  }
}
