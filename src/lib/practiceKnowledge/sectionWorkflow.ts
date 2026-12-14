import { BLUEPRINT_GROUPS, BLUEPRINT_SECTIONS, fieldFilled, fieldValue, sectionByKey, type SectionRef } from "./blueprint";
import { sourced } from "./sourced";
import type { PracticeKnowledgePayload, PracticeKnowledgeRow } from "./types";

/**
 * One status per section. The pill says who it waits on: Needs you, BCA to do, Review (the coach) or BCA review.
 * To do: someone still has to produce it.
 * Review: it exists, and this version has not been signed off.
 * Done: signed off against the current version. A later edit returns it to Review.
 * One exception, never signed off: About You is Done once it's answered
 * (noSignOff). Everything BCA writes, Ideal Client included (11 Dec), goes to
 * Review when it's released and is Done once the coach presses Looks good.
 */
export type WorkflowStatus = "todo" | "review" | "done";
/**
 * What BCA can set by hand. "progress" (In progress) and "coach" (Needs
 * coach) are both To do: BCA is on it, or BCA is waiting on the coach.
 */
export type ManualStatus = WorkflowStatus | "progress" | "coach";

const MANUAL_STATUSES = new Set<string>(["coach", "todo", "progress", "review", "done"]);

/** A page with nothing to track (Lead lists is one view, no sections) keeps BCA's hand-set status here. */
export function pageChoiceKey(slug: string): string {
  return `page:${slug}`;
}

export function pageChoice(payload: PracticeKnowledgePayload, slug: string): ManualStatus | null {
  const stored = payload.review.section_status?.value?.[pageChoiceKey(slug)]?.split("|")[0];
  return stored && MANUAL_STATUSES.has(stored) ? (stored as ManualStatus) : null;
}
export type WorkflowOwner = "coach" | "bca";

export type SectionWorkflow = {
  status: WorkflowStatus;
  /** Who has to act. None once it is Done. */
  owner: WorkflowOwner | null;
  /** Shown in the three tabs. Empty optional sections are left out. */
  tracked: boolean;
  /** When the current words were last written. */
  revision: string | null;
  /** Signed off before, and this version is newer. */
  changed: boolean;
  /** Fields inside the section that moved after the sign-off. */
  changedFields: string[];
  /** BCA set it to In progress by hand: still To do, but BCA is on it. */
  started?: boolean;
  /** BCA set it to Needs coach by hand: still To do, waiting on the coach. */
  askedCoach?: boolean;
};

/** Written sections a coach can sign off, which then wait for BCA. Not campaigns (7 Dec): BCA agrees the words first and switches them on. */
const BCA_GATE = new Set(["linkedin:rewrite"]);

/**
 * Pages Done on release without the coach's check. Ideal Client was one
 * (7 Dec); since 11 Dec the coach checks it too, so there are none.
 */
export const RECOMMENDED_PAGES = new Set<string>();

/** About You: the coach's own answers, so it only ever Needs coach or is Done (7 Dec). */
export const COACH_PAGES = new Set(BLUEPRINT_GROUPS.filter((group) => group.yours).flatMap((group) => group.pages.map((page) => page.slug)));

/** Pages the coach never signs off: what's there is Done, and a later change doesn't reopen it. */
export function noSignOff(slug: string): boolean {
  return RECOMMENDED_PAGES.has(slug) || COACH_PAGES.has(slug);
}

/**
 * Who a section waits on while it is To do. Everything in About You waits on
 * the coach, including what BCA writes from those answers (it needs them
 * first). Everything after waits on BCA: we write it, or research it and fill
 * it in after the Blueprint Call, and the coach reviews it.
 */
export function todoOwner(ref: SectionRef): WorkflowOwner {
  return ref.group.yours ? "coach" : "bca";
}

function stampAt(payload: PracticeKnowledgePayload, key: string, which: "coach" | "bca"): string | null {
  const map =
    which === "coach"
      ? payload.review.approved_sections?.value
      : payload.review.bca_approved_sections?.value;
  const at = map?.[key];
  return at || null;
}

function latest(a: string | null | undefined, b: string | null | undefined): string | null {
  const left = a || null;
  const right = b || null;
  if (!left) return right;
  if (!right) return left;
  return left > right ? left : right;
}

function sectionRevision(ref: SectionRef, row: PracticeKnowledgeRow): string | null {
  if (ref.section.source === "we_build") {
    const built = row.built_sections[ref.key];
    if (!built) return null;
    return latest(built.generated_at, built.edited_at);
  }
  let rev: string | null = null;
  for (const field of ref.section.fields ?? []) {
    if (!fieldFilled(row.payload, field)) continue;
    rev = latest(rev, fieldValue(row.payload, field.path)?.updated_at);
  }
  return rev;
}

