"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { ClientAvatar } from "@/components/clients/clientBits";
import { ClientsDashboard } from "@/components/clients/ClientsDashboard";
import { ClientsDashboardSkeleton } from "@/components/clients/ClientsDashboardSkeleton";
import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import type { RosterClientRow, RosterCoach } from "@/lib/clientRoster/load";
import { getValidSupabaseAccessToken } from "@/lib/supabaseAccessToken";
import { adminCoachHref } from "@/lib/admin/coachProfileHref";

type CoachOption = RosterCoach & { clients: number };

const LAST_COACH_KEY = "admin-clients-coach";

function lastCoach(): string | null {
  try {
    return window.sessionStorage.getItem(LAST_COACH_KEY);
  } catch {
    return null;
  }
}

/**
 * Admin → Keep Clients → Clients: one coach at a time, with the same page that
 * coach gets. It never touches the app-wide "View as coach".
 */
export function AdminClients() {
  const router = useRouter();
  const picked = useSearchParams().get("coach");
  const [coaches, setCoaches] = useState<CoachOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loaded, setLoaded] = useState<{ coachId: string; clients: RosterClientRow[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getValidSupabaseAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const headers = { Authorization: `Bearer ${token}` };
      // Everyone, so a first client can be added to a coach who has none yet.
      const [withClients, everyone] = await Promise.all([
        fetch("/api/admin/clients", { headers, cache: "no-store" }).catch(() => null),
        fetch("/api/admin/coaches", { headers }).catch(() => null),
      ]);
      const body = (await withClients?.json().catch(() => null)) as { coaches?: CoachOption[]; error?: string } | null;
      const all = (await everyone?.json().catch(() => null)) as {
        coaches?: { id: string; slug?: string | null; full_name?: string | null; coach_business_name?: string | null; avatar_url?: string | null }[];
      } | null;
      if (cancelled) return;
      if (!withClients?.ok || !body?.coaches) {
        setError(body?.error ?? "Could not load coaches. Refresh to try again.");
        return;
      }
      const known = new Set(body.coaches.map((coach) => coach.id));
      const rest = (all?.coaches ?? [])
        .filter((coach) => !known.has(coach.id))
        .map((coach) => ({
          id: coach.id,
          name: coach.full_name?.trim() || coach.coach_business_name?.trim() || coach.slug || "Coach",
          avatarUrl: coach.avatar_url ?? null,
          slug: coach.slug ?? null,
          clients: 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
      setCoaches([...body.coaches, ...rest]);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const coach = useMemo(() => {
    if (!coaches?.length) return null;
    const wanted = picked ?? lastCoach();
    return coaches.find((option) => option.id === wanted) ?? coaches[0];
  }, [coaches, picked]);
  const coachId = coach?.id ?? null;

  const authHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    const token = await getValidSupabaseAccessToken();
    return token && coachId ? { Authorization: `Bearer ${token}`, "x-impersonate-coach-id": coachId } : null;
  }, [coachId]);

  useEffect(() => {
    if (!coachId) return;
    let cancelled = false;
    try {
      window.sessionStorage.setItem(LAST_COACH_KEY, coachId);
    } catch {
      // It just opens on the coach with the most clients next time.
    }
    void (async () => {
      const headers = await authHeaders();
      const res = headers ? await fetch("/api/coach/clients", { headers, cache: "no-store" }).catch(() => null) : null;
      const body = (await res?.json().catch(() => null)) as { clients?: RosterClientRow[]; error?: string } | null;
      if (cancelled) return;
      if (!res?.ok || !body?.clients) {
        setError(body?.error ?? "Could not load clients. Refresh to try again.");
        return;
      }
      setError(null);
      setLoaded({ coachId, clients: body.clients });
    })();
    return () => {
      cancelled = true;
    };
  }, [authHeaders, coachId, refreshKey]);

  const choose = (id: string) => router.replace(`/admin/clients?coach=${encodeURIComponent(id)}`, { scroll: false });
  const clients = loaded && loaded.coachId === coachId ? loaded.clients : null;

  return (
    <div className="flex flex-col">
      <StickyPageHeader
        title="Keep Clients"
        description="One coach's clients at a time, on the same page the coach gets. Change coach at the top left."
        tabs={<CoachToolsHubTabs hub="coach-clients" />}
      />
      {coach && coaches ? <CoachBar coach={coach} coaches={coaches} onChoose={choose} /> : null}
      {error ? <p className="py-6 text-ui text-rose-700">{error}</p> : null}
      {!clients && !error ? <ClientsDashboardSkeleton /> : null}
      {clients ? (
        <ClientsDashboard key={coachId} admin clients={clients} authHeaders={authHeaders} onChanged={() => setRefreshKey((key) => key + 1)} />
      ) : null}
    </div>
  );
}

const STEP = "inline-flex size-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900";

/** Whose clients these are. Click the name to change coach, or step through the ones with clients. */
function CoachBar({ coach, coaches, onChoose }: { coach: CoachOption; coaches: CoachOption[]; onChoose: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const q = query.trim().toLowerCase();
  const shown = coaches.filter((option) => (q ? option.name.toLowerCase().includes(q) : true));
  const ring = coaches.filter((option) => option.clients > 0);
  const step = (by: 1 | -1) => {
    const at = ring.findIndex((option) => option.id === coach.id);
    onChoose(ring[at < 0 ? 0 : (at + by + ring.length) % ring.length].id);
  };
  function pick(id: string) {
    setOpen(false);
    onChoose(id);
  }

  return (
    <div className="-mx-4 flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-1.5 md:-mx-8 md:px-8">
      <div
        ref={box}
        className="relative min-w-0"
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <button
          type="button"
          aria-expanded={open}
          title="Change coach"
          onClick={() => {
            setQuery("");
            setOpen(!open);
          }}
          className="-ml-2 flex min-w-0 items-center gap-2.5 rounded-md px-2 py-1 text-ui hover:bg-slate-100"
        >
          <ClientAvatar name={coach.name} photoUrl={coach.avatarUrl} size="group" />
          <span className="truncate font-semibold text-slate-900">{coach.name}</span>
          <ChevronDown className="size-3.5 shrink-0 text-slate-400" aria-hidden />
        </button>
        {open ? (
          <div className="absolute left-0 top-full z-20 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
            <label className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5">
              <Search className="size-3.5 text-slate-400" aria-hidden />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && shown[0]) pick(shown[0].id);
                }}
                placeholder="Find a coach"
                aria-label="Find a coach"
                className="w-full bg-transparent text-ui outline-none placeholder:text-slate-500"
              />
            </label>
            <ul className="mt-1 max-h-80 overflow-y-auto">
              {shown.map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    aria-current={option.id === coach.id ? "true" : undefined}
                    onClick={() => pick(option.id)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-ui ${option.id === coach.id ? "bg-slate-100 font-medium" : "hover:bg-slate-50"}`}
                  >
                    <ClientAvatar name={option.name} photoUrl={option.avatarUrl} size="group" />
                    <span className="min-w-0 flex-1 truncate text-slate-900">{option.name}</span>
                    {option.clients ? <span className="tabular-nums text-slate-500">{option.clients}</span> : null}
                  </button>
                </li>
              ))}
              {shown.length ? null : <li className="px-2.5 py-2 text-ui text-slate-500">No coach by that name.</li>}
            </ul>
          </div>
        ) : null}
      </div>
      {ring.length > 1 ? (
        <span className="flex">
          <button type="button" aria-label="Coach before" title="Coach before" onClick={() => step(-1)} className={STEP}>
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button type="button" aria-label="Next coach" title="Next coach" onClick={() => step(1)} className={STEP}>
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </span>
      ) : null}
      {coach.slug ? (
        <Link href={adminCoachHref(coach.slug)} className="ml-auto shrink-0 text-caption font-medium text-[#0c5290] hover:underline">
          Open coach page
        </Link>
      ) : null}
    </div>
  );
}
