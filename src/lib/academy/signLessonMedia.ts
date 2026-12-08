import "server-only";

import { LESSON_MEDIA_BUCKET } from "@/lib/academy/memberMedia";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/** A link to one lesson file that stops working after `seconds`. Null when the file isn't there. */
export async function signLessonMedia(path: string, seconds: number): Promise<string | null> {
  const { data, error } = await supabaseAdmin.storage.from(LESSON_MEDIA_BUCKET).createSignedUrl(path, seconds);
  return error ? null : data.signedUrl;
}
