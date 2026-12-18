"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Ban,
  ChevronRight,
  ChevronDown,
  ChartColumn,
  List,
  Zap,
  ListMinus,
  ListPlus,
  Loader2,
  MousePointerClick,
  Plus,
  Sparkles,
  Tags,
  Trash2,
  UserPlus,
  UserSearch,
  Mail,
  Phone,
  X,
} from "lucide-react";
import { formatPhoneDisplay, phoneToTelHref } from "@/lib/formatPhoneDisplay";
import { askAvaAbout, useAvaChanges } from "@/components/ava/avaPageLink";
import { AGENT_PEOPLE_MAX } from "@/lib/agent/types";
import { ImportPoolModal } from "@/components/campaigns/ImportPoolModal";
import { SmartListEmptyState, TagGauge } from "@/components/campaigns/SmartListEmptyState";
import { PoolEmptyState } from "@/components/campaigns/PoolEmptyState";
import type { PoolImportPreset } from "@/components/campaigns/PoolImportPicker";
import {
  PoolFilterChips,
  PoolFilterMenu,
  type PoolFilterSection,
} from "@/components/campaigns/PoolFilterMenu";
import { SmartListRulesPanel } from "@/components/campaigns/SmartListRulesPanel";
import { ListTabsMoreMenu, type MoreMenuTab } from "@/components/campaigns/ListTabsMoreMenu";
import { isDefaultProspectTableViewName } from "@/lib/prospects/prospectTableViews";
import { GoogleMapsImportWaitPanel } from "@/components/campaigns/GoogleMapsImportWaitPanel";
import { SalesNavImportWaitPanel } from "@/components/campaigns/SalesNavImportWaitPanel";
import { CampaignOnOffToggle } from "@/components/campaigns/CampaignOnOffToggle";
import { googleMapsImportProgressPercent } from "@/lib/googleMaps/cost";
import { googleSearchImportProgressPercent } from "@/lib/googleSearch/cost";
import { LinkedInSolidIcon } from "@/components/icons/LinkedInSolidIcon";
import { ContactInfoCell } from "@/components/table/ContactInfoCell";
import { DataTableColumnsMenu } from "@/components/table/DataTableColumnsMenu";
import { TabOverflowMenu } from "@/components/table/TabOverflowMenu";
import { TableToolbarButton } from "@/components/table/TableToolbarButton";
import { FitSelectionMenu, PoolFitCell, type FitPick } from "./PoolFitMenu";
import {
  ProspectsPipelineToolbar,
  type ProspectsToolbarMenu,
} from "@/components/prospects/ProspectsPipelineToolbar";
import {
  ProspectsTableViewBar,
  VIEW_BAR_ADD_TAB_CLASS,
  VIEW_TAB_ACTIVE_CLASS,
  VIEW_TAB_IDLE_CLASS,
} from "@/components/prospects/ProspectsTableViewBar";
import { ProspectLeadSubtitle } from "@/components/prospects/ProspectLeadSubtitle";
import { ProspectTableAvatar } from "@/components/prospects/ProspectTableAvatar";
import {
  OtherCoachesIcon,
  useOtherCoachContacts,
} from "@/components/prospects/OtherCoachesIcon";
import { PremiumMark } from "@/components/prospects/PremiumMark";
import { ProspectTagChip } from "@/components/prospects/ProspectTagChip";
import { ProspectTagsPopover } from "@/components/prospects/ProspectTagsPopover";
import {
  DEFAULT_PROSPECT_TAGS,
  mergeProspectTagCatalog,
  sortProspectTagCatalog,
} from "@/lib/prospects/tagAppearance";
import { normalizeProspectTag, normalizeProspectTags } from "@/lib/prospects/tagNormalize";
import {
  MAX_PIPELINE_ADD,
  PIPELINE_ADD_STAGES,
  pipelineAddNotice,
  pipelineAddStageLabel,
  type PipelineAddStage,
} from "@/lib/pool/pipelineAddStages";
import { usePoolTableViews } from "@/hooks/usePoolTableViews";
import {
  moveKeyInOrder,
  partitionOrderedColumns,
} from "@/hooks/usePersistedColumnSettings";
import dynamic from "next/dynamic";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import {
  clearHubQueries,
  isHubQueryFresh,
  peekHubQuery,
  writeHubQuery,
} from "@/lib/getClients/hubQueryCache";
import { hubQueryKey } from "@/lib/getClients/hubKeys";
import { LeadHoverCard, leadCardLoader } from "@/components/leads/LeadHoverCard";
import { FitCheck } from "@/components/leads/FitCheck";
import { fitOption } from "@/lib/pool/fit";
import { formatShortDate } from "@/lib/formatShortDate";
import { toggleCollapsedGroupKey } from "@/lib/table/groupedTableItems";
import { normalizePoolWebsite } from "@/lib/pool/identity";
import {
  estimateGoogleMapsFindPersonCostUsd,
  GOOGLE_MAPS_FIND_PERSON_MAX,
} from "@/lib/googleMaps/cost";
import type { AudienceListSummary } from "@/lib/leadLists/audienceListShared";
import {
  progressViewMatchingList,
  watchedSalesNavProgressView,
  type SalesNavImportProgressView,
} from "@/lib/salesNavigator/activeImportView";
import {
  SALES_NAV_IMPORT_WATCH_EVENT,
  isBusinessPoolImport,
  listWatchedSalesNavImports,
  poolImportStatusPath,
  unwatchSalesNavImport,
  type PoolImportKind,
  type WatchedSalesNavImport,
} from "@/lib/salesNavigator/importJobWatch";
import {
  DEFAULT_POOL_COLUMN_ORDER,
  DEFAULT_POOL_COLUMN_VISIBILITY,
  defaultPoolGrouping,
  flattenPoolGroups,
  groupPoolRowsNested,
  POOL_COLUMN_LAYOUT_VERSION,
  POOL_GROUP_FIELDS,
  POOL_GROUP_MAX_LEVELS,
  poolGroupFields,
  poolGroupOrderLabels,
  POOL_SORT_OPTIONS,
  POOL_TABLE_COLUMN_OPTIONS,
  poolSortOrderLabels,
  poolSortStartOrder,
  sortPoolPeople,
  poolDisplayName,
  poolLeadCompany,
  poolRowFitsCampaignChannel,
  poolSourceLabel,
  poolWebsiteHref,
  type PoolColumnKey,
  type PoolColumnVisibility,
  type PoolGroupSection,
  type PoolPerson,
  type PoolSortField,
  type PoolSortOrder,
  type PersistedPoolGrouping,
} from "@/lib/pool/poolPeople";
import {
  createDefaultPoolTableViewSettings,
  normalizePoolTableViewSettings,
  POOL_SORT_VERSION,
  POOL_GROUPING_VERSION,
  type PoolTableViewSettings,
} from "@/lib/pool/poolTableViews";
import {
  countActivePoolFilters,
  createEmptyPoolFilters,
  normalizePoolFilters,
  poolRowMatchesFilters,
  type PoolFilters,
} from "@/lib/pool/poolFilters";
import {
  createEmptySmartRules,
  SMART_LIST_TEMPLATES,
  smartTemplateGrouping,
  smartTemplateSort,
  poolRowMatchesSmartRules,
  type PoolSmartRules,
} from "@/lib/pool/smartListRules";
import {
  outreachAgeLabel,
  poolOutreachStatusLabel,
} from "@/lib/pool/outreachStatus";
import {
  DEFAULT_TABLE_PAGE_SIZE,
  TablePaginationFooter,
  readStoredTablePageSize,
  storeTablePageSize,
} from "@/components/table/TablePaginationFooter";
import { buttonClass } from "@/components/ui/Button";
import { isMagnetPlaybookId } from "@/lib/leadMagnets/catalog";
import type { CsvExportScope } from "@/components/table/TableCsvExportButton";
import { fieldClass } from "@/components/ui/Field";
import { badgeClass } from "@/components/ui/Badge";
import { bcaMembersLeftOut } from "@/lib/pool/bcaMembersLabel";
import {
  prefetchProspectContact,
  seedProspectContactCache,
} from "@/lib/getClients/hubFetchers";
import {
  prefetchProspectOpen,
  schedulePrefetchProspectOpen,
} from "@/lib/messaging/prefetchProspectOpen";
import {
  liteProspectFromPool,
  poolOpenHref,
  poolPersonHref,
  requestPoolPersonOpen,
  stashPendingPoolPerson,
} from "@/lib/pool/pendingPoolOpen";

type CampaignOption = {
  id: string;
  name: string;
  status: string;
  channel?: string;
  source_playbook_id?: string | null;
};

/** Campaign column: the first campaign's name, "+1" for each other one, all of them on hover. */
/** A list tab on Contacts the coach can drag to a new place (smart list tabs drag in ProspectsTableViewBar). */
/** An import list's tab. Its place on the row comes from the one tab order, set in All Lists (job 455). */
function ListTab({
  id,
  order,
  className,
  children,
}: {
  id: string;
  order: number;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ order }} data-tab-id={id} className={className}>
      {children}
    </div>
  );
}

/** Controls that always stay at the end of the tab row (+ List, All Lists). */
const TAB_ROW_END_ORDER = 100000;

function PoolCampaignNames({ names }: { names: string[] }) {
  const more = names.length - 1;
  return (
    <span
      className="flex min-w-0 items-center gap-1"
      title={names.length ? names.join("\n") : undefined}
    >
      <span className={badgeClass("blue", "min-w-0")}>
        <span className="truncate">{names[0] ?? "In campaign"}</span>
      </span>
      {more > 0 ? (
        <span className="shrink-0 text-caption font-medium text-slate-500">
          +{more}
        </span>
      ) : null}
    </span>
  );
}

/** Its map is heavy, so it loads only when opened. */
const OwnersDashboard = dynamic(() => import("./OwnersDashboard").then((m) => m.OwnersDashboard), { ssr: false });

const STATUS_TONE: Record<string, "grey" | "blue" | "green" | "amber"> = {
  invited: "amber",
  connected: "blue",
  replied: "green",
  interested: "green",
  booked: "green",
};

/** Status column (job 300): where they are, and for how long when we know. */
function PoolStatusCell({
  status,
  at,
}: {
  status: NonNullable<PoolPerson["outreach_status"]>;
  at: string | null;
}) {
  // A real state, not a gap: plain grey words, no pill, so progress still stands out.
  if (status === "none") return <span className="text-slate-400">Not contacted</span>;
  const age = outreachAgeLabel(at);
  return (
    <span
      className="flex min-w-0 items-center gap-1.5"
      title={at ? `Since ${formatShortDate(at)}` : "Date not known"}
    >
      <span className={badgeClass(STATUS_TONE[status] ?? "grey", "shrink-0")}>
        {poolOutreachStatusLabel(status)}
      </span>
      {age ? (
        <span className="truncate text-caption text-slate-500">{age}</span>
      ) : null}
    </span>
  );
}

type CampaignMenuState =
  | null
  | { kind: "bulk" }
  | { kind: "row"; id: string };

type Props = {
  campaigns: CampaignOption[];
  onToggleCampaign?: (campaign: CampaignOption) => void;
  toggleBusy?: boolean;
  linkedInConnected?: boolean;
  emailConnected?: boolean;
  whatsappConnected?: boolean;
  /** Makes a campaign from the Add to campaign menu and returns it. */
  onCreateCampaign?: (
    name: string,
    channel: NewCampaignChannel
  ) => Promise<CampaignOption>;
};

const DROPDOWN =
  "absolute left-0 z-[90] mt-1 w-56 rounded-md border border-slate-200 bg-white p-3 shadow-lg";

const CAMPAIGN_PICKER_WIDTH = 288;

function warmPoolPerson(
  row: PoolPerson,
  isAdmin: boolean,
  prefetchHref: (href: string) => void,
  impersonatingCoachId?: string | null
) {
  if (!row.contact_id) {
    try {
      prefetchHref(poolOpenHref(row.id, isAdmin));
    } catch {
      /* prefetch is best-effort */
    }
    return;
  }
  seedProspectContactCache(
    row.contact_id,
    isAdmin,
    liteProspectFromPool(row, row.contact_id),
    impersonatingCoachId
  );
  prefetchProspectContact(row.contact_id, isAdmin, impersonatingCoachId);
  schedulePrefetchProspectOpen(row.contact_id, impersonatingCoachId);
  try {
    prefetchHref(poolPersonHref(row.contact_id, isAdmin));
  } catch {
    /* prefetch is best-effort */
  }
}

type NewCampaignChannel = "linkedin" | "email" | "whatsapp";

/** Channel for a campaign made from the picker: the first one the people can be reached on. */
function newCampaignChannelFor(people: PoolPerson[]): NewCampaignChannel {
  if (people.some((row) => row.linkedinCampaignable)) return "linkedin";
  if (people.some((row) => row.emailCampaignable)) return "email";
  if (people.some((row) => row.whatsappCampaignable)) return "whatsapp";
  return "linkedin";
}

const NEW_CAMPAIGN_CHANNEL_LABEL: Record<NewCampaignChannel, string> = {
  linkedin: "LinkedIn",
  email: "Email",
  whatsapp: "WhatsApp",
};

/** Find or create a campaign, like the Tags menu: search at the top, Create at the bottom. */
function PoolCampaignPickerList({
  people,
  campaigns,
  toggleBusy,
  actionBusy,
  linkedInConnected,
  emailConnected,
  whatsappConnected,
  onToggleCampaign,
  onPick,
  onCreate,
}: {
  people: PoolPerson[];
  campaigns: CampaignOption[];
  toggleBusy: boolean;
  actionBusy: boolean;
  linkedInConnected: boolean;
  emailConnected: boolean;
  whatsappConnected: boolean;
  onToggleCampaign?: (campaign: CampaignOption) => void;
  onPick: (campaignId: string) => void;
  onCreate?: (name: string, channel: NewCampaignChannel) => void;
}) {
  const [draft, setDraft] = useState("");
  const query = draft.trim();
  const queryKey = query.toLowerCase();
  const shown = query
    ? campaigns.filter((campaign) =>
        campaign.name.toLowerCase().includes(queryKey)
      )
    : campaigns;
  const exact = campaigns.find(
    (campaign) => campaign.name.trim().toLowerCase() === queryKey
  );
  const newChannel = newCampaignChannelFor(people);
  const canCreate = Boolean(onCreate && query && !exact);

  return (
    <>
      <div className="border-b border-slate-100 px-3 pb-2.5 pt-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (actionBusy) return;
            if (canCreate) onCreate?.(query, newChannel);
            else if (exact) onPick(exact.id);
          }}
        >
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={actionBusy}
            maxLength={120}
            placeholder={
              onCreate ? "Find or create a campaign" : "Find a campaign"
            }
            aria-label={
              onCreate ? "Find or create a campaign" : "Find a campaign"
            }
            className={fieldClass("input", "small")}
          />
        </form>
      </div>
      <div className="max-h-64 overflow-y-auto py-1">
        {shown.map((campaign) => {
          const fitCount = people.filter((row) =>
            poolRowFitsCampaignChannel(row, campaign.channel)
          ).length;
          const isRunning = campaign.status === "running";
          const isEmail = campaign.channel === "email";
          const isWhatsApp = campaign.channel === "whatsapp";
          const canToggle =
            campaign.status !== "completed" &&
            (isRunning ||
              (isEmail
                ? emailConnected
                : isWhatsApp
                  ? whatsappConnected
                  : linkedInConnected));
          return (
            <div
              key={campaign.id}
              className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-slate-50"
            >
              <CampaignOnOffToggle
                size="sm"
                on={isRunning}
                busy={toggleBusy}
                disabled={!canToggle && !isRunning}
                onChange={() => onToggleCampaign?.(campaign)}
              />
              <button
                type="button"
                disabled={fitCount === 0 || actionBusy}
                title={
                  fitCount === 0
                    ? isEmail
                      ? "None of the selection have an email"
                      : "None of the selection have a LinkedIn profile"
                    : undefined
                }
                className="min-w-0 flex-1 truncate rounded-md px-1 py-1.5 text-left text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => onPick(campaign.id)}
              >
                {campaign.name}
              </button>
            </div>
          );
        })}
        {canCreate ? (
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => onCreate?.(query, newChannel)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm font-medium text-sky-800 hover:bg-sky-50 disabled:opacity-50"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
            <span className="min-w-0 flex-1 truncate">Create “{query}”</span>
            <span className="shrink-0 text-xs font-normal text-slate-500">
              {NEW_CAMPAIGN_CHANNEL_LABEL[newChannel]}
            </span>
          </button>
        ) : null}
        {shown.length === 0 && !canCreate ? (
          <p className="px-3 py-3 text-sm text-slate-500">
            {campaigns.length === 0
              ? "No campaigns yet. Type a name to create one."
              : "No campaign with that name."}
          </p>
        ) : null}
      </div>
    </>
  );
}

const POOL_PAGE_SIZE_STORAGE_KEY = "pool-table-page-size-v1";
const TABLE_SECTION_PADDING = "px-5 sm:px-6";
const TABLE_CHECKBOX_COL_WIDTH = 28;
const TABLE_NAME_COL_WIDTH = 280;

function getPoolColumnWidth(key: PoolColumnKey): number {
  switch (key) {
    case "fit":
      return 76;
    case "contact_info":
      return 184;
    case "title":
      return 140;
    case "company":
      return 160;
    case "website":
      return 140;
    case "source":
      return 128;
    case "campaign":
      return 168;
    case "status":
      return 184;
    case "created_at":
      return 112;
    case "linkedin":
      return 72;
    case "address":
      return 180;
    case "headcount":
      return 112;
    case "city":
      return 140;
    case "postcode":
      return 96;
    case "industry":
      return 140;
    case "tags":
      return 168;
    default:
      return 140;
  }
}

