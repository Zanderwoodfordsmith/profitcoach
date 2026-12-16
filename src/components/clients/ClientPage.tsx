"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { NinetyDayPlanPanel } from "@/components/clientCoaching/NinetyDayPlanPanel";
import { ThreeYearPlanPanel } from "@/components/clientCoaching/ThreeYearPlanPanel";
import { ClientNotesPanel } from "@/components/clients/ClientNotesPanel";
import {
  ChoiceProperty,
  PropertyGroup,
  PropertyRow,
  TextProperty,
  WriteUp,
} from "@/components/clients/ClientProperties";
import { BossMark, ClientAvatar, tidyText } from "@/components/clients/clientBits";
import { EditPersonNameButton, EditPersonPhotoButton } from "@/components/contacts/EditPersonIdentityButtons";
import { PersonIdentityDialog } from "@/components/contacts/PersonIdentityDialog";
import { LinkedInSolidIcon } from "@/components/icons/LinkedInSolidIcon";
import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { StageCircle, STAGE_LOOK } from "@/components/practice/StageCircle";
import { ProspectActivityFeed } from "@/components/prospects/ProspectActivityFeed";
import { buttonClass } from "@/components/ui/Button";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { clientWorkspacePath, QUARTER_META } from "@/lib/clientCoaching/defaults";
import type { ClientSessionRow } from "@/lib/clientCoaching/loadClientSessions";
import type { CoachingPlanDocument, NinetyDayItemStatus } from "@/lib/clientCoaching/types";
import {
  CLIENT_SOURCE_LABELS,
  CLIENT_SOURCES,
  parseClientRosterPatch,
  REVENUE_BAND_LABELS,
  REVENUE_BANDS,
  TEAM_SIZE_LABELS,
  TEAM_SIZES,
  type ClientRosterPatch,
} from "@/lib/clientRoster/fields";
import { formatClientTenure, formatGbp, formatJoinDate } from "@/lib/clientRoster/format";
import type { RosterClientRow, RosterCoach } from "@/lib/clientRoster/load";
import { savePersonIdentity, type PersonIdentitySaveInput } from "@/lib/contacts/savePersonIdentity";
import { formatShortDate, formatShortTime } from "@/lib/formatShortDate";
import { bossProHubPath } from "@/lib/isBossWorkshopPath";
import { useRecordRecentVisit } from "@/lib/search/recentVisits";
import { getValidSupabaseAccessToken } from "@/lib/supabaseAccessToken";
import { adminCoachHref } from "@/lib/admin/coachProfileHref";

const TABS = [
  ["overview", "Overview"],
  ["notes", "Sessions"],
  ["ninety-day", "90-Day Plan"],
  ["plan", "3-Year Plan"],
  ["activity", "Activity"],
] as const;
type Tab = (typeof TABS)[number][0];

const FIT_OPTIONS: [string, string][] = [
  ["5", "5: my ideal client"],
  ["4", "4: yes please"],
  ["3", "3: fine"],
  ["2", "2: not really"],
  ["1", "1: never again"],
];

const ACTION_LOOK: Record<NinetyDayItemStatus, { look: (typeof STAGE_LOOK)["done"]; label: string }> = {
  todo: { look: STAGE_LOOK.bca_todo, label: "To do" },
  doing: { look: STAGE_LOOK.in_progress, label: "Doing" },
  done: { look: STAGE_LOOK.done, label: "Done" },
};

const PATCH_TO_ROW: { [K in keyof ClientRosterPatch]-?: keyof RosterClientRow } = {
  fullName: "full_name",
  businessName: "business_name",
  joinedOn: "client_joined_on",
  feeAmount: "client_fee_amount",
  problemNotes: "client_problem_notes",
  linkedinUrl: "linkedin_url",
  sector: "client_sector",
  revenueBand: "client_revenue_band",
  teamSize: "client_team_size",
  source: "client_source",
  result: "client_result",
  fit: "client_fit",
};

/**
 * One client's page (job 87), laid out like a project in Linear: the section's
 * top bar stays, a slim row underneath says whose page it is and holds their
 * tabs, then what you're working on in the middle and their details on the right.
 */
