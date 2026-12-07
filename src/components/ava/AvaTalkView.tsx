"use client";

import { ArrowUp, Mic, MicOff, Square, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { AvaHalo } from "./AvaHalo";
import { useAvaDark, useAvaRoom } from "./AvaKit";
import type { AvaState } from "./haloLoop";
import type { AvaTalk } from "./useAvaTalk";

/**
 * Talking with Ava takes over the whole chat (7 Dec, from the Stryv app): her
 * Halo, large, moving with your voice, what's happening in words, the
 * conversation under it with your words as you say them, and three buttons
 * that never move: Mute, Send (Stop while she's speaking), End.
 */

type Shown = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "muted";

const WORDS: Record<Shown, { title: string; help: string }> = {
  connecting: { title: "Connecting", help: "Allow the microphone if your browser asks." },
  listening: { title: "Listening", help: "Just talk. I'll answer when you stop." },
  hearing: { title: "Listening", help: "Pause when you're done, or press Send." },
  thinking: { title: "Thinking", help: "One moment." },
  speaking: { title: "Speaking", help: "Talk over me to interrupt." },
  muted: { title: "You're muted", help: "Press Unmute when you want to talk." },
};

const HALO: Record<Shown, AvaState> = { connecting: "thinking", listening: "listening", hearing: "listening", thinking: "thinking", speaking: "speaking", muted: "idle" };

export function AvaTalkView({ talk, children }: { talk: AvaTalk; /** The conversation, once there is one. */ children: ReactNode }) {
  const dark = useAvaDark();
  const stage = useAvaRoom() === "stage";
  const feedRef = useRef<HTMLDivElement>(null);
  const shown: Shown = talk.state === "off" ? "connecting" : talk.muted && talk.state === "listening" ? "muted" : talk.state;
  const started = Boolean(children) || Boolean(talk.heard);
  const speaking = shown === "speaking";

  // The newest words stay in view.
  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [children, talk.heard]);

  return (
    <div className="relative z-[1] flex h-full min-h-0 flex-col">
      <div className={`flex shrink-0 flex-col items-center px-6 text-center ${started ? "pb-4 pt-3" : "flex-1 justify-center"}`}>
        <AvaHalo size={started ? 120 : 184} dark={stage || dark} state={HALO[shown]} level={talk.level} />
        <p className={`font-semibold tracking-[-0.01em] text-[var(--ava-ink)] ${started ? "mt-2 text-lg" : "mt-6 text-2xl"}`} aria-live="polite">
          {WORDS[shown].title}
        </p>
        <p className="mt-1 text-sm text-[var(--ava-muted)]">{WORDS[shown].help}</p>
        {talk.note ? (
          <p className="mt-3 max-w-[22rem] text-sm text-[var(--ava-danger)]" role="status">
            {talk.note}
          </p>
        ) : null}
      </div>

      {started ? (
        <div ref={feedRef} className="ava-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2 [mask-image:linear-gradient(to_bottom,transparent,#000_16px)]">
          <div className={stage ? "mx-auto max-w-[42rem]" : ""}>
            {children}
            {talk.heard ? (
              <div className="mt-4 flex flex-col items-end gap-1.5">
                <p className="max-w-[88%] rounded-2xl rounded-tr-md border border-dashed border-[var(--ava-field-rule)] bg-[var(--ava-tint)] px-4 py-2.5 text-[0.9375rem] leading-6 text-[var(--ava-ink)]">{talk.heard}</p>
                {shown === "hearing" ? (
                  <button type="button" onClick={talk.startAgain} className="rounded-full px-2 py-1 text-sm text-[var(--ava-muted)] outline-none hover:text-[var(--ava-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)]">
                    Start again
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex shrink-0 items-start justify-center gap-8 px-4 pb-6 pt-4">
        <TalkButton label={talk.muted ? "Unmute" : "Mute"} pressed={talk.muted} onClick={() => talk.mute(!talk.muted)} disabled={shown === "connecting"}>
          {talk.muted ? <MicOff className="h-6 w-6" aria-hidden /> : <Mic className="h-6 w-6" aria-hidden />}
        </TalkButton>
        <TalkButton main label={speaking ? "Stop" : "Send"} onClick={speaking ? talk.stopHer : talk.sendNow} disabled={!speaking && shown !== "hearing"}>
          {speaking ? <Square className="h-5 w-5 fill-current" aria-hidden /> : <ArrowUp className="h-7 w-7" aria-hidden />}
        </TalkButton>
        <TalkButton end label="End" onClick={talk.end}>
          <X className="h-6 w-6" aria-hidden />
        </TalkButton>
      </div>
      {/* Headphones often bring their own microphone: say which one is in use, and let them change it. */}
      {talk.mics.length > 1 ? (
        <label className="-mt-2 flex shrink-0 items-center justify-center gap-1.5 px-6 pb-4 text-xs text-[var(--ava-muted)]">
          Microphone
          <select
            value={talk.mic ?? ""}
            onChange={(e) => talk.pickMic(e.target.value)}
            className="max-w-[15rem] truncate rounded-md bg-transparent py-1 text-xs font-medium text-[var(--ava-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ava-ring)]"
          >
            {talk.mic ? null : <option value="">Computer&rsquo;s choice</option>}
            {talk.mics.map((m) => (
              <option key={m.id} value={m.id} className="text-slate-900">
                {m.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}

function TalkButton({
  label,
  onClick,
  disabled = false,
  pressed,
  main = false,
  end = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  main?: boolean;
  end?: boolean;
  children: ReactNode;
}) {
  const look = main
    ? "ava-primary"
    : end
      ? "bg-[#c93545] text-white hover:bg-[#b02a39]"
      : pressed
        ? "bg-white text-[#051e36]"
        : "bg-[var(--ava-tint)] text-[var(--ava-ink)] hover:brightness-125";
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={pressed} className="group flex w-16 flex-col items-center gap-2 outline-none disabled:opacity-35">
      <span className={`grid h-16 w-16 place-items-center rounded-full transition group-focus-visible:ring-2 group-focus-visible:ring-[var(--ava-ring)] ${look}`}>{children}</span>
      <span className="text-sm font-medium text-[var(--ava-ink)]">{label}</span>
    </button>
  );
}
