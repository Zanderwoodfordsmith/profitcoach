import type { FieldSpec } from "./blueprint";

/**
 * The Ideal Client boxes (9 Dec, job 360): the one copy of who the coach
 * helps. Writers read these directly, never a write-up made from them (the
 * walkthrough, Pain points), so changing a box reaches every writer.
 * Its own file so outputs.ts can use it without a circular import.
 */
export const IDEAL_CLIENT_PATHS: FieldSpec["path"][] = [
  "client.characteristics",
  "client.pains_now",
  "client.desires_now",
  "client.says",
  "client.words_avoid",
  "client.buying_triggers",
  "client.objections",
  "client.why_you",
];
