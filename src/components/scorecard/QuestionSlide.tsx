"use client";

import { useState, type ReactNode } from "react";

type Leaving = { key: string; node: ReactNode; dir: "next" | "back" };

/**
 * Slides the old content out and the new content in when `slideKey` changes.
 * Forward (`index` goes up): old leaves left, new comes in from the right. Back reverses it.
 */
export function QuestionSlide({
  slideKey,
  index,
  children,
}: {
  slideKey: string;
  index: number;
  children: ReactNode;
}) {
  const [shown, setShown] = useState({ key: slideKey, index, node: children });
  const [leaving, setLeaving] = useState<Leaving | null>(null);

  if (shown.key !== slideKey) {
    setLeaving({
      key: shown.key,
      node: shown.node,
      dir: index >= shown.index ? "next" : "back",
    });
    setShown({ key: slideKey, index, node: children });
  } else if (shown.node !== children) {
    setShown({ key: slideKey, index, node: children });
  }

  const dir = leaving?.dir ?? "next";

  return (
    <div className="relative overflow-x-clip">
      {leaving ? (
        <div
          key={`out-${leaving.key}`}
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-0 motion-reduce:hidden ${
            dir === "next" ? "question-slide-out-left" : "question-slide-out-right"
          }`}
          onAnimationEnd={() => setLeaving(null)}
        >
          {leaving.node}
        </div>
      ) : null}
      <div
        key={`in-${slideKey}`}
        className={
          leaving
            ? dir === "next"
              ? "question-slide-in-right"
              : "question-slide-in-left"
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
}
