"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { JobTicket } from "./jobCoachOnScreen";

// Its own chunk: this listener is on every page, public ones too.
const JobCapture = dynamic(() => import("./JobCapture").then((m) => m.JobCapture), { ssr: false });

const OPEN_JOB_EVENT = "open-job-capture";

/** Open New job from a button, e.g. Job on a Support chat, made on that chat. */
export function openNewJob(ticket?: JobTicket): void {
  window.dispatchEvent(new CustomEvent<{ ticket?: JobTicket }>(OPEN_JOB_EVENT, { detail: { ticket } }));
}

/** Inputs you can't type in, so J still works after ticking a box. */
const NOT_TYPED_IN = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NOT_TYPED_IN.has(target.type);
  return target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

/**
 * Press J on any page to add a job to the roadmap (14 Dec), like C in Linear.
 * Cmd+J does it while you're typing too (Support puts the cursor in the reply).
 * JobCapture checks it's an admin, so for everyone else J does nothing.
 */
export function JobHotkey() {
  const [open, setOpen] = useState(false);
  /** The chat a Job button opened it for; J itself reads the chat on screen. */
  const [ticket, setTicket] = useState<JobTicket | null>(null);
  /** Stays mounted after the first press, so its "Job added" note outlives the form. */
  const [used, setUsed] = useState(false);
  // On admin pages it's ready before the first press, so nothing typed straight after J is lost.
  const ready = usePathname()?.startsWith("/admin") || used;

  useEffect(() => {
    const show = (e?: Event) => {
      setTicket((e as CustomEvent<{ ticket?: JobTicket }> | undefined)?.detail?.ticket ?? null);
      setUsed(true);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "j" || e.altKey || e.shiftKey || e.repeat || e.defaultPrevented) return;
      if (!e.metaKey && !e.ctrlKey && isTyping(e.target)) return;
      e.preventDefault();
      if (window.top === window) return show();
      // Inside a frame (a coach's page in Launch): open it on the page around it.
      try {
        window.top?.dispatchEvent(new CustomEvent(OPEN_JOB_EVENT));
      } catch {
        // Framed by another site: nothing to open.
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_JOB_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_JOB_EVENT, show);
    };
  }, []);

  return ready ? <JobCapture open={open} ticket={ticket} onClose={() => setOpen(false)} /> : null;
}
