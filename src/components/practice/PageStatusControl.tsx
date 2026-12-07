"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";

import { badgeClass } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { BOARD_COLUMNS, BOARD_TAGS, boardCard, type BoardColumnId } from "@/lib/practiceKnowledge/blueprintBoard";
import type { BlueprintLink } from "@/lib/practiceKnowledge/blueprint";
import { pageStatus } from "@/lib/practiceKnowledge/pageStatus";
import { practiceHeaders } from "@/lib/practiceKnowledge/practiceApi";
import { COACH_PAGES, type ManualStatus } from "@/lib/practiceKnowledge/sectionWorkflow";

import { usePractice } from "./PracticeProvider";
import { STAGE_LOOK, StageCircle } from "./StageCircle";
import { PAGE_STATUS_TONE, PILL_LARGE, PageStatusPill } from "./StatusGuide";

/** BCA's pill takes the same colours as the coach's on the overview. */
const COLUMN_TONE: Record<BoardColumnId, (typeof PAGE_STATUS_TONE)[keyof typeof PAGE_STATUS_TONE]> = {
  needs_coach: PAGE_STATUS_TONE.needs_you,
  bca_todo: PAGE_STATUS_TONE.bca,
  in_progress: PAGE_STATUS_TONE.in_progress,
  coach_review: PAGE_STATUS_TONE.review,
  done: PAGE_STATUS_TONE.done,
};

const BCA_OPTIONS: { id: ManualStatus; label: string; column: BoardColumnId }[] = [
  { id: "coach", label: "Needs coach", column: "needs_coach" },
  { id: "todo", label: "BCA to do", column: "bca_todo" },
  { id: "progress", label: "In progress", column: "in_progress" },
  { id: "review", label: "Coach review", column: "coach_review" },
  { id: "done", label: "Done", column: "done" },
];

/**
 * One status per page (4 Nov), beside the page title. The coach sees their
 * four and signs the page off in one go. BCA sees the five board steps, can
 * set the page by hand, and gives the check before anything is sent.
 */
export function PageStatusControl({ page }: { page: BlueprintLink }) {
  const { knowledge, payload, viewer, coachId, linkedinProfile, setLinkedinProfile, setPageStatus, signOffPage, approvePageToSend } = usePractice();
  const [open, setOpen] = useState(false);
  const [ticking, setTicking] = useState(false);
  if (!knowledge || !payload) return null;
  const row = { ...knowledge, payload, linkedin_profile: linkedinProfile };

  /** The same tick as "Update your LinkedIn profile" in Get set up. */
  async function profileIsUp() {
    setTicking(true);
    const headers = await practiceHeaders(coachId);
    const res = headers
      ? await fetch("/api/coach/practice/checklist", { method: "POST", headers, body: JSON.stringify({ step: "linkedin_updated" }) }).catch(() => null)
      : null;
    setTicking(false);
    if (!res?.ok) return;
    setLinkedinProfile("up");
    // BCA set it to Coach review by hand: that's answered too.
    signOffPage(page.slug);
  }

  if (viewer === "coach") {
    const status = pageStatus(page, row);
    if (!status) return null;
    const profileWaits = page.slug === "linkedin" && Boolean(linkedinProfile);
    return (
      <span className="inline-flex items-center gap-2">
        <PageStatusPill status={status} large />
        {status === "review" ? (
          <button
            type="button"
            disabled={ticking}
            onClick={() => (profileWaits ? void profileIsUp() : signOffPage(page.slug))}
            className={buttonClass("main", "small")}
          >
            <Check className="h-4 w-4" aria-hidden />
            {profileWaits ? "It's on my LinkedIn" : "Sign off this page"}
          </button>
        ) : null}
      </span>
    );
  }

  const card = boardCard(page, row, 0);
  const column = BOARD_COLUMNS.find((c) => c.id === card.column)!;
  // About You is the coach's own answers: it needs them, or it's done.
  const options = COACH_PAGES.has(page.slug) ? BCA_OPTIONS.filter((o) => o.id === "coach" || o.id === "done") : BCA_OPTIONS;
  const sendCheck = card.tag === "to_send";
  return (
    <span className="inline-flex items-center gap-2">
      {sendCheck ? (
        <button
          type="button"
          onClick={() => approvePageToSend(page.slug)}
          className={buttonClass("main", "small")}
        >
          <Check className="h-4 w-4" aria-hidden />
          Approve to send
        </button>
      ) : null}
      <span className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          title={column.hint}
          onClick={() => setOpen((v) => !v)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className={badgeClass(COLUMN_TONE[card.column], `${PILL_LARGE} hover:brightness-95`)}
        >
          <StageCircle look={STAGE_LOOK[card.column]} className="h-3.5 w-3.5" />
          {column.label}
          {card.tag ? <span className="opacity-75">· {BOARD_TAGS[card.tag].label}</span> : null}
          <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {open ? (
          <div role="menu" className="absolute right-0 top-full z-20 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setOpen(false);
                  setPageStatus(page.slug, option.id);
                }}
                className="flex w-full items-center rounded-lg px-2 py-1.5 text-left hover:bg-slate-100"
              >
                <span className={badgeClass(COLUMN_TONE[option.column], PILL_LARGE)}>
                  <StageCircle look={STAGE_LOOK[option.column]} className="h-3.5 w-3.5" />
                  {option.label}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </span>
    </span>
  );
}
