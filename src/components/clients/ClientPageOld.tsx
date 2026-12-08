"use client";

import { useEffect, useState } from "react";
import { ClientCoachingWorkspace } from "@/components/clientCoaching/ClientCoachingWorkspace";
import type { RosterCoach } from "@/lib/clientRoster/load";
import { getValidSupabaseAccessToken } from "@/lib/supabaseAccessToken";

/**
 * The client page before job 87, for the New | Old switch in admin. It needs the
 * client's coach first, or it says "Client not found". Delete with the switch.
 */
export function ClientPageOld({ contactId }: { contactId: string }) {
  const [coachId, setCoachId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getValidSupabaseAccessToken();
      const res = await fetch(`/api/coach/clients/${encodeURIComponent(contactId)}`, {
        headers: { Authorization: `Bearer ${token ?? ""}` },
      }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { coach?: RosterCoach | null } | null;
      if (!cancelled) setCoachId(body?.coach?.id ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [contactId]);

  if (coachId === undefined) return <p className="text-ui text-slate-600">Loading…</p>;
  return <ClientCoachingWorkspace contactId={contactId} coachId={coachId} versionQuery="v=old" />;
}
