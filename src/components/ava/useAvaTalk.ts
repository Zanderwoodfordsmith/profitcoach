"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AgentDisplayItem } from "@/lib/agent/types";

import { TALK_OFF, TalkEngine, type TalkDeps, type TalkView } from "./talkEngine";

/** Her panel closed and nothing else is showing her: the microphone shouldn't stay open. */
const GONE_MS = 1_000;

/**
 * Talking with Ava, held beside the conversation so it carries on when she
 * takes you to another page. `attach` is called by whatever shows the chat.
 */
export function useAvaTalk({ items, streaming, listenToken, send, speak }: TalkDeps & { items: AgentDisplayItem[]; streaming: boolean }) {
  const [view, setView] = useState<TalkView>(TALK_OFF);
  const engine = useRef<TalkEngine | null>(null);
  const shown = useRef(0);

  useEffect(() => {
    engine.current ??= new TalkEngine({ listenToken, send, speak }, setView);
    engine.current.update({ listenToken, send, speak });
  }, [listenToken, send, speak]);

  useEffect(() => {
    engine.current?.chat(items, streaming);
  }, [items, streaming]);

  useEffect(() => () => engine.current?.end(), []);

  const controls = useMemo(
    () => ({
      start: () => void engine.current?.start(),
      end: () => engine.current?.end(),
      sendNow: () => engine.current?.sendNow(),
      startAgain: () => engine.current?.startAgain(),
      stopHer: () => engine.current?.stopHer(),
      mute: (on: boolean) => engine.current?.mute(on),
      pickMic: (id: string) => engine.current?.pickMic(id),
      level: () => engine.current?.level() ?? null,
    }),
    []
  );
  const attach = useCallback(() => {
    shown.current++;
    return () => {
      shown.current--;
      setTimeout(() => {
        if (!shown.current) engine.current?.end();
      }, GONE_MS);
    };
  }, []);

  return useMemo(() => ({ ...view, ...controls, attach }), [view, controls, attach]);
}

export type AvaTalk = ReturnType<typeof useAvaTalk>;
