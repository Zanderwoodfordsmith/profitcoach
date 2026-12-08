"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { AddClientForm } from "@/components/clients/AddClientForm";
import { ClientsList } from "@/components/clients/ClientsList";
import { ClientsListSkeleton } from "@/components/clients/ClientsListSkeleton";
import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { buttonClass } from "@/components/ui/Button";
import { clientWorkspacePath } from "@/lib/clientCoaching/defaults";
import type { RosterClientRow, RosterCoach } from "@/lib/clientRoster/load";
import { getValidSupabaseAccessToken } from "@/lib/supabaseAccessToken";

type CoachOption = { id: string; label: string };

/** Admin → Keep Clients → Clients: every coach's clients, grouped by coach. */
export function AdminClients() {
  const router = useRouter();
  const [clients, setClients] = useState<RosterClientRow[] | null>(null);
  const [coaches, setCoaches] = useState<RosterCoach[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [coachOptions, setCoachOptions] = useState<CoachOption[] | null>(null);
  const [coachId, setCoachId] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const get = useCallback(
    async (url: string) => {
      const token = await getValidSupabaseAccessToken();
      if (!token) {
        router.replace("/login");
        return null;
      }
      return fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    },
    [router]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await get("/api/admin/clients").catch(() => null);
      const body = (await res?.json().catch(() => null)) as { clients?: RosterClientRow[]; coaches?: RosterCoach[]; error?: string } | null;
      if (cancelled) return;
      if (!res?.ok || !body?.clients) {
        setError(body?.error ?? "Could not load clients. Refresh to try again.");
        return;
      }
      setCoaches(body.coaches ?? []);
      setClients(body.clients);
    })();
    return () => {
      cancelled = true;
    };
  }, [get]);

  async function openAdd() {
    setAdding(true);
    if (coachOptions) return;
    const res = await get("/api/admin/coaches").catch(() => null);
    const body = (await res?.json().catch(() => null)) as {
      coaches?: { id: string; slug?: string; full_name?: string | null; coach_business_name?: string | null }[];
    } | null;
    setCoachOptions([
      { id: "", label: "Pick a coach" },
      { id: "BCA", label: "BCA (Central)" },
      ...(body?.coaches ?? [])
        .filter((coach) => (coach.slug ?? "").toUpperCase() !== "BCA")
        .map((coach) => ({ id: coach.id, label: coach.full_name ?? coach.coach_business_name ?? `Coach ${coach.id.slice(0, 8)}` })),
    ]);
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);
    if (!coachId) {
      setCreateError("Pick whose client this is.");
      return;
    }
    setCreating(true);
    try {
      const token = await getValidSupabaseAccessToken();
      if (!token) throw new Error("Sign in again, then retry.");
      const res = await fetch("/api/admin/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ coachId, fullName, email: email || undefined, businessName: businessName || undefined, type: "client" }),
      });
      const body = (await res.json().catch(() => ({}))) as { contactId?: string; error?: string };
      if (!res.ok || !body.contactId) throw new Error(body.error ?? "Unable to add the client.");
      router.push(clientWorkspacePath(body.contactId, undefined, { admin: true }));
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to add the client.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col">
      <StickyPageHeader
        title="Keep Clients"
        description="Every coach's clients. Open one to see their details, plan and sessions."
        tabs={<CoachToolsHubTabs hub="coach-clients" />}
      />
      {error ? <p className="py-6 text-ui text-rose-700">{error}</p> : null}
      {!clients && !error ? <ClientsListSkeleton /> : null}
      {clients ? (
        <ClientsList
          clients={clients}
          coaches={coaches}
          actions={
            adding ? null : (
              <button type="button" onClick={() => void openAdd()} className={buttonClass("main", "small")}>
                <Plus className="size-4" aria-hidden />
                Add client
              </button>
            )
          }
          panel={
            adding ? (
              <AddClientForm
                fullName={fullName}
                email={email}
                businessName={businessName}
                onFullNameChange={setFullName}
                onEmailChange={setEmail}
                onBusinessNameChange={setBusinessName}
                onSubmit={create}
                onClose={() => setAdding(false)}
                creating={creating}
                createError={createError}
                createSuccess={null}
                coachOptions={coachOptions ?? []}
                selectedCoachId={coachId}
                onCoachIdChange={setCoachId}
                allowUnassignedCoach={false}
              />
            ) : null
          }
        />
      ) : null}
    </div>
  );
}
