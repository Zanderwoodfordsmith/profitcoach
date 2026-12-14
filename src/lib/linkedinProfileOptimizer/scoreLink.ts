import { FIELD_LIMITS } from "./types";

/**
 * The About ends with the coach's BOSS Score link, because most coaches never
 * set up Featured. The writer is told to put it there; this makes sure.
 */
export function withScoreLink(about: string, link: string): string {
  const path = link.replace(/^https?:\/\/(www\.)?/, "");
  if (!path || about.includes(path)) return about;
  const ending = `\n\nTake the free BOSS Score here:\n${link}`;
  const room = FIELD_LIMITS.about - ending.length;
  if (about.length <= room) return about.trimEnd() + ending;
  const cut = about.slice(0, room);
  const lastLine = cut.lastIndexOf("\n");
  return (lastLine > 0 ? cut.slice(0, lastLine) : cut).trimEnd() + ending;
}
