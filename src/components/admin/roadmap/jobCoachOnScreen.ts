/**
 * The coach on screen, so New job (J) starts with them as its Coach (16 Dec).
 * Support sets it for the open ticket; viewing the app as a coach is read from
 * the Use as choice. It's only where the form starts: it can be changed.
 */

/** A Support chat a new job can be made on (job 437): it's pinned there until done. */
export type JobTicket = { id: string; title: string };

let fromPage: string | null = null;
let ticketOnScreen: JobTicket | null = null;

/** A page showing one coach (Support's open ticket) says so; null when it closes. */
export function setJobCoachOnScreen(id: string | null, ticket: JobTicket | null = null): void {
  fromPage = id;
  ticketOnScreen = ticket;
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

/** The Support chat open on screen, if any. */
export function jobTicketOnScreen(): JobTicket | null {
  return ticketOnScreen;
}

/** Where a job made on a Support chat links to: that chat, opened. */
export function supportTicketPath(ticketId: string): string {
  return `/admin/support?ticket=${ticketId}`;
}
