"use client";

import { CampaignGroupTestPanel } from "@/components/campaigns/CampaignGroupTestPanel";
import { useAvaChanges } from "@/components/ava/avaPageLink";
import { CampaignLaunchCheck } from "@/components/campaigns/CampaignLaunchCheck";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Clock, Copy, Pencil, Save, SlidersHorizontal } from "lucide-react";
import { badgeClass } from "@/components/ui/Badge";
import { scheduledStartLabel, timeZoneName } from "@/lib/campaigns/scheduledStart";
import { bcaMembersLeftOut } from "@/lib/pool/bcaMembersLabel";
import { prospectDetailHref } from "@/lib/prospects/prospectDetailHref";
import type { CampaignLeadProfile } from "@/lib/unipile/campaignLeadProfile";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import {
  poolImportStatusPath,
  type PoolImportKind,
} from "@/lib/salesNavigator/importJobWatch";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import type { CampaignActivityDay } from "@/components/campaigns/CampaignOverviewMetrics";
import {
  buildCampaignDials,
  buildCampaignFuel,
  CampaignDailyStackChart,
  CampaignDialsPanel,
  CampaignFuelPanel,
} from "@/components/campaigns/CampaignOverviewMetrics";
import { CampaignOnOffToggle } from "@/components/campaigns/CampaignOnOffToggle";
import { PageHeaderUnderlineTabs } from "@/components/layout/PageHeaderUnderlineTabs";
import { fetchHubQuery, invalidateHubQuery, peekHubQuery } from "@/lib/getClients/hubQueryCache";
import { hubQueryKey } from "@/lib/getClients/hubKeys";
import {
  campaignCoreQueryKey,
  campaignExtrasQueryKey,
  loadCampaignCorePayload,
  loadCampaignExtrasPayload,
  type CampaignDetailCorePayload,
  type CampaignDetailExtrasPayload,
  type CampaignsHubPayload,
} from "@/lib/getClients/hubFetchers";
import type { AbVariantStats } from "@/lib/unipile/abMetrics";
import {
  campaignNewStepSendFields,
  campaignStepHasCopy,
  defaultStepConfig,
  parseManualFallbackHours,
  sequenceMessageSendMode,
  waitEventSide,
  type CampaignStepMediaKind,
  type CampaignStepType,
} from "@/lib/unipile/campaignStepTypes";
import { duplicateCampaignStep } from "@/lib/unipile/campaignStepDuplicate";
import { applySavedSteps, keepUnsavedSteps } from "@/lib/unipile/campaignStepSaved";
import {
  isMailingProvider,
  normalizeUnipileProvider,
  type UnipileConnectProvider,
} from "@/lib/unipile/providers";
import {
  inviteFunnelCounts,
  inviteFunnelSliceForLead,
  leadIsHeldBeforeAction,
  leadIsHeldByWait,
  peopleHeldByWait,
  leadStatusLabel as activityLeadStatusLabel,
  type CampaignActivityJob,
  type InviteFunnelSlice,
} from "@/lib/unipile/campaignLeadActivity";
import { magnetForPlaybookId } from "@/lib/leadMagnets/catalog";
import { mergeFieldPickerForPlaybook } from "@/lib/unipile/mergeFields";
import {
  CampaignAudienceEmpty,
  type CampaignAddChoice,
} from "@/components/campaigns/CampaignAudienceEmpty";
import { CampaignTemplatePickerModal } from "@/components/campaigns/CampaignTemplatePicker";
import { SaveCampaignTemplateModal } from "@/components/campaigns/SaveCampaignTemplateModal";
import { DuplicateCampaignModal, type DuplicateCopy } from "@/components/campaigns/DuplicateCampaignModal";
import { TableToolbarButton } from "@/components/table/TableToolbarButton";
import type { PoolImportMode } from "@/components/campaigns/poolImportOptions";
import { cardClass } from "@/components/ui/Card";
import { useCampaignPeople } from "@/components/campaigns/useCampaignPeople";

const CampaignSequenceBuilder = dynamic(() =>
  import("@/components/campaigns/CampaignSequenceBuilder").then((m) => ({
    default: m.CampaignSequenceBuilder,
  }))
);
const CampaignProspectsActivityTable = dynamic(() =>
  import("@/components/campaigns/CampaignProspectsActivityTable").then((m) => ({
    default: m.CampaignProspectsActivityTable,
  }))
);
const CampaignAddProspectsModal = dynamic(() =>
  import("@/components/campaigns/CampaignAddProspectsModal").then((m) => ({
    default: m.CampaignAddProspectsModal,
  }))
);
const ImportPoolModal = dynamic(() =>
  import("@/components/campaigns/ImportPoolModal").then((m) => ({
    default: m.ImportPoolModal,
  }))
);
const CampaignSettingsModal = dynamic(() =>
  import("@/components/campaigns/CampaignSettingsForm").then((m) => ({
    default: m.CampaignSettingsModal,
  }))
);

type Account = {
  id: string;
  status: string;
  display_name: string | null;
  provider?: string;
};

type Campaign = {
  id: string;
  name: string;
  status: string;
  channel?: string;
  source_playbook_id?: string | null;
  daily_invite_limit: number;
  daily_message_limit?: number | null;
  daily_react_limit?: number | null;
  min_action_delay_seconds: number;
  outreach_account_id: string | null;
  outreach_priority?: number | null;
  outreach_weight?: number | null;
  timezone?: string | null;
  send_rules?: unknown;
  stop_on_reply?: boolean | null;
  manual_fallback_hours?: number | null;
  scheduled_start_at?: string | null;
  event_at?: string | null;
};

type Step = {
  id?: string;
  position: number;
  step_type: CampaignStepType;
  body: string | null;
  wait_hours: number | null;
  variants?: Array<{ key: string; label?: string; body: string }> | null;
  send_mode?: "auto" | "remind" | null;
  fallback_hours?: number | null;
  fallback_body?: string | null;
  config?: Record<string, unknown> | null;
};

type Lead = {
  id: string;
  contact_id?: string | null;
  linkedin_url: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title?: string | null;
  status: string;
  interest_outcome?: string | null;
  last_error: string | null;
  current_step_position?: number;
  next_action_at?: string | null;
  created_at?: string | null;
};

type TabId = "overview" | "prospects" | "steps";

type LeadDrawerFilter =
  | { kind: "status"; status: string; title: string }
  | { kind: "step"; position: number; title: string }
  | { kind: "wait"; position: number; title: string }
  | {
      kind: "invite";
      slice: InviteFunnelSlice;
      position: number;
      title: string;
    }
  | { kind: "hopper"; hopper: "staging" | "active"; title: string };