export function ClientPage({ contactId }: { contactId: string }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const admin = pathname.startsWith("/admin");
  const params = useSearchParams();
  const tab: Tab = TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "overview";
  const { impersonatingCoachId, setImpersonatingContactId } = useImpersonation();

  const [client, setClient] = useState<RosterClientRow | null>(null);
  const [coach, setCoach] = useState<RosterCoach | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [identitySaving, setIdentitySaving] = useState(false);

  // An admin acts for the client's own coach, whoever they happen to be viewing as.
  const actAs = coach?.id ?? impersonatingCoachId;

  const headers = useCallback(async () => {
    const token = await getValidSupabaseAccessToken();
    if (!token) throw new Error("Sign in again, then retry.");
    const out: Record<string, string> = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    if (actAs) out["x-impersonate-coach-id"] = actAs;
    return out;
  }, [actAs]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setError(null);
      setClient(null);
      const token = await getValidSupabaseAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const auth: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (impersonatingCoachId) auth["x-impersonate-coach-id"] = impersonatingCoachId;
      const res = await fetch(`/api/coach/clients/${encodeURIComponent(contactId)}`, { headers: auth, cache: "no-store" }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { client?: RosterClientRow; coach?: RosterCoach | null; error?: string } | null;
      if (cancelled) return;
      if (!res?.ok || !body?.client) {
        setError(body?.error ?? "Could not load this client. Refresh to try again.");
        return;
      }
      setCoach(body.coach ?? null);
      setClient(body.client);
    })();
    return () => {
      cancelled = true;
    };
  }, [contactId, impersonatingCoachId, router]);

  useRecordRecentVisit(client ? { kind: "client", title: client.full_name, detail: tidyText(client.business_name) } : null);

  /** The client-list details: price, dates, notes, what kind of business. */
  async function saveDetails(input: { [K in keyof ClientRosterPatch]?: unknown }) {
    const patch = parseClientRosterPatch(input);
    const res = await fetch(`/api/coach/clients/${encodeURIComponent(contactId)}`, {
      method: "PATCH",
      headers: await headers(),
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? "That didn't save. Try again.");
    }
    const changed = Object.fromEntries(
      Object.entries(patch).map(([key, value]) => [PATCH_TO_ROW[key as keyof ClientRosterPatch], value])
    );
    setClient((prev) => (prev ? { ...prev, ...changed } : prev));
  }

  /** Email, phone and job title: the same save as a prospect's, with its checks for people already on the list. */
  async function saveContact(patch: { email?: string; phone?: string; job_title?: string }) {
    const res = await fetch(`/api/coach/contacts/${encodeURIComponent(contactId)}`, {
      method: "PATCH",
      headers: await headers(),
      body: JSON.stringify(patch),
    });
    const body = (await res.json().catch(() => ({}))) as Partial<RosterClientRow> & { error?: string };
    if (!res.ok) throw new Error(body.error ?? "That didn't save. Try again.");
    setClient((prev) =>
      prev ? { ...prev, email: body.email ?? null, phone: body.phone ?? null, job_title: body.job_title ?? null } : prev
    );
  }

  async function saveIdentity(input: PersonIdentitySaveInput) {
    setIdentitySaving(true);
    try {
      const updated = await savePersonIdentity({ contactId, headers: await headers(), input });
      setClient((prev) =>
        prev
          ? { ...prev, full_name: updated.full_name, first_name: updated.first_name, last_name: updated.last_name, business_name: updated.business_name, photo_url: updated.photo_url }
          : prev
      );
      setIdentityOpen(false);
    } finally {
      setIdentitySaving(false);
    }
  }

  const tabHref = (id: Tab) => clientWorkspacePath(contactId, id, { admin });
  const logHref = `${tabHref("notes")}&log=1`;
  const business = tidyText(client?.business_name);
  const role = tidyText(client?.job_title);
  const score = client ? (client.boss_score_premium ?? client.boss_score) : null;
  const tenure = formatClientTenure(client?.client_joined_on ?? null);

  return (
    <div className="flex flex-col">
      <StickyPageHeader title="Keep Clients" tabs={<CoachToolsHubTabs hub="coach-clients" />} />

      <div className="-mx-4 flex flex-wrap items-center gap-x-8 border-b border-slate-200 bg-white px-4 md:-mx-8 md:px-8">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 py-2 text-ui">
          <Link href={admin ? `/admin/clients${coach ? `?coach=${coach.id}` : ""}` : "/coach/clients"} className="shrink-0 font-medium text-slate-500 hover:text-slate-900">
            Clients
          </Link>
          <ChevronRight className="size-3.5 shrink-0 text-slate-300" aria-hidden />
          {client ? (
            <>
              <ClientAvatar name={client.full_name} photoUrl={client.photo_url} size="crumb" />
              <span className="truncate font-semibold text-slate-900">{client.full_name}</span>
            </>
          ) : null}
        </nav>
        <nav aria-label="Client sections" className="-mb-px flex min-w-0 gap-x-6 overflow-x-auto">
          {TABS.map(([id, label]) => (
            <Link
              key={id}
              href={tabHref(id)}
              scroll={false}
              aria-current={tab === id ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 py-3 text-ui font-semibold tracking-tight transition-colors ${
                tab === id ? "border-[#0c5290] text-[#0c5290]" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {error ? <p className="py-6 text-ui text-rose-700">{error}</p> : null}
      {!client && !error ? <PageSkeleton /> : null}

      {client && tab === "overview" ? (
        <div className="-mx-4 -mb-6 grid min-h-[calc(100dvh-6.125rem)] bg-white md:-mx-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 px-4 py-8 md:px-8 lg:px-12">
            <div className="mx-auto max-w-3xl">
              <header className="flex flex-wrap items-center gap-x-5 gap-y-4">
                <EditPersonPhotoButton onClick={() => setIdentityOpen(true)} label={`Change photo for ${client.full_name}`}>
                  <ClientAvatar name={client.full_name} photoUrl={client.photo_url} size="page" />
                </EditPersonPhotoButton>
                <div className="min-w-0 flex-1 basis-60">
                  <h1>
                    <EditPersonNameButton name={client.full_name} onClick={() => setIdentityOpen(true)} nameClassName="text-title font-semibold text-slate-950" />
                  </h1>
                  {role || business ? <p className="mt-0.5 truncate text-ui text-slate-600">{[role, business].filter(Boolean).join(", ")}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setImpersonatingContactId(contactId);
                      router.push("/client");
                    }}
                    className={buttonClass("second", "small")}
                  >
                    View as client
                  </button>
                  <Link href={logHref} className={buttonClass("main", "small")}>
                    Log session
                  </Link>
                </div>
              </header>

              <div className="mt-10 space-y-9">
                <WriteUp
                  title="What you're working on"
                  value={client.client_problem_notes ?? ""}
                  placeholder="What's going on in the business, and the problem you're fixing together."
                  maxLength={4000}
                  onSave={(problemNotes) => saveDetails({ problemNotes })}
                />
                <WriteUp
                  title="Result so far"
                  value={client.client_result ?? ""}
                  placeholder="What's changed since you started, with a number if you can. Profit up 40% in a year."
                  maxLength={1000}
                  onSave={(result) => saveDetails({ result })}
                />
                <OverviewWork contactId={contactId} headers={headers} tabHref={tabHref} logHref={logHref} />
              </div>
            </div>
          </div>

          <aside aria-label="Client details" className="border-slate-200 px-4 py-8 max-lg:border-t md:px-8 lg:border-l lg:px-5">
            <PropertyGroup title="Details">
              <PropertyRow label="BOSS Score">
                <Link href={bossProHubPath(contactId, { admin })} className="block rounded-md px-2 py-1 text-ui transition-colors hover:bg-slate-100">
                  {score != null ? <BossMark score={score} /> : <span className="text-slate-500">Run one together</span>}
                </Link>
              </PropertyRow>
              <PropertyRow label="Playbooks">
                <Link
                  href={`/coach/contacts/${encodeURIComponent(contactId)}/playbooks${admin && coach ? `?impersonate=${coach.id}` : ""}`}
                  className="block rounded-md px-2 py-1 text-ui text-slate-900 transition-colors hover:bg-slate-100"
                >
                  Open their playbooks
                </Link>
              </PropertyRow>
              <TextProperty
                label="Price a month"
                type="decimal"
                placeholder="2000"
                value={client.client_fee_amount != null ? String(client.client_fee_amount) : ""}
                display={client.client_fee_amount != null ? formatGbp(client.client_fee_amount) : null}
                onSave={(feeAmount) => saveDetails({ feeAmount })}
              />
              <TextProperty
                label="Joined"
                type="date"
                value={client.client_joined_on ?? ""}
                display={
                  client.client_joined_on ? (
                    <>
                      {formatJoinDate(client.client_joined_on)}
                      <span className="text-slate-500"> · {tenure}</span>
                    </>
                  ) : null
                }
                onSave={(joinedOn) => saveDetails({ joinedOn: joinedOn || null })}
              />
              <ChoiceProperty label="Found you by" value={client.client_source ?? ""} options={CLIENT_SOURCES.map((key) => [key, CLIENT_SOURCE_LABELS[key]])} onSave={(source) => saveDetails({ source: source || null })} />
              <ChoiceProperty label="More like them" value={client.client_fit != null ? String(client.client_fit) : ""} options={FIT_OPTIONS} onSave={(fit) => saveDetails({ fit: fit || null })} />
              {coach && admin ? (
                <PropertyRow label="Coach">
                  <Link
                    href={coach.slug ? adminCoachHref(coach.slug) : "/admin?view=all"}
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-ui text-slate-900 transition-colors hover:bg-slate-100"
                  >
                    <ClientAvatar name={coach.name} photoUrl={coach.avatarUrl} size="crumb" />
                    <span className="truncate">{coach.name}</span>
                  </Link>
                </PropertyRow>
              ) : null}
            </PropertyGroup>

            <PropertyGroup title="Business">
              <TextProperty label="Name" value={business ?? ""} onSave={(businessName) => saveDetails({ businessName })} />
              <TextProperty label="Sector" value={client.client_sector ?? ""} placeholder="Accountancy" onSave={(sector) => saveDetails({ sector })} />
              <ChoiceProperty label="Turnover" value={client.client_revenue_band ?? ""} options={REVENUE_BANDS.map((key) => [key, REVENUE_BAND_LABELS[key]])} onSave={(revenueBand) => saveDetails({ revenueBand: revenueBand || null })} />
              <ChoiceProperty label="Team size" value={client.client_team_size ?? ""} options={TEAM_SIZES.map((key) => [key, TEAM_SIZE_LABELS[key]])} onSave={(teamSize) => saveDetails({ teamSize: teamSize || null })} />
            </PropertyGroup>

            <PropertyGroup title="Contact">
              <TextProperty label="Role" value={role ?? ""} placeholder="Managing Director" onSave={(job_title) => saveContact({ job_title })} />
              <TextProperty label="Email" type="email" value={client.email ?? ""} onSave={(email) => saveContact({ email })} />
              <TextProperty label="Phone" type="tel" value={client.phone ?? ""} onSave={(phone) => saveContact({ phone })} />
              <div className="relative">
                <TextProperty
                  label="LinkedIn"
                  type="url"
                  value={client.linkedin_url ?? ""}
                  display={client.linkedin_url ? <span className="block truncate pr-6">{client.linkedin_url.replace(/^https?:\/\/(www\.)?linkedin\.com\/in\//, "").replace(/\/$/, "")}</span> : null}
                  placeholder="https://www.linkedin.com/in/…"
                  onSave={(linkedinUrl) => saveDetails({ linkedinUrl })}
                />
                {client.linkedin_url ? (
                  <a href={client.linkedin_url} target="_blank" rel="noreferrer" aria-label={`Open ${client.full_name} on LinkedIn`} title="Open on LinkedIn" className="absolute right-1 top-1 rounded-md p-1 hover:bg-slate-200">
                    <LinkedInSolidIcon className="size-3.5" />
                  </a>
                ) : null}
              </div>
              {tidyText(client.location) ? (
                <PropertyRow label="Location">
                  <span className="block truncate px-2 py-1 text-ui text-slate-900" title={client.location ?? undefined}>
                    {client.location}
                  </span>
                </PropertyRow>
              ) : null}
            </PropertyGroup>
          </aside>
        </div>
      ) : null}

      {client && tab !== "overview" ? (
        <div className="-mx-4 -mb-6 min-h-[calc(100dvh-6.125rem)] bg-white px-4 py-6 md:-mx-8 md:px-8">
          {tab === "notes" ? <ClientNotesPanel contactId={contactId} impersonateCoachId={actAs} startLogging={params.get("log") === "1"} /> : null}
          {tab === "ninety-day" || tab === "plan" ? <PlanTab tab={tab} contactId={contactId} headers={headers} planHref={tabHref("plan")} /> : null}
          {tab === "activity" ? (
            <ProspectActivityFeed contactId={contactId} conversationsHref={admin ? "/admin/conversations" : "/coach/conversations"} impersonateCoachId={actAs} />
          ) : null}
        </div>
      ) : null}

      {client ? (
        <PersonIdentityDialog
          open={identityOpen}
          saving={identitySaving}
          fullName={client.full_name}
          email={client.email}
          firstName={client.first_name}
          lastName={client.last_name}
          businessName={business}
          photoUrl={client.photo_url}
          onClose={() => {
            if (!identitySaving) setIdentityOpen(false);
          }}
          onSave={saveIdentity}
        />
      ) : null}
    </div>
  );
}

type Headers = () => Promise<Record<string, string>>;

async function loadPlan(contactId: string, headers: Headers): Promise<CoachingPlanDocument> {
  const res = await fetch(`/api/coach/contacts/${encodeURIComponent(contactId)}/coaching-plan`, { headers: await headers(), cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { plan?: CoachingPlanDocument; error?: string };
  if (!res.ok || !body.plan) throw new Error(body.error ?? "Could not load the plan.");
  return body.plan;
}

/** This quarter's actions and the last few sessions, as plain rows that open their tab. */
function OverviewWork({ contactId, headers, tabHref, logHref }: { contactId: string; headers: Headers; tabHref: (tab: Tab) => string; logHref: string }) {
  const [plan, setPlan] = useState<CoachingPlanDocument | null>(null);
  const [sessions, setSessions] = useState<ClientSessionRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [nextPlan, res] = await Promise.all([
          loadPlan(contactId, headers),
          fetch(`/api/coach/contacts/${encodeURIComponent(contactId)}/sessions`, { headers: await headers(), cache: "no-store" }),
        ]);
        if (!res.ok) throw new Error("sessions");
        const body = (await res.json()) as { sessions?: ClientSessionRow[] };
        if (cancelled) return;
        setPlan(nextPlan);
        setSessions(body.sessions ?? []);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contactId, headers]);

  if (failed) return <p className="text-ui text-slate-600">The plan and sessions didn&apos;t load. Refresh to try again.</p>;
  if (!plan || !sessions) {
    return (
      <div aria-busy="true" aria-label="Loading the plan and sessions" className="space-y-3">
        <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
        <div className="h-9 animate-pulse rounded-md bg-slate-100" />
        <div className="h-9 animate-pulse rounded-md bg-slate-100" />
      </div>
    );
  }

  const quarter = plan.currentQuarterKey;
  const actions = [...(plan.ninetyDayByQuarter[quarter] ?? [])].filter((item) => item.title.trim()).sort((a, b) => a.sortOrder - b.sortOrder);
  const done = actions.filter((item) => item.status === "done").length;
  const open = actions.filter((item) => item.status !== "done");
  const focus = plan.quarters.find((item) => item.key === quarter)?.focus.trim();
  const quarterLabel = QUARTER_META.find((item) => item.key === quarter)?.label;

  return (
    <>
      <RowSection
        title="90-day plan"
        note={actions.length ? `${done} of ${actions.length} done` : null}
        href={tabHref("ninety-day")}
        link={actions.length ? "Open plan" : "Start the plan"}
        empty={actions.length ? "Everything in this quarter is done." : "Nothing planned yet. List the few things that matter most in the next 90 days."}
      >
        {focus ? <p className="pb-1 text-ui text-slate-600">{`${quarterLabel}: ${focus}`}</p> : null}
        {open.length ? (
          <ul className="divide-y divide-slate-100">
            {open.slice(0, 6).map((item) => (
              <li key={item.id}>
                <Link href={tabHref("ninety-day")} className="-mx-2 flex min-w-0 items-center gap-3 rounded-md px-2 py-2.5 text-ui transition-colors hover:bg-slate-50">
                  <StageCircle look={ACTION_LOOK[item.status].look} label={ACTION_LOOK[item.status].label} />
                  <span className="min-w-0 flex-1 truncate text-slate-900">{item.title}</span>
                  {item.week ? <span className="shrink-0 tabular-nums text-slate-500">Week {item.week}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </RowSection>

      <RowSection
        title="Sessions"
        note={sessions.length ? String(sessions.length) : null}
        href={sessions.length ? tabHref("notes") : logHref}
        link={sessions.length ? "All sessions" : "Log the first one"}
        empty="No sessions yet. Booked calls show here by themselves."
      >
        {sessions.length ? (
          <ul className="divide-y divide-slate-100">
            {sessions.slice(0, 4).map((session) => (
              <li key={session.id ?? session.bookingId ?? session.ghlAppointmentId ?? session.startsAt}>
                <Link href={tabHref("notes")} className="-mx-2 flex min-w-0 items-baseline gap-3 rounded-md px-2 py-2.5 text-ui transition-colors hover:bg-slate-50">
                  <span className="w-24 shrink-0 tabular-nums text-slate-500">{formatShortDate(session.startsAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-900">
                    {session.title}
                    {session.notes.trim() ? <span className="text-slate-500"> {session.notes.trim()}</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500">{formatShortTime(session.startsAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </RowSection>
    </>
  );
}

function RowSection({ title, note, href, link, empty, children }: { title: string; note: string | null; href: string; link: string; empty: string; children: ReactNode }) {
  const rows = Array.isArray(children) ? children.some(Boolean) : Boolean(children);
  return (
    <section>
      <div className="flex items-baseline gap-2 border-b border-slate-200 pb-2">
        <h2 className="text-ui font-semibold text-slate-900">{title}</h2>
        {note ? <span className="text-ui tabular-nums text-slate-500">{note}</span> : null}
        <Link href={href} className="ml-auto text-caption font-medium text-[#0c5290] hover:underline">
          {link}
        </Link>
      </div>
      <div className="pt-1">{rows ? children : <p className="py-2 text-ui text-slate-500">{empty}</p>}</div>
    </section>
  );
}

/** The two plan tabs share one saved plan. */
function PlanTab({ tab, contactId, headers, planHref }: { tab: "plan" | "ninety-day"; contactId: string; headers: Headers; planHref: string }) {
  const [plan, setPlan] = useState<CoachingPlanDocument | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPlan(contactId, headers).then(
      (next) => {
        if (!cancelled) setPlan(next);
      },
      (err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load the plan.");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [contactId, headers]);

  async function save() {
    setSaving(true);
    setSaveError(null);
    setSaveOk(false);
    try {
      const res = await fetch(`/api/coach/contacts/${encodeURIComponent(contactId)}/coaching-plan`, {
        method: "PUT",
        headers: await headers(),
        body: JSON.stringify({ plan }),
      });
      const body = (await res.json().catch(() => ({}))) as { plan?: CoachingPlanDocument; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Unable to save plan.");
      if (body.plan) setPlan(body.plan);
      setSaveOk(true);
      window.setTimeout(() => setSaveOk(false), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unable to save plan.");
    } finally {
      setSaving(false);
    }
  }

  if (loadError) return <p className="text-ui text-rose-700">{loadError}</p>;
  if (!plan) return <div aria-busy="true" aria-label="Loading the plan" className="h-64 animate-pulse rounded-lg bg-white/70" />;
  const shared = { plan, saving, saveError, saveOk, onChange: setPlan, onSave: () => void save() };
  return tab === "plan" ? <ThreeYearPlanPanel {...shared} /> : <NinetyDayPlanPanel {...shared} contactId={contactId} planHref={planHref} />;
}

function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the client" className="-mx-4 -mb-6 grid min-h-[calc(100dvh-6.125rem)] bg-white md:-mx-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="px-4 py-8 md:px-8 lg:px-12">
        <div className="mx-auto flex max-w-3xl items-center gap-5">
          <div className="size-16 animate-pulse rounded-full bg-slate-100" />
          <div className="space-y-2">
            <div className="h-6 w-48 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-64 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      </div>
      <div className="space-y-3 border-slate-200 px-5 py-8 max-lg:hidden lg:border-l">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="h-5 animate-pulse rounded bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
