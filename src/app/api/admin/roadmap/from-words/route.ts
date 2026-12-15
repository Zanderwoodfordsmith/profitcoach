import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/requireAdmin";
import { jobFromWords } from "@/lib/roadmap/jobFromWords";

export const runtime = "nodejs";

/** A title and area for a job someone spoke or pasted: { words } in, { title, area } out (both null when the AI can't answer). */
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { words?: unknown } | null;
  const words = typeof body?.words === "string" ? body.words.trim() : "";
  if (!words) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  return NextResponse.json((await jobFromWords(words)) ?? { title: null, area: null });
}
