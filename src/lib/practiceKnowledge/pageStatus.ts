import { avaWorkFor, pageScope } from "@/lib/launch/avaWork";

import { BLUEPRINT_PAGES, BLUEPRINT_SECTIONS, type BlueprintLink } from "./blueprint";
import { pageChoice, sectionWorkflow, type ManualStatus } from "./sectionWorkflow";
import type { PracticeKnowledgeRow } from "./types";

/**
 * One line for the overview, in the order a coach should act.
 * Needs you: this page still has answers only they can give.
 * BCA to do: BCA still has something to write here, and hasn't started.
 * In progress: BCA has everything it needs and is on it (4 Nov), or is
 * checking a signed-off page before it is sent.
 * Review: it is written and waiting on them.
 * Done: nothing on the page is still open.
 */
export type PageStatusId = "needs_you" | "bca" | "in_progress" | "review" | "done";

export const PAGE_STATUS_ORDER: PageStatusId[] = ["needs_you", "bca", "in_progress", "review", "done"];

export const PAGE_STATUS_COPY: Record<PageStatusId, { label: string; title: string; body: string }> = {
  needs_you: {
    label: "Needs you",
    title: "This page still needs something from you.",
    body: "Answers only you can give. Open it and fill the gaps, or talk them through with Ava.",
  },
  bca: {
    label: "BCA to do",
    title: "BCA writes this page. We have not started yet.",
    body: "Nothing for you to do here. We start once we have what we need, usually after your Blueprint Call.",
  },
  in_progress: {
    label: "In progress",
    title: "We are working on this page.",
    body: "We have everything we need from you. We are writing it now, then it comes back to you to review.",
  },
  review: {
    label: "Coach review",
    title: "Something here is ready for you to review.",
    body: "We have written this. Read it. If it's right, press Looks good. If not, ask for a change.",
  },
  done: {
    label: "Done",
    title: "This page is done.",
    body: "Nothing left to do here. You can still edit it. If you pressed Looks good, a later change brings it back to Coach review.",
  },
};

/** A page with nothing to track, set by hand by BCA (Lead lists). */
const PAGE_CHOICE_STATUS: Record<ManualStatus, PageStatusId> = {
  coach: "needs_you",
  todo: "bca",
  progress: "in_progress",
  review: "review",
  done: "done",
};

/**
 * Where one blueprint page stands, for the overview. A page with nothing to
 * track is BCA to do (Zander, 4 Nov). The LinkedIn profile has its own editor:
 * Review once it's written, Done once it's on their LinkedIn (7 Dec).
 */
export function pageStatus(page: BlueprintLink, row: PracticeKnowledgeRow): PageStatusId | null {
  if (page.slug === "linkedin" && row.linkedin_profile && !pageChoice(row.payload, page.slug)) {
    return row.linkedin_profile === "written" ? "review" : "done";
  }
  const visible = BLUEPRINT_SECTIONS.filter((ref) => ref.page.slug === page.slug && ref.section.face !== "stored");
  // On the coach's own pages, BCA's write-ups (short bio, how you sound) only
  // count once they are waiting on the coach.
  const tracked = visible
    .map((ref) => ({ ref, work: sectionWorkflow(ref, row) }))
    .filter((item) => item.work.tracked && !(item.ref.group.yours && item.work.owner === "bca"));
  if (!tracked.length) return PAGE_CHOICE_STATUS[pageChoice(row.payload, page.slug) ?? "todo"];

  if (tracked.some((item) => item.work.status === "todo" && item.work.owner === "coach")) return "needs_you";
  if (tracked.some((item) => item.work.status === "todo" && item.work.owner === "bca")) {
    if (tracked.some((item) => item.work.started)) return "in_progress";
    return avaWorkFor(pageScope(page.slug), row).ready ? "in_progress" : "bca";
  }
  if (tracked.some((item) => item.work.status === "review" && item.work.owner === "coach")) return "review";
  if (tracked.some((item) => item.work.owner === "bca")) return "in_progress";
  if (tracked.every((item) => item.work.status === "done")) return "done";
  return "needs_you";
}

export function pageStatusBySlug(slug: string, row: PracticeKnowledgeRow): PageStatusId | null {
  const page = BLUEPRINT_PAGES.find((item) => item.slug === slug);
  return page ? pageStatus(page, row) : null;
}
