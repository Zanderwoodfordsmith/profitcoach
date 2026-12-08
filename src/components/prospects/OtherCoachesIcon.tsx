"use client";

import { Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import {
  otherCoachLabel,
  otherCoachLevel,
  type OtherCoachContact,
} from "@/lib/otherCoaches";
import { linkedInPublicIdentifier } from "@/lib/unipile/linkedinUrl";

/** Per coach (or viewed-as coach): slug → result, null = checked, none. */
const cache = new Map<string, Map<string, OtherCoachContact | null>>();

function slugOf(url: string | null | undefined): string | null {
  if (!url) return null;
  return linkedInPublicIdentifier(url)?.toLowerCase() ?? null;
}

/**
 * Checks the given LinkedIn links (the rows on screen) against other BCA
 * coaches' connections. Returns a lookup by LinkedIn link.
 */
export function useOtherCoachContacts(
  linkedinUrls: Array<string | null | undefined>,
  impersonatingCoachId?: string | null
): (url: string | null | undefined) => OtherCoachContact | null {
  const cacheKey = impersonatingCoachId || "self";
  const [version, setVersion] = useState(0);
  const slugsKey = useMemo(
    () =>
      [...new Set(linkedinUrls.map(slugOf).filter(Boolean) as string[])]
        .sort()
        .join("\n"),
    [linkedinUrls]
  );

  useEffect(() => {
    if (!slugsKey) return;
    const known = cache.get(cacheKey) ?? new Map();
    cache.set(cacheKey, known);
    const missing = slugsKey.split("\n").filter((s) => !known.has(s));
    if (!missing.length) return;
    void (async () => {
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) return;
      // The pipeline board asks about everyone at once; the API takes 1,000 a time.
      for (let i = 0; i < missing.length; i += 500) {
        const batch = missing.slice(i, i + 500);
        const res = await fetch("/api/coach/prospects/other-coaches", {
          method: "POST",
          headers,
          body: JSON.stringify({ slugs: batch }),
        }).catch(() => null);
        if (!res?.ok) return;
        const body = (await res.json().catch(() => null)) as {
          bySlug?: Record<string, OtherCoachContact>;
        } | null;
        for (const s of batch) known.set(s, body?.bySlug?.[s] ?? null);
        setVersion((v) => v + 1);
      }
    })();
  }, [cacheKey, impersonatingCoachId, slugsKey]);

  return useMemo(() => {
    void version;
    const known = cache.get(cacheKey);
    return (url) => {
      const s = slugOf(url);
      return s ? known?.get(s) ?? null : null;
    };
  }, [cacheKey, version]);
}

const TONE = {
  connected: "text-slate-400",
  messaged: "text-amber-500",
  talking: "text-rose-500",
} as const;

/** Small icon after a name when another BCA coach knows this person. */
export function OtherCoachesIcon({
  contact,
}: {
  contact: OtherCoachContact | null;
}) {
  if (!contact) return null;
  const label = otherCoachLabel(contact);
  return (
    <span
      className={`inline-flex shrink-0 items-center self-center ${TONE[otherCoachLevel(contact)]}`}
      title={label}
      aria-label={label}
      role="img"
    >
      <Users className="h-3.5 w-3.5" aria-hidden />
    </span>
  );
}
