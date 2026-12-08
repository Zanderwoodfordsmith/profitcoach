/** Tutorial videos live in the `academy-lessons` storage bucket, under tutorials/. */
export function tutorialVideoUrl(fileName: string): string {
  return `/api/academy/media/tutorials/${fileName}`;
}
