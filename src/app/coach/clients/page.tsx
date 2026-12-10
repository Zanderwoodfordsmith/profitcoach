"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseClient } from "@/lib/supabaseClient";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { CoachClientHubGate } from "@/components/coach/CoachClientHubGate";
import {
  CoachClientRoster,
  type CoachClientRosterItem,
} from "@/components/clients/CoachClientRoster";
import { ClientsDashboard } from "@/components/clients/ClientsDashboard";
import { ClientsDashboardSkeleton } from "@/components/clients/ClientsDashboardSkeleton";
import { CLIENT_PAGE_RELEASED } from "@/lib/coachAccess/adminPreviewRoutes";
import type { RosterClientRow } from "@/lib/clientRoster/load";
import { getValidSupabaseAccessToken } from "@/lib/supabaseAccessToken";
import { fetchProfileRole } from "@/lib/getClients/cachedProfileRole";

function toRosterItem(row: RosterClientRow): CoachClientRosterItem {
  return {
    id: row.id,
    fullName: row.full_name,
    businessName: row.business_name,
    jobTitle: row.job_title ?? null,
    headline: row.headline ?? null,
    photoUrl: row.photo_url ?? null,
    linkedinUrl: row.linkedin_url ?? null,
    joinedOn: row.client_joined_on ?? null,
    feeAmount: row.client_fee_amount,
    problemNotes: row.client_problem_notes ?? null,
    bossScore: row.boss_score_premium ?? row.boss_score ?? null,
    sector: row.client_sector ?? null,
    revenueBand: row.client_revenue_band ?? null,
    teamSize: row.client_team_size ?? null,
    source: row.client_source ?? null,
    result: row.client_result ?? null,
    fit: row.client_fit ?? null,
  };
}

export default function CoachClientsPage() {
  const router = useRouter();
  const { impersonatingCoachId } = useImpersonation();
  const [clients, setClients] = useState<RosterClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const loadedCoachKey = useRef<string | null>(null);

  const coachKey = impersonatingCoachId ?? "";

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const silent = loadedCoachKey.current === coachKey && refreshKey > 0;
      if (!silent) {
        setLoading(true);
        setClients([]);
      }
      setError(null);

      const {
        data: { session },
      } = await supabaseClient.auth.getSession();

      if (!session?.user) {
        router.replace("/login");
        return;
      }

      const roleBody = (await fetchProfileRole(session.user.id)) as {
        role?: string;
        error?: string;
      };
      if (!roleBody.role) {
        if (!cancelled) {
          setError("Unable to load your profile.");
          setLoading(false);
        }
        return;
      }
      if (roleBody.role === "admin" && !impersonatingCoachId) {
        router.replace("/admin");
        return;
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${session.access_token}`,
      };
      if (roleBody.role === "admin" && impersonatingCoachId) {
        headers["x-impersonate-coach-id"] = impersonatingCoachId;
      }

      const res = await fetch("/api/coach/clients", { headers });

      if (cancelled) return;

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "Unable to load clients.");
        setLoading(false);
        return;
      }

      const body = (await res.json()) as { clients?: RosterClientRow[] };
      setClients(body.clients ?? []);
      loadedCoachKey.current = coachKey;
      setLoading(false);
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [router, impersonatingCoachId, refreshKey, coachKey]);

  const items = useMemo(() => clients.map(toRosterItem), [clients]);

  const authHeaders = useCallback(async () => {
    const token = await getValidSupabaseAccessToken();
    if (!token) return null;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (impersonatingCoachId) {
      headers["x-impersonate-coach-id"] = impersonatingCoachId;
    }
    return headers;
  }, [impersonatingCoachId]);

  const header = (
    <StickyPageHeader
      title="Keep Clients"
      description={
        CLIENT_PAGE_RELEASED
          ? "Your week, everyone you coach and what needs doing. Open a client to see your work together."
          : "Everyone you coach, with their price and join date. Open a client to see their BOSS Score and your work together."
      }
      tabs={<CoachToolsHubTabs hub="coach-clients" />}
    />
  );
  const onChanged = () => setRefreshKey((key) => key + 1);

  if (CLIENT_PAGE_RELEASED) {
    return (
      <CoachClientHubGate>
        <div className="flex flex-col">
          {header}
          {error ? <p className="py-6 text-ui text-rose-700">{error}</p> : null}
          {loading ? <ClientsDashboardSkeleton /> : null}
          {!loading && !error ? (
            <ClientsDashboard clients={clients} authHeaders={authHeaders} onChanged={onChanged} />
          ) : null}
        </div>
      </CoachClientHubGate>
    );
  }

  return (
    <CoachClientHubGate>
      <div className="flex flex-col gap-4">
        {header}

        <CoachClientRoster
          clients={items}
          loading={loading}
          error={error}
          authHeaders={authHeaders}
          onChanged={onChanged}
        />
      </div>
    </CoachClientHubGate>
  );
}
