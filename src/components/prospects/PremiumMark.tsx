"use client";

/**
 * Small grey crown beside a prospect's name when they pay for LinkedIn
 * Premium (30 Nov: replaced the "PREMIUM" word; grey so it doesn't compete
 * with the name). Hover or focus says what it
 * means. The card is portalled so table cells with overflow-hidden don't clip it.
 */

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crown } from "lucide-react";

const TIP_WIDTH = 240;

export function PremiumMark() {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  function open() {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - TIP_WIDTH / 2, window.innerWidth - TIP_WIDTH - 12));
    setPos({ left, top: rect.bottom + 6 });
  }

  return (
    <span
      ref={ref}
      tabIndex={0}
      aria-label="LinkedIn Premium"
      className="inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center self-center rounded-[3px] text-slate-400 outline-none hover:text-slate-500 focus-visible:ring-2 focus-visible:ring-slate-300"
      onMouseEnter={open}
      onMouseLeave={() => setPos(null)}
      onFocus={open}
      onBlur={() => setPos(null)}
    >
      <Crown className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
      {pos && typeof document !== "undefined"
        ? createPortal(
            <span
              role="tooltip"
              className="pointer-events-none fixed z-[230] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-700 shadow-md"
              style={{ left: pos.left, top: pos.top, width: TIP_WIDTH }}
            >
              <span className="block font-semibold text-slate-900">LinkedIn Premium</span>
              They pay for LinkedIn, so they tend to use it often and are more likely to see your message.
            </span>,
            document.body
          )
        : null}
    </span>
  );
}
