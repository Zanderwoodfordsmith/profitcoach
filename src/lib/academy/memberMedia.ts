/** The storage bucket with lesson videos, audio and worksheets. */
export const LESSON_MEDIA_BUCKET = "academy-lessons";

const PUBLIC_LINK = new RegExp(`^https?://[^/]+/storage/v1/object/public/${LESSON_MEDIA_BUCKET}/`);

/** The file's path inside the bucket, or null when the link isn't one of ours. */
export function lessonMediaPath(url: string): string | null {
  if (!PUBLIC_LINK.test(url)) return null;
  return url.replace(PUBLIC_LINK, "").split(/[?#]/)[0] || null;
}

/**
 * Where the browser plays or opens a lesson file. Lesson rows keep the storage link, and this turns it into
 * /api/academy/media, which checks the sign-in and hands out a link that stops working after a few hours.
 * Other links (YouTube, Google Docs) come back unchanged.
 */
export function memberMediaUrl(url: string): string {
  const path = lessonMediaPath(url);
  return path ? `/api/academy/media/${path}` : url;
}

/** Shown to people who aren't signed in: the app's own how-to videos and the "we've moved" intro. */
export function isOpenMedia(path: string): boolean {
  return path.startsWith("tutorials/") || path.startsWith("new-academy/");
}
