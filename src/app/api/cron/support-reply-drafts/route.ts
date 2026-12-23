import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cronAuth";
import { requireAdmin } from "@/lib/requireAdmin";
import { suggestPromisedTasks } from "@/lib/support/promises";
import { draftDueSupportReplies } from "@/lib/support/replySuggestion";
import { closeThankYouChats } from "@/lib/support/thankYouClose";

export const maxDuration = 60;

/**
 * Writes suggested replies for chats waiting on BCA, so they're ready on opening,
 * and suggests a task for anything BCA promised a coach.
 * First, chats where the coach only said thanks get 👍 and go to Done (job 364),
 * and WhatsApp chats where the coach was only sharing go back to Done,
 * so no draft is written for them. Nothing else is sent from here.
 * Auth: Vercel cron / CRON_SECRET, or admin session (local testing).
 */
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    const admin = await requireAdmin(request);
    if (admin.error) {
      return NextResponse.json({ error: admin.error }, { status: 401 });
    }
  }
  try {
    const thanks = await closeThankYouChats().catch((err) => {
      console.error("support thanks close:", err);
      return null;
    });
    const [drafts, promises] = await Promise.all([
      draftDueSupportReplies(),
      suggestPromisedTasks().catch((err) => {
        console.error("support promises:", err);
        return null;
      }),
    ]);
    return NextResponse.json({ ok: true, ...drafts, promises, thanks });
  } catch (err) {
    console.error("support-reply-drafts cron:", err);
    return NextResponse.json({ error: "Could not write drafts." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}