function changeAskedAfter(row: PracticeKnowledgeRow, key: string, revision: string | null): boolean {
  const notes = (row.payload.review.notes?.value ?? []).filter((note) => note.section === key);
  const last = notes[notes.length - 1];
  if (!last) return false;
  return !revision || last.at > revision;
}

/** The coach wrote these answers, so the first complete version counts as signed off. */
function coachWrote(ref: SectionRef, payload: PracticeKnowledgePayload): boolean {
  const filled = (ref.section.fields ?? []).filter((field) => fieldFilled(payload, field));
  if (!filled.length) return false;
  return filled.every((field) => {
    const source = fieldValue(payload, field.path)?.source;
    return source === "coach_edit" || source === "interview";
  });
}

function fromYouComplete(ref: SectionRef, payload: PracticeKnowledgePayload): boolean {
  const fields = ref.section.fields ?? [];
  const required = fields.filter((field) => field.required);
  if (required.length) return required.every((field) => fieldFilled(payload, field));
  return fields.some((field) => fieldFilled(payload, field));
}

function changedFields(ref: SectionRef, row: PracticeKnowledgeRow, coachAt: string | null): string[] {
  if (!coachAt || ref.section.source === "we_build") return [];
  return (ref.section.fields ?? [])
    .filter((field) => {
      const at = fieldValue(row.payload, field.path)?.updated_at;
      return Boolean(at && at > coachAt && fieldFilled(row.payload, field));
    })
    .map((field) => field.path);
}

function chosenStatus(
  payload: PracticeKnowledgePayload,
  key: string
): { status: WorkflowStatus; at: string; started: boolean; askedCoach: boolean } | null {
  const raw = payload.review.section_status?.value?.[key];
  if (!raw) return null;
  const split = raw.indexOf("|");
  if (split < 1) return null;
  const stored = raw.slice(0, split);
  const at = raw.slice(split + 1);
  // In progress and Needs coach are both To do, with BCA on it or waiting on the coach.
  const status = stored === "progress" || stored === "coach" ? "todo" : stored;
  if ((status !== "todo" && status !== "review" && status !== "done") || !at) return null;
  return { status, at, started: stored === "progress", askedCoach: stored === "coach" };
}

export function sectionWorkflow(ref: SectionRef, row: PracticeKnowledgeRow): SectionWorkflow {
  const { section, key } = ref;
  const revision = sectionRevision(ref, row);
  const chosen = chosenStatus(row.payload, key);
  // About You has no Review or In progress, so one set by hand before 7 Dec no longer counts.
  const choice = chosen && COACH_PAGES.has(ref.page.slug) && (chosen.status === "review" || chosen.started) ? null : chosen;
  const coachAt = stampAt(row.payload, key, "coach");
  const fieldsChanged = changedFields(ref, row, coachAt);
  const changed = Boolean(coachAt && revision && revision > coachAt);

  const notes = (row.payload.review.notes?.value ?? []).filter((note) => note.section === key);
  const lastNote = notes[notes.length - 1];
  if (
    section.source === "we_build" &&
    lastNote &&
    (!revision || lastNote.at > revision) &&
    (!choice || lastNote.at > choice.at)
  ) {
    return { status: "todo", owner: "bca", tracked: true, revision, changed: false, changedFields: [] };
  }

  if (choice && (!revision || choice.at >= revision)) {
    const owner: WorkflowOwner | null =
      choice.status === "done"
        ? null
        : choice.started
          ? "bca"
          : choice.askedCoach
            ? "coach"
            : choice.status === "todo"
              ? todoOwner(ref)
              : "coach";
    return {
      status: choice.status,
      owner: choice.status === "done" ? null : owner,
      tracked: true,
      revision,
      changed: false,
      changedFields: [],
      ...(choice.started ? { started: true } : {}),
      ...(choice.askedCoach ? { askedCoach: true } : {}),
    };
  }

  if (section.source === "we_build") {
    if (!row.built_sections[key] || changeAskedAfter(row, key, revision)) {
      return { status: "todo", owner: "bca", tracked: true, revision, changed: false, changedFields: [] };
    }
    return signed(ref, row, revision, coachAt, changed, fieldsChanged);
  }

  const required = (section.fields ?? []).filter((field) => field.required);
  const anyFilled = (section.fields ?? []).some((field) => fieldFilled(row.payload, field));
  const tracked = required.length > 0 || anyFilled;
  if (!tracked) {
    return { status: "done", owner: null, tracked: false, revision: null, changed: false, changedFields: [] };
  }
  if (required.length && !required.every((field) => fieldFilled(row.payload, field))) {
    return { status: "todo", owner: todoOwner(ref), tracked: true, revision, changed: false, changedFields: [] };
  }
  return signed(ref, row, revision, coachAt, changed, fieldsChanged);
}

