"use client";

import { useState } from "react";
import { BOSS_SCORE_SATURATED, type BossScoreHue } from "@/lib/bossScorecardColors";
import { getOverallLevel } from "@/lib/insightEngine";

/** Small pieces the Clients dashboard and the client page share. */

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

const AVATAR_SIZES = {
  crumb: "size-5 text-[11px] tracking-tighter",
  group: "size-6 text-[11px] tracking-tight",
  card: "size-10 text-caption",
  page: "size-16 text-subhead",
};

/** Their photo, or their initials when there isn't one or the link has died. */
export function ClientAvatar({
  name,
  photoUrl,
  size = "card",
}: {
  name: string;
  photoUrl: string | null | undefined;
  size?: keyof typeof AVATAR_SIZES;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  if (photoUrl && photoUrl !== brokenUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBrokenUrl(photoUrl)}
        className={`shrink-0 rounded-full bg-slate-100 object-cover ${AVATAR_SIZES[size]}`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-sky-100 font-semibold text-[#0c5290] ${AVATAR_SIZES[size]}`}
    >
      {initials(name)}
    </span>
  );
}

/** BOSS Score with its level: a dot in the level's own colour, the number, the level's name. */
export function BossMark({ score }: { score: number }) {
  const { level, name } = getOverallLevel(score);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden
        className="size-2 rounded-full"
        style={{ backgroundColor: BOSS_SCORE_SATURATED[level as BossScoreHue] }}
      />
      <span className="font-semibold tabular-nums text-slate-900">{Math.round(score)}</span>
      <span className="text-slate-500">{name}</span>
    </span>
  );
}

/** Imports leave "N/a" and "--" behind; treat those as blank. */
export function tidyText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text && !/^(n\/?a|-+)$/i.test(text) ? text : null;
}
