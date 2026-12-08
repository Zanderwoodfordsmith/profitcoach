import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { isOpenMedia } from "@/lib/academy/memberMedia";
import { signLessonMedia } from "@/lib/academy/signLessonMedia";
import { SESSION_COOKIE } from "@/lib/auth/sessionCookie";
import { verifyAccessToken } from "@/lib/auth/verifyAccessToken";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/** Long enough to watch the longest lesson with breaks. */
const LINK_SECONDS = 4 * 60 * 60;

/**
 * Lesson videos, audio and worksheets. A <video> can't send a Bearer header, so this reads the sign-in cookie,
 * checks they're a coach or admin, then sends the browser to a short-lived storage link.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.map(decode).join("/");
  if (path.split("/").some((part) => part === ".." || part === "." || !part)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  if (!isOpenMedia(path)) {
    const user = await verifyAccessToken((await cookies()).get(SESSION_COOKIE)?.value);
    if (!user) return NextResponse.json({ error: "Sign in to watch this." }, { status: 401 });
    const { data: profile } = await supabaseAdmin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "coach" && profile?.role !== "admin") {
      return NextResponse.json({ error: "Not authorized." }, { status: 403 });
    }
  }

  const url = await signLessonMedia(path, LINK_SECONDS);
  if (!url) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
