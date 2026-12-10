"use client";

import { useEffect, useState } from "react";

/** What Ava says while she works out a reply. Steps on only if the wait is long; stays on the last. */
export const AVA_WAIT_LINES = [
  "Ava is thinking…",
  "Working out the best next step…",
  "Keeping it simple…",
  "Cutting the waffle…",
  "Nearly there…",
];

const STEP_MS = 3000;

/** The wait line to show now. Starts again from the first each time `active` turns on. */
export function useAvaWaitLine(active: boolean): string {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      setIndex((i) => Math.min(i + 1, AVA_WAIT_LINES.length - 1));
    }, STEP_MS);
    return () => {
      clearInterval(timer);
      setIndex(0);
    };
  }, [active]);
  return AVA_WAIT_LINES[index];
}