/** A column heading. Ones you can sort by are buttons, with an arrow for which way round it is. */
function PoolSortHeading({
  label,
  field,
  sortField,
  sortOrder,
  onSort,
  tour,
  className,
}: {
  label: string;
  /** Null when there's nothing useful to sort by, e.g. LinkedIn. */
  field: PoolSortField | null;
  sortField: PoolSortField;
  sortOrder: PoolSortOrder;
  onSort: (field: PoolSortField) => void;
  tour?: string;
  className: string;
}) {
  const active = field !== null && field === sortField;
  const order = active ? sortOrder : field ? poolSortStartOrder(field) : "asc";
  const Arrow = order === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      data-tour={tour}
      aria-sort={active ? (sortOrder === "asc" ? "ascending" : "descending") : undefined}
      className={`overflow-hidden py-2 ${className}`}
    >
      {field ? (
        <button
          type="button"
          onClick={() => onSort(field)}
          title={active ? `Sorted by ${label}: ${poolSortOrderLabels(field)[sortOrder]}` : `Sort by ${label}`}
          className={`group inline-flex max-w-full items-center gap-0.5 whitespace-nowrap rounded uppercase outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-sky-500 ${
            active ? "text-slate-900" : ""
          }`}
        >
          {label}
          <Arrow
            className={`h-3 w-3 shrink-0 ${
              active ? "text-sky-600" : "text-slate-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            }`}
            strokeWidth={2.5}
            aria-hidden
          />
        </button>
      ) : (
        label
      )}
    </th>
  );
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell.replace(/"/g, '""');
          return /[",\n]/.test(value) ? `"${value}"` : value;
        })
        .join(",")
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * People per list view, kept in the hub paint cache so leaving Lead Lists and
 * coming back paints at once (cleared on sign-out with the rest of the cache).
 */
const poolPeopleCache = {
  key: (view: string) => hubQueryKey(`pool-people:${view}`),
  get(view: string) {
    return peekHubQuery<PoolPerson[]>(this.key(view));
  },
  set(view: string, rows: PoolPerson[]) {
    writeHubQuery(this.key(view), rows);
  },
  fresh(view: string) {
    return isHubQueryFresh(this.key(view));
  },
  clear() {
    clearHubQueries(hubQueryKey("pool-people:"));
  },
  poolListId() {
    return peekHubQuery<string>(hubQueryKey("pool-list-id")) ?? null;
  },
  setPoolListId(id: string) {
    writeHubQuery(hubQueryKey("pool-list-id"), id);
  },
};