function signed(
  ref: SectionRef,
  row: PracticeKnowledgeRow,
  revision: string | null,
  coachAt: string | null,
  changed: boolean,
  fieldsChanged: string[]
): SectionWorkflow {
  const base = { tracked: true, revision, changed, changedFields: fieldsChanged };
  if (!revision) {
    return { status: "todo", owner: todoOwner(ref), ...base, changed: false, changedFields: [] };
  }
  if (noSignOff(ref.page.slug)) {
    return { status: "done", owner: null, ...base, changed: false, changedFields: [] };
  }
  const implicit =
    ref.section.source === "from_you" && !coachAt && coachWrote(ref, row.payload);
  const coachSigned = implicit || Boolean(coachAt && coachAt >= revision);
  if (!coachSigned) {
    return { status: "review", owner: "coach", ...base };
  }
  if (BCA_GATE.has(ref.key)) {
    const bcaAt = stampAt(row.payload, ref.key, "bca");
    if (!bcaAt || bcaAt < revision) {
      return { status: "review", owner: "bca", ...base, changed: false, changedFields: [] };
    }
  }
  return { status: "done", owner: null, ...base, changed: false, changedFields: [] };
}

export function workflowQueue(row: PracticeKnowledgeRow): { ref: SectionRef; work: SectionWorkflow }[] {
  return BLUEPRINT_SECTIONS.filter((ref) => ref.section.face !== "stored")
    .map((ref) => ({ ref, work: sectionWorkflow(ref, row) }))
    .filter((item) => item.work.tracked);
}

/** "Looks good" on a section keeps the lines Ava added to it: they become like any other line. */
export function keepSignedLines(prev: PracticeKnowledgePayload, next: PracticeKnowledgePayload): PracticeKnowledgePayload {
  const before = prev.review.approved_sections?.value ?? {};
  const row = { payload: next, built_sections: {} } as PracticeKnowledgeRow;
  const out = { ...next } as unknown as Record<string, Record<string, unknown>>;
  for (const [key, stamp] of Object.entries(next.review.approved_sections?.value ?? {})) {
    const ref = sectionByKey(key);
    const revision = ref && stamp !== before[key] ? sectionRevision(ref, row) : null;
    if (!ref || !revision || stamp < revision) continue;
    for (const field of ref.section.fields ?? []) {
      const answer = fieldValue(next, field.path);
      if (!answer?.added?.length) continue;
      const [group, name] = field.path.split(".");
      out[group] = { ...out[group], [name]: { ...answer, added: undefined } };
    }
  }
  return out as unknown as PracticeKnowledgePayload;
}

/**
 * The first time a coach finishes a From you section, that version is Done.
 * A later edit of an already-finished section leaves the old sign-off in place,
 * so the section returns to Review.
 */
export function signOffFreshAnswers(
  prev: PracticeKnowledgePayload,
  next: PracticeKnowledgePayload
): PracticeKnowledgePayload {
  const stamps = { ...(next.review.approved_sections?.value ?? {}) };
  let changed = false;
  const prevRow = { payload: prev, built_sections: {} } as PracticeKnowledgeRow;
  const nextRow = { payload: next, built_sections: {} } as PracticeKnowledgeRow;

  for (const ref of BLUEPRINT_SECTIONS) {
    if (ref.section.source !== "from_you" || stamps[ref.key]) continue;
    if (!fromYouComplete(ref, next) || !coachWrote(ref, next)) continue;
    const nextRev = sectionRevision(ref, nextRow);
    if (!nextRev) continue;
    if (!fromYouComplete(ref, prev)) {
      stamps[ref.key] = nextRev;
      changed = true;
      continue;
    }
    const prevRev = sectionRevision(ref, prevRow);
    if (prevRev && nextRev > prevRev) {
      stamps[ref.key] = prevRev;
      changed = true;
    }
  }

  if (!changed) return next;
  return {
    ...next,
    review: {
      ...next.review,
      approved_sections: sourced(
        stamps,
        next.review.approved_sections?.source ?? "coach_edit",
        next.review.approved_sections?.updated_at
      ),
    },
  };
}
