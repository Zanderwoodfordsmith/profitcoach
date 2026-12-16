/**
 * The coach on screen, so New job (J) starts with them as its Coach (16 Dec).
 * Support sets it for the open ticket; viewing the app as a coach is read from
 * the Use as choice. It's only where the form starts: it can be changed.
 */

let fromPage: string | null = null;

/** A page showing one coach (Support's open ticket) says so; null when it closes. */
export function setJobCoachOnScreen(id: string | null): void {
  fromPage = id;
}

/** Same key as ImpersonationContext; not read on /admin pages, where you're Admin. */
const USE_AS_KEY = "boss_impersonate_coach";

export function jobCoachOnScreen(): string | null {
  if (fromPage) return fromPage;
  if (window.location.pathname.startsWith("/admin")) return null;
  try {
    return window.sessionStorage.getItem(USE_AS_KEY) || null;
  } catch {
    return null;
  }
}
