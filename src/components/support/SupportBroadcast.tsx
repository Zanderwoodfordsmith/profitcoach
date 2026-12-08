"use client";

import { ChevronDown, Megaphone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { commentWhen } from "@/components/practice/comments/SectionCommentsUI";

/** The broadcast's first line with words in it, without WhatsApp's *bold* marks or leading emoji. */
function broadcastTitle(body: string): string {
  const line = body.split("\n").find((l) => /[\p{L}\p{N}]/u.test(l)) ?? "Broadcast";
  return line.replace(/\*/g, "").replace(/^[^\p{L}\p{N}£$"'(]+/u, "").trim();
}

/** A message sent to lots of coaches: one line across the chat, click to read it (7 Dec). */
export function SupportBroadcast({
  body,
  senderName,
  createdAt,
  children,
}: {
  body: string;
  senderName: string;
  createdAt: string;
  /** The whole message, shown when open. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mx-3 my-2 overflow-hidden rounded-lg border border-slate-200/80 bg-white/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-xs text-slate-500 hover:bg-white/70"
      >
        <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="shrink-0 font-medium">Broadcast</span>
        <span className="min-w-0 flex-1 truncate text-slate-700">{broadcastTitle(body)}</span>
        <span className="shrink-0" title={new Date(createdAt).toLocaleString("en-GB")}>
          {senderName} · {commentWhen(createdAt)}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? <div className="border-t border-slate-200/80 px-3 py-2.5 text-sm text-slate-700">{children}</div> : null}
    </div>
  );
}