async function authHeaders(impersonatingCoachId?: string | null) {
  return getCoachAuthHeaders(impersonatingCoachId);
}

function leadName(lead: Lead) {
  return (
    [lead.first_name, lead.last_name].filter(Boolean).join(" ") ||
    lead.linkedin_url ||
    "Unknown"
  );
}

function isStagingStatus(status: string) {
  return status === "queued";
}

function isActiveStatus(status: string) {
  return ["invited", "connected", "in_sequence", "paused"].includes(status);
}

const TAB_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "prospects", label: "Prospects" },
  { id: "steps", label: "Steps" },
];

function asCampaign(row: unknown): Campaign | null {
  if (!row || typeof row !== "object") return null;
  const c = row as Record<string, unknown>;
  if (typeof c.id !== "string") return null;
  return {
    id: c.id,
    name: typeof c.name === "string" ? c.name : "Untitled campaign",
    status: typeof c.status === "string" ? c.status : "draft",
    channel: typeof c.channel === "string" ? c.channel : undefined,
    source_playbook_id:
      typeof c.source_playbook_id === "string" ? c.source_playbook_id : null,
    daily_invite_limit:
      typeof c.daily_invite_limit === "number" ? c.daily_invite_limit : 20,
    daily_message_limit:
      typeof c.daily_message_limit === "number" ? c.daily_message_limit : null,
    daily_react_limit:
      typeof c.daily_react_limit === "number" ? c.daily_react_limit : null,
    min_action_delay_seconds:
      typeof c.min_action_delay_seconds === "number"
        ? c.min_action_delay_seconds
        : 0,
    outreach_account_id:
      typeof c.outreach_account_id === "string" ? c.outreach_account_id : null,
    outreach_priority:
      typeof c.outreach_priority === "number" ? c.outreach_priority : null,
    outreach_weight:
      typeof c.outreach_weight === "number" ? c.outreach_weight : null,
    timezone: typeof c.timezone === "string" ? c.timezone : null,
    send_rules: c.send_rules,
    stop_on_reply: typeof c.stop_on_reply === "boolean" ? c.stop_on_reply : null,
    manual_fallback_hours: parseManualFallbackHours(c.manual_fallback_hours),
    scheduled_start_at:
      typeof c.scheduled_start_at === "string" ? c.scheduled_start_at : null,
    event_at: typeof c.event_at === "string" ? c.event_at : null,
  };
}

function asSteps(value: unknown): Step[] {
  return Array.isArray(value) ? (value as Step[]) : [];
}

function asLeads(value: unknown): Lead[] {
  return Array.isArray(value) ? (value as Lead[]) : [];
}

function asJobs(value: unknown): CampaignActivityJob[] {
  return Array.isArray(value) ? (value as CampaignActivityJob[]) : [];
}

function asActivityBuckets(value: unknown): CampaignActivityDay[] {
  return Array.isArray(value) ? (value as CampaignActivityDay[]) : [];
}

function seedCampaignEditor(campaignId: string, impersonatingCoachId?: string | null) {
  const core = peekHubQuery<CampaignDetailCorePayload>(
    campaignCoreQueryKey(campaignId, impersonatingCoachId)
  );
  const extras = peekHubQuery<CampaignDetailExtrasPayload>(
    campaignExtrasQueryKey(campaignId, impersonatingCoachId)
  );
  const hub = peekHubQuery<CampaignsHubPayload>(
    hubQueryKey("campaigns", impersonatingCoachId)
  );
  const listed =
    hub?.campaigns.find((row) => row.id === campaignId) ??
    hub?.archivedCampaigns.find((row) => row.id === campaignId);
  const campaign = asCampaign(core?.campaign) ?? asCampaign(listed);
  return {
    campaign,
    steps: asSteps(core?.steps),
    leads: asLeads(core?.leads),
    coreReady: Boolean(core),
    jobs: asJobs(extras?.jobs),
    abStats: (extras?.ab?.stats as Record<
      string,
      Record<string, AbVariantStats>
    > | null) ?? null,
    activityBuckets: asActivityBuckets(extras?.activity?.buckets),
    accounts: (hub?.accounts ?? []).map((account) => ({
      id: account.id,
      status: account.status,
      display_name: account.display_name,
      provider: account.provider,
    })),
    otherCampaigns: (hub?.campaigns ?? [])
      .filter((row) => row.id !== campaignId)
      .map((row) => ({
        id: String(row.id ?? ""),
        name: typeof row.name === "string" ? row.name : "Untitled campaign",
      }))
      .filter((row) => row.id),
  };
}