export function CampaignPoolHub({
  campaigns,
  onToggleCampaign,
  toggleBusy = false,
  linkedInConnected = false,
  emailConnected = false,
  whatsappConnected = false,
  onCreateCampaign,
}: Props) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const isAdmin = pathname.startsWith("/admin");
  const { impersonatingCoachId } = useImpersonation();
  const [people, setPeople] = useState<PoolPerson[]>([]);
  const [poolListId, setPoolListIdState] = useState<string | null>(() =>
    poolPeopleCache.poolListId()
  );
  const setPoolListId = useCallback((id: string | null) => {
    if (id) poolPeopleCache.setPoolListId(id);
    setPoolListIdState(id);
  }, []);
  const [activeViewId, setActiveViewId] = useState<"pool" | string>("pool");
  const [importLists, setImportLists] = useState<AudienceListSummary[]>([]);
  /** The coach's Blacklist: opens read-only from More (job 455). */
  const [blacklistList, setBlacklistList] = useState<{ id: string; count: number } | null>(null);
  /** Lists BCA released that the coach opened this visit (job 322). */
  const seenListIds = useRef(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Result copy that stays up until dismissed. Other notices still fade. */
  const [heldNotice, setHeldNotice] = useState<string | null>(null);
  const [addProgress, setAddProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<PoolFilters>(createEmptyPoolFilters);
  const updateFilters = useCallback(
    (patch: Partial<PoolFilters>) => setFilters((current) => ({ ...current, ...patch })),
    []
  );
  /** Filter menu opened on one filter's list (from its chip). */
  const [filterSection, setFilterSection] = useState<PoolFilterSection | null>(null);
  /** Set while a smart list tab is open (job 301). */
  const [smartRules, setSmartRules] = useState<PoolSmartRules | null>(null);
  const [smartTemplate, setSmartTemplate] = useState<string | null>(null);
  /** They chose not to use their network for referrals for now (28 Nov). */
  const [referralOff, setReferralOff] = useState(false);
  useEffect(() => {
    if (smartTemplate !== "referral") return;
    let cancelled = false;
    void (async () => {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch("/api/coach/prospects/setup", { headers }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { referral_off?: boolean } | null;
      if (!cancelled && res?.ok) setReferralOff(Boolean(body?.referral_off));
    })();
    return () => {
      cancelled = true;
    };
  }, [smartTemplate]);
  /** Connected owners as a dashboard instead of a table. */
  const [dashboardOn, setDashboardOn] = useState(false);
  const hasDashboard = smartTemplate === "connected-owners";
  const dashboardOpen = hasDashboard && dashboardOn;
  const saveReferralOff = useCallback(async (off: boolean) => {
    setReferralOff(off);
    const headers = await getAuthHeaders();
    if (!headers) return;
    const res = await fetch("/api/coach/prospects/setup", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ referral_off: off }),
    }).catch(() => null);
    if (!res?.ok) {
      setReferralOff(!off);
      setError("Could not save that.");
    }
  }, []);
  const [rulesPanelOpen, setRulesPanelOpen] = useState(false);
  const [newListKind, setNewListKind] = useState<"list" | "smart">("list");
  /** "+ List" menu position (portalled: the tab bar scrolls sideways). */
  const [newListMenuPos, setNewListMenuPos] = useState<{ top: number; left: number } | null>(null);
  const newListBtnRef = useRef<HTMLButtonElement | null>(null);
  const addListToolbarBtnRef = useRef<HTMLButtonElement | null>(null);
  const newListMenuRef = useRef<HTMLDivElement | null>(null);
  const [matchMenuOpen, setMatchMenuOpen] = useState(false);
  const [sortField, setSortField] = useState<PoolTableViewSettings["sortField"]>("import_order");
  const [sortOrder, setSortOrder] = useState<PoolTableViewSettings["sortOrder"]>("asc");
  const [grouping, setGrouping] = useState<PersistedPoolGrouping>({
    field: null,
    thenBy: [],
    order: "asc",
    manualOrder: {},
  });
  const [columnVisibility, setColumnVisibility] = useState<PoolColumnVisibility>(
    DEFAULT_POOL_COLUMN_VISIBILITY
  );
  const [columnOrder, setColumnOrder] = useState<PoolColumnKey[]>([
    ...DEFAULT_POOL_COLUMN_ORDER,
  ]);
  const [menu, setMenu] = useState<ProspectsToolbarMenu>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreset, setImportPreset] = useState<PoolImportPreset>({});
  const [renamingImportListId, setRenamingImportListId] = useState<string | null>(
    null
  );
  const [renameImportValue, setRenameImportValue] = useState("");
  const renameImportInputRef = useRef<HTMLInputElement | null>(null);
  const [addingList, setAddingList] = useState(false);
  const [newTabListName, setNewTabListName] = useState("");
  const addListInputRef = useRef<HTMLInputElement | null>(null);
  const [watchedImports, setWatchedImports] = useState<WatchedSalesNavImport[]>(
    []
  );
  const [activeImports, setActiveImports] = useState<SalesNavImportProgressView[]>(
    []
  );
  const seenActiveImportIds = useRef<Set<string> | null>(null);
  const [importLiveById, setImportLiveById] = useState<
    Record<
      string,
      {
        progressCount: number;
        targetCount: number;
        phase: "scraping" | "finalizing";
        name: string | null;
        peopleFound: number;
        kind: PoolImportKind;
      }
    >
  >({});
  const [savingImportListId, setSavingImportListId] = useState<string | null>(
    null
  );
  const [importClockMs, setImportClockMs] = useState(() => Date.now());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  /** The last row ticked, where a Shift-click fills from. */
  const selectAnchorRef = useRef<{ id: string; groupKey?: string } | null>(null);
  const [campaignMenu, setCampaignMenu] = useState<CampaignMenuState>(null);
  const [tagsMenuOpen, setTagsMenuOpen] = useState(false);
  const [tagsRowId, setTagsRowId] = useState<string | null>(null);
  const [tagsBusy, setTagsBusy] = useState(false);
  const [fitMenuOpen, setFitMenuOpen] = useState(false);
  /** Check fit menu: do it yourself (swipe) or ask Ava. */
  const [checkFitMenuOpen, setCheckFitMenuOpen] = useState(false);
  const [listMenuOpen, setListMenuOpen] = useState<"add" | "remove" | "pipeline" | null>(
    null
  );
  const [newListName, setNewListName] = useState("");
  const [matchListName, setMatchListName] = useState("");
  const [extraTagCatalog, setExtraTagCatalog] = useState<string[]>([]);
  const [newTagDraft, setNewTagDraft] = useState("");
  const [findPersonJobId, setFindPersonJobId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [draggingColumnKey, setDraggingColumnKey] = useState<PoolColumnKey | null>(
    null
  );
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);
  const rowCampaignBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [rowCampaignMenuPos, setRowCampaignMenuPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const activeViewIdRef = useRef(activeViewId);
  activeViewIdRef.current = activeViewId;
  const loadGenRef = useRef(0);

  const listId =
    activeViewId === "pool" ? poolListId : activeViewId;

  const getAuthHeaders = useCallback(async () => getCoachAuthHeaders(), []);
  const loadLeadCard = useMemo(() => leadCardLoader(getAuthHeaders), [getAuthHeaders]);
  /** Check fit (job 285): one person at a time over what the table shows. */
  const [fitCheckOpen, setFitCheckOpen] = useState(false);
  const patchPoolRow = useCallback(
    (rowId: string, patch: Partial<PoolPerson>) => {
      const apply = (row: PoolPerson) => (row.id === rowId ? { ...row, ...patch } : row);
      setPeople((prev) => prev.map(apply));
      const cached = poolPeopleCache.get(activeViewId);
      if (cached) poolPeopleCache.set(activeViewId, cached.map(apply));
    },
    [activeViewId]
  );

  const applyViewSettings = useCallback((settings: PoolTableViewSettings) => {
    const next = normalizePoolTableViewSettings(settings);
    setFilters(normalizePoolFilters(next));
    setSmartRules(next.smartRules);
    setSmartTemplate(next.smartTemplate);
    if (!next.smartRules) setRulesPanelOpen(false);
    setSortField(next.sortField);
    setSortOrder(next.sortOrder);
    setGrouping(next.grouping);
    setColumnVisibility(next.columnVisibility);
    setColumnOrder(next.columnOrder);
  }, []);

  const currentViewSettings = useMemo(
    (): PoolTableViewSettings =>
      normalizePoolTableViewSettings({
        ...filters,
        sortField,
        sortOrder,
        sortVersion: POOL_SORT_VERSION,
        grouping,
        groupingVersion: POOL_GROUPING_VERSION,
        columnVisibility,
        columnOrder,
        columnLayoutVersion: POOL_COLUMN_LAYOUT_VERSION,
        smartRules,
        smartTemplate,
      }),
    [filters, smartRules, smartTemplate, columnOrder, columnVisibility, grouping, sortField, sortOrder]
  );

  const tableViews = usePoolTableViews({
    currentSettings: currentViewSettings,
    onApplySettings: applyViewSettings,
    getAuthHeaders,
    ready: true,
  });

  const loadImportLists = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch("/api/coach/lead-lists", { headers });
      const body = (await res.json().catch(() => ({}))) as {
        leadLists?: AudienceListSummary[];
      };
      if (!res.ok) return;
      const blacklist = (body.leadLists ?? []).find((list) => list.kind === "blacklist");
      setBlacklistList(blacklist ? { id: blacklist.id, count: blacklist.item_count ?? 0 } : null);
      const lists = (body.leadLists ?? [])
        .filter((list) => list.kind === "audience" && list.from_pool_import)
        .sort((a, b) => {
          const aAt = Date.parse(a.created_at || a.updated_at || "") || 0;
          const bAt = Date.parse(b.created_at || b.updated_at || "") || 0;
          return aAt - bAt;
        });
      // Tabs the coach dragged keep their place; lists never moved follow, oldest first.
      const ordered = lists.slice(-12).sort((a, b) => {
        const aOrder = a.tab_order ?? Number.MAX_SAFE_INTEGER;
        const bOrder = b.tab_order ?? Number.MAX_SAFE_INTEGER;
        return aOrder - bOrder;
      });
      setImportLists(
        ordered.map((list) => (seenListIds.current.has(list.id) ? { ...list, bca_new: false } : list))
      );
    } catch {
      // keep current tabs
    }
  }, [getAuthHeaders]);

  /** Lists that don't fit on the tab row (job 455); they're in the More menu. */
  const [collapsedTabIds, setCollapsedTabIds] = useState<string[]>([]);

  /**
   * Saved views (smart lists included) and import lists in one order (job 455),
   * so any list can sit anywhere. All is always first and isn't in it. Lists the
   * saved order doesn't know yet go at the end: views, then import lists.
   */
  const orderedTabIds = useMemo(() => {
    const known = [
      ...tableViews.views
        .filter((view) => !isDefaultProspectTableViewName(view.name))
        .map((view) => view.id),
      ...importLists.map((list) => list.id),
    ];
    const knownSet = new Set(known);
    const saved = tableViews.tabOrder.filter((id) => knownSet.has(id));
    const savedSet = new Set(saved);
    return [...saved, ...known.filter((id) => !savedSet.has(id))];
  }, [importLists, tableViews.tabOrder, tableViews.views]);
  const tabOrderIndex = useMemo(
    () => new Map(orderedTabIds.map((id, index) => [id, index + 1])),
    [orderedTabIds]
  );

  /** Save the one order; import lists keep their own order too, for other pages. */
  function reorderTabs(ids: string[]) {
    void tableViews.setTabOrder(ids);
    const listIds = new Set(importLists.map((list) => list.id));
    reorderImportLists(ids.filter((id) => listIds.has(id)));
  }

  function reorderImportLists(ids: string[]) {
    const byId = new Map(importLists.map((list) => [list.id, list]));
    const next = ids
      .map((id) => byId.get(id))
      .filter((list): list is (typeof importLists)[number] => Boolean(list))
      .map((list, index) => ({ ...list, tab_order: index }));
    if (next.length !== importLists.length) return;
    setImportLists(next);
    void (async () => {
      const headers = await getAuthHeaders();
      if (!headers) return;
      await fetch("/api/coach/lead-lists/order", {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ ids: next.map((list) => list.id) }),
      }).catch(() => undefined);
    })();
  }

  /** Hide a tab (it stays in More) or show it again. Hiding the open tab goes back to All. */
  function toggleTabHidden(id: string) {
    const hidden = tableViews.hiddenTabIds;
    if (hidden.includes(id)) {
      void tableViews.setHiddenTabIds(hidden.filter((item) => item !== id));
      return;
    }
    const isOpen = activeViewId === "pool" ? tableViews.activeViewId === id : activeViewId === id;
    if (isOpen) {
      const allView = tableViews.views.find((view) => isDefaultProspectTableViewName(view.name));
      if (allView) {
        setActiveViewId("pool");
        void tableViews.switchView(allView.id);
      }
    }
    void tableViews.setHiddenTabIds([...hidden, id]);
  }

  useEffect(() => {
    if (renamingImportListId) renameImportInputRef.current?.focus();
  }, [renamingImportListId]);

  useEffect(() => {
    if (addingList) addListInputRef.current?.focus();
  }, [addingList]);

  useEffect(() => {
    if (!newListMenuPos) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (
        newListBtnRef.current?.contains(target) ||
        addListToolbarBtnRef.current?.contains(target) ||
        newListMenuRef.current?.contains(target)
      ) {
        return;
      }
      setNewListMenuPos(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setNewListMenuPos(null);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [newListMenuPos]);

  /** keep: leave the page and the ticked people as they are. */
  const load = useCallback(async (opts?: { soft?: boolean; keep?: boolean }) => {
    const gen = ++loadGenRef.current;
    const view = activeViewIdRef.current;
    const cacheKey = view;
    const listQs =
      view !== "pool" ? `listId=${encodeURIComponent(view)}` : "";
    setError(null);

    const cached = poolPeopleCache.get(cacheKey);
    if (cached && cached.length > 0) {
      setPeople(cached);
      setLoading(false);
      setLoadingMore(false);
      if (!opts?.keep) {
        setSelectedIds([]);
        setPage(1);
      }
      // Back on the tab within a few seconds: the list is current, no refetch.
      if (!opts?.soft && poolPeopleCache.fresh(cacheKey)) return;
    } else {
      setLoading(true);
      setLoadingMore(false);
      if (!opts?.soft) setPeople([]);
      setSelectedIds([]);
      setPage(1);
    }

    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");

      if (!cached?.length) {
        const previewQs = [listQs, "limit=15"].filter(Boolean).join("&");
        const previewRes = await fetch(`/api/coach/pool?${previewQs}`, {
          headers,
        });
        const previewBody = (await previewRes.json().catch(() => ({}))) as {
          error?: string;
          people?: PoolPerson[];
          list?: { id: string };
          poolListId?: string;
          hasMore?: boolean;
        };
        if (gen !== loadGenRef.current) return;
        if (!previewRes.ok) {
          throw new Error(previewBody.error || "Unable to load pool.");
        }
        const previewPeople = previewBody.people ?? [];
        if (!cached?.length) {
          setPeople(previewPeople);
        }
        const poolId = previewBody.poolListId ?? previewBody.list?.id ?? null;
        if (poolId) setPoolListId(poolId);
        setLoading(false);

        if (previewBody.hasMore === false) {
          poolPeopleCache.set(cacheKey, previewPeople);
          setLoadingMore(false);
          return;
        }
      }

      // Refreshing behind a cached list: no "loading more" flicker.
      if (!cached?.length) setLoadingMore(true);
      const fullQs = listQs ? `?${listQs}` : "";
      const fullRes = await fetch(`/api/coach/pool${fullQs}`, { headers });
      const fullBody = (await fullRes.json().catch(() => ({}))) as {
        error?: string;
        people?: PoolPerson[];
        list?: { id: string };
        poolListId?: string;
      };
      if (gen !== loadGenRef.current) return;
      if (!fullRes.ok) {
        throw new Error(fullBody.error || "Unable to load pool.");
      }
      const fullPeople = fullBody.people ?? [];
      poolPeopleCache.set(cacheKey, fullPeople);
      setPeople(fullPeople);
      const fullPoolId = fullBody.poolListId ?? fullBody.list?.id ?? null;
      if (fullPoolId) setPoolListId(fullPoolId);
    } catch (err) {
      if (gen !== loadGenRef.current) return;
      setError(err instanceof Error ? err.message : "Unable to load pool.");
    } finally {
      if (gen === loadGenRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [getAuthHeaders, setPoolListId]);

  const reloadPeople = useCallback(async () => {
    poolPeopleCache.clear();
    await load();
  }, [load]);

  useEffect(() => {
    void load();
    void loadImportLists();
  }, [load, loadImportLists, activeViewId]);

  // Ava made a list or added people from her panel.
  useAvaChanges(() => Promise.all([load({ soft: true, keep: true }), loadImportLists()]));

  // Ephemeral status toasts — don't leave a banner between tabs and the table.
  useEffect(() => {
    if (!notice || notice === heldNotice) return;
    if (notice.includes("…")) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice, heldNotice]);

  useEffect(() => {
    function refreshWatched() {
      setWatchedImports(listWatchedSalesNavImports());
    }
    refreshWatched();
    let previous = listWatchedSalesNavImports().map((job) => job.id);
    function onWatchChange() {
      const jobs = listWatchedSalesNavImports();
      const next = jobs.map((job) => job.id);
      const finished = previous.some((id) => !next.includes(id));
      previous = next;
      setWatchedImports(jobs);
      if (finished) {
        void reloadPeople();
        void loadImportLists();
      }
    }
    window.addEventListener(SALES_NAV_IMPORT_WATCH_EVENT, onWatchChange);
    return () =>
      window.removeEventListener(SALES_NAV_IMPORT_WATCH_EVENT, onWatchChange);
  }, [reloadPeople, loadImportLists]);

  useEffect(() => {
    let cancelled = false;

    async function pollActive() {
      const headers = await getAuthHeaders();
      if (!headers || cancelled) return;
      try {
        const res = await fetch("/api/coach/sales-nav-import", { headers });
        const body = (await res.json().catch(() => ({}))) as {
          imports?: SalesNavImportProgressView[];
        };
        if (!res.ok || cancelled) return;
        const imports = Array.isArray(body.imports) ? body.imports : [];
        const ids = new Set(imports.map((job) => job.id));
        const previous = seenActiveImportIds.current;
        if (previous) {
          for (const id of previous) {
            if (!ids.has(id)) {
              void reloadPeople();
              void loadImportLists();
              break;
            }
          }
        }
        seenActiveImportIds.current = ids;
        setActiveImports(imports);
      } catch {
        // keep the last progress on screen
      }
    }

    void pollActive();
    const handle = window.setInterval(() => void pollActive(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [getAuthHeaders, reloadPeople, loadImportLists]);

  useEffect(() => {
    const mapsWatching = watchedImports.some((j) => isBusinessPoolImport(j.kind));
    if (!mapsWatching) return;
    const handle = window.setInterval(() => setImportClockMs(Date.now()), 1000);
    return () => window.clearInterval(handle);
  }, [watchedImports]);

  useEffect(() => {
    if (watchedImports.length === 0) {
      setImportLiveById({});
      return;
    }
    let cancelled = false;

    async function pollImports() {
      const headers = await getAuthHeaders();
      if (!headers || cancelled) return;

      for (const job of listWatchedSalesNavImports()) {
        if (cancelled) return;
        try {
          const path = poolImportStatusPath(job.kind, job.id);
          const res = await fetch(path, { headers });
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
            status?: string;
            progressCount?: number;
            scrapedCount?: number;
            targetCount?: number;
            phase?: "scraping" | "finalizing" | null;
            added?: number;
            peopleFound?: number;
            saveListId?: string | null;
            run?: {
              name?: string | null;
              progressCount?: number;
              targetCount?: number | null;
              phase?: "scraping" | "finalizing" | null;
            };
          };
          if (!res.ok) continue;

          const targetCount = Math.max(
            0,
            body.targetCount ??
              body.run?.targetCount ??
              job.targetCount ??
              0
          );
          const progressCount = Math.max(
            0,
            body.progressCount ??
              body.run?.progressCount ??
              body.scrapedCount ??
              0
          );
          const name = body.run?.name?.trim() || job.name;
          const peopleFound = Math.max(0, Number(body.peopleFound ?? 0));
          const kind: PoolImportKind = isBusinessPoolImport(job.kind)
            ? job.kind
            : "sales_nav";

          if (body.status === "succeeded") {
            unwatchSalesNavImport(job.id);
            const added = Math.max(0, body.added ?? progressCount);
            const saveListId = body.saveListId ?? job.saveListId ?? null;
            if (saveListId) setSavingImportListId(saveListId);
            setNotice(
              kind === "google_maps" || kind === "google_search"
                ? `Added ${added.toLocaleString()} ${
                    added === 1 ? "business" : "businesses"
                  } to the pool${
                    peopleFound
                      ? ` · ${peopleFound.toLocaleString()} ${
                          peopleFound === 1 ? "person" : "people"
                        } found`
                      : ""
                  }.`
                : `Added ${added.toLocaleString()} ${
                    added === 1 ? "person" : "people"
                  } to the pool.`
            );
            await loadImportLists();
            await reloadPeople();
            setSavingImportListId(null);
            continue;
          }
          if (body.status === "failed") {
            unwatchSalesNavImport(job.id);
            setError(body.error?.trim() || "Import failed.");
            continue;
          }

          setImportLiveById((prev) => ({
            ...prev,
            [job.id]: {
              progressCount,
              targetCount,
              phase:
                body.phase === "finalizing" ||
                body.run?.phase === "finalizing"
                  ? "finalizing"
                  : "scraping",
              name,
              peopleFound,
              kind,
            },
          }));
        } catch {
          // keep watching
        }
      }
    }

    void pollImports();
    const handle = window.setInterval(() => void pollImports(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [watchedImports, getAuthHeaders, reloadPeople, loadImportLists]);

  useEffect(() => {
    if (!menu && !campaignMenu && !listMenuOpen && !matchMenuOpen && !fitMenuOpen && !checkFitMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (toolbarRef.current?.contains(target)) return;
      if ((e.target as Element | null)?.closest?.("[data-pool-campaign-menu]")) {
        return;
      }
      if ((e.target as Element | null)?.closest?.("[data-pool-list-menu]")) {
        return;
      }
      if ((e.target as Element | null)?.closest?.("[data-pool-fit-menu]")) {
        return;
      }
      setMenu(null);
      setCampaignMenu(null);
      setListMenuOpen(null);
      setMatchMenuOpen(false);
      setFitMenuOpen(false);
      setCheckFitMenuOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [campaignMenu, checkFitMenuOpen, fitMenuOpen, listMenuOpen, matchMenuOpen, menu]);

  useEffect(() => {
    if (menu) setMatchMenuOpen(false);
  }, [menu]);

  const sourceOptions = useMemo(() => {
    const values = [...new Set(people.map((row) => row.source).filter(Boolean))];
    return values.sort();
  }, [people]);

  /** Rules only shape the smart list's own tab, never an import list. */
  const activeSmartRules = activeViewId === "pool" ? smartRules : null;

  /** Parts of the dashboard picked as filters (a county, a size). Only for now, so never saved to the tab. */
  const [picks, setPicks] = useState<{ kind: string; label: string; ids: Set<string> }[]>([]);
  useEffect(() => {
    setPicks([]);
  }, [activeViewId, tableViews.activeViewId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    const rows = people.filter((row) => {
      if (activeSmartRules && !poolRowMatchesSmartRules(row, activeSmartRules, now)) {
        return false;
      }
      if (!poolRowMatchesFilters(row, filters, now)) return false;
      if (picks.some((pick) => !pick.ids.has(row.id))) return false;
      if (!q) return true;
      const hay = [
        row.full_name,
        row.company,
        row.job_title,
        row.email,
        row.phone,
        row.website,
        row.address,
        row.location,
        row.city,
        row.postcode,
        row.team_size,
        row.industry,
        ...(row.tags ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    return sortPoolPeople(
      rows,
      sortField,
      sortOrder,
      new Map(campaigns.map((campaign) => [campaign.id, campaign]))
    );
  }, [activeSmartRules, campaigns, filters, people, picks, query, sortField, sortOrder]);

  const groupFields = poolGroupFields(grouping);
  const groupField = groupFields[0] ?? null;
  const groupFieldsKey = groupFields.join(",");
  const groupSections = useMemo(() => {
    if (!groupFieldsKey) return null;
    return groupPoolRowsNested(
      filtered,
      groupFieldsKey.split(",") as typeof groupFields,
      grouping.order,
      grouping.manualOrder,
      0,
      "",
      new Map(campaigns.map((campaign) => [campaign.id, campaign]))
    );
  }, [campaigns, filtered, groupFieldsKey, grouping.manualOrder, grouping.order]);

  const displayPeople = useMemo(() => {
    if (!groupSections) return filtered;
    // People in the order the innermost groups show them.
    const leaves = (sections: PoolGroupSection[]): PoolPerson[] =>
      sections.flatMap((section) =>
        section.children?.length ? leaves(section.children) : section.people
      );
    // Once each: grouped by campaign, someone in two campaigns is in two groups.
    return [...new Set(leaves(groupSections))];
  }, [filtered, groupSections]);

  const groupedItems = useMemo(() => {
    if (!groupSections?.length) return null;
    return flattenPoolGroups(groupSections, collapsedGroupKeys);
  }, [collapsedGroupKeys, groupSections]);

  const paginationLength = groupedItems?.length ?? displayPeople.length;

  const totalPages = Math.max(1, Math.ceil(paginationLength / pageSize));

  const paginatedGroupedItems = useMemo(() => {
    if (!groupedItems) return null;
    const start = (page - 1) * pageSize;
    return groupedItems.slice(start, start + pageSize);
  }, [groupedItems, page, pageSize]);

  const pagedPeople = useMemo(() => {
    if (paginatedGroupedItems) {
      return paginatedGroupedItems
        .filter((item) => item.type === "row")
        .map((item) => item.row);
    }
    const start = (page - 1) * pageSize;
    return displayPeople.slice(start, start + pageSize);
  }, [displayPeople, page, pageSize, paginatedGroupedItems]);
  const otherCoachFor = useOtherCoachContacts(
    useMemo(() => pagedPeople.map((p) => p.linkedin_url), [pagedPeople]),
    impersonatingCoachId
  );

  useEffect(() => {
    const ids = pagedPeople
      .map((row) => row.contact_id)
      .filter((id): id is string => Boolean(id))
      .slice(0, 4);
    if (!ids.length) return;
    const timer = window.setTimeout(() => {
      for (const id of ids) prefetchProspectOpen(id, impersonatingCoachId);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [impersonatingCoachId, pagedPeople]);

  const pageIds = useMemo(
    () => pagedPeople.map((row) => row.id),
    [pagedPeople]
  );

  const { shown: shownColumnOptions, hidden: hiddenColumnOptions } = useMemo(
    () =>
      partitionOrderedColumns(
        columnOrder,
        columnVisibility,
        POOL_TABLE_COLUMN_OPTIONS
      ),
    [columnOrder, columnVisibility]
  );

  const tableMinWidth =
    TABLE_CHECKBOX_COL_WIDTH +
    TABLE_NAME_COL_WIDTH +
    shownColumnOptions.reduce((sum, column) => sum + getPoolColumnWidth(column.key), 0);

  const setColumnVisible = useCallback(
    (key: PoolColumnKey, visible: boolean) => {
      setColumnVisibility((prev) => ({ ...prev, [key]: visible }));
    },
    []
  );

  /**
   * Everyone each smart list holds right now (rules only), for the tab counts.
   * With another list open, counts come from the pool people already loaded.
   */
  const smartListCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const poolPeople =
      activeViewId === "pool" ? (loading ? null : people) : poolPeopleCache.get("pool") ?? null;
    if (!poolPeople) return counts;
    const now = Date.now();
    for (const view of tableViews.views) {
      const rules =
        view.id === tableViews.activeViewId ? smartRules : view.settings.smartRules;
      if (!rules) continue;
      counts.set(
        view.id,
        poolPeople.filter((row) => poolRowMatchesSmartRules(row, rules, now)).length
      );
    }
    return counts;
  }, [activeViewId, loading, people, smartRules, tableViews.activeViewId, tableViews.views]);

  const filterCount = countActivePoolFilters(filters);
  const sortActive = sortField !== "import_order" || sortOrder !== "asc";
  const sortOrderLabels = poolSortOrderLabels(sortField);

  /** Click a heading to sort by it, again to turn it round, a third time for the list's usual order. */
  function sortByHeading(field: PoolSortField) {
    const start = poolSortStartOrder(field);
    if (sortField !== field) {
      setSortField(field);
      setSortOrder(start);
    } else if (sortOrder === start) {
      setSortOrder(start === "asc" ? "desc" : "asc");
    } else {
      const usual = smartTemplateSort(smartTemplate);
      setSortField(usual?.sortField ?? "import_order");
      setSortOrder(usual?.sortOrder ?? "asc");
    }
  }
  const activeCampaigns = campaigns.filter(
    (campaign) =>
      campaign.status !== "archived" &&
      !isMagnetPlaybookId(campaign.source_playbook_id)
  );
  const filterCampaigns = activeCampaigns.map((campaign) => ({
    id: campaign.id,
    name: campaign.name,
  }));
  const campaignById = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  /** Names of the campaigns this person is in, archived ones last. */
  const rowCampaignNames = (row: PoolPerson) =>
    (row.campaign_ids ?? [])
      .map((id) => campaignById.get(id))
      .filter((campaign): campaign is CampaignOption => Boolean(campaign))
      .sort(
        (a, b) =>
          Number(a.status === "archived") - Number(b.status === "archived")
      )
      .map((campaign) => campaign.name);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const allMatchingSelected =
    displayPeople.length > 0 &&
    selectedIds.length === displayPeople.length &&
    displayPeople.every((row) => selectedIds.includes(row.id));

  const selectedPeople = useMemo(
    () => people.filter((row) => selectedIds.includes(row.id)),
    [people, selectedIds]
  );
  const campaignableSelected = useMemo(
    () => selectedPeople.filter((row) => row.campaignable),
    [selectedPeople]
  );
  const hasEmailCampaign = useMemo(
    () => activeCampaigns.some((campaign) => campaign.channel === "email"),
    [activeCampaigns]
  );
  const hasLinkedInCampaign = useMemo(
    () =>
      activeCampaigns.some(
        (campaign) => !campaign.channel || campaign.channel === "linkedin"
      ),
    [activeCampaigns]
  );
  const addCampaignHint = useMemo(() => {
    if (campaignableSelected.length > 0) return null;
    if (selectedPeople.some((row) => row.canFindPerson) && hasLinkedInCampaign) {
      return "LinkedIn campaigns need a personal profile. Find person first — or add to an email campaign if they have an email.";
    }
    if (hasEmailCampaign && !hasLinkedInCampaign) {
      return "Email campaigns need an email address on the lead.";
    }
    return "Pick people with a LinkedIn profile, email, or phone, then choose a matching campaign.";
  }, [
    campaignableSelected.length,
    hasEmailCampaign,
    hasLinkedInCampaign,
    selectedPeople,
  ]);
  const findPersonSelected = useMemo(
    () => selectedPeople.filter((row) => row.canFindPerson),
    [selectedPeople]
  );
  const selectedCount = selectedIds.length;
  /** Who Check fit covers: the people ticked, or everyone the table shows. */
  const checkFitRows = useMemo(() => {
    if (!selectedIds.length) return filtered;
    // Everyone ticked, even if a search now hides some of them.
    const picked = new Set(selectedIds);
    return people.filter((row) => picked.has(row.id));
  }, [filtered, people, selectedIds]);
  const selectedCommonTags = useMemo(() => {
    if (!selectedPeople.length) return [] as string[];
    let common = normalizeProspectTags(selectedPeople[0]?.tags);
    for (let i = 1; i < selectedPeople.length; i += 1) {
      const have = new Set(
        normalizeProspectTags(selectedPeople[i]?.tags).map((tag) =>
          tag.toLowerCase()
        )
      );
      common = common.filter((tag) => have.has(tag.toLowerCase()));
    }
    return common;
  }, [selectedPeople]);
  const poolTagCatalog = useMemo(
    () =>
      mergeProspectTagCatalog(
        DEFAULT_PROSPECT_TAGS,
        extraTagCatalog,
        ...people.map((row) => row.tags ?? [])
      ),
    [extraTagCatalog, people]
  );
  const tagFilterOptions = useMemo(
    () => sortProspectTagCatalog(poolTagCatalog, []),
    [poolTagCatalog]
  );

  useEffect(() => {
    if (selectedCount === 0) {
      setTagsMenuOpen(false);
      setListMenuOpen(null);
    }
  }, [selectedCount]);
  useEffect(() => {
    if (tagsMenuOpen) setTagsRowId(null);
  }, [tagsMenuOpen]);
  const findPersonCount = Math.min(
    GOOGLE_MAPS_FIND_PERSON_MAX,
    findPersonSelected.length
  );
  const findPersonBusy = Boolean(findPersonJobId);
  const actionBusy = busy || findPersonBusy;

  const campaignMenuPeople = useMemo(() => {
    if (!campaignMenu) return [];
    if (campaignMenu.kind === "bulk") return campaignableSelected;
    const row = people.find((person) => person.id === campaignMenu.id);
    return row ? [row] : [];
  }, [campaignMenu, campaignableSelected, people]);

  useEffect(() => {
    if (campaignMenu?.kind !== "bulk") return;
    if (!selectedIds.length || campaignableSelected.length === 0) {
      setCampaignMenu(null);
    }
  }, [campaignMenu?.kind, campaignableSelected.length, selectedIds.length]);

  useLayoutEffect(() => {
    if (campaignMenu?.kind !== "row") {
      setRowCampaignMenuPos(null);
      return;
    }
    const rowId = campaignMenu.id;
    function updatePosition() {
      const rect = rowCampaignBtnRefs.current.get(rowId)?.getBoundingClientRect();
      if (!rect) return;
      const left = Math.min(
        Math.max(8, rect.left),
        window.innerWidth - CAMPAIGN_PICKER_WIDTH - 8
      );
      setRowCampaignMenuPos({ top: rect.bottom + 4, left });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [campaignMenu]);

  useEffect(() => {
    setPageSize(readStoredTablePageSize(POOL_PAGE_SIZE_STORAGE_KEY));
  }, []);

  useEffect(() => {
    storeTablePageSize(POOL_PAGE_SIZE_STORAGE_KEY, pageSize);
  }, [pageSize]);

  useEffect(() => {
    if (menu !== "filter") setFilterSection(null);
  }, [menu]);

  useEffect(() => {
    setPage(1);
  }, [query, filters, picks, activeSmartRules, sortField, sortOrder, groupFieldsKey]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);


  /** Tick or untick one person. With Shift, tick everyone from the last one ticked to here. */
  function toggleId(id: string, shiftKey = false, groupKey?: string) {
    const anchor = selectAnchorRef.current;
    selectAnchorRef.current = { id, groupKey };
    if (shiftKey && anchor && selectedIdSet.has(anchor.id)) {
      // Rows in the order shown, on every page. Someone can be in two groups, so match the group too.
      const rows: { id: string; groupKey?: string }[] = groupedItems
        ? groupedItems.flatMap((item) =>
            item.type === "row"
              ? [{ id: item.row.id, groupKey: item.section.key }]
              : []
          )
        : displayPeople.map((row) => ({ id: row.id }));
      const from = rows.findIndex(
        (row) => row.id === anchor.id && row.groupKey === anchor.groupKey
      );
      const to = rows.findIndex(
        (row) => row.id === id && row.groupKey === groupKey
      );
      if (from !== -1 && to !== -1) {
        const range = rows
          .slice(Math.min(from, to), Math.max(from, to) + 1)
          .map((row) => row.id);
        setSelectedIds((prev) => [...new Set([...prev, ...range])]);
        return;
      }
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAllVisible() {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
      return;
    }
    setSelectedIds((prev) => [...new Set([...prev, ...pageIds])]);
  }

  /** Create a campaign from the picker, then add the same people to it. */
  async function createCampaignAndAdd(
    name: string,
    channel: NewCampaignChannel,
    personIds?: string[]
  ) {
    if (!onCreateCampaign) return;
    setBusy(true);
    setError(null);
    let campaign: CampaignOption;
    try {
      campaign = await onCreateCampaign(name, channel);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the campaign.");
      setBusy(false);
      return;
    }
    setBusy(false);
    await addToCampaign(campaign.id, personIds, {
      ...campaign,
      channel: campaign.channel ?? channel,
    });
  }

  async function addToCampaign(
    campaignId: string,
    personIds?: string[],
    created?: CampaignOption
  ) {
    if (!listId) return;
    const campaign =
      created ?? activeCampaigns.find((row) => row.id === campaignId);
    const sourcePeople = personIds?.length
      ? people.filter((row) => personIds.includes(row.id))
      : selectedPeople;
    // Enrol in the order on screen: campaigns contact people in the order added.
    const onScreen = new Map(displayPeople.map((row, i) => [row.id, i]));
    const itemIds = sourcePeople
      .slice()
      .sort(
        (a, b) =>
          (onScreen.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (onScreen.get(b.id) ?? Number.MAX_SAFE_INTEGER)
      )
      .filter((row) =>
        poolRowFitsCampaignChannel(row, campaign?.channel ?? "linkedin")
      )
      .map((row) => row.id);
    if (!itemIds.length) {
      setError(
        campaign?.channel === "email"
          ? "None of the selected people have an email address."
          : "None of the selected people have a LinkedIn profile."
      );
      return;
    }
    const campaignName = campaign?.name?.trim() || "the campaign";
    const total = itemIds.length;
    let added = 0;
    let skipped = 0;
    let badFit = 0;
    let bcaMembers = 0;
    setBusy(true);
    setError(null);
    setHeldNotice(null);
    setAddProgress({ done: 0, total });
    setNotice(
      `Adding ${total.toLocaleString()} ${total === 1 ? "person" : "people"} to ${campaignName}…`
    );
    setCampaignMenu(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      for (let i = 0; i < itemIds.length; i += 250) {
        const chunk = itemIds.slice(i, i + 250);
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(listId)}/add-to-campaign`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ campaign_id: campaignId, item_ids: chunk }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          added?: number;
          skipped?: number;
          badFit?: number;
          bcaMembers?: number;
        };
        if (!res.ok) throw new Error(body.error || "Could not add to campaign.");
        added += Number(body.added ?? 0);
        skipped += Number(body.skipped ?? 0);
        badFit += Number(body.badFit ?? 0);
        bcaMembers += Number(body.bcaMembers ?? 0);
        const done = Math.min(i + chunk.length, total);
        setAddProgress({ done, total });
        if (done < total) {
          setNotice(
            `Adding to ${campaignName}… ${done.toLocaleString()} of ${total.toLocaleString()}`
          );
        }
      }
      const addedLabel = `${added.toLocaleString()} ${added === 1 ? "person" : "people"}`;
      const already = Math.max(0, skipped - badFit - bcaMembers);
      const result = [
        `Added ${addedLabel} to ${campaignName}.`,
        already ? `${already.toLocaleString()} ${already === 1 ? "was" : "were"} already in it.` : "",
        badFit ? `${badFit.toLocaleString()} left out as Bad fit.` : "",
        bcaMembers ? `${bcaMembersLeftOut(bcaMembers)}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
      setHeldNotice(result);
      setNotice(result);
      if (!personIds?.length) setSelectedIds([]);
      // Don't block the UI on list refresh — basket write already succeeded.
      void reloadPeople();
    } catch (err) {
      setNotice(null);
      setHeldNotice(null);
      const message =
        err instanceof Error ? err.message : "Could not add to campaign.";
      setError(
        added > 0
          ? `${message} ${added.toLocaleString()} ${added === 1 ? "was" : "were"} added before it stopped.`
          : message
      );
    } finally {
      setAddProgress(null);
      setBusy(false);
    }
  }

  async function pollMapsJob(jobId: string) {
    for (let i = 0; i < 90; i += 1) {
      let headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      let res = await fetch(
        `/api/coach/google-maps-import/${encodeURIComponent(jobId)}`,
        { headers }
      );
      if (res.status === 401) {
        headers = await getAuthHeaders();
        if (!headers) throw new Error("Sign in required.");
        res = await fetch(
          `/api/coach/google-maps-import/${encodeURIComponent(jobId)}`,
          { headers }
        );
      }
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        status?: string;
        peopleFound?: number;
      };
      if (res.status === 401 || res.status === 502) {
        await new Promise((resolve) => window.setTimeout(resolve, 2000));
        continue;
      }
      if (!res.ok) throw new Error(body.error || "Find person failed.");
      if (body.status === "succeeded") {
        return Math.max(0, Number(body.peopleFound ?? 0));
      }
      if (body.status === "failed") {
        throw new Error(body.error || "Find person failed.");
      }
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
    }
    throw new Error("Find person is still running. Refresh the pool in a minute.");
  }

  async function findPerson(itemIds: string[]) {
    const ids = [...new Set(itemIds)].slice(0, GOOGLE_MAPS_FIND_PERSON_MAX);
    if (!ids.length) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/google-maps-import/find-person", {
        method: "POST",
        headers,
        body: JSON.stringify({ item_ids: ids }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        jobId?: string;
      };
      if (!res.ok) throw new Error(body.error || "Find person failed.");
      if (!body.jobId) throw new Error("Find person started but no job id was returned.");
      setFindPersonJobId(body.jobId);
      setNotice(
        `Finding people for ${ids.length.toLocaleString()} ${
          ids.length === 1 ? "business" : "businesses"
        }…`
      );
      const found = await pollMapsJob(body.jobId);
      setNotice(
        found
          ? `Found ${found.toLocaleString()} ${found === 1 ? "person" : "people"}.`
          : "No people found on those listings yet."
      );
      await reloadPeople();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Find person failed.");
    } finally {
      setFindPersonJobId(null);
      setBusy(false);
    }
  }

  const onBlacklist = Boolean(blacklistList && activeViewId === blacklistList.id);

  /** Off the Blacklist and back on All, so campaigns can take them again (job 455). */
  async function takeOffBlacklist(ids: string[] = selectedIds) {
    if (!blacklistList || !ids.length) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      for (let i = 0; i < ids.length; i += 250) {
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(blacklistList.id)}/items`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ action: "take_off_blacklist", item_ids: ids.slice(i, i + 250) }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
        if (!res.ok) throw new Error(body.error || "Could not take them off the Blacklist.");
        if (body.warning) setError(`Off the Blacklist, but not back on All: ${body.warning}`);
      }
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      // Gone at once; the full reload takes a few seconds.
      setPeople((prev) => prev.filter((row) => !ids.includes(row.id)));
      setBlacklistList((prev) => (prev ? { ...prev, count: Math.max(0, prev.count - ids.length) } : prev));
      poolPeopleCache.clear();
      await Promise.all([load({ soft: true, keep: true }), loadImportLists()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not take them off the Blacklist.");
    } finally {
      setBusy(false);
    }
  }

  async function blacklistSelected(ids: string[] = selectedIds) {
    if (!listId || !ids.length) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      // The server takes 250 at a time, like Remove (3 Dec).
      for (let i = 0; i < ids.length; i += 250) {
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "move_to_blacklist",
              item_ids: ids.slice(i, i + 250),
            }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(body.error || "Could not blacklist.");
      }
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      await reloadPeople();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not blacklist.");
    } finally {
      setBusy(false);
    }
  }

  /** Add to Pipeline (job 462): the ticked people land on Pipeline at the stage picked. */
  async function addSelectedToPipeline(stage: PipelineAddStage) {
    if (!listId || !selectedIds.length) return;
    if (selectedIds.length > MAX_PIPELINE_ADD) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "add_to_pipeline",
            item_ids: selectedIds,
            stage,
          }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        added?: number;
        already?: number;
        skipped?: number;
      };
      if (!res.ok) throw new Error(body.error || "Could not add them to Pipeline.");
      setListMenuOpen(null);
      setNotice(
        pipelineAddNotice(stage, {
          added: body.added ?? 0,
          already: body.already ?? 0,
          skipped: body.skipped ?? 0,
        })
      );
      await reloadPeople();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add them to Pipeline.");
    } finally {
      setBusy(false);
    }
  }

  /** Fit (job 278): set Good, OK or Bad, clear it, Blacklist, or ask Ava to check. */
  async function applyFit(ids: string[], pick: FitPick) {
    if (!listId || !ids.length) return;
    if (pick === "blacklist") {
      await blacklistSelected(ids);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
        {
          method: "POST",
          headers,
          body: JSON.stringify(
            pick === "check"
              ? { action: "check_fit", item_ids: ids }
              : { action: "set_fit", item_ids: ids, fit: pick === "clear" ? null : pick }
          ),
        }
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string; labelled?: number };
      if (!res.ok) throw new Error(body.error || "Could not change their fit.");
      // One person, from their row's Fit menu: the usual check, no questions.
      if (pick === "check") {
        setNotice(body.labelled ? "Ava checked them." : "Ava couldn't tell. Set it yourself, or use Check fit to tell her what to look for.");
        await reloadPeople();
        return;
      }
      const fit = pick === "clear" ? null : pick;
      const by = fit ? ("person" as const) : null;
      const patch = (row: PoolPerson) =>
        ids.includes(row.id) ? { ...row, fit, fit_by: by, fit_why: null } : row;
      setPeople((prev) => prev.map(patch));
      const cached = poolPeopleCache.get(activeViewId);
      if (cached) poolPeopleCache.set(activeViewId, cached.map(patch));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change their fit.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    if (!listId || !selectedIds.length) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      // The server takes 250 at a time (3 Dec: a 745 selection only lost 250).
      for (let i = 0; i < selectedIds.length; i += 250) {
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
          {
            method: "DELETE",
            headers,
            body: JSON.stringify({ item_ids: selectedIds.slice(i, i + 250) }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(body.error || "Could not delete.");
      }
      setSelectedIds([]);
      await reloadPeople();
      await loadImportLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSelectedFromList(targetListId?: string) {
    if (!listId || !selectedIds.length) return;
    const onNamedList = activeViewId !== "pool";
    const listToRemoveFrom = onNamedList ? activeViewId : targetListId;
    if (!listToRemoveFrom) return;

    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");

      if (onNamedList && listToRemoveFrom === activeViewId) {
        // The server takes 250 at a time (3 Dec: a 745 selection only lost 250).
        for (let i = 0; i < selectedIds.length; i += 250) {
          const res = await fetch(
            `/api/coach/lead-lists/${encodeURIComponent(listToRemoveFrom)}/items`,
            {
              method: "DELETE",
              headers,
              body: JSON.stringify({ item_ids: selectedIds.slice(i, i + 250) }),
            }
          );
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) throw new Error(body.error || "Could not remove from list.");
        }
        const count = selectedIds.length;
        setSelectedIds([]);
        setListMenuOpen(null);
        setNotice(
          `Removed ${count.toLocaleString()} from this list. They stay in the pool.`
        );
        await reloadPeople();
        await loadImportLists();
        return;
      }

      let removed = 0;
      for (let i = 0; i < selectedIds.length; i += 250) {
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "remove_from_list",
              item_ids: selectedIds.slice(i, i + 250),
              target_list_id: listToRemoveFrom,
            }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          removed?: number;
        };
        if (!res.ok) throw new Error(body.error || "Could not remove from list.");
        removed += body.removed ?? 0;
      }
      const targetName =
        importLists.find((list) => list.id === listToRemoveFrom)?.name ||
        "list";
      setListMenuOpen(null);
      setNotice(
        removed > 0
          ? `Removed ${removed.toLocaleString()} from “${targetName}”. They stay in the pool.`
          : `None of the selected people were on “${targetName}”.`
      );
      await loadImportLists();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not remove from list."
      );
    } finally {
      setBusy(false);
    }
  }

  async function addSelectedToList(opts: {
    targetListId?: string;
    name?: string;
  }) {
    if (!listId || !selectedIds.length) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "copy_to_list",
            item_ids: selectedIds,
            target_list_id: opts.targetListId,
            name: opts.name,
          }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        added?: number;
        skipped?: number;
        leadList?: AudienceListSummary;
        targetListId?: string;
      };
      if (!res.ok) throw new Error(body.error || "Could not add to list.");
      const added = body.added ?? 0;
      const skipped = body.skipped ?? 0;
      const targetName =
        body.leadList?.name ||
        importLists.find((list) => list.id === body.targetListId)?.name ||
        "list";
      setListMenuOpen(null);
      setNewListName("");
      setNotice(
        skipped > 0
          ? `Added ${added.toLocaleString()} to “${targetName}” (${skipped.toLocaleString()} already there).`
          : `Added ${added.toLocaleString()} to “${targetName}”.`
      );
      await loadImportLists();
      if (body.leadList?.id) {
        setActiveViewId(body.leadList.id);
        setSelectedIds([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add to list.");
    } finally {
      setBusy(false);
    }
  }

  async function addMatchingToList(opts: {
    targetListId?: string;
    name?: string;
  }) {
    if (!listId || loadingMore) return;
    const itemIds = filtered.map((row) => row.id);
    if (!itemIds.length) return;
    setBusy(true);
    setError(null);
    let added = 0;
    let skipped = 0;
    let targetListId = opts.targetListId;
    let createdName: string | null = null;
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const batchSize = 2_000;
      for (let i = 0; i < itemIds.length; i += batchSize) {
        const res = await fetch(
          `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "copy_to_list",
              item_ids: itemIds.slice(i, i + batchSize),
              target_list_id: targetListId,
              name: targetListId ? undefined : opts.name,
            }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          added?: number;
          skipped?: number;
          leadList?: AudienceListSummary;
          targetListId?: string;
        };
        if (!res.ok) throw new Error(body.error || "Could not add to list.");
        added += body.added ?? 0;
        skipped += body.skipped ?? 0;
        if (body.targetListId) targetListId = body.targetListId;
        if (body.leadList?.name) createdName = body.leadList.name;
      }
      const targetName =
        createdName ||
        importLists.find((list) => list.id === targetListId)?.name ||
        "list";
      setMatchListName("");
      setMatchMenuOpen(false);
      setNotice(
        skipped > 0
          ? `Added ${added.toLocaleString()} to “${targetName}” (${skipped.toLocaleString()} already there).`
          : `Added ${added.toLocaleString()} to “${targetName}”.`
      );
      await loadImportLists();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add to list."
      );
    } finally {
      setBusy(false);
    }
  }

  async function updatePoolItemTags(
    itemIds: string[],
    add: string[],
    remove: string[]
  ) {
    if (!listId || !itemIds.length) return;
    if (!add.length && !remove.length) return;

    setTagsBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(listId)}/items`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "update_tags",
            item_ids: itemIds,
            add,
            remove,
          }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        items?: Array<{ id: string; tags: string[] }>;
      };
      if (!res.ok) throw new Error(body.error || "Could not update tags.");
      const byId = new Map(
        (body.items ?? []).map((item) => [item.id, item.tags] as const)
      );
      setPeople((prev) =>
        prev.map((row) => {
          const tags = byId.get(row.id);
          return tags ? { ...row, tags } : row;
        })
      );
      const cached = poolPeopleCache.get(activeViewId);
      if (cached) {
        poolPeopleCache.set(
          activeViewId,
          cached.map((row) => {
            const tags = byId.get(row.id);
            return tags ? { ...row, tags } : row;
          })
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update tags.");
      throw err;
    } finally {
      setTagsBusy(false);
    }
  }

  async function applySelectedTags(nextCommonTags: string[]) {
    const prevKeys = new Set(
      selectedCommonTags.map((tag) => tag.toLowerCase())
    );
    const nextKeys = new Set(
      nextCommonTags.map((tag) => tag.toLowerCase())
    );
    const add = nextCommonTags.filter(
      (tag) => !prevKeys.has(tag.toLowerCase())
    );
    const remove = selectedCommonTags.filter(
      (tag) => !nextKeys.has(tag.toLowerCase())
    );
    await updatePoolItemTags(selectedIds, add, remove);
  }

  async function applyRowTags(row: PoolPerson, nextTags: string[]) {
    const prev = normalizeProspectTags(row.tags);
    const next = normalizeProspectTags(nextTags);
    const prevKeys = new Set(prev.map((tag) => tag.toLowerCase()));
    const nextKeys = new Set(next.map((tag) => tag.toLowerCase()));
    const add = next.filter((tag) => !prevKeys.has(tag.toLowerCase()));
    const remove = prev.filter((tag) => !nextKeys.has(tag.toLowerCase()));
    await updatePoolItemTags([row.id], add, remove);
  }

  async function addTagFromFilter() {
    const tag = normalizeProspectTag(newTagDraft);
    if (!tag) return;
    setExtraTagCatalog((prev) => mergeProspectTagCatalog(prev, [tag]));
    setNewTagDraft("");
    if (selectedIds.length) {
      await updatePoolItemTags(selectedIds, [tag], []);
    }
  }

  async function deleteImportList(id: string) {
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(id)}`,
        { method: "DELETE", headers }
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || "Could not delete list.");
      if (activeViewId === id) setActiveViewId("pool");
      setNotice("List deleted. People stay in the pool.");
      await loadImportLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete list.");
    } finally {
      setBusy(false);
    }
  }

  /** The coach opened a list BCA released (job 322): it stops showing New. */
  async function markListSeen(id: string) {
    // Opening the tab reloads the lists, which can land before this save, so they skip New for it too.
    seenListIds.current.add(id);
    setImportLists((current) => current.map((list) => (list.id === id ? { ...list, bca_new: false } : list)));
    const headers = await getAuthHeaders();
    if (!headers) return;
    await fetch(`/api/coach/lead-lists/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ seen: true }),
    }).catch(() => null);
  }

  async function renameImportList(id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || "Could not rename list.");
      await loadImportLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename list.");
    } finally {
      setBusy(false);
    }
  }

  async function createEmptyPoolList(name: string) {
    const trimmed = name.trim().slice(0, 120);
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/lead-lists", {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: trimmed,
          filters: { from_pool_import: true },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        leadList?: AudienceListSummary;
      };
      if (!res.ok) throw new Error(body.error || "Could not create list.");
      const created = body.leadList;
      if (!created?.id) throw new Error("Could not create list.");
      setAddingList(false);
      setNewTabListName("");
      setImportLists((prev) => {
        if (prev.some((list) => list.id === created.id)) return prev;
        return [...prev, created].slice(-12);
      });
      setActiveViewId(created.id);
      await loadImportLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create list.");
    } finally {
      setBusy(false);
    }
  }

  /** A tab that fills itself from rules (job 301). Opens the rules straight away. */
  async function createSmartList(name: string, rules?: PoolSmartRules, template?: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setAddingList(false);
    setNewTabListName("");
    setNewListKind("list");
    setActiveViewId("pool");
    await tableViews.addViewWithSettings(trimmed, {
      ...createDefaultPoolTableViewSettings(),
      ...smartTemplateSort(template),
      grouping: smartTemplateGrouping(template) ?? defaultPoolGrouping(),
      columnVisibility,
      columnOrder,
      smartRules: rules ?? createEmptySmartRules(),
      smartTemplate: template ?? null,
    });
    setRulesPanelOpen(true);
  }

  async function duplicateImportList(id: string) {
    setBusy(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/lead-lists/${encodeURIComponent(id)}`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "duplicate" }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        leadList?: AudienceListSummary;
      };
      if (!res.ok) throw new Error(body.error || "Could not duplicate list.");
      if (body.leadList?.id) {
        setActiveViewId(body.leadList.id);
        setNotice(`Duplicated as “${body.leadList.name}”.`);
      }
      await loadImportLists();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not duplicate list."
      );
    } finally {
      setBusy(false);
    }
  }

  function handleExport(mode: "shown" | "all", scope: CsvExportScope) {
    const keys =
      mode === "shown"
        ? shownColumnOptions.map((option) => option.key)
        : columnOrder.filter((key) => columnVisibility[key]);
    const tableKeys = keys.filter((key) => key !== "contact_info");
    const exportKeys: Array<"email" | "phone" | PoolColumnKey> = [
      ...(tableKeys.includes("company") ? [] : (["company"] as const)),
      "email",
      "phone",
      ...tableKeys,
    ];
    const header = ["Name", ...exportKeys.map((key) => {
      if (key === "email") return "Email";
      if (key === "phone") return "Phone";
      const option = POOL_TABLE_COLUMN_OPTIONS.find((item) => item.key === key);
      return option?.label ?? key;
    })];
    const exportRows =
      scope === "selected" && selectedPeople.length > 0
        ? selectedPeople
        : filtered;
    const rows = exportRows.map((row) => {
      const cells = [poolDisplayName(row) || row.full_name];
      for (const key of exportKeys) {
        if (key === "title") cells.push(row.job_title ?? "");
        else if (key === "company") cells.push(row.company ?? "");
        else if (key === "source") cells.push(poolSourceLabel(row.source));
        else if (key === "campaign") {
          cells.push(row.in_campaign ? "In campaign" : "Not in campaign");
        } else if (key === "status") {
          cells.push(poolOutreachStatusLabel(row.outreach_status ?? "none"));
        } else if (key === "created_at") {
          cells.push(row.created_at ? formatShortDate(row.created_at) : "");
        } else if (key === "linkedin") cells.push(row.linkedin_url ?? "");
        else if (key === "email") cells.push(row.email ?? "");
        else if (key === "phone") cells.push(row.phone ?? "");
        else if (key === "website") cells.push(row.website ?? "");
        else if (key === "address") cells.push(row.address ?? "");
        else if (key === "headcount") cells.push(row.team_size ?? "");
        else if (key === "city") cells.push(row.city ?? "");
        else if (key === "postcode") cells.push(row.postcode ?? "");
        else if (key === "industry") cells.push(row.industry ?? "");
        else if (key === "tags") cells.push((row.tags ?? []).join("; "));
      }
      return cells;
    });
    const listName =
      activeViewId === "pool"
        ? "Pool"
        : importLists.find((list) => list.id === activeViewId)?.name?.trim() ||
          "Pool";
    const safeName =
      listName.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() ||
      "Pool";
    downloadCsv(`${safeName}.csv`, [header, ...rows]);
  }

  function openPoolPerson(row: PoolPerson) {
    if (busy) return;
    if (row.contact_id) {
      prefetchProspectOpen(row.contact_id, impersonatingCoachId);
      warmPoolPerson(
        row,
        isAdmin,
        (href) => router.prefetch(href),
        impersonatingCoachId
      );
      router.push(poolPersonHref(row.contact_id, isAdmin));
      return;
    }
    if (!row.linkedin_url && !row.email && !row.phone) {
      setError(
        "Add a LinkedIn profile, email, or phone before opening this person."
      );
      return;
    }
    stashPendingPoolPerson({
      id: row.id,
      full_name: poolDisplayName(row) || row.full_name,
      job_title: row.job_title,
      company: row.company,
      email: row.email,
      phone: row.phone,
      linkedin_url: row.linkedin_url,
      website: row.website,
      tags: row.tags,
    });
    void requestPoolPersonOpen(row.id, impersonatingCoachId);
    router.push(poolOpenHref(row.id, isAdmin));
  }

  const renderRows = (rows: PoolPerson[], groupKey?: string) =>
    rows.map((row) => {
      const displayName = poolDisplayName(row) || row.full_name;
      const leadCompany = columnVisibility.company
        ? null
        : poolLeadCompany(row);
      const website = columnVisibility.website ? null : row.website;
      const canOpen = Boolean(row.linkedin_url || row.email || row.phone);
      return (
      <tr
        key={row.id}
        className={`border-t border-slate-100 ${
          canOpen ? "hover:bg-slate-50/80" : "hover:bg-slate-50/40"
        }`}
        onPointerEnter={() =>
          warmPoolPerson(
            row,
            isAdmin,
            (href) => router.prefetch(href),
            impersonatingCoachId
          )
        }
      >
        <td
          className="overflow-hidden px-1 py-2.5 text-center"
          style={{
            width: TABLE_CHECKBOX_COL_WIDTH,
            maxWidth: TABLE_CHECKBOX_COL_WIDTH,
          }}
        >
          <input
            type="checkbox"
            checked={selectedIds.includes(row.id)}
            disabled={actionBusy}
            // Stops Shift-click highlighting the text in between.
            onMouseDown={(e) => {
              if (e.shiftKey) e.preventDefault();
            }}
            onChange={(e) =>
              toggleId(
                row.id,
                Boolean((e.nativeEvent as MouseEvent).shiftKey),
                groupKey
              )
            }
            aria-label={`Select ${displayName}`}
            className="rounded border-slate-300 text-[#0c5290]"
          />
        </td>
        <td className="overflow-hidden py-2.5 pl-1 pr-3">
          {/* The whole cell (photo, name, title, business) opens the card, not just the name. */}
          <LeadHoverCard
            className="flex min-w-0 items-center gap-3"
            load={loadLeadCard}
            person={{
              name: displayName,
              linkedinUrl: row.linkedin_url,
              website: row.website,
              role: row.job_title,
              company: row.company,
              location: row.location,
              industry: row.industry,
              teamSize: row.team_size,
              fit: row.fit
                ? { label: fitOption(row.fit).short, tone: fitOption(row.fit).tone, why: row.fit_why }
                : null,
            }}
          >
            <ProspectTableAvatar name={displayName} />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              {row.contact_id ? (
                <Link
                  href={poolPersonHref(row.contact_id, isAdmin)}
                  prefetch
                  className="min-w-0 truncate text-left text-sm font-medium text-[#0c5290] hover:underline"
                  title={`Open ${displayName}`}
                  onPointerDown={() => {
                    const contactId = row.contact_id;
                    if (contactId) prefetchProspectOpen(contactId, impersonatingCoachId);
                  }}
                >
                  {displayName}
                </Link>
              ) : (
                <button
                  type="button"
                  className={`min-w-0 truncate text-left text-sm font-medium ${
                    canOpen
                      ? "text-[#0c5290] hover:underline"
                      : "cursor-default text-slate-900"
                  }`}
                  title={
                    canOpen
                      ? `Open ${displayName}`
                      : "Add LinkedIn, email, or phone to open"
                  }
                  disabled={actionBusy || !canOpen}
                  onClick={() => openPoolPerson(row)}
                >
                  {displayName}
                </button>
              )}
              {row.bca_member ? (
                <span
                  className={badgeClass("blue", "shrink-0 self-center")}
                  title={
                    isAdmin && !impersonatingCoachId
                      ? "Another BCA coach."
                      : "Part of BCA, like you. Campaigns leave them out, but you can still message them yourself."
                  }
                >
                  BCA member
                </span>
              ) : null}
              <OtherCoachesIcon contact={otherCoachFor(row.linkedin_url)} />
              {!columnVisibility.linkedin ? (
                row.linkedin_url ? (
                  <a
                    href={row.linkedin_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 self-center opacity-50 grayscale transition hover:opacity-100 hover:grayscale-0"
                    title="Open LinkedIn"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <LinkedInSolidIcon className="h-3.5 w-3.5" />
                    <span className="sr-only">LinkedIn</span>
                  </a>
                ) : row.canFindPerson ? (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void findPerson([row.id])}
                    className="text-xs font-medium text-[#0c5290] hover:underline disabled:opacity-50"
                  >
                    Find on LinkedIn
                  </button>
                ) : null
              ) : null}
              {!columnVisibility.contact_info && row.email?.trim() ? (
                <a
                  href={`mailto:${row.email.trim()}`}
                  className="inline-flex shrink-0 self-center text-slate-400 transition hover:text-sky-700"
                  title={row.email.trim()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">Email {row.email.trim()}</span>
                </a>
              ) : null}
              {!columnVisibility.contact_info && row.phone?.trim()
                ? (() => {
                    const phoneLabel =
                      formatPhoneDisplay(row.phone.trim()) ?? row.phone.trim();
                    const telHref = phoneToTelHref(row.phone.trim());
                    const icon = (
                      <>
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        <span className="sr-only">Phone {phoneLabel}</span>
                      </>
                    );
                    return telHref ? (
                      <a
                        href={telHref}
                        className="inline-flex shrink-0 self-center text-slate-400 transition hover:text-sky-700"
                        title={phoneLabel}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {icon}
                      </a>
                    ) : (
                      <span
                        className="inline-flex shrink-0 self-center text-slate-400"
                        title={phoneLabel}
                      >
                        {icon}
                      </span>
                    );
                  })()
                : null}
              {row.linkedin_premium ? <PremiumMark /> : null}
              {row.open_profile ? (
                <span className="text-kicker font-medium uppercase text-sky-700">
                  Open profile
                </span>
              ) : null}
              </div>
              <ProspectLeadSubtitle
                jobTitle={columnVisibility.title ? null : row.job_title}
                businessName={leadCompany}
                companyWebsite={website}
              />
            </div>
          </LeadHoverCard>
        </td>
        {shownColumnOptions.map((option) => (
          <td key={option.key} className="overflow-hidden px-3 py-2.5 text-sm text-slate-700">
            {option.key === "fit" ? (
              <PoolFitCell
                fit={row.fit}
                why={row.fit_why}
                by={row.fit_by}
                blacklisted={row.blacklisted}
                disabled={actionBusy}
                onPick={(pick) => void applyFit([row.id], pick)}
              />
            ) : option.key === "contact_info" ? (
              <ContactInfoCell phone={row.phone} email={row.email} />
            ) : option.key === "title" ? (
              row.job_title || "—"
            ) : option.key === "company" ? (
              row.company || "—"
            ) : option.key === "source" ? (
              poolSourceLabel(row.source)
            ) : onBlacklist && (option.key === "campaign" || option.key === "tags") ? (
              // Blacklist is read-only: its one action is Take off Blacklist (job 455).
              <span className="text-slate-400">—</span>
            ) : option.key === "campaign" ? (
              row.in_campaign ? (
                <PoolCampaignNames names={rowCampaignNames(row)} />
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    ref={(node) => {
                      if (node) rowCampaignBtnRefs.current.set(row.id, node);
                      else rowCampaignBtnRefs.current.delete(row.id);
                    }}
                    disabled={
                      actionBusy ||
                      !row.campaignable ||
                      (activeCampaigns.length === 0 && !onCreateCampaign)
                    }
                    title={
                      !row.campaignable
                        ? "Needs a LinkedIn profile or email first"
                        : activeCampaigns.length === 0 && !onCreateCampaign
                          ? "Create a campaign first"
                          : "Add to campaign"
                    }
                    aria-label={`Add ${displayName} to campaign`}
                    aria-expanded={
                      campaignMenu?.kind === "row" &&
                      campaignMenu.id === row.id
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!row.campaignable) return;
                      setCampaignMenu((prev) =>
                        prev?.kind === "row" && prev.id === row.id
                          ? null
                          : { kind: "row", id: row.id }
                      );
                    }}
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40 ${
                      campaignMenu?.kind === "row" &&
                      campaignMenu.id === row.id
                        ? "bg-slate-800 text-white hover:bg-slate-700"
                        : "border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700"
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={
                      actionBusy ||
                      !row.campaignable ||
                      (activeCampaigns.length === 0 && !onCreateCampaign)
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!row.campaignable) return;
                      setCampaignMenu((prev) =>
                        prev?.kind === "row" && prev.id === row.id
                          ? null
                          : { kind: "row", id: row.id }
                      );
                    }}
                    className="text-caption font-medium text-slate-400 transition hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
              )
            ) : option.key === "status" ? (
              <PoolStatusCell status={row.outreach_status ?? "none"} at={row.outreach_status_at ?? null} />
            ) : option.key === "created_at" ? (
              row.created_at ? formatShortDate(row.created_at) : "—"
            ) : option.key === "website" ? (
              row.website && poolWebsiteHref(row.website) ? (
                <a
                  href={poolWebsiteHref(row.website) ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="block max-w-[12rem] truncate text-[#0c5290] hover:underline"
                  title={row.website}
                  onClick={(e) => e.stopPropagation()}
                >
                  {normalizePoolWebsite(row.website) ?? row.website}
                </a>
              ) : (
                "—"
              )
            ) : option.key === "address" ? (
              row.address ? (
                <span className="block max-w-[16rem] truncate" title={row.address}>
                  {row.address}
                </span>
              ) : (
                "—"
              )
            ) : option.key === "headcount" ? (
              row.team_size || "—"
            ) : option.key === "city" ? (
              row.city ? (
                <span className="block max-w-[10rem] truncate" title={row.location ?? row.city}>
                  {row.city}
                </span>
              ) : (
                "—"
              )
            ) : option.key === "postcode" ? (
              row.postcode || "—"
            ) : option.key === "industry" ? (
              row.industry ? (
                <span className="block max-w-[10rem] truncate" title={row.industry}>
                  {row.industry}
                </span>
              ) : (
                "—"
              )
            ) : option.key === "linkedin" ? (
              row.linkedin_url ? (
                <a
                  href={row.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex opacity-50 grayscale transition hover:opacity-100 hover:grayscale-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <LinkedInSolidIcon className="h-4 w-4" />
                  <span className="sr-only">LinkedIn</span>
                </a>
              ) : row.canFindPerson ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void findPerson([row.id])}
                  className="text-xs font-medium text-[#0c5290] hover:underline disabled:opacity-50"
                >
                  Find
                </button>
              ) : (
                "—"
              )
            ) : option.key === "tags" ? (
              <ProspectTagsPopover
                open={tagsRowId === row.id}
                tags={row.tags ?? []}
                catalog={poolTagCatalog}
                saving={tagsBusy}
                onClose={() => setTagsRowId(null)}
                onChange={(next) => applyRowTags(row, next)}
              >
                <div className="flex max-w-[10.5rem] flex-wrap items-center gap-1">
                  {(row.tags ?? []).slice(0, 3).map((tag) => (
                    <ProspectTagChip
                      key={tag}
                      tag={tag}
                      title={tag}
                      disabled={actionBusy || tagsBusy}
                      onRemove={() => {
                        // A failed save already shows in the page's error line.
                        applyRowTags(
                          row,
                          (row.tags ?? []).filter((item) => item !== tag)
                        ).catch(() => undefined);
                      }}
                    />
                  ))}
                  <button
                    type="button"
                    disabled={actionBusy}
                    title={row.tags?.length ? "Add or edit tags" : "Add a tag"}
                    aria-label={`Edit tags for ${displayName}`}
                    aria-expanded={tagsRowId === row.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setTagsMenuOpen(false);
                      setCampaignMenu(null);
                      setTagsRowId((id) => (id === row.id ? null : row.id));
                    }}
                    className={`inline-flex h-5 min-w-5 items-center justify-center gap-0.5 rounded-full px-1 text-xs font-medium tabular-nums text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50 ${
                      row.tags?.length ? "" : "-ml-1"
                    }`}
                  >
                    {(row.tags?.length ?? 0) > 3 ? (
                      <span>{row.tags.length - 3} more</span>
                    ) : null}
                    <Plus className="h-3 w-3" strokeWidth={2.25} aria-hidden />
                    {row.tags?.length ? null : "Add"}
                  </button>
                </div>
              </ProspectTagsPopover>
            ) : null}
          </td>
        ))}
      </tr>
      );
    });

  /** The tab on screen, as Ava is told it. */
  const openListName =
    (activeViewId === "pool"
      ? tableViews.views.find((view) => view.id === tableViews.activeViewId)?.name
      : importLists.find((list) => list.id === activeViewId)?.name
    )?.trim() || "Contacts";

  const activeSmartView =
    activeSmartRules && rulesPanelOpen
      ? tableViews.views.find((view) => view.id === tableViews.activeViewId) ?? null
      : null;

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4">
      {activeSmartView && activeSmartRules ? (
        <SmartListRulesPanel
          name={activeSmartView.name}
          rules={activeSmartRules}
          onChange={setSmartRules}
          onClose={() => setRulesPanelOpen(false)}
          matchCount={smartListCounts.get(activeSmartView.id) ?? 0}
          totalCount={people.length}
          loading={loading}
          tagOptions={tagFilterOptions}
          campaigns={activeCampaigns.map((campaign) => ({
            id: campaign.id,
            name: campaign.name,
          }))}
          sourceOptions={sourceOptions}
        />
      ) : null}
      {fitCheckOpen && listId ? (
        <FitCheck
          rows={checkFitRows}
          listId={listId}
          headers={getAuthHeaders}
          loadCard={loadLeadCard}
          onCalled={patchPoolRow}
          onClose={(resorted) => {
            setFitCheckOpen(false);
            if (resorted) setNotice("Ava is re-sorting the rest of this list the way you did. Fit updates in a few minutes.");
          }}
        />
      ) : null}
      <div ref={toolbarRef} data-tour="pool-toolbar" className="shrink-0">
        <ProspectsPipelineToolbar
          search={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search pool…"
          menu={menu}
          onMenuChange={setMenu}
          filterCount={filterCount}
          filterMenu={
            <PoolFilterMenu
              filters={filters}
              onChange={updateFilters}
              tagOptions={tagFilterOptions}
              sourceOptions={sourceOptions}
              campaigns={filterCampaigns}
              showStatus
              section={filterSection}
              onSectionChange={setFilterSection}
            />
          }
          sortActive={sortActive}
          sortMenu={
            <div role="menu" className={DROPDOWN}>
              <label className="block text-xs font-medium text-slate-600">
                Sort by
                <select
                  className={fieldClass("select", "small", "mt-1")}
                  value={sortField}
                  onChange={(e) => {
                    const field = e.target.value as PoolSortField;
                    setSortField(field);
                    setSortOrder(poolSortStartOrder(field));
                  }}
                >
                  {POOL_SORT_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mt-3 block text-xs font-medium text-slate-600">
                Order
                <select
                  className={fieldClass("select", "small", "mt-1")}
                  value={sortOrder}
                  onChange={(e) =>
                    setSortOrder(e.target.value as typeof sortOrder)
                  }
                >
                  <option value="asc">{sortOrderLabels.asc}</option>
                  <option value="desc">{sortOrderLabels.desc}</option>
                </select>
              </label>
            </div>
          }
          groupActive={Boolean(groupField)}
          groupMenu={
            <div
              role="menu"
              className="absolute left-0 z-[90] mt-1 w-64 rounded-md border border-slate-200 bg-white py-2 shadow-lg"
            >
              <div className="px-3 pb-1 text-xs font-medium text-slate-600">
                Order
                <div className="mt-1 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-0.5">
                  {(
                    [
                      { key: "asc", label: poolGroupOrderLabels(groupField).asc },
                      { key: "desc", label: poolGroupOrderLabels(groupField).desc },
                    ] as const
                  ).map((option) => {
                    const active =
                      option.key === "desc"
                        ? grouping.order === "desc"
                        : grouping.order !== "desc";
                    return (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={active}
                        className={`rounded px-2 py-1 text-xs font-medium ${
                          active
                            ? "bg-sky-600 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                        onClick={() =>
                          setGrouping({ ...grouping, order: option.key })
                        }
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="my-2 border-t border-slate-200" />
              {Array.from({ length: POOL_GROUP_MAX_LEVELS }, (_, i) => i)
                // Show the next level only once the one above is set.
                .filter((i) => i <= groupFields.length)
                .map((i) => {
                  const above = groupFields.slice(0, i);
                  return (
                    <label
                      key={i}
                      className={`block px-3 pb-1 text-xs font-medium text-slate-600 ${i ? "mt-2" : ""}`}
                    >
                      {i === 0 ? "Group by" : "Then by"}
                      <select
                        className={fieldClass("select", "small", "mt-1")}
                        value={groupFields[i] ?? ""}
                        onChange={(e) => {
                          const value = e.target.value as typeof groupFields[number] | "";
                          // Changing a level keeps the levels under it; None clears them.
                          const next = value
                            ? [
                                ...above,
                                value,
                                ...groupFields.slice(i + 1).filter((f) => f !== value),
                              ]
                            : above;
                          setGrouping({
                            ...grouping,
                            field: next[0] ?? null,
                            thenBy: next.slice(1),
                          });
                        }}
                      >
                        <option value="">None</option>
                        {POOL_GROUP_FIELDS.filter(
                          (option) => !above.includes(option.key)
                        ).map((option) => (
                          <option key={option.key} value={option.key}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
            </div>
          }
          fieldsLabel="Columns"
          fieldsMenu={
            <DataTableColumnsMenu
              open
              hideTrigger
              onToggle={() => setMenu(null)}
              menuRef={columnsMenuRef}
              shownOptions={shownColumnOptions}
              hiddenOptions={hiddenColumnOptions}
              columnVisibility={columnVisibility}
              onVisibilityChange={setColumnVisible}
              onMoveColumn={(dragged, target) =>
                setColumnOrder((prev) => moveKeyInOrder(prev, dragged, target))
              }
              draggingColumnKey={draggingColumnKey}
              onDraggingColumnKeyChange={setDraggingColumnKey}
              align="left"
              label="Columns"
            />
          }
          exportDisabled={loading || filtered.length === 0}
          exportSelectedCount={selectedCount}
          exportMatchingCount={filtered.length}
          onExportShown={(scope) => handleExport("shown", scope)}
          onExportAll={(scope) => handleExport("all", scope)}
          end={
            onBlacklist ? (
              selectedCount > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void takeOffBlacklist()}
                  className={buttonClass("main", "normal", "shrink-0")}
                  title="Back on All, so campaigns can take them again"
                >
                  {busy ? "Taking off…" : `Take off Blacklist (${selectedCount})`}
                </button>
              ) : (
                <span className="text-xs text-slate-500">
                  Campaigns never take these people. Tick people to take them off.
                </span>
              )
            ) : (
            <>
              {selectedCount > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="hidden text-xs font-medium text-slate-500 sm:inline">
                    {selectedCount} selected
                  </span>
                  <div className="hidden h-8 w-px shrink-0 bg-slate-200 sm:block" aria-hidden />
                  {findPersonCount > 0 ? (
                    <TableToolbarButton
                      label={
                        findPersonCount === 1
                          ? "Find person"
                          : `Find (${findPersonCount})`
                      }
                      title={`Find person · about $${estimateGoogleMapsFindPersonCostUsd(
                        findPersonCount
                      ).toFixed(2)}`}
                      disabled={actionBusy}
                      onClick={() =>
                        void findPerson(
                          findPersonSelected.map((row) => row.id)
                        )
                      }
                      icon={
                        findPersonBusy ? (
                          <Loader2
                            className="h-5 w-5 animate-spin text-slate-500"
                            aria-hidden
                          />
                        ) : (
                          <UserSearch
                            className="h-5 w-5 text-slate-500"
                            aria-hidden
                          />
                        )
                      }
                    />
                  ) : null}
                  <div className="flex shrink-0 items-center gap-1">
                    <ProspectTagsPopover
                      open={tagsMenuOpen}
                      tags={selectedCommonTags}
                      catalog={poolTagCatalog}
                      saving={tagsBusy}
                      onClose={() => setTagsMenuOpen(false)}
                      onChange={applySelectedTags}
                    >
                      <TableToolbarButton
                        label="Tags"
                        disabled={actionBusy}
                        active={tagsMenuOpen}
                        aria-expanded={tagsMenuOpen}
                        aria-haspopup="menu"
                        onClick={() => {
                          setCampaignMenu(null);
                          setListMenuOpen(null);
                          setTagsMenuOpen((open) => !open);
                        }}
                        icon={
                          <Tags
                            className="h-5 w-5 text-slate-500"
                            aria-hidden
                          />
                        }
                      />
                    </ProspectTagsPopover>
                    <div className="relative" data-pool-list-menu="">
                      <TableToolbarButton
                        label="Add to Pipeline"
                        title="Put them on your Pipeline at the stage you pick"
                        disabled={actionBusy}
                        active={listMenuOpen === "pipeline"}
                        aria-expanded={listMenuOpen === "pipeline"}
                        aria-haspopup="menu"
                        onClick={() => {
                          setCampaignMenu(null);
                          setTagsMenuOpen(false);
                          setListMenuOpen((open) =>
                            open === "pipeline" ? null : "pipeline"
                          );
                        }}
                        icon={
                          <UserPlus
                            className="h-5 w-5 text-slate-500"
                            aria-hidden
                          />
                        }
                      />
                      {listMenuOpen === "pipeline" ? (
                        <div
                          role="menu"
                          className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                        >
                          <p className="px-3 py-1.5 text-kicker font-medium uppercase text-slate-400">
                            Add to Pipeline as
                          </p>
                          {selectedIds.length > MAX_PIPELINE_ADD ? (
                            <p className="px-3 py-2 text-sm text-slate-500">
                              Pipeline is for people you are talking to. Tick{" "}
                              {MAX_PIPELINE_ADD} or fewer at a time.
                            </p>
                          ) : (
                            PIPELINE_ADD_STAGES.map((stage) => (
                              <button
                                key={stage}
                                type="button"
                                role="menuitem"
                                disabled={actionBusy}
                                onClick={() => void addSelectedToPipeline(stage)}
                                className="flex w-full items-center px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                {pipelineAddStageLabel(stage)}
                              </button>
                            ))
                          )}
                        </div>
                      ) : null}
                    </div>
                    <div className="relative" data-pool-list-menu="">
                      <TableToolbarButton
                        label="Add to list"
                        disabled={actionBusy}
                        active={listMenuOpen === "add"}
                        aria-expanded={listMenuOpen === "add"}
                        aria-haspopup="menu"
                        onClick={() => {
                          setCampaignMenu(null);
                          setTagsMenuOpen(false);
                          setListMenuOpen((open) =>
                            open === "add" ? null : "add"
                          );
                        }}
                        icon={
                          <ListPlus
                            className="h-5 w-5 text-slate-500"
                            aria-hidden
                          />
                        }
                      />
                      {listMenuOpen === "add" ? (
                        <div className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                          <p className="px-3 py-1.5 text-kicker font-medium uppercase text-slate-400">
                            Add to list
                          </p>
                          {importLists.filter((list) => list.id !== activeViewId)
                            .length === 0 ? (
                            <p className="px-3 py-2 text-sm text-slate-500">
                              No other lists yet — create one below.
                            </p>
                          ) : (
                            importLists
                              .filter((list) => list.id !== activeViewId)
                              .map((list) => (
                                <button
                                  key={list.id}
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    void addSelectedToList({
                                      targetListId: list.id,
                                    })
                                  }
                                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  <span className="min-w-0 truncate font-medium">
                                    {list.name}
                                  </span>
                                  {list.item_count > 0 ? (
                                    <span className="shrink-0 text-xs text-slate-400">
                                      {list.item_count.toLocaleString()}
                                    </span>
                                  ) : null}
                                </button>
                              ))
                          )}
                          <div className="mt-1 border-t border-slate-100 px-3 py-2">
                            <form
                              className="flex items-center gap-1.5"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const name = newListName.trim();
                                if (!name) return;
                                void addSelectedToList({ name });
                              }}
                            >
                              <input
                                type="text"
                                value={newListName}
                                onChange={(e) => setNewListName(e.target.value)}
                                placeholder="New list name"
                                className={fieldClass("input", "small", "min-w-0 flex-1")}
                                aria-label="New list name"
                              />
                              <button
                                type="submit"
                                disabled={actionBusy || !newListName.trim()}
                                className={buttonClass("main", "small", "shrink-0")}
                              >
                                Create
                              </button>
                            </form>
                          </div>
                        </div>
                      ) : null}
                    </div>
                    <div className="relative" data-pool-list-menu="">
                      <TableToolbarButton
                        label="Remove"
                        title="Remove from list"
                        disabled={
                          actionBusy ||
                          (activeViewId === "pool" && importLists.length === 0)
                        }
                        active={listMenuOpen === "remove"}
                        aria-expanded={listMenuOpen === "remove"}
                        aria-haspopup={
                          activeViewId === "pool" ? "menu" : undefined
                        }
                        onClick={() => {
                          setCampaignMenu(null);
                          setTagsMenuOpen(false);
                          if (activeViewId !== "pool") {
                            void removeSelectedFromList();
                            return;
                          }
                          setListMenuOpen((open) =>
                            open === "remove" ? null : "remove"
                          );
                        }}
                        icon={
                          <ListMinus
                            className="h-5 w-5 text-slate-500"
                            aria-hidden
                          />
                        }
                      />
                      {listMenuOpen === "remove" && activeViewId === "pool" ? (
                        <div className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                          <p className="px-3 py-1.5 text-kicker font-medium uppercase text-slate-400">
                            Remove from list
                          </p>
                          {importLists.length === 0 ? (
                            <p className="px-3 py-2 text-sm text-slate-500">
                              No lists yet.
                            </p>
                          ) : (
                            importLists.map((list) => (
                              <button
                                key={list.id}
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  void removeSelectedFromList(list.id)
                                }
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                <span className="min-w-0 truncate font-medium">
                                  {list.name}
                                </span>
                                {list.item_count > 0 ? (
                                  <span className="shrink-0 text-xs text-slate-400">
                                    {list.item_count.toLocaleString()}
                                  </span>
                                ) : null}
                              </button>
                            ))
                          )}
                        </div>
                      ) : null}
                    </div>
                    <FitSelectionMenu
                      count={selectedIds.length}
                      disabled={actionBusy}
                      open={fitMenuOpen}
                      onOpenChange={setFitMenuOpen}
                      onPick={(pick) => void applyFit(selectedIds, pick)}
                      button={
                        <TableToolbarButton
                          label="Set fit"
                          title="Mark them Good, OK or Bad yourself"
                          disabled={actionBusy}
                          active={fitMenuOpen}
                          aria-expanded={fitMenuOpen}
                          aria-haspopup="menu"
                          onClick={() => {
                            setCampaignMenu(null);
                            setTagsMenuOpen(false);
                            setListMenuOpen(null);
                            setFitMenuOpen((open) => !open);
                          }}
                          icon={
                            <BadgeCheck className="h-5 w-5 text-slate-500" aria-hidden />
                          }
                        />
                      }
                    />
                    <TableToolbarButton
                      label="Blacklist"
                      disabled={actionBusy}
                      onClick={() => void blacklistSelected()}
                      icon={
                        <Ban className="h-5 w-5 text-slate-500" aria-hidden />
                      }
                    />
                    {activeViewId === "pool" && !activeSmartRules ? (
                      <TableToolbarButton
                        label="Delete"
                        disabled={actionBusy}
                        onClick={() => void deleteSelected()}
                        icon={
                          <Trash2
                            className="h-5 w-5 text-slate-500"
                            aria-hidden
                          />
                        }
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}
              {selectedCount > 0 ? (
                <div className="relative" data-pool-campaign-menu="">
                  <button
                    type="button"
                    disabled={actionBusy || campaignableSelected.length === 0}
                    title={addCampaignHint ?? undefined}
                    onClick={() => {
                      if (campaignableSelected.length === 0) return;
                      setTagsMenuOpen(false);
                      setListMenuOpen(null);
                      setCampaignMenu((prev) =>
                        prev?.kind === "bulk" ? null : { kind: "bulk" }
                      );
                    }}
                    aria-busy={addProgress != null}
                    className={buttonClass(
                      "main",
                      "normal",
                      addProgress ? "shrink-0 cursor-wait disabled:opacity-100!" : "shrink-0"
                    )}
                  >
                    {addProgress
                      ? addProgress.done > 0
                        ? `Adding ${addProgress.done.toLocaleString()} of ${addProgress.total.toLocaleString()}…`
                        : `Adding ${addProgress.total.toLocaleString()}…`
                      : campaignableSelected.length <= 1
                        ? "Add to campaign"
                        : `Add ${campaignableSelected.length} to campaign`}
                  </button>
                  {campaignMenu?.kind === "bulk" ? (
                    <div className="absolute right-0 z-20 mt-1 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                      <PoolCampaignPickerList
                        people={campaignMenuPeople}
                        campaigns={activeCampaigns}
                        toggleBusy={toggleBusy}
                        actionBusy={actionBusy}
                        linkedInConnected={linkedInConnected}
                        emailConnected={emailConnected}
                        whatsappConnected={whatsappConnected}
                        onToggleCampaign={onToggleCampaign}
                        onPick={(campaignId) => void addToCampaign(campaignId)}
                        onCreate={
                          onCreateCampaign
                            ? (name, channel) =>
                                void createCampaignAndAdd(name, channel)
                            : undefined
                        }
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
              {filterCount > 0 || query.trim() ? (
                <div className="relative" data-pool-match-menu="">
                  <button
                    type="button"
                    disabled={
                      actionBusy || loadingMore || filtered.length === 0
                    }
                    aria-expanded={matchMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => {
                      setMenu(null);
                      setCampaignMenu(null);
                      setListMenuOpen(null);
                      setTagsMenuOpen(false);
                      setMatchMenuOpen((open) => !open);
                    }}
                    className={buttonClass("second", "normal", "shrink-0")}
                  >
                    {loadingMore
                      ? "Add to a list"
                      : filtered.length === 1
                        ? "Add 1 to a list"
                        : `Add ${filtered.length.toLocaleString()} to a list`}
                  </button>
                  {matchMenuOpen ? (
                    <div className="absolute right-0 z-30 mt-1 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white py-2 shadow-lg">
                      <p className="px-3 pb-1 text-sm font-semibold text-slate-900">
                        Add these people to a list
                      </p>
                      <p className="px-3 pb-2 text-xs text-slate-500">
                        Anyone already on the list stays put.
                      </p>
                      {importLists.some((list) => list.id !== activeViewId) ? (
                        <div className="max-h-52 overflow-y-auto">
                          {importLists
                            .filter((list) => list.id !== activeViewId)
                            .map((list) => (
                              <button
                                key={list.id}
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  void addMatchingToList({
                                    targetListId: list.id,
                                  })
                                }
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                              >
                                <span className="min-w-0 truncate font-medium">
                                  {list.name}
                                </span>
                                {list.item_count > 0 ? (
                                  <span className="shrink-0 text-xs text-slate-400">
                                    {list.item_count.toLocaleString()}
                                  </span>
                                ) : null}
                              </button>
                            ))}
                        </div>
                      ) : (
                        <p className="px-3 py-2 text-sm text-slate-500">
                          No other lists yet. Name one below.
                        </p>
                      )}
                      <form
                        className="mt-1 flex items-center gap-1.5 border-t border-slate-100 px-3 py-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const name = matchListName.trim();
                          if (!name) return;
                          void addMatchingToList({ name });
                        }}
                      >
                        <input
                          type="text"
                          value={matchListName}
                          onChange={(e) => setMatchListName(e.target.value)}
                          placeholder="New list name"
                          aria-label="New list name"
                          className={fieldClass("input", "small", "min-w-0 flex-1")}
                        />
                        <button
                          type="submit"
                          disabled={actionBusy || !matchListName.trim()}
                          className={buttonClass("main", "small", "shrink-0")}
                        >
                          Create
                        </button>
                      </form>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {listId ? (
                <div className="relative" data-pool-fit-menu="">
                  <button
                    type="button"
                    data-tour="pool-check-fit"
                    disabled={loading || actionBusy || checkFitRows.length === 0}
                    aria-haspopup="menu"
                    aria-expanded={checkFitMenuOpen}
                    onClick={() => {
                      setMatchMenuOpen(false);
                      setFitMenuOpen(false);
                      setCheckFitMenuOpen((open) => !open);
                    }}
                    className={buttonClass("second", "normal", "shrink-0")}
                  >
                    Check fit
                  </button>
                  {checkFitMenuOpen ? (
                    <div role="menu" className="absolute right-0 z-30 mt-1 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                      <p className="px-3 py-1.5 text-kicker font-medium uppercase text-slate-400">
                        {selectedCount > 0
                          ? `Check the ${checkFitRows.length.toLocaleString()} you ticked`
                          : `Check ${checkFitRows.length === 1 ? "1 person" : `${checkFitRows.length.toLocaleString()} people`}`}
                      </p>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setCheckFitMenuOpen(false);
                          setFitCheckOpen(true);
                        }}
                        className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
                      >
                        <MousePointerClick className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-slate-800">Do it myself</span>
                          <span className="block text-xs text-slate-500">Go through them one at a time. Ava then sorts the rest your way.</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setCheckFitMenuOpen(false);
                          askAvaAbout({
                            listId,
                            listName: openListName,
                            itemIds: checkFitRows.slice(0, AGENT_PEOPLE_MAX).map((row) => row.id),
                          });
                        }}
                        className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
                      >
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-slate-800">Ask Ava</span>
                          <span className="block text-xs text-slate-500">
                            Tell her who&apos;s good, who&apos;s bad and any tags to add, or use your Ideal Client.
                            {checkFitRows.length > AGENT_PEOPLE_MAX
                              ? ` She takes the first ${AGENT_PEOPLE_MAX.toLocaleString()}.`
                              : ""}
                          </span>
                        </span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {/* Same menu as "+ List" in the tab bar, which scrolls out of sight once there are a few tabs.
                  Add list and Add people step aside while people are ticked, so the bar stays on one row. */}
              {selectedCount === 0 ? (
              <button
                ref={addListToolbarBtnRef}
                type="button"
                disabled={busy}
                aria-haspopup="menu"
                aria-expanded={Boolean(newListMenuPos)}
                onClick={() => {
                  setMatchMenuOpen(false);
                  if (newListMenuPos) {
                    setNewListMenuPos(null);
                    return;
                  }
                  const rect = addListToolbarBtnRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  setNewListMenuPos({
                    top: rect.bottom + 4,
                    left: Math.max(8, Math.min(rect.right - 256, window.innerWidth - 264)),
                  });
                }}
                className={buttonClass("second", "normal", "shrink-0")}
              >
                <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                Add list
              </button>
              ) : null}
              {hasDashboard && selectedCount === 0 ? (
                <button
                  type="button"
                  aria-pressed={dashboardOpen}
                  onClick={() => setDashboardOn((on) => !on)}
                  className={buttonClass("second", "normal", "shrink-0")}
                >
                  {dashboardOpen ? (
                    <List className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                  ) : (
                    <ChartColumn className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                  )}
                  {dashboardOpen ? "Back to list" : "Dashboard"}
                </button>
              ) : null}
              {selectedCount > 0 ? null : activeSmartRules ? (
                <button
                  type="button"
                  onClick={() => {
                    setMatchMenuOpen(false);
                    setRulesPanelOpen(true);
                  }}
                  className={buttonClass("main", "normal", "shrink-0")}
                  title="Rules decide who is on a smart list"
                >
                  <Zap className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                  Edit rules
                </button>
              ) : (
                <button
                  type="button"
                  data-tour="pool-add-people"
                  onClick={() => {
                    setMatchMenuOpen(false);
                    setImportPreset({});
                    setImportOpen(true);
                  }}
                  className={buttonClass("main", "normal", "shrink-0")}
                >
                  <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                  Add people
                </button>
              )}
            </>
            )
          }
        />
        {filterCount > 0 || picks.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {picks.map((pick) => (
              <span
                key={pick.kind}
                className="inline-flex h-8 max-w-[22rem] items-center rounded-full border border-sky-200 bg-sky-50 pl-3 text-xs text-sky-950"
              >
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{pick.kind}:</span> {pick.label}
                </span>
                <button
                  type="button"
                  onClick={() => setPicks((all) => all.filter((other) => other.kind !== pick.kind))}
                  aria-label={`Clear ${pick.kind}`}
                  className="ml-1 mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sky-800 outline-none hover:bg-sky-100 focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
                </button>
              </span>
            ))}
            <PoolFilterChips
              filters={filters}
              onChange={updateFilters}
              tagOptions={tagFilterOptions}
              sourceOptions={sourceOptions}
              campaigns={filterCampaigns}
              showStatus
              onOpen={(section) => {
                setFilterSection(section);
                setMenu("filter");
              }}
            />
          </div>
        ) : null}
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="border-b border-slate-200">
        <ProspectsTableViewBar
          views={tableViews.views.map((view) => {
            const smart = Boolean(
              view.id === tableViews.activeViewId
                ? smartRules
                : view.settings.smartRules
            );
            return {
              id: view.id,
              name: view.name,
              canEdit: view.canEdit,
              smart,
              count: smart ? (smartListCounts.get(view.id) ?? null) : null,
            };
          })}
          activeViewId={
            activeViewId === "pool" ? tableViews.activeViewId : null
          }
          onSwitchView={(viewId) => {
            setActiveViewId("pool");
            void tableViews.switchView(viewId);
          }}
          onEditRules={(viewId) => {
            setActiveViewId("pool");
            if (viewId !== tableViews.activeViewId) void tableViews.switchView(viewId);
            setRulesPanelOpen(true);
          }}
          onAddView={(name) => {
            setActiveViewId("pool");
            void tableViews.addViewFromCurrent(name);
          }}
          onRenameView={(viewId, name) => {
            void tableViews.renameView(viewId, name);
          }}
          onDeleteView={(viewId) => {
            void tableViews.deleteView(viewId);
          }}
          onReorderViews={(orderedViewIds) => {
            void tableViews.reorderViews(orderedViewIds);
          }}
          showAddView={false}
          onDuplicateView={(viewId) => {
            setActiveViewId("pool");
            void tableViews.duplicateView(viewId);
          }}
          onCollapsedChange={setCollapsedTabIds}
          tabOrderIndex={tabOrderIndex}
          activeTabId={activeViewId === "pool" ? tableViews.activeViewId : activeViewId}
          hiddenIds={tableViews.hiddenTabIds}
          onHideView={toggleTabHidden}
          afterViews={
            <>
                {importLists.map((list) => {
                  const job = watchedImports.find(
                    (j) => j.saveListId === list.id
                  );
                  const live = job ? importLiveById[job.id] : null;
                  const serverImport = progressViewMatchingList(
                    list.id,
                    activeImports
                  );
                  const importing = Boolean(job) || Boolean(serverImport);
                  const progressCount =
                    serverImport?.progressCount ?? live?.progressCount ?? 0;
                  const targetCount = serverImport
                    ? serverImport.finalizing
                      ? Math.max(1, serverImport.progressCount)
                      : (serverImport.overallTotal ??
                        serverImport.segmentTotalCount ??
                        0)
                    : live?.targetCount || job?.targetCount || 0;
                  const businessImport = isBusinessPoolImport(
                    live?.kind ?? job?.kind
                  );
                  const tabPct =
                    importing && targetCount > 0
                      ? businessImport
                        ? ((live?.kind ?? job?.kind) === "google_search"
                            ? googleSearchImportProgressPercent
                            : googleMapsImportProgressPercent)({
                            progressCount,
                            targetCount,
                            startedAtMs: Date.parse(
                              job?.startedAt || new Date().toISOString()
                            ),
                            nowMs: importClockMs,
                            phase: live?.phase ?? "scraping",
                          })
                        : Math.min(
                            100,
                            Math.round(
                              (progressCount / Math.max(1, targetCount)) * 100
                            )
                          )
                      : 0;
                  const selected = activeViewId === list.id;
                  const renaming = renamingImportListId === list.id;
                  const concealed =
                    !selected &&
                    (collapsedTabIds.includes(list.id) || tableViews.hiddenTabIds.includes(list.id));
                  const tabSurface = importing
                    ? selected
                      ? "border-b-[3px] border-amber-600 bg-amber-100/90 text-amber-950"
                      : "border-b-[3px] border-transparent bg-amber-100/70 text-amber-800 hover:bg-amber-100"
                    : selected
                      ? VIEW_TAB_ACTIVE_CLASS
                      : VIEW_TAB_IDLE_CLASS;

                  if (renaming) {
                    return (
                      <form
                        key={list.id}
                        data-tab-id={list.id}
                        style={{ order: tabOrderIndex.get(list.id) ?? 0 }}
                        className={`flex shrink-0 items-center rounded-tl-md rounded-tr-md px-2 py-1.5 ${tabSurface}`}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = renameImportValue.trim();
                          setRenamingImportListId(null);
                          setRenameImportValue("");
                          if (trimmed && trimmed !== list.name) {
                            void renameImportList(list.id, trimmed);
                          }
                        }}
                      >
                        <input
                          ref={renameImportInputRef}
                          type="text"
                          value={renameImportValue}
                          onChange={(e) => setRenameImportValue(e.target.value)}
                          onBlur={() => {
                            const trimmed = renameImportValue.trim();
                            setRenamingImportListId(null);
                            setRenameImportValue("");
                            if (trimmed && trimmed !== list.name) {
                              void renameImportList(list.id, trimmed);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              setRenamingImportListId(null);
                              setRenameImportValue("");
                            }
                          }}
                          className={fieldClass("input", "small", "w-32!")}
                          aria-label="Rename list"
                        />
                      </form>
                    );
                  }

                  return (
                    <ListTab
                      key={list.id}
                      id={list.id}
                      order={tabOrderIndex.get(list.id) ?? 0}
                      className={`group relative shrink-0 items-stretch rounded-tl-md rounded-tr-md ${concealed ? "hidden" : "flex"} ${tabSurface}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveViewId(list.id);
                          if (list.bca_new && !impersonatingCoachId) void markListSeen(list.id);
                        }}
                        title={list.name}
                        className={`inline-flex items-center gap-1.5 px-2 py-1.5 pr-6 text-sm font-medium transition-colors ${
                          selected ? "" : "max-w-[14rem]"
                        }`}
                      >
                        {importing ? (
                          <Loader2
                            className="h-3.5 w-3.5 shrink-0 animate-spin"
                            aria-hidden
                          />
                        ) : null}
                        <span className="min-w-0 truncate">{list.name}</span>
                        {list.bca_new ? (
                          <span
                            className={badgeClass("blue", "shrink-0")}
                            title={impersonatingCoachId ? "New for the coach until they open it" : "New from BCA"}
                          >
                            New
                          </span>
                        ) : null}
                        {!importing && list.item_count > 0 ? (
                          <span className="shrink-0 text-xs font-medium text-slate-600">
                            {list.item_count.toLocaleString()}
                          </span>
                        ) : null}
                      </button>
                      <div
                        className="absolute right-0.5 top-1/2 -translate-y-1/2"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <TabOverflowMenu
                          label={list.name}
                          canRename={!importing}
                          canDelete={!importing}
                          canDuplicate={!importing}
                          disabled={busy || importing}
                          onRename={() => {
                            setRenamingImportListId(list.id);
                            setRenameImportValue(list.name);
                          }}
                          onDelete={() => {
                            void deleteImportList(list.id);
                          }}
                          onDuplicate={() => {
                            void duplicateImportList(list.id);
                          }}
                          link={
                            list.sales_nav_url
                              ? { href: list.sales_nav_url, label: "Sales Navigator" }
                              : null
                          }
                          onHide={() => toggleTabHidden(list.id)}
                        />
                      </div>
                      {importing && targetCount > 0 ? (
                        <span
                          className="pointer-events-none absolute inset-x-2 bottom-0 h-0.5 overflow-hidden rounded bg-amber-100"
                          aria-hidden
                        >
                          <span
                            className="block h-full bg-amber-500 transition-[width] duration-700"
                            style={{
                              width: `${tabPct}%`,
                            }}
                          />
                        </span>
                      ) : null}
                    </ListTab>
                  );
                })}
                {onBlacklist && blacklistList ? (
                  <span
                    data-tab-id={blacklistList.id}
                    style={{ order: TAB_ROW_END_ORDER - 1 }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-tl-md rounded-tr-md px-2 py-1.5 text-sm font-medium ${VIEW_TAB_ACTIVE_CLASS}`}
                  >
                    <Ban className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden />
                    Blacklist
                    <span className="text-xs font-medium text-slate-600">
                      {blacklistList.count.toLocaleString()}
                    </span>
                  </span>
                ) : null}
                {addingList ? (
                  <form
                    data-tab-fixed
                    style={{ order: TAB_ROW_END_ORDER }}
                    className="flex shrink-0 items-center gap-2 rounded-tl-md rounded-tr-md border-b-[3px] border-transparent px-2 py-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newListKind === "smart") void createSmartList(newTabListName);
                      else void createEmptyPoolList(newTabListName);
                    }}
                  >
                    {newListKind === "smart" ? (
                      <Zap className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden />
                    ) : null}
                    <input
                      ref={addListInputRef}
                      type="text"
                      value={newTabListName}
                      onChange={(e) => setNewTabListName(e.target.value)}
                      onBlur={() => {
                        if (!newTabListName.trim()) {
                          setAddingList(false);
                          setNewTabListName("");
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setAddingList(false);
                          setNewTabListName("");
                        }
                      }}
                      placeholder={newListKind === "smart" ? "Smart list name" : "List name"}
                      disabled={busy}
                      className={fieldClass("input", "small", "w-36!")}
                      aria-label={newListKind === "smart" ? "New smart list name" : "New list name"}
                    />
                    <button
                      type="submit"
                      disabled={busy || !newTabListName.trim()}
                      onMouseDown={(e) => e.preventDefault()}
                      className="rounded px-2 py-0.5 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                    >
                      Add
                    </button>
                  </form>
                ) : (
                  <button
                    ref={newListBtnRef}
                    type="button"
                    data-tab-fixed
                    style={{ order: TAB_ROW_END_ORDER }}
                    disabled={busy}
                    aria-haspopup="menu"
                    aria-expanded={Boolean(newListMenuPos)}
                    onClick={() => {
                      if (newListMenuPos) {
                        setNewListMenuPos(null);
                        return;
                      }
                      const rect = newListBtnRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      setNewListMenuPos({
                        top: rect.bottom + 4,
                        left: Math.max(8, Math.min(rect.left, window.innerWidth - 264)),
                      });
                    }}
                    className={`${VIEW_BAR_ADD_TAB_CLASS} disabled:opacity-50`}
                    aria-label="Add list"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    List
                  </button>
                )}
                <ListTabsMoreMenu
                  tabs={[
                    ...tableViews.views.map((view): MoreMenuTab => {
                    const smart = Boolean(
                      view.id === tableViews.activeViewId ? smartRules : view.settings.smartRules
                    );
                    const isAll = isDefaultProspectTableViewName(view.name);
                    return {
                      id: view.id,
                      kind: "view",
                      name: view.name,
                      pinned: isAll,
                      smart,
                      count: smart ? (smartListCounts.get(view.id) ?? null) : null,
                      canDelete: tableViews.views.length > 1 && view.canEdit && !isAll,
                      onDuplicate: () => {
                        setActiveViewId("pool");
                        void tableViews.duplicateView(view.id);
                      },
                      onDelete: () => void tableViews.deleteView(view.id),
                      onEditRules:
                        smart && view.canEdit
                          ? () => {
                              setActiveViewId("pool");
                              if (view.id !== tableViews.activeViewId) void tableViews.switchView(view.id);
                              setRulesPanelOpen(true);
                            }
                          : undefined,
                    };
                  }),
                  ...importLists.map((list): MoreMenuTab => {
                    const importing =
                      watchedImports.some((j) => j.saveListId === list.id) ||
                      Boolean(progressViewMatchingList(list.id, activeImports));
                    return {
                      id: list.id,
                      kind: "list",
                      name: list.name,
                      count: list.item_count,
                      importing,
                      canDelete: !importing,
                      menuDisabled: busy || importing,
                      onDuplicate: importing ? undefined : () => void duplicateImportList(list.id),
                      onDelete: () => void deleteImportList(list.id),
                      link: list.sales_nav_url
                        ? { href: list.sales_nav_url, label: "Sales Navigator" }
                        : null,
                    };
                  }),
                  ].sort(
                    (a, b) =>
                      (a.pinned ? 0 : (tabOrderIndex.get(a.id) ?? TAB_ROW_END_ORDER)) -
                      (b.pinned ? 0 : (tabOrderIndex.get(b.id) ?? TAB_ROW_END_ORDER))
                  )}
                  blacklist={blacklistList}
                  activeId={activeViewId === "pool" ? tableViews.activeViewId : activeViewId}
                  hiddenIds={tableViews.hiddenTabIds}
                  onOpen={(kind, id) => {
                    if (kind === "view") {
                      setActiveViewId("pool");
                      void tableViews.switchView(id);
                      return;
                    }
                    setSelectedIds([]);
                    setActiveViewId(id);
                    const list = importLists.find((row) => row.id === id);
                    if (list?.bca_new && !impersonatingCoachId) void markListSeen(id);
                  }}
                  onToggleHidden={toggleTabHidden}
                  onReorder={reorderTabs}
                />
              </>
          }
        />
      </div>
      {newListMenuPos && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={newListMenuRef}
              role="menu"
              className="fixed z-[85] w-64 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.25)]"
              style={{ top: newListMenuPos.top, left: newListMenuPos.left }}
            >
              {(
                [
                  { kind: "list", label: "List", hint: "Pick people for it by hand", icon: Plus },
                  { kind: "smart", label: "Smart list", hint: "Fills itself from rules you set", icon: Zap },
                ] as const
              ).map((option) => (
                <button
                  key={option.kind}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setNewListMenuPos(null);
                    setRenamingImportListId(null);
                    setNewListKind(option.kind);
                    setAddingList(true);
                  }}
                  className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
                >
                  <option.icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-800">{option.label}</span>
                    <span className="block text-xs text-slate-500">{option.hint}</span>
                  </span>
                </button>
              ))}
              {/* Ready-made smart lists (28 Nov): the rules fill in, and the coach can change them. */}
              <p className="mt-1 border-t border-slate-100 px-3 pb-1 pt-2 text-xs font-semibold text-slate-700">Ready-made smart lists</p>
              {SMART_LIST_TEMPLATES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="menuitem"
                  disabled={busy}
                  onClick={() => {
                    setNewListMenuPos(null);
                    setRenamingImportListId(null);
                    void createSmartList(t.name, t.rules(), t.key);
                  }}
                  className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50"
                >
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-800">{t.name}</span>
                    <span className="block text-xs text-slate-500">{t.hint}</span>
                  </span>
                </button>
              ))}
            </div>,
            document.body
          )
        : null}

      <div data-tour="pool-table" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-b-xl border border-t-0 border-slate-200 bg-white shadow-sm md:rounded-b-none md:border-b-0">

      {error ? (
        <div className="shrink-0 px-4 pt-3">
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      ) : null}

      {allPageSelected && !allMatchingSelected ? (
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-sky-100 bg-sky-50 px-4 py-2 text-sm">
          <span className="font-medium text-sky-900">
            {selectedCount} selected
          </span>
          <button
            type="button"
            onClick={() =>
              setSelectedIds(displayPeople.map((row) => row.id))
            }
            className="font-medium text-sky-700 hover:text-sky-900"
          >
            Select all {displayPeople.length} matching
          </button>
        </div>
      ) : null}

      {activeSmartRules && (smartTemplate === "vip" || smartTemplate === "referral") && filtered.length > 0 ? (
        <TagGauge
          template={smartTemplate}
          count={filtered.length}
          referralOff={referralOff}
          onReferralOff={(off) => void saveReferralOff(off)}
        />
      ) : null}
      {dashboardOpen ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50">
          {loading || loadingMore ? (
            <p className="p-6 text-ui text-slate-600">Loading the whole list...</p>
          ) : (
            <OwnersDashboard
              people={filtered}
              onFilter={({ kind, label, ids }) => {
                setPicks((all) => [...all.filter((pick) => pick.kind !== kind), { kind, label, ids: new Set(ids) }]);
                setDashboardOn(false);
              }}
            />
          )}
        </div>
      ) : null}
      <div className={dashboardOpen ? "hidden" : "relative min-h-0 min-w-0 flex-1 overflow-hidden"}>
      <div className="absolute inset-0 overflow-auto overscroll-contain [container-type:inline-size]">
        <table
          className="w-full table-fixed border-separate border-spacing-0"
          style={{ minWidth: tableMinWidth }}
        >
          <colgroup>
            <col
              style={{
                width: TABLE_CHECKBOX_COL_WIDTH,
                minWidth: TABLE_CHECKBOX_COL_WIDTH,
                maxWidth: TABLE_CHECKBOX_COL_WIDTH,
              }}
            />
            <col style={{ width: TABLE_NAME_COL_WIDTH }} />
            {shownColumnOptions.map((column) => (
              <col
                key={column.key}
                style={{ width: getPoolColumnWidth(column.key) }}
              />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-10 bg-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th
                className="overflow-hidden px-1 py-2 text-center"
                style={{
                  width: TABLE_CHECKBOX_COL_WIDTH,
                  maxWidth: TABLE_CHECKBOX_COL_WIDTH,
                }}
              >
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  disabled={!pagedPeople.length}
                  onChange={toggleAllVisible}
                  aria-label="Select all people on this page"
                  className="rounded border-slate-300 text-[#0c5290]"
                />
              </th>
              <PoolSortHeading
                label="Name"
                field="name"
                sortField={sortField}
                sortOrder={sortOrder}
                onSort={sortByHeading}
                className="pl-1 pr-3"
              />
              {shownColumnOptions.map((option) => (
                <PoolSortHeading
                  key={option.key}
                  label={option.label}
                  field={POOL_SORT_OPTIONS.find((sort) => sort.key === option.key)?.key ?? null}
                  sortField={sortField}
                  sortOrder={sortOrder}
                  onSort={sortByHeading}
                  tour={option.key === "fit" ? "pool-fit" : undefined}
                  className="px-3"
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {(() => {
              const serverImport =
                activeViewId === "pool"
                  ? null
                  : progressViewMatchingList(activeViewId, activeImports);
              const watchedImport = watchedImports.find(
                (j) => j.saveListId === activeViewId
              );
              const watchedLive = watchedImport
                ? importLiveById[watchedImport.id]
                : null;
              const salesNavImport =
                serverImport ??
                (watchedImport &&
                !isBusinessPoolImport(watchedLive?.kind ?? watchedImport.kind)
                  ? watchedSalesNavProgressView(watchedImport, watchedLive)
                  : null);
              const showSalesNavWait =
                salesNavImport != null && people.length === 0;
              const listName =
                importLists.find((list) => list.id === activeViewId)?.name?.trim() ||
                salesNavImport?.name ||
                "This list";

              if ((loading || filtered.length === 0) && showSalesNavWait && salesNavImport) {
                return (
                  <tr>
                    <td colSpan={2 + shownColumnOptions.length} className="p-0">
                      <div className="sticky left-0 w-[100cqw] px-6 py-8">
                        <SalesNavImportWaitPanel
                          listName={listName}
                          view={salesNavImport}
                        />
                      </div>
                    </td>
                  </tr>
                );
              }

              const businessImportWaiting =
                Boolean(watchedImport) &&
                isBusinessPoolImport(watchedLive?.kind ?? watchedImport?.kind);
              const listStillLoading =
                loading ||
                (loadingMore && filtered.length === 0 && !businessImportWaiting);

              if (listStillLoading) {
                return (
                  <tr>
                    <td colSpan={2 + shownColumnOptions.length} className="p-0">
                      <div className="sticky left-0 w-[100cqw] px-3 py-12 text-center text-sm text-slate-600">
                        {savingImportListId &&
                        (savingImportListId === activeViewId ||
                          activeViewId === "pool")
                          ? "Saving businesses into your pool…"
                          : "Loading list…"}
                      </div>
                    </td>
                  </tr>
                );
              }

              if (filtered.length === 0) {
                return (
                  <tr>
                    <td colSpan={2 + shownColumnOptions.length} className="p-0">
                      <div className="sticky left-0 w-[100cqw] px-3 py-10 text-center text-sm text-slate-600">
                        {(() => {
                          if (
                            watchedImport &&
                            isBusinessPoolImport(
                              watchedLive?.kind ?? watchedImport.kind
                            )
                          ) {
                            return (
                              <GoogleMapsImportWaitPanel
                                source={
                                  (watchedLive?.kind ?? watchedImport.kind) ===
                                  "google_search"
                                    ? "search"
                                    : "maps"
                                }
                                progressCount={watchedLive?.progressCount ?? 0}
                                targetCount={
                                  watchedLive?.targetCount ||
                                  watchedImport.targetCount ||
                                  0
                                }
                                startedAt={watchedImport.startedAt}
                                phase={watchedLive?.phase ?? "scraping"}
                                peopleFound={watchedLive?.peopleFound ?? 0}
                                listName={watchedImport.name}
                              />
                            );
                          }
                          if (people.length === 0) {
                            if (activeViewId === "pool") {
                              return (
                                <PoolEmptyState
                                  onPick={(preset) => {
                                    setImportPreset(preset);
                                    setImportOpen(true);
                                  }}
                                />
                              );
                            }
                            return (
                              <PoolEmptyState
                                listName={
                                  importLists.find((list) => list.id === activeViewId)?.name?.trim() ||
                                  "This list"
                                }
                                onPick={(preset) => {
                                  setImportPreset(preset);
                                  setImportOpen(true);
                                }}
                                onOpenAll={() => setActiveViewId("pool")}
                              />
                            );
                          }
                          return activeSmartRules ? (
                            <SmartListEmptyState
                              template={smartTemplate}
                              linkedInConnected={linkedInConnected}
                              hasConnections={people.some((row) =>
                                ["connected", "replied", "interested", "booked"].includes(row.outreach_status ?? "none")
                              )}
                              onImportConnections={() => {
                                setImportPreset({ mode: "search", salesNavSource: "first" });
                                setImportOpen(true);
                              }}
                              onShowRules={() => setRulesPanelOpen(true)}
                              referralOff={referralOff}
                              onReferralOff={(off) => void saveReferralOff(off)}
                            />
                          ) : (
                            "No people match these filters."
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                paginatedGroupedItems ??
                pagedPeople.map((row) => ({ type: "row" as const, row }))
              ).map((item) => {
                if (item.type === "header") {
                  const section = item.section;
                  const collapsed = collapsedGroupKeys.has(section.key);
                  const depth = section.depth ?? 0;
                  // Top level darkest; groups inside groups step lighter and indent.
                  const shade =
                    depth === 0
                      ? "border-slate-200 bg-slate-100"
                      : depth === 1
                        ? "border-slate-100 bg-slate-50"
                        : "border-slate-100 bg-white";
                  const groupIds = section.people.map((row) => row.id);
                  const pickedInGroup = groupIds.filter((id) =>
                    selectedIdSet.has(id)
                  ).length;
                  const groupAllPicked =
                    groupIds.length > 0 && pickedInGroup === groupIds.length;
                  const share = section.parentTotal
                    ? (section.people.length / section.parentTotal) * 100
                    : null;
                  const shareLabel =
                    share == null
                      ? null
                      : share > 0 && share < 1
                        ? "<1%"
                        : `${Math.round(share)}%`;
                  return (
                    <tr key={`group:${section.key}`}>
                      <td
                        className={`border-t ${shade} overflow-hidden px-1 py-2 text-center`}
                        style={{
                          width: TABLE_CHECKBOX_COL_WIDTH,
                          maxWidth: TABLE_CHECKBOX_COL_WIDTH,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={groupAllPicked}
                          ref={(el) => {
                            if (el)
                              el.indeterminate =
                                pickedInGroup > 0 && !groupAllPicked;
                          }}
                          disabled={actionBusy || groupIds.length === 0}
                          onChange={() => {
                            if (groupAllPicked) {
                              const drop = new Set(groupIds);
                              setSelectedIds((prev) =>
                                prev.filter((id) => !drop.has(id))
                              );
                            } else {
                              setSelectedIds((prev) => [
                                ...new Set([...prev, ...groupIds]),
                              ]);
                            }
                          }}
                          aria-label={`Select all ${groupIds.length} in ${section.label}`}
                          title={`Select all ${groupIds.length} in this group`}
                          className="rounded border-slate-300 text-[#0c5290]"
                        />
                      </td>
                      <td
                        colSpan={1 + shownColumnOptions.length}
                        className={`border-t ${shade} py-2 pr-3 text-xs font-semibold uppercase tracking-wide text-slate-600`}
                        style={{ paddingLeft: 4 + depth * 20 }}
                      >
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 text-left hover:text-slate-800"
                          aria-expanded={!collapsed}
                          onClick={() =>
                            setCollapsedGroupKeys((prev) =>
                              toggleCollapsedGroupKey(prev, section.key)
                            )
                          }
                        >
                          {collapsed ? (
                            <ChevronRight
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden
                            />
                          ) : (
                            <ChevronDown
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden
                            />
                          )}
                          <span>{section.label}</span>
                          <span className="font-medium normal-case text-slate-500">
                            {section.people.length}
                            {shareLabel ? (
                              <span className="text-slate-400">
                                {" "}({shareLabel})
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                }
                return (
                  <Fragment
                    key={"section" in item ? `${item.section.key}:${item.row.id}` : item.row.id}
                  >
                    {renderRows(
                      [item.row],
                      "section" in item ? item.section.key : undefined
                    )}
                  </Fragment>
                );
              });
            })()}
          </tbody>
        </table>
      </div>
      </div>

      {!loading && !dashboardOpen && displayPeople.length > 0 ? (
        <TablePaginationFooter
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          pageSize={pageSize}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
          totalCount={paginationLength}
          ariaLabel="Pool pagination"
          className={TABLE_SECTION_PADDING}
        />
      ) : null}
      </div>
      </div>

      <ImportPoolModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        initialMode={importPreset.mode}
        initialMapsTerms={importPreset.mapsTerms}
        initialSalesNavSource={importPreset.salesNavSource}
        currentListId={activeViewId === "pool" ? null : activeViewId}
        currentListName={
          activeViewId === "pool"
            ? null
            : importLists.find((list) => list.id === activeViewId)?.name ?? null
        }
        fillListId={
          activeViewId !== "pool" && !loading && people.length === 0 ? activeViewId : null
        }
        audienceLists={importLists.map((list) => ({
          id: list.id,
          name: list.name,
        }))}
        onListReady={(list) => {
          setImportLists((prev) => {
            if (prev.some((row) => row.id === list.id)) return prev;
            return [
              ...prev,
              {
                id: list.id,
                name: list.name,
                kind: "audience" as const,
                source: "manual",
                item_count: 0,
                updated_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                from_pool_import: true,
              },
            ].slice(-12);
          });
          setActiveViewId(list.id);
        }}
        onImported={() => {
          void reloadPeople();
          void loadImportLists();
        }}
        onNotice={setNotice}
        onImportStarted={(info) => {
          setImportOpen(false);
          setImportLists((prev) => {
            if (prev.some((list) => list.id === info.saveListId)) return prev;
            return [
              ...prev,
              {
                id: info.saveListId,
                name: info.saveListName,
                kind: "audience" as const,
                source:
                  info.kind === "google_maps"
                    ? "google_maps"
                    : info.kind === "google_search"
                      ? "google_search"
                      : "sales_nav",
                item_count: 0,
                updated_at: new Date().toISOString(),
                created_at: new Date().toISOString(),
                from_pool_import: true,
              },
            ].slice(-12);
          });
          setActiveViewId(info.saveListId);
        }}
      />

      {campaignMenu?.kind === "row" && rowCampaignMenuPos
        ? createPortal(
            <div
              data-pool-campaign-menu=""
              className="fixed z-[220] w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
              style={{
                top: rowCampaignMenuPos.top,
                left: rowCampaignMenuPos.left,
              }}
            >
              <PoolCampaignPickerList
                people={campaignMenuPeople}
                campaigns={activeCampaigns}
                toggleBusy={toggleBusy}
                actionBusy={actionBusy}
                linkedInConnected={linkedInConnected}
                emailConnected={emailConnected}
                whatsappConnected={whatsappConnected}
                onToggleCampaign={onToggleCampaign}
                onPick={(campaignId) => {
                  const personId =
                    campaignMenu.kind === "row" ? campaignMenu.id : null;
                  if (!personId) return;
                  void addToCampaign(campaignId, [personId]);
                }}
                onCreate={
                  onCreateCampaign
                    ? (name, channel) => {
                        const personId =
                          campaignMenu.kind === "row" ? campaignMenu.id : null;
                        if (!personId) return;
                        void createCampaignAndAdd(name, channel, [personId]);
                      }
                    : undefined
                }
              />
            </div>,
            document.body
          )
        : null}

      {notice ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[90] max-w-[min(22rem,calc(100vw-2.5rem))] rounded-lg bg-slate-800 px-3.5 py-3 text-sm font-medium text-white shadow-lg sm:bottom-6 sm:right-6"
        >
          <p className="leading-snug">{notice}</p>
          {!notice.includes("…") ? (
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setHeldNotice(null);
              }}
              className="mt-1.5 text-xs font-semibold text-white/80 underline underline-offset-2 hover:text-white"
            >
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
