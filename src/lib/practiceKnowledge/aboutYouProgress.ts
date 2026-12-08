import { BLUEPRINT_SECTIONS, fieldFilled, fieldValue } from "./blueprint";
import type { PracticeKnowledgeRow } from "./types";

export type AboutYouProgress = {
  state: "not_started" | "started" | "done";
  /** Required About You questions still empty. */
  left: number;
  /** Those questions in page order, for the guide that walks the coach to each one. */
  open: { path: string; sectionKey: string; section: string; ask: string }[];
};

/** The working days we give ourselves to message a coach who has finished About You (Zander, 7 Dec). */
export const ABOUT_YOU_REPLY_DAYS = 2;

/** Still inside those working days: finished on a Friday, that's up to the end of Tuesday. */
export function withinReplyDays(doneAt: string, now: Date): boolean {
  const day = new Date(`${doneAt.slice(0, 10)}T00:00:00Z`);
  const today = now.toISOString().slice(0, 10);
  let working = 0;
  while (day.toISOString().slice(0, 10) < today) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() % 6 !== 0) working += 1;
    if (working > ABOUT_YOU_REPLY_DAYS) return false;
  }
  return true;
}

/**
 * How far the coach is with About You, for the top bar (20 Nov). Done means
 * every required question is answered; the optional ones (favourite film,
 * income goal) never hold anyone back. Started means the coach typed at least
 * one answer: what we imported from LinkedIn or the signup form doesn't count.
 */
export function aboutYouProgress(row: PracticeKnowledgeRow | null): AboutYouProgress {
  const open: AboutYouProgress["open"] = [];
  let typed = false;
  for (const ref of BLUEPRINT_SECTIONS) {
    if (!ref.group.yours || ref.section.face === "stored") continue;
    for (const field of ref.section.fields ?? []) {
      if (!field.ask) continue;
      const filled = row ? fieldFilled(row.payload, field) : false;
      if (field.required && !filled) {
        open.push({ path: field.path, sectionKey: ref.key, section: ref.section.title, ask: field.ask });
      }
      const source = row ? String(fieldValue(row.payload, field.path)?.source ?? "") : "";
      if (filled && (source === "coach_edit" || source === "interview")) typed = true;
    }
  }
  const left = open.length;
  if (left === 0) return { state: "done", left, open };
  return { state: typed ? "started" : "not_started", left, open };
}