export function LinkedInCampaignEditor({
  words,
  version,
}: {
  /**
   * BCA has this campaign's words to check: every message starts open. It changes when Ava changes the words, so the
   * new ones show without a refresh.
   */
  version?: string;
  /**
   * The coach's Launch page (admin): this campaign's Steps and nothing else.
   * People, imports and the on switch stay on its own page. `version` goes up when Ava changes the words.
   */
  words?: { campaignId: string; version: string };
} = {}) {
  const params = useParams();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const prefix = pathname.startsWith("/admin") ? "/admin" : "/coach";
  const campaignId = words?.campaignId ?? String(params.id || "");
  const reading = Boolean(words);
  const { impersonatingCoachId } = useImpersonation();
  const seeded = seedCampaignEditor(campaignId, impersonatingCoachId);

  const [accounts, setAccounts] = useState<Account[]>(() => seeded.accounts);
  const [campaign, setCampaign] = useState<Campaign | null>(() => seeded.campaign);
  const [steps, setSteps] = useState<Step[]>(() => seeded.steps);
  const [leads, setLeads] = useState<Lead[]>(() => seeded.leads);
  const campaignPeople = useCampaignPeople(campaignId || null, impersonatingCoachId, leads.length);
  const [jobs, setJobs] = useState<CampaignActivityJob[]>(() => seeded.jobs);
  const [loading, setLoading] = useState(() => !seeded.campaign);
  const [coreReady, setCoreReady] = useState(() => seeded.coreReady);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [duplicateFor, setDuplicateFor] = useState<{
    id: string;
    name: string;
    lead_count: number;
  } | null>(null);
  const [duplicateBusy, setDuplicateBusy] = useState(false);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  // Set once on open: the Save window resets whenever this object changes.
  const [saveTemplateFor, setSaveTemplateFor] = useState<{
    id: string;
    name: string;
    channel?: string;
  } | null>(null);
  const [abStats, setAbStats] = useState<Record<
    string,
    Record<string, AbVariantStats>
  > | null>(() => seeded.abStats);
  const [activityBuckets, setActivityBuckets] = useState<CampaignActivityDay[]>(
    () => seeded.activityBuckets
  );
  const [leadDrawer, setLeadDrawer] = useState<LeadDrawerFilter | null>(null);
  const openLeads = useCallback(
    (filter: LeadDrawerFilter) => {
      setLeadDrawer(filter);
      setTab("prospects");
    },
    []
  );
  // The filter belongs to the Prospects tab; leaving the tab drops it.
  useEffect(() => {
    if (tab !== "prospects") setLeadDrawer(null);
  }, [tab]);
  const [addLeadsOpen, setAddLeadsOpen] = useState(false);
  /** Who was left out of the last add, shown in the corner until dismissed. */
  const [addNote, setAddNote] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<PoolImportMode | "pick">("pick");
  const [enrolTick, setEnrolTick] = useState(0);
  const pendingEnrolRef = useRef<
    Array<{ jobId: string; listId: string; kind: PoolImportKind }>
  >([]);
  const enrolInflightRef = useRef<Map<string, Promise<void>>>(new Map());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [connectingProvider, setConnectingProvider] = useState<string | null>(
    null
  );
  const [otherCampaigns, setOtherCampaigns] = useState<
    Array<{ id: string; name: string }>
  >(() => seeded.otherCampaigns);

  useEffect(() => {
    if (!editingName) return;
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
  }, [editingName]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("tab");
    if (raw !== "steps" && raw !== "prospects") return;
    setTab(raw);
    url.searchParams.delete("tab");
    const next = url.searchParams.toString();
    window.history.replaceState(
      null,
      "",
      next ? `${url.pathname}?${next}` : url.pathname
    );
  }, []);

  const primaryAccount =
    accounts.find(
      (account) =>
        account.status === "OK" &&
        normalizeUnipileProvider(account.provider) === "LINKEDIN"
    ) ?? null;
  const mailingAccount =
    accounts.find(
      (account) =>
        account.status === "OK" && isMailingProvider(account.provider ?? "")
    ) ?? null;
  const whatsappAccount =
    accounts.find(
      (account) =>
        account.status === "OK" &&
        normalizeUnipileProvider(account.provider ?? "") === "WHATSAPP"
    ) ?? null;
  const canStart =
    campaign?.channel === "email"
      ? Boolean(mailingAccount)
      : campaign?.channel === "whatsapp"
        ? Boolean(whatsappAccount)
        : Boolean(primaryAccount);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const launchCheckHeaders = useCallback(
    () => authHeaders(impersonatingCoachId),
    [impersonatingCoachId]
  );

  const applyCore = useCallback((payload: CampaignDetailCorePayload) => {
    const next = asCampaign(payload.campaign);
    if (next) setCampaign(next);
    setSteps(asSteps(payload.steps));
    setLeads(asLeads(payload.leads));
    setCoreReady(true);
  }, []);

  const applyExtras = useCallback((payload: CampaignDetailExtrasPayload) => {
    setJobs(asJobs(payload.jobs));
    setAbStats(
      (payload.ab?.stats as Record<
        string,
        Record<string, AbVariantStats>
      > | null) ?? null
    );
    setActivityBuckets(asActivityBuckets(payload.activity?.buckets));
  }, []);

  const loadCore = useCallback(
    async (opts?: { force?: boolean }) => {
      if (!campaignId) return;
      const payload = await fetchHubQuery(
        campaignCoreQueryKey(campaignId, impersonatingCoachId),
        () => loadCampaignCorePayload(campaignId, impersonatingCoachId),
        opts
      );
      applyCore(payload);
    },
    [applyCore, campaignId, impersonatingCoachId]
  );

  const loadExtras = useCallback(
    async (opts?: { force?: boolean }) => {
      if (!campaignId) return;
      const payload = await fetchHubQuery(
        campaignExtrasQueryKey(campaignId, impersonatingCoachId),
        () => loadCampaignExtrasPayload(campaignId, impersonatingCoachId),
        opts
      );
      applyExtras(payload);
    },
    [applyExtras, campaignId, impersonatingCoachId]
  );

  const load = useCallback(async () => {
    await Promise.all([
      loadCore({ force: true }),
      loadExtras({ force: true }),
    ]);
  }, [loadCore, loadExtras]);

  const enrolListInCampaign = useCallback(
    async (listId: string) => {
      const existing = enrolInflightRef.current.get(listId);
      if (existing) return existing;
      const run = (async () => {
        const headers = await getCoachAuthHeaders(impersonatingCoachId);
        if (!headers) return;
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(listId)}/add-to-campaign`,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ campaign_id: campaignId, all: true }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          bcaMembers?: number;
        };
        if (!res.ok) {
          enrolInflightRef.current.delete(listId);
          setError(
            body.error || "Could not add those people to the campaign."
          );
          return;
        }
        if (body.bcaMembers) setAddNote(`${bcaMembersLeftOut(body.bcaMembers)}.`);
        await load();
      })();
      enrolInflightRef.current.set(listId, run);
      return run;
    },
    [campaignId, impersonatingCoachId, load]
  );

  useEffect(() => {
    if (!pendingEnrolRef.current.length) return;
    let cancelled = false;

    async function pollPendingEnrols() {
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers || cancelled) return;
      const still: Array<{ jobId: string; listId: string; kind: PoolImportKind }> =
        [];
      for (const job of pendingEnrolRef.current) {
        if (cancelled) return;
        try {
          const res = await fetch(poolImportStatusPath(job.kind, job.jobId), {
            headers,
          });
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
            status?: string;
          };
          if (!res.ok) {
            still.push(job);
            continue;
          }
          if (body.status === "succeeded") {
            await enrolListInCampaign(job.listId);
            continue;
          }
          if (body.status === "failed") {
            if (!cancelled) setError(body.error || "Import failed.");
            continue;
          }
          still.push(job);
        } catch {
          still.push(job);
        }
      }
      if (!cancelled) pendingEnrolRef.current = still;
    }

    void pollPendingEnrols();
    const handle = window.setInterval(() => void pollPendingEnrols(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [enrolTick, impersonatingCoachId, enrolListInCampaign]);

  useEffect(() => {
    let cancelled = false;
    const nextSeed = seedCampaignEditor(campaignId, impersonatingCoachId);
    setCampaign(nextSeed.campaign);
    setSteps(nextSeed.steps);
    setLeads(nextSeed.leads);
    setJobs(nextSeed.jobs);
    setAbStats(nextSeed.abStats);
    setActivityBuckets(nextSeed.activityBuckets);
    setAccounts(nextSeed.accounts);
    setOtherCampaigns(nextSeed.otherCampaigns);
    setCoreReady(nextSeed.coreReady);
    if (!nextSeed.campaign) setLoading(true);
    else setLoading(false);
    setError(null);

    (async () => {
      try {
        // Read again each time BCA opens it: Ava may have changed it since.
        await loadCore(reading ? { force: true } : undefined);
        if (!cancelled) setLoading(false);
        void loadExtras();
        if (!nextSeed.accounts.length) {
          const headers = await authHeaders(impersonatingCoachId);
          if (headers) {
            const accRes = await fetch("/api/coach/linkedin-outreach/accounts", {
              headers,
            });
            const accBody = await accRes.json().catch(() => ({}));
            if (!cancelled && accRes.ok) {
              setAccounts(accBody.accounts ?? []);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Load failed.");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId, impersonatingCoachId, loadCore, loadExtras, reading]);

  // Ava changed the words: show them.
  const wordsVersion = words?.version ?? version;
  const shownVersion = useRef(wordsVersion);
  useEffect(() => {
    if (shownVersion.current === wordsVersion) return;
    shownVersion.current = wordsVersion;
    void loadCore({ force: true }).catch(() => setError("Could not load the new words. Refresh the page."));
  }, [wordsVersion, loadCore]);

  useEffect(() => {
    if (reading || !campaign?.source_playbook_id) return;
    const magnet = magnetForPlaybookId(campaign.source_playbook_id);
    if (!magnet) return;
    router.replace(`${prefix}/lead-magnets/${magnet.id}`);
  }, [campaign, prefix, reading, router]);

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of leads) map[l.status] = (map[l.status] || 0) + 1;
    return map;
  }, [leads]);

  const stagingLeads = useMemo(
    () => leads.filter((l) => isStagingStatus(l.status)),
    [leads]
  );
  const activeLeads = useMemo(
    () => leads.filter((l) => isActiveStatus(l.status)),
    [leads]
  );

  const drawerLeads = useMemo(() => {
    if (!leadDrawer) return [];
    if (leadDrawer.kind === "status") {
      return leads.filter((l) => l.status === leadDrawer.status);
    }
    if (leadDrawer.kind === "hopper") {
      return leadDrawer.hopper === "staging" ? stagingLeads : activeLeads;
    }
    if (leadDrawer.kind === "invite") {
      return leads.filter(
        (l) =>
          inviteFunnelSliceForLead(l, leadDrawer.position) === leadDrawer.slice
      );
    }
    if (leadDrawer.kind === "wait") {
      return leads.filter((l) =>
        leadIsHeldByWait({
          lead: l,
          waitPosition: leadDrawer.position,
          steps,
        })
      );
    }
    return leads.filter(
      (l) =>
        (l.current_step_position ?? 0) === leadDrawer.position &&
        !leadIsHeldBeforeAction({
          lead: l,
          actionPosition: leadDrawer.position,
          steps,
        })
    );
  }, [leadDrawer, leads, stagingLeads, activeLeads, steps]);

  // Settings in the campaign list's ⋯ menu lands here with ?settings=1.
  const campaignLoaded = campaign != null;
  useEffect(() => {
    if (!campaignLoaded) return;
    const query = new URLSearchParams(window.location.search);
    if (query.get("settings") !== "1") return;
    setSettingsOpen(true);
    query.delete("settings");
    const rest = query.toString();
    router.replace(`${pathname}${rest ? `?${rest}` : ""}`, { scroll: false });
  }, [campaignLoaded, pathname, router]);

  async function duplicateThisCampaign(copy: DuplicateCopy) {
    if (!campaignId) return;
    setDuplicateBusy(true);
    setDuplicateError(null);
    try {
      const headers = await authHeaders(impersonatingCoachId);
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ action: "duplicate", copy }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Duplicate failed.");
      invalidateHubQuery(hubQueryKey("campaigns", impersonatingCoachId));
      setDuplicateFor(null);
      if (body.campaign?.id) router.push(`${prefix}/campaigns/${body.campaign.id}`);
    } catch (err) {
      setDuplicateError(err instanceof Error ? err.message : "Duplicate failed.");
    } finally {
      setDuplicateBusy(false);
    }
  }

  async function saveSettings(patch: Record<string, unknown>): Promise<boolean> {
    if (!campaignId) return false;
    const prev = campaign;
    const isStatusToggle = typeof patch.status === "string";
    // Flip On/Off immediately — do not wait on job enqueue for large pools.
    if (isStatusToggle && campaign) {
      setCampaign({ ...campaign, status: patch.status as Campaign["status"] });
    }
    // Status toggles skip busy so the switch is not greyed out mid-request.
    if (!isStatusToggle) setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders(impersonatingCoachId);
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}`,
        { method: "PATCH", headers, body: JSON.stringify(patch) }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Update failed.");
      if (body.campaign) setCampaign(body.campaign);
      else if (!isStatusToggle) await load();
      return true;
    } catch (err) {
      if (prev) setCampaign(prev);
      setError(err instanceof Error ? err.message : "Update failed.");
      return false;
    } finally {
      if (!isStatusToggle) setBusy(false);
    }
  }

  const saveStepsInFlight = useRef(false);
  const saveStepsPending = useRef<{
    steps: Step[];
    options?: { releaseWaitPosition?: number };
  } | null>(null);
  const saveStepsCount = useRef(0);
  /** Steps typed in since the last save, by place. */
  const editedSteps = useRef(new Set<number>());

  // Ava changed something from her panel: show it here, without a refresh.
  useAvaChanges(async () => {
    if (!campaignId) return;
    for (;;) {
      while (saveStepsInFlight.current) await new Promise((done) => window.setTimeout(done, 150));
      const saves = saveStepsCount.current;
      const payload = await fetchHubQuery(
        campaignCoreQueryKey(campaignId, impersonatingCoachId),
        () => loadCampaignCorePayload(campaignId, impersonatingCoachId),
        { force: true }
      );
      // A save went out while this was loading: read it again.
      if (saves !== saveStepsCount.current) continue;
      const next = keepUnsavedSteps(stepsRef.current, asSteps(payload.steps), editedSteps.current);
      stepsRef.current = next;
      // Settings being changed in their window stay as typed.
      applyCore({ ...payload, steps: next, ...(settingsOpen ? { campaign: null } : {}) } as CampaignDetailCorePayload);
      if (editedSteps.current.size) void saveSteps(next);
      break;
    }
    await loadExtras({ force: true });
  });

  async function saveSteps(
    nextSteps?: Step[],
    options?: { releaseWaitPosition?: number }
  ) {
    if (!campaignId) return;
    saveStepsPending.current = {
      steps: nextSteps ?? stepsRef.current,
      options,
    };
    if (saveStepsInFlight.current) return;
    saveStepsInFlight.current = true;
    saveStepsCount.current++;
    let sending = new Set<number>();
    setBusy(true);
    setError(null);
    try {
      while (saveStepsPending.current) {
        const job = saveStepsPending.current;
        saveStepsPending.current = null;
        sending = editedSteps.current;
        editedSteps.current = new Set();
        const headers = await authHeaders(impersonatingCoachId);
        if (!headers) throw new Error("Sign in required.");
        const res = await fetch(
          `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              steps: job.steps,
              ...(job.options?.releaseWaitPosition != null
                ? { release_wait_position: job.options.releaseWaitPosition }
                : {}),
            }),
          }
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Save failed.");
        const saved = (body.steps ?? job.steps) as Step[];
        setSteps((current) => applySavedSteps(current, job.steps, saved));
        if (job.options?.releaseWaitPosition != null) await load();
      }
    } catch (err) {
      for (const index of sending) editedSteps.current.add(index);
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      saveStepsInFlight.current = false;
      setBusy(false);
    }
  }

  async function markLeadInterest(leadId: string, outcome: string | null) {
    setBusy(true);
    try {
      const headers = await authHeaders(impersonatingCoachId);
      if (!headers) return;
      await fetch("/api/coach/linkedin-outreach/interest", {
        method: "POST",
        headers,
        body: JSON.stringify(
          outcome
            ? { lead_id: leadId, outcome }
            : { lead_id: leadId, action: "clear" }
        ),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function loadLeadProfile(
    leadId: string
  ): Promise<CampaignLeadProfile | null> {
    if (!campaignId) return null;
    const headers = await authHeaders(impersonatingCoachId);
    if (!headers) return null;
    const res = await fetch(
      `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}?part=lead&lead=${encodeURIComponent(leadId)}`,
      { headers }
    );
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as {
      profile?: CampaignLeadProfile;
    };
    return body.profile ?? null;
  }

  /** Leads added from the pool may have no contact yet; this creates and links one. */
  async function openLead(leadId: string) {
    if (!campaignId) return;
    const headers = await authHeaders(impersonatingCoachId);
    if (!headers) return;
    const res = await fetch(
      `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ action: "open_lead", lead_id: leadId }),
      }
    );
    const body = (await res.json().catch(() => ({}))) as {
      contactId?: string;
      error?: string;
    };
    const href = prospectDetailHref(body.contactId, prefix === "/admin");
    if (!res.ok || !body.contactId || !href) {
      window.alert(body.error || "Could not open this prospect.");
      return;
    }
    const contactId = body.contactId;
    setLeads((current) =>
      current.map((lead) =>
        lead.id === leadId ? { ...lead, contact_id: contactId } : lead
      )
    );
    router.push(href);
  }

  /** The server takes 100 people per call, so "Select all" goes in batches. */
  async function patchLeadsInBatches(
    id: string,
    leadIds: string[],
    body: Record<string, string>
  ) {
    const headers = await authHeaders(impersonatingCoachId);
    if (!headers) return;
    for (let i = 0; i < leadIds.length; i += 100) {
      await fetch(`/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ ...body, lead_ids: leadIds.slice(i, i + 100) }),
      });
    }
  }

  async function deleteLeads(leadIds: string[]) {
    if (!campaignId || leadIds.length === 0) return;
    setBusy(true);
    try {
      await patchLeadsInBatches(campaignId, leadIds, { action: "delete_leads" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function blacklistLeads(leadIds: string[]) {
    if (!campaignId || leadIds.length === 0) return;
    setBusy(true);
    try {
      await patchLeadsInBatches(campaignId, leadIds, { action: "blacklist_leads" });
      await Promise.all([load(), campaignPeople.reload()]);
    } finally {
      setBusy(false);
    }
  }

  async function pauseLeads(leadIds: string[]) {
    if (!campaignId || leadIds.length === 0) return;
    setBusy(true);
    try {
      await patchLeadsInBatches(campaignId, leadIds, { action: "pause_leads" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function resumeLeads(leadIds: string[]) {
    if (!campaignId || leadIds.length === 0) return;
    setBusy(true);
    try {
      await patchLeadsInBatches(campaignId, leadIds, { action: "resume_leads" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function moveLeads(leadIds: string[], targetCampaignId: string) {
    if (!campaignId || leadIds.length === 0) return;
    setBusy(true);
    try {
      await patchLeadsInBatches(campaignId, leadIds, {
        action: "move_leads",
        target_campaign_id: targetCampaignId,
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  function addStep(
    type: Step["step_type"],
    atIndex?: number,
    mediaKind?: CampaignStepMediaKind
  ) {
    const insertAt = Math.max(0, Math.min(atIndex ?? steps.length, steps.length));
    const created: Step = {
      position: insertAt,
      step_type: type,
      body: campaignStepHasCopy(type) ? "" : null,
      wait_hours: type === "wait" ? 24 : null,
      ...campaignNewStepSendFields(
        type,
        sequenceMessageSendMode(steps),
        campaign?.manual_fallback_hours
      ),
      config: {
        ...defaultStepConfig(type),
        ...(mediaKind ? { media_kind: mediaKind } : {}),
      },
    };
    const next = [...steps.slice(0, insertAt), created, ...steps.slice(insertAt)].map(
      (s, i) => ({ ...s, position: i })
    );
    setSteps(next);
    void saveSteps(next);
  }

  function reorderSteps(next: Step[]) {
    setSteps(next);
    void saveSteps(next);
  }

  function patchStep(index: number, patch: Partial<Step>) {
    const next = stepsRef.current.map((s, i) =>
      i === index ? { ...s, ...patch } : s
    );
    stepsRef.current = next;
    editedSteps.current.add(index);
    setSteps(next);
  }

  function commitSteps() {
    void saveSteps(stepsRef.current);
  }

  /** The people waiting move with the date, so read them again. Not the steps: one may be half typed. */
  async function saveEventAt(iso: string) {
    if (!campaignId || !campaign) return;
    setCampaign({ ...campaign, event_at: iso });
    if (!(await saveSettings({ event_at: iso }))) return;
    const [core] = await Promise.all([
      fetchHubQuery(
        campaignCoreQueryKey(campaignId, impersonatingCoachId),
        () => loadCampaignCorePayload(campaignId, impersonatingCoachId),
        { force: true }
      ),
      loadExtras({ force: true }),
    ]);
    setLeads(asLeads(core.leads));
  }

  function deleteStep(index: number) {
    const removed = steps[index];
    const next = steps
      .filter((_, i) => i !== index)
      .map((s, i) => ({ ...s, position: i }));
    setSteps(next);
    void saveSteps(
      next,
      removed?.step_type === "wait"
        ? { releaseWaitPosition: removed.position ?? index }
        : undefined
    );
  }

  function duplicateStep(index: number) {
    const current = stepsRef.current;
    const next = duplicateCampaignStep(current, index);
    if (next === current) return;
    stepsRef.current = next;
    setSteps(next);
    void saveSteps(next);
  }

  async function applyLibraryTemplate(templateId: string) {
    if (!campaignId) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders(impersonatingCoachId);
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            action: "apply_library_template",
            library_template_id: templateId,
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not apply template.");
      const next = asSteps(body.steps);
      stepsRef.current = next;
      setSteps(next);
      setTemplatePickerOpen(false);
      invalidateHubQuery(campaignCoreQueryKey(campaignId, impersonatingCoachId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply template.");
    } finally {
      setBusy(false);
    }
  }

  async function connectProvider(provider: UnipileConnectProvider) {
    setConnectingProvider(provider);
    setError(null);
    try {
      const headers = await authHeaders(impersonatingCoachId);
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/linkedin-outreach/accounts", {
        method: "POST",
        headers,
        body: JSON.stringify({ provider, return_to: "campaigns" }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) {
        throw new Error(body.error || "Could not start connect.");
      }
      window.location.href = body.url as string;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connect failed.");
      setConnectingProvider(null);
    }
  }

  function peopleAtStep(step: Step, index: number) {
    const pos = step.position ?? index;
    if (step.step_type === "wait") {
      return peopleHeldByWait(leads, steps, pos);
    }
    if (step.step_type !== "invite") return { here: 0 };
    const funnel = inviteFunnelCounts(leads, pos);
    const names: Record<InviteFunnelSlice, string[]> = {
      connected: [],
      waiting: [],
      remaining: [],
    };
    for (const lead of leads) {
      const slice = inviteFunnelSliceForLead(lead, pos);
      if (slice && names[slice].length < 6) names[slice].push(leadName(lead));
    }
    return { here: 0, invite: { ...funnel, names } };
  }

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-500">
        Loading campaign…
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="space-y-3 py-16 text-center">
        <p className="text-sm text-slate-600">Campaign not found.</p>
        <Link
          href={`${prefix}/campaigns`}
          className="text-sm font-medium text-[#0c5290] hover:underline"
        >
          ← Back to campaigns
        </Link>
      </div>
    );
  }

  if (reading) {
    return (
      <div>
        {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
        {coreReady ? (
          <CampaignSequenceBuilder
            reading
            steps={steps}
            campaignId={campaign.id}
            peopleAtStep={peopleAtStep}
            abStats={abStats}
            accounts={accounts}
            connectingProvider={connectingProvider}
            onAddStep={addStep}
            onConnect={(provider) => void connectProvider(provider)}
            onPatchStep={patchStep}
            onCommitSteps={commitSteps}
            onDeleteStep={deleteStep}
            onDuplicateStep={duplicateStep}
            onReorderSteps={reorderSteps}
            campaigns={otherCampaigns}
            mergeFields={mergeFieldPickerForPlaybook(campaign.source_playbook_id)}
            manualFallbackHours={campaign.manual_fallback_hours ?? null}
            eventAt={campaign.event_at ?? null}
            timeZone={campaign.timezone ?? null}
            onEventAtChange={(iso) => void saveEventAt(iso)}
          />
        ) : null}
      </div>
    );
  }

  const magnetHome = magnetForPlaybookId(campaign.source_playbook_id);
  if (magnetHome) {
    return (
      <div className="py-20 text-center text-sm text-slate-500">
        Opening {magnetHome.title}…
      </div>
    );
  }

  const activeCampaign = campaign;
  const hasInviteStep = steps.some((s) => s.step_type === "invite");
  const running = activeCampaign.status === "running";
  const archived = activeCampaign.status === "archived";

  function openAddLeads(choice?: CampaignAddChoice) {
    if (choice?.source === "pool") {
      setImportOpen(false);
      setAddLeadsOpen(true);
      return;
    }
    setAddLeadsOpen(false);
    setImportMode(choice?.source === "import" ? choice.mode : "pick");
    setImportOpen(true);
  }

  async function addImportedPeople(
    people: Array<{
      linkedin_url?: string | null;
      email?: string | null;
      phone?: string | null;
      first_name?: string | null;
      last_name?: string | null;
      company?: string | null;
      title?: string | null;
    }>
  ) {
    if (!people.length) return;
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) return;
    const res = await fetch(
      `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaignId)}`,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_leads", leads: people }),
      }
    );
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || "Could not add those people to the campaign.");
    }
  }

  function startEditingName() {
    setNameDraft(activeCampaign.name);
    setEditingName(true);
  }

  async function commitNameEdit() {
    const next = nameDraft.trim();
    setEditingName(false);
    if (!next || next === activeCampaign.name) {
      setNameDraft(activeCampaign.name);
      return;
    }
    setCampaign({ ...activeCampaign, name: next });
    await saveSettings({ name: next });
  }

  function toggleRunning() {
    if (activeCampaign.status === "archived") return;
    if (activeCampaign.status === "running") {
      void saveSettings({ status: "paused" });
      return;
    }
    void saveSettings({
      status: "running",
      outreach_account_id:
        activeCampaign.channel === "email"
          ? activeCampaign.outreach_account_id || mailingAccount?.id || null
          : activeCampaign.channel === "whatsapp"
            ? activeCampaign.outreach_account_id || whatsappAccount?.id || null
            : activeCampaign.outreach_account_id || primaryAccount?.id || null,
    });
  }

  return (
    <div className="flex w-full min-w-0 flex-col">
      {/* Campaign chrome */}
      <div className="pt-1">
        <Link
          href={`${prefix}/campaigns`}
          className="inline-flex items-center text-sm text-slate-500 hover:text-slate-800"
        >
          ← Campaigns
        </Link>
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {/* On a phone the buttons drop under the name rather than squash it. */}
          <div className="flex min-w-[12rem] flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <CampaignOnOffToggle
              on={running}
              busy={busy}
              disabled={archived || (!running && !canStart)}
              onChange={toggleRunning}
              ariaLabel={running ? "Turn campaign off" : "Turn campaign on"}
            />
            {editingName ? (
              <input
                ref={nameInputRef}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => void commitNameEdit()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void commitNameEdit();
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setEditingName(false);
                    setNameDraft(campaign.name);
                  }
                }}
                aria-label="Campaign name"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-lg font-semibold tracking-tight text-slate-900 outline-none ring-emerald-700/30 focus:ring-2 sm:text-xl"
              />
            ) : (
              <div className="flex min-w-0 items-center gap-1.5">
                <h1
                  className="min-w-0 truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl"
                  data-chat-about={campaign.name}
                >
                  {campaign.name}
                </h1>
                <button
                  type="button"
                  onClick={startEditingName}
                  aria-label="Edit campaign name"
                  className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                </button>
              </div>
            )}
            {campaign.scheduled_start_at && !running && !archived ? (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title={`Turns on by itself at this time (${timeZoneName(campaign.timezone || undefined)}). Change it in Settings.`}
                className={badgeClass("amber", "shrink-0 hover:bg-amber-100")}
              >
                <Clock className="h-3 w-3" aria-hidden />
                Scheduled for {scheduledStartLabel(campaign.scheduled_start_at, campaign.timezone || undefined)}
              </button>
            ) : null}
          </div>
          {/* Same icon-over-word buttons as the lead list toolbar. */}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <TableToolbarButton
              label="Save template"
              icon={<Save className="h-5 w-5" strokeWidth={1.75} aria-hidden />}
              aria-haspopup="true"
              aria-expanded={saveTemplateFor != null}
              onClick={() =>
                setSaveTemplateFor({
                  id: campaign.id,
                  name: campaign.name,
                  channel: campaign.channel ?? undefined,
                })
              }
            />
            <TableToolbarButton
              label="Duplicate"
              icon={<Copy className="h-5 w-5" strokeWidth={1.75} aria-hidden />}
              aria-haspopup="true"
              aria-expanded={duplicateFor != null}
              onClick={() => {
                setDuplicateError(null);
                setDuplicateFor({
                  id: campaign.id,
                  name: campaign.name,
                  lead_count: leads.length,
                });
              }}
            />
            <TableToolbarButton
              label="Settings"
              icon={
                <SlidersHorizontal className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              }
              aria-haspopup="true"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen(true)}
            />
          </div>
        </div>
      </div>

      <div className="mt-2 border-b border-slate-200">
        <PageHeaderUnderlineTabs
          ariaLabel="Campaign sections"
          className="min-w-0"
          items={TAB_ITEMS.map((item) => ({
            kind: "button" as const,
            id: item.id,
            label: item.label,
            active: tab === item.id,
            onClick: () => setTab(item.id),
          }))}
        />
      </div>

      {campaignId && activeCampaign.status !== "archived" ? (
        <CampaignLaunchCheck
          campaignId={campaignId}
          refreshKey={`${campaign.event_at ?? ""}|${steps.map((s) => `${s.position}:${s.step_type}:${(s.body ?? "").length}:${waitEventSide(s.config)}:${s.wait_hours}`).join("|")}`}
          getHeaders={launchCheckHeaders}
        />
      ) : null}
      {campaignId && activeCampaign.status !== "archived" && activeCampaign.channel !== "email" ? (
        <CampaignGroupTestPanel campaignId={campaignId} getHeaders={launchCheckHeaders} onChanged={() => void load()} />
      ) : null}

      {error && !templatePickerOpen ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {/* ——— OVERVIEW ——— */}
      {tab === "overview" ? (
        <div className="mt-4 min-h-[60vh] space-y-6">
          {!coreReady ? (
            <div className={cardClass("plain", "px-6 py-16 text-center text-sm text-slate-500")}>
              Loading overview…
            </div>
          ) : leads.length === 0 ? (
            <CampaignAudienceEmpty
              variant="overview"
              running={running}
              hasSteps={steps.length > 0}
              onAdd={openAddLeads}
              onSetupSteps={() => setTab("steps")}
            />
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
                <CampaignFuelPanel
                  fuel={buildCampaignFuel({
                    leads,
                    dailyLimit: campaign.daily_invite_limit,
                    campaignStatus: campaign.status,
                    hasInviteStep,
                  })}
                  statusCounts={statusCounts}
                  onAddProspects={() => openAddLeads()}
                  onOpenStatus={(status) =>
                    openLeads({
                      kind: "status",
                      status,
                      title: activityLeadStatusLabel(status),
                    })
                  }
                  onViewAll={() => setTab("prospects")}
                />
                <CampaignDialsPanel
                  dials={buildCampaignDials({
                    leads,
                    hasInviteStep,
                  })}
                />
              </div>

              <CampaignDailyStackChart buckets={activityBuckets} />
            </>
          )}
        </div>
      ) : null}

      {/* ——— PROSPECTS ——— */}
      {tab === "prospects" ? (
        <div className="mt-4">
          <CampaignProspectsActivityTable
            leads={leads}
            steps={steps}
            jobs={jobs}
            campaignStatus={campaign.status}
            prospectHref={(lead) =>
              prospectDetailHref(lead.contact_id, prefix === "/admin")
            }
            loadLeadProfile={loadLeadProfile}
            onOpenLead={openLead}
            busy={busy}
            campaigns={otherCampaigns}
            onAdd={openAddLeads}
            onDelete={(leadIds) => void deleteLeads(leadIds)}
            onBlacklist={(leadIds) => void blacklistLeads(leadIds)}
            people={campaignPeople.people}
            peopleBusy={campaignPeople.busy}
            onSetFit={(leadId, pick) => void campaignPeople.setFit(leadId, pick)}
            onSetTags={campaignPeople.setTags}
            onPause={(leadIds) => void pauseLeads(leadIds)}
            onResume={(leadIds) => void resumeLeads(leadIds)}
            onMove={(leadIds, targetId) => void moveLeads(leadIds, targetId)}
            repliesHref={`${prefix}/conversations?campaign=${encodeURIComponent(campaign.id)}`}
            focus={
              leadDrawer
                ? { title: leadDrawer.title, leadIds: drawerLeads.map((l) => l.id) }
                : null
            }
            onClearFocus={() => setLeadDrawer(null)}
            onMarkInterest={(leadId, outcome) =>
              void markLeadInterest(leadId, outcome)
            }
          />
        </div>
      ) : null}

      {/* ——— STEPS ——— */}
      {tab === "steps" && !coreReady ? (
        <p className="py-16 text-center text-sm text-slate-500">Loading steps…</p>
      ) : null}
      {tab === "steps" && coreReady ? (
        <CampaignSequenceBuilder
          key={version ? "checking" : "editing"}
          reading={Boolean(version)}
          steps={steps}
          campaignId={campaign.id}
          peopleAtStep={peopleAtStep}
          abStats={abStats}
          accounts={accounts}
          connectingProvider={connectingProvider}
          onAddStep={addStep}
          onConnect={(provider) => void connectProvider(provider)}
          onPatchStep={patchStep}
          onCommitSteps={commitSteps}
          onDeleteStep={deleteStep}
          onDuplicateStep={duplicateStep}
          onReorderSteps={reorderSteps}
          onOpenLeads={openLeads}
          campaigns={otherCampaigns}
          queuePeople={{
            count: stagingLeads.length,
            names: stagingLeads.slice(0, 6).map(leadName),
          }}
          onChooseTemplate={() => setTemplatePickerOpen(true)}
          mergeFields={mergeFieldPickerForPlaybook(campaign.source_playbook_id)}
          manualFallbackHours={campaign.manual_fallback_hours ?? null}
          eventAt={campaign.event_at ?? null}
          timeZone={campaign.timezone ?? null}
          onEventAtChange={(iso) => void saveEventAt(iso)}
          onManualFallbackHoursChange={(hours) => {
            setCampaign({ ...campaign, manual_fallback_hours: hours });
            void saveSettings({ manual_fallback_hours: hours });
          }}
        />
      ) : null}

      <SaveCampaignTemplateModal
        campaign={saveTemplateFor}
        onClose={() => setSaveTemplateFor(null)}
      />

      <DuplicateCampaignModal
        campaign={duplicateFor}
        busy={duplicateBusy}
        error={duplicateError}
        onClose={() => {
          if (duplicateBusy) return;
          setDuplicateFor(null);
        }}
        onDuplicate={(copy) => void duplicateThisCampaign(copy)}
      />

      <CampaignTemplatePickerModal
        open={templatePickerOpen}
        channel={
          campaign?.channel === "email" || campaign?.channel === "whatsapp"
            ? campaign.channel
            : "linkedin"
        }
        busy={busy}
        error={templatePickerOpen ? error : null}
        onClose={() => {
          if (busy) return;
          setTemplatePickerOpen(false);
          setError(null);
        }}
        onPick={(template) => void applyLibraryTemplate(template.id)}
      />

      <CampaignSettingsModal
        open={settingsOpen}
        campaign={campaign}
        busy={busy}
        onClose={() => setSettingsOpen(false)}
        onCampaignChange={(patch) =>
          setCampaign({ ...campaign, ...patch })
        }
        onSave={(patch) => void saveSettings(patch)}
        onArchive={() => {
          if (
            !window.confirm(
              `Archive “${campaign.name}”? You can restore it later from Archived, or pick Live again.`
            )
          ) {
            return;
          }
          void saveSettings({ status: "archived" }).then(() => {
            invalidateHubQuery(hubQueryKey("campaigns", impersonatingCoachId));
          });
        }}
        onUnarchive={() => {
          void saveSettings({ action: "unarchive" }).then(() => {
            invalidateHubQuery(hubQueryKey("campaigns", impersonatingCoachId));
          });
        }}
        onDelete={() => {
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              const headers = await authHeaders(impersonatingCoachId);
              if (!headers) throw new Error("Sign in required.");
              const res = await fetch(
                `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaign.id)}`,
                {
                  method: "PATCH",
                  headers,
                  body: JSON.stringify({ action: "delete" }),
                }
              );
              const body = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(body.error || "Delete failed.");
              setSettingsOpen(false);
              invalidateHubQuery(
                hubQueryKey("campaigns", impersonatingCoachId)
              );
              invalidateHubQuery(
                campaignCoreQueryKey(campaign.id, impersonatingCoachId)
              );
              router.push(`${prefix}/campaigns`);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Delete failed.");
            } finally {
              setBusy(false);
            }
          })();
        }}
      />


      <ImportPoolModal
        open={importOpen}
        initialMode={importMode}
        pickTitle="Add people"
        pickSubtitle="Same ways you pull people into the pool. Already in the system is people you already have."
        leadingOption={{
          title: "Already in the system",
          body: "Pool or prospects. Choose the list once you're looking at it.",
          onSelect: () => openAddLeads({ source: "pool" }),
        }}
        onClose={() => setImportOpen(false)}
        onImportStarted={(info) => {
          pendingEnrolRef.current = [
            ...pendingEnrolRef.current.filter((job) => job.jobId !== info.jobId),
            {
              jobId: info.jobId,
              listId: info.saveListId,
              kind: info.kind,
            },
          ];
          setEnrolTick((tick) => tick + 1);
        }}
        onImported={async (info) => {
          if (info?.listId) await enrolListInCampaign(info.listId);
          else await load();
        }}
        onAddedPeople={async (people) => {
          await addImportedPeople(people);
          await load();
        }}
      />
      <CampaignAddProspectsModal
        open={addLeadsOpen}
        poolOnly
        campaignId={campaignId}
        campaignChannel={campaign?.channel}
        initialMode="named"
        existingContactIds={leads
          .map((lead) => lead.contact_id)
          .filter((id): id is string => Boolean(id))}
        existingLinkedInUrls={leads
          .map((lead) => lead.linkedin_url)
          .filter((url): url is string => Boolean(url))}
        onBack={() => openAddLeads()}
        onClose={() => setAddLeadsOpen(false)}
        onAdded={async (note) => {
          setAddNote(note ?? null);
          await load();
        }}
      />
      {addNote ? (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[90] max-w-[min(22rem,calc(100vw-2.5rem))] rounded-lg bg-slate-800 px-3.5 py-3 text-sm font-medium text-white shadow-lg sm:bottom-6 sm:right-6"
        >
          <p className="leading-snug">{addNote}</p>
          <button
            type="button"
            onClick={() => setAddNote(null)}
            className="mt-1.5 text-xs font-semibold text-white/80 underline underline-offset-2 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}
