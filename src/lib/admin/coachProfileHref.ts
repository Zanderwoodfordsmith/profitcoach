/**
 * Where a coach's name or photo goes anywhere in admin (16 Dec): their admin
 * coach page with BCA's notes open on the right, so a note goes straight in.
 * Takes the coach's slug or profile id.
 */
export function adminCoachHref(coachRef: string): string {
  return `/admin/coaches/${encodeURIComponent(coachRef)}?notes=1`;
}
