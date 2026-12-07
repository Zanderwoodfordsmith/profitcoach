import { NextResponse } from "next/server";
import { saveEmailPreference } from "@/lib/email/emailPreferences";
import { cleanEmailTopics } from "@/lib/email/emailTopics";

/** Public: the private link in the email is the key. Only a press changes anything, so link scanners can't. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const body = (await request.json().catch(() => null)) as { optedOut?: unknown } | null;
  if (!Array.isArray(body?.optedOut)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const saved = await saveEmailPreference((await params).token, cleanEmailTopics(body.optedOut));
    if (!saved) return NextResponse.json({ error: "This link doesn't work any more." }, { status: 404 });
    return NextResponse.json({ optedOut: saved.optedOut });
  } catch (err) {
    console.error("email preferences:", err);
    return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  }
}
