"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { campaignsHubViewForPath } from "@/lib/campaigns/hubView";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Archive, ChevronDown, Clock, Copy, GripVertical, MoreVertical, Pencil, Plus, RotateCcw, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { scheduledStartLabel, timeZoneName } from "@/lib/campaigns/scheduledStart";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { fetchHubQuery, invalidateHubQuery, patchHubQuery, peekHubQuery } from "@/lib/getClients/hubQueryCache";
import { hubQueryKey } from "@/lib/getClients/hubKeys";
import {
  loadCampaignsHubPayload,
  prefetchCampaignDetail,
  type CampaignsHubPayload,
} from "@/lib/getClients/hubFetchers";
import { isMailingProvider, normalizeUnipileProvider } from "@/lib/unipile/providers";
import { CampaignChannelPills } from "@/components/campaigns/CampaignChannelPills";
import { CampaignOverviewHero } from "@/components/campaigns/CampaignOverviewHero";
import { CampaignActivityPane } from "@/components/campaigns/CampaignActivityPane";
import { CampaignSsiCard } from "@/components/campaigns/CampaignSsiCard";
import { AccountSendingModal } from "@/components/campaigns/AccountSendingModal";
import { SaveCampaignTemplateModal } from "@/components/campaigns/SaveCampaignTemplateModal";
import { DuplicateCampaignModal, type DuplicateCopy } from "@/components/campaigns/DuplicateCampaignModal";
import { CampaignInvitesRailCard } from "@/components/campaigns/CampaignInvitesRailCard";
import { CampaignOnOffToggle } from "@/components/campaigns/CampaignOnOffToggle";
import { CampaignsSubTabs } from "@/components/campaigns/CampaignsSubTabs";
import { LeadMagnetSettingsButton } from "@/components/leadMagnets/ScorecardEmailSenderPanel";
import { leadMagnetsVersion } from "@/components/leadMagnets/LeadMagnetsVersionSwitch";
import { ContentCrumbs } from "@/components/content/ContentCrumbs";
import { LinkedInSolidIcon } from "@/components/icons/LinkedInSolidIcon";
import {
  ConnectGate,
  LINKEDIN_CONNECT_DETAILS,
} from "@/components/ui/ConnectGate";

const CampaignPoolHub = dynamic(
  () =>
    import("@/components/campaigns/CampaignPoolHub").then((m) => ({
      default: m.CampaignPoolHub,
    })),
  { ssr: false }
);
import { LeadMagnetsList } from "@/components/leadMagnets/LeadMagnetsList";
import { PublicSlugEditor } from "@/components/leadMagnets/PublicSlugEditor";
import {
  CampaignCompactDial,
  CampaignQueueCell,
  CampaignReplyMix,
} from "@/components/campaigns/CampaignOverviewMetrics";
import { orderCampaignsForDisplay } from "@/lib/campaigns/campaignListOrder";
import {
  isMagnetPlaybookId,
  partitionOutreachCampaigns,
} from "@/lib/leadMagnets/catalog";
import {
  DEMO_PREVIEW_ACCOUNT,
  campaignSamplePreviewActive,
  demoPreviewCampaigns,
  isDemoPreviewId,
  isSamplePreviewCoachSlug,
} from "@/lib/campaigns/demoPreview";
import { useCampaignDemoPreview } from "@/hooks/useCampaignDemoPreview";
import { CampaignDemoPreviewToggle } from "@/components/campaigns/CampaignDemoPreviewToggle";
import { CampaignCreateModal } from "@/components/campaigns/CampaignCreateModal";
import { useAvaChanges } from "@/components/ava/avaPageLink";
import { badgeClass } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";

type Account = {
  id: string;
  unipile_account_id: string;
  status: string;
  display_name: string | null;
  provider?: string;
};

type CampaignProgress = {
  sent: number;
  /** Connection requests only, without Open Profile messages. */
  requests?: number;
  connected: number;
  replied: number;
  interested?: number;
  failed: number;
  queued: number;
  remaining: number;
  in_followup?: number;
  replies?: { positive: number; negative: number; other: number };
};

type Campaign = {
  id: string;
  name: string;
  status: string;
  channel?: string;
  channels?: string[];
  source_playbook_id?: string | null;
  daily_invite_limit: number;
  lead_count?: number;
  has_invite_step?: boolean;
  status_counts?: Record<string, number>;
  progress?: CampaignProgress;
  /** BCA added it and the coach hasn't opened it yet. */
  bca_new?: boolean;
  /** Turns itself On at this time. */
  scheduled_start_at?: string | null;
  timezone?: string | null;
  created_at?: string;
  updated_at: string;
  list_order?: number | null;
};

async function authHeaders(): Promise<Record<string, string> | null> {
  return getCoachAuthHeaders();
}

function campaignStatusLabel(c: {
  channel?: string;
  status: string;
}): string | null {
  // Off is already clear from the toggle — only surface terminal "Done".
  if (c.status === "completed") return "Done";
  return null;
}

function isOkLinkedInAccount(account: {
  provider?: string;
  status: string;
}): boolean {
  return (
    normalizeUnipileProvider(account.provider) === "LINKEDIN" &&
    (account.status || "").toUpperCase() === "OK"
  );
}

function campaignRates(c: Campaign) {
  const progress = c.progress ?? {
    sent: 0,
    connected: 0,
    replied: 0,
    interested: 0,
    failed: 0,
    queued: c.lead_count ?? 0,
    remaining: c.lead_count ?? 0,
    in_followup: 0,
    replies: { positive: 0, negative: 0, other: 0 },
  };
  const interested = progress.interested ?? 0;
  const replies = progress.replies ?? {
    positive: interested,
    negative: 0,
    other: Math.max(0, (progress.replied ?? 0) - interested),
  };
  return { progress, interested, replies };
}

function RowMenu({
  open,
  onOpenChange,
  onEdit,
  onSettings,
  onDuplicate,
  onSaveTemplate,
  onArchive,
  onUnarchive,
  onDelete,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onSettings: () => void;
  onDuplicate: () => void;
  onSaveTemplate?: () => void;
  onArchive?: () => void;
  onUnarchive?: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(
    null
  );
  const menuWidth = 176;

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    function updatePosition() {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuHeight = menuRef.current?.offsetHeight ?? 180;
      const gap = 4;
      const openUp = rect.bottom + gap + menuHeight > window.innerHeight - 8;
      const top = openUp
        ? Math.max(8, rect.top - menuHeight - gap)
        : rect.bottom + gap;
      const left = Math.min(
        Math.max(8, rect.right - menuWidth),
        window.innerWidth - menuWidth - 8
      );
      setPosition({ top, left });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      onOpenChange(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onOpenChange(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            className="fixed z-[220] w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-[0_4px_16px_rgba(15,23,42,0.08)]"
            style={{
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              visibility: position ? "visible" : "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
              onClick={(e) => {
                e.stopPropagation();
                onOpenChange(false);
                onEdit();
              }}
            >
              <Pencil className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              Edit
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              onClick={(e) => {
                e.stopPropagation();
                onOpenChange(false);
                onSettings();
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              Settings
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              onClick={(e) => {
                e.stopPropagation();
                onOpenChange(false);
                onDuplicate();
              }}
            >
              <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              Duplicate
            </button>
            {onSaveTemplate ? (
              <button
                type="button"
                role="menuitem"
                disabled={busy}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChange(false);
                  onSaveTemplate();
                }}
              >
                <Save className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                Save as template
              </button>
            ) : null}
            {onUnarchive ? (
              <button
                type="button"
                role="menuitem"
                disabled={busy}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChange(false);
                  onUnarchive();
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                Unarchive
              </button>
            ) : onArchive ? (
              <button
                type="button"
                role="menuitem"
                disabled={busy}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChange(false);
                  onArchive();
                }}
              >
                <Archive className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                Archive
              </button>
            ) : null}
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-40"
              onClick={(e) => {
                e.stopPropagation();
                onOpenChange(false);
                onDelete();
              }}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" aria-hidden />
              Delete
            </button>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative flex justify-end">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Campaign actions"
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          onOpenChange(!open);
        }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40 focus-visible:ring-offset-2"
      >
        <MoreVertical className="h-4 w-4" aria-hidden />
      </button>
      {menu}
    </div>
  );
}

function dragCellStyle(
  shift: string | undefined,
  transition: string | undefined,
  dragging: boolean
): CSSProperties | undefined {
  if (!shift && !dragging) return undefined;
  return {
    transform: shift,
    transition,
    ...(dragging
      ? { position: "relative" as const, zIndex: 2, backgroundColor: "#fff" }
      : null),
  };
}

function CampaignTableRow({
  campaign: c,
  archived = false,
  busy,
  menuOpen,
  onMenuOpenChange,
  canToggle,
  onToggle,
  onEdit,
  onPrefetch,
  onSettings,
  onDuplicate,
  onSaveTemplate,
  onArchive,
  onUnarchive,
  onDelete,
  showReorderColumn = false,
  reorderable = false,
  setRowRef,
  dragShift,
  dragTransition,
  isDragging = false,
  dragHandleProps,
}: {
  campaign: Campaign;
  archived?: boolean;
  busy: boolean;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  canToggle: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onPrefetch?: () => void;
  onSettings: () => void;
  onDuplicate: () => void;
  onSaveTemplate?: () => void;
  onArchive?: () => void;
  onUnarchive?: () => void;
  onDelete: () => void;
  showReorderColumn?: boolean;
  reorderable?: boolean;
  setRowRef?: (node: HTMLTableRowElement | null) => void;
  dragShift?: string;
  dragTransition?: string;
  isDragging?: boolean;
  dragHandleProps?: HTMLAttributes<HTMLButtonElement>;
}) {
  const contacts = c.lead_count ?? 0;
  const { progress, replies } = campaignRates(c);
  const isRunning = !archived && c.status === "running";
  const isDemo = isDemoPreviewId(c.id);
  const hasInvite = c.has_invite_step !== false;
  const statusLabel = campaignStatusLabel(c);
  const createdOn =
    c.created_at && !isDemo
      ? new Date(c.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      : null;
  const cellStyle = dragCellStyle(dragShift, dragTransition, isDragging);

  return (
    <tr
      ref={setRowRef}
      onClick={onEdit}
      onPointerEnter={() => {
        if (isDemo) return;
        onPrefetch?.();
      }}
      onKeyDown={(e) => {
        if (isDemo) return;
        if ((e.target as HTMLElement).closest("[data-reorder-handle]")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEdit();
        }
      }}
      tabIndex={isDemo ? undefined : 0}
      title={
        isDemo
          ? "Sample data — turn off Sample data to open a campaign"
          : undefined
      }
      className={`group border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0c5290]/40 ${
        isDragging ? "shadow-md shadow-slate-200/80" : ""
      } ${isDemo ? "" : "cursor-pointer"}`}
    >
      {showReorderColumn ? (
        <td className="w-5 py-3.5 pl-1.5 pr-0 align-middle" style={cellStyle}>
          {reorderable ? (
            <button
              type="button"
              className="inline-flex h-5 w-3.5 cursor-grab items-center justify-center text-slate-300 hover:text-slate-500 active:cursor-grabbing touch-none"
              aria-label={`Reorder ${c.name}`}
              data-reorder-handle=""
              {...dragHandleProps}
              onClick={(event) => event.stopPropagation()}
            >
              <GripVertical className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
            </button>
          ) : null}
        </td>
      ) : null}
      <td
        className={
          showReorderColumn
            ? "py-3.5 pl-1.5 pr-4 align-middle"
            : "px-4 py-3.5 align-middle"
        }
        style={cellStyle}
      >
        <CampaignOnOffToggle
          on={isRunning}
          busy={busy}
          disabled={archived || (!canToggle && !isRunning)}
          onChange={onToggle}
        />
      </td>
      {/* w-full + max-w-0: the name column takes the spare room and long names
          take two lines, then end in "…", instead of stretching the table past the row menu. */}
      <td className="w-full max-w-0 px-3 py-3.5 align-middle" style={cellStyle}>
        <div className="flex min-w-0 max-w-full items-center gap-2 text-left">
          <span title={createdOn ? `${c.name}\nCreated ${createdOn}` : c.name} className="line-clamp-2 min-w-0 text-ui font-semibold tracking-tight text-slate-900 group-hover:text-[#0c5290]">
            {c.name}
          </span>
          {c.bca_new ? (
            <span className={badgeClass("blue", "shrink-0")} title="Added by BCA. Shows New until the coach opens it.">
              New
            </span>
          ) : null}
          {statusLabel ? (
            <span className="shrink-0 text-caption font-medium text-slate-400">
              {statusLabel}
            </span>
          ) : null}
        </div>
        {c.scheduled_start_at && !isRunning && !archived ? (
          <div className="mt-1">
            <span className={badgeClass("amber", "max-w-full items-start whitespace-normal rounded-lg")} title={`Turns on by itself at this time (${timeZoneName(c.timezone || undefined)}). Change it in the campaign's Settings.`}>
              <Clock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
              Scheduled for {scheduledStartLabel(c.scheduled_start_at, c.timezone || undefined)}
            </span>
          </div>
        ) : null}
        <div className="mt-1 max-w-[14rem]">
          <CampaignQueueCell
            sent={progress.sent}
            total={contacts}
            failed={progress.failed}
            queued={progress.queued}
            dailyLimit={c.daily_invite_limit}
            running={isRunning}
            hasInviteStep={hasInvite}
            layout="row"
          />
        </div>
      </td>
      <td className="px-3 py-3.5 align-middle" style={cellStyle}>
        <div className="flex justify-center">
          <CampaignChannelPills
            channels={c.channels}
            campaignChannel={c.channel}
            variant="stack"
          />
        </div>
      </td>
      <td className="px-4 py-3.5 align-middle" style={cellStyle}>
        <CampaignCompactDial
          label="Connect"
          numerator={progress.connected}
          denominator={progress.requests ?? progress.sent}
          queued={progress.queued}
          muted={!hasInvite}
        />
      </td>
      <td className="px-4 py-3.5 align-middle" style={cellStyle}>
        <CampaignReplyMix
          positive={replies.positive}
          negative={replies.negative}
          other={replies.other}
        />
      </td>
      <td
        className="sticky right-0 bg-white py-3.5 pl-2 pr-3 align-middle group-hover:bg-slate-50"
        style={cellStyle}
      >
        <RowMenu
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          busy={busy || isDemo}
          onEdit={onEdit}
          onSettings={onSettings}
          onDuplicate={onDuplicate}
          onSaveTemplate={onSaveTemplate}
          onArchive={onArchive}
          onUnarchive={onUnarchive}
          onDelete={onDelete}
        />
      </td>
    </tr>
  );
}

function SortableCampaignRow({
  reorderable,
  ...props
}: {
  campaign: Campaign;
  reorderable: boolean;
} & Omit<
  Parameters<typeof CampaignTableRow>[0],
  | "reorderable"
  | "setRowRef"
  | "dragShift"
  | "dragTransition"
  | "isDragging"
  | "dragHandleProps"
>) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: props.campaign.id,
    disabled: !reorderable,
  });

  return (
    <CampaignTableRow
      {...props}
      reorderable={reorderable}
      setRowRef={setNodeRef}
      dragShift={reorderable ? CSS.Translate.toString(transform) : undefined}
      dragTransition={transition}
      isDragging={isDragging}
      dragHandleProps={
        reorderable ? { ...attributes, ...listeners } : undefined
      }
    />
  );
}

export function LinkedInCampaignsOverview() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { impersonatingCoachId } = useImpersonation();
  const prefix = (pathname.startsWith("/admin") ? "/admin" : "/coach") as
    | "/admin"
    | "/coach";
  const cacheKey = hubQueryKey("campaigns", impersonatingCoachId);
  const cached = peekHubQuery<CampaignsHubPayload>(cacheKey);

  const [accounts, setAccounts] = useState<Account[]>(
    () => cached?.accounts ?? []
  );
  const [campaigns, setCampaigns] = useState<Campaign[]>(
    () => (cached?.campaigns as unknown as Campaign[]) ?? []
  );
  const [archivedCampaigns, setArchivedCampaigns] = useState<Campaign[]>(
    () => (cached?.archivedCampaigns as unknown as Campaign[]) ?? []
  );
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [loading, setLoading] = useState(() => !cached);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showSending, setShowSending] = useState(false);
  const [configured, setConfigured] = useState(() => cached?.configured ?? true);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [saveTemplateFor, setSaveTemplateFor] = useState<Campaign | null>(null);
  const [duplicateFor, setDuplicateFor] = useState<Campaign | null>(null);
  // In-app confirmation. window.confirm is unreliable (embedded browsers can
  // suppress it or not implement it), which made Delete look like a no-op.
  const [confirmRequest, setConfirmRequest] = useState<{
    kind: "archive" | "delete";
    campaign: Campaign;
  } | null>(null);
  const [coachSlug, setCoachSlug] = useState<string | null>(
    () => cached?.coachSlug ?? null
  );
  // Slug from the previous coach must not keep sample data on after a switch.
  const [slugSession, setSlugSession] = useState<string | null>(
    impersonatingCoachId
  );
  const [appOrigin, setAppOrigin] = useState("");
  const { enabled: sampleDataOn, setEnabled: setPreview } = useCampaignDemoPreview();
  const slugForSample =
    (impersonatingCoachId ?? null) === slugSession ? coachSlug : null;
  const preview = campaignSamplePreviewActive({
    stored: sampleDataOn,
    impersonating: Boolean(impersonatingCoachId),
    coachSlug: slugForSample,
  });
  const showSampleToggle =
    !impersonatingCoachId || isSamplePreviewCoachSlug(slugForSample);
  const view = campaignsHubViewForPath(pathname);
  const magnetsTab = view === "magnets";
  // Cards for admins while Zander compares (switch in the top bar); coaches keep rows.
  const magnetCards = prefix === "/admin" && leadMagnetsVersion(searchParams.get("v")) === "cards";
  const poolTab = view === "pool";
  const [poolHubMounted, setPoolHubMounted] = useState(poolTab);
  const linkedinConnected = searchParams.get("linkedin");

  useEffect(() => {
    if (poolTab) setPoolHubMounted(true);
  }, [poolTab]);

  const sorted = useMemo(
    () =>
      orderCampaignsForDisplay(preview ? demoPreviewCampaigns() : campaigns),
    [campaigns, preview]
  );
  const canReorder = !preview;
  const ignoreRowClick = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  const poolCampaigns = useMemo(() => {
    const partitioned = partitionOutreachCampaigns(campaigns);
    // Lead magnet follow-ups go last: Lead Lists names them in the Campaign
    // column but leaves them out of its menus.
    return [
      ...partitioned.ordered,
      ...partitioned.more,
      ...campaigns.filter((campaign) =>
        isMagnetPlaybookId(campaign.source_playbook_id)
      ),
    ];
  }, [campaigns]);
  const rates = useMemo(() => {
    let connected = 0;
    let sent = 0;
    const replies = { positive: 0, negative: 0, other: 0 };
    const source = preview ? demoPreviewCampaigns() : campaigns;
    for (const campaign of source) {
      const next = campaignRates(campaign);
      connected += next.progress.connected;
      sent += next.progress.requests ?? next.progress.sent;
      replies.positive += next.replies.positive;
      replies.negative += next.replies.negative;
      replies.other += next.replies.other;
    }
    return {
      connect: { numerator: connected, denominator: sent },
      replies,
    };
  }, [campaigns, preview]);
  const displayAccounts = preview ? [DEMO_PREVIEW_ACCOUNT] : accounts;
  const primaryAccount = displayAccounts[0] ?? null;
  const okLinkedInAccount =
    displayAccounts.find((account) => isOkLinkedInAccount(account)) ?? null;
  const showConnectLinkedIn =
    !preview && configured && !okLinkedInAccount && !loading;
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

  useEffect(() => {
    setAppOrigin(window.location.origin);
  }, []);

  const applyPayload = useCallback((payload: CampaignsHubPayload) => {
    setConfigured(payload.configured);
    setAccounts(payload.accounts);
    setCampaigns(payload.campaigns as unknown as Campaign[]);
    setArchivedCampaigns(payload.archivedCampaigns as unknown as Campaign[]);
    setCoachSlug(payload.coachSlug);
  }, []);

  const load = useCallback(
    async (force = false) => {
      const payload = await fetchHubQuery(cacheKey, loadCampaignsHubPayload, {
        force,
      });
      applyPayload(payload);
    },
    [applyPayload, cacheKey]
  );
  // Ava made, renamed or switched a campaign from her panel.
  useAvaChanges(() => load(true));

  useEffect(() => {
    let cancelled = false;
    setSlugSession(impersonatingCoachId);
    (async () => {
      const hit = peekHubQuery<CampaignsHubPayload>(cacheKey);
      if (hit) applyPayload(hit);
      else {
        setCoachSlug(null);
        setLoading(true);
      }
      setError(null);
      try {
        await load(false);
        if (linkedinConnected === "connected") {
          const headers = await authHeaders();
          if (headers) {
            await fetch("/api/coach/linkedin-outreach/accounts", {
              method: "POST",
              headers,
              body: JSON.stringify({ action: "sync" }),
            });
            if (!cancelled) await load(true);
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Load failed.";
        if (
          !cancelled &&
          !hit &&
          !/aborted|AbortError/i.test(message)
        ) {
          setError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyPayload, cacheKey, impersonatingCoachId, load, linkedinConnected]);

  async function connectLinkedIn() {
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/linkedin-outreach/accounts", {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) {
        throw new Error(body.error || "Could not start LinkedIn connect.");
      }
      window.location.href = body.url as string;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connect failed.");
      setBusy(false);
    }
  }

  /** Creates the campaign and returns it (no page change). */
  async function postCampaign(input: {
    name: string;
    libraryTemplateId?: string;
    channel?: "linkedin" | "email" | "whatsapp";
  }): Promise<{ id: string; name: string; status: string; channel?: string }> {
    const headers = await authHeaders();
    if (!headers) throw new Error("Sign in required.");
    const res = await fetch("/api/coach/linkedin-outreach/campaigns", {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: input.name.trim(),
        channel: input.channel ?? "linkedin",
        outreach_account_id:
          input.channel === "email"
            ? mailingAccount?.id ?? null
            : input.channel === "whatsapp"
              ? whatsappAccount?.id ?? null
              : okLinkedInAccount?.id ?? null,
        ...(input.libraryTemplateId
          ? { library_template_id: input.libraryTemplateId }
          : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Create failed.");
    invalidateHubQuery(hubQueryKey("campaigns", impersonatingCoachId));
    return body.campaign;
  }

  async function createCampaign(input: {
    name: string;
    libraryTemplateId?: string;
    channel?: "linkedin" | "email" | "whatsapp";
  }) {
    setBusy(true);
    setError(null);
    try {
      const campaign = await postCampaign(input);
      setShowCreate(false);
      router.push(`${prefix}/campaigns/${campaign.id}?tab=steps`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed.");
    } finally {
      setBusy(false);
    }
  }

  async function persistCampaignOrder(nextIds: string[]) {
    const orderOf = new Map(nextIds.map((id, index) => [id, index]));
    const previous = campaigns;
    const previousOrders = new Map(
      campaigns.map((campaign) => [campaign.id, campaign.list_order ?? null])
    );
    const nextCampaigns = campaigns.map((campaign) =>
      orderOf.has(campaign.id)
        ? { ...campaign, list_order: orderOf.get(campaign.id) ?? null }
        : campaign
    );
    setCampaigns(nextCampaigns);
    const patchOrders = (
      orders: Map<string, number | null>
    ) => {
      patchHubQuery<CampaignsHubPayload>(cacheKey, (prev) => ({
        ...prev,
        campaigns: prev.campaigns.map((row) => {
          const id = typeof row.id === "string" ? row.id : "";
          if (!orders.has(id)) return row;
          return { ...row, list_order: orders.get(id) };
        }),
      }));
    };
    patchOrders(orderOf);
    setError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/linkedin-outreach/campaigns/reorder", {
        method: "POST",
        headers,
        body: JSON.stringify({ ids: nextIds }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not save the order.");
    } catch (err) {
      setCampaigns(previous);
      patchOrders(previousOrders);
      setError(err instanceof Error ? err.message : "Could not save the order.");
    }
  }

  function onCampaignDragEnd(event: DragEndEvent) {
    ignoreRowClick.current = true;
    window.setTimeout(() => {
      ignoreRowClick.current = false;
    }, 80);
    const { active, over } = event;
    if (!canReorder || !over || active.id === over.id) return;
    const ids = sorted.map((campaign) => campaign.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    void persistCampaignOrder(arrayMove(ids, oldIndex, newIndex));
  }

  /** The coach opened a campaign BCA added: it stops showing New. */
  async function markSeen(id: string) {
    setCampaigns((rows) => rows.map((row) => (row.id === id ? { ...row, bca_new: false } : row)));
    patchHubQuery<CampaignsHubPayload>(cacheKey, (prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((row) => (row.id === id ? { ...row, bca_new: false } : row)),
    }));
    const headers = await authHeaders();
    if (!headers) return;
    await fetch(`/api/coach/linkedin-outreach/campaigns/${id}`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ seen: true }),
    }).catch(() => null);
  }

  async function quickToggle(campaign: Campaign) {
    if (isDemoPreviewId(campaign.id) || campaign.status === "completed") return;
    const next = campaign.status === "running" ? "paused" : "running";
    if (next === "running" && campaign.channel === "email") {
      if (!mailingAccount) {
        setError("Connect Gmail or Outlook before starting an email campaign.");
        return;
      }
    } else if (next === "running" && campaign.channel === "whatsapp") {
      if (!whatsappAccount) {
        setError("Connect WhatsApp before starting a WhatsApp campaign.");
        return;
      }
    } else if (next === "running" && !okLinkedInAccount) {
      setError("Connect LinkedIn before starting a campaign.");
      return;
    }
    const prevStatus = campaign.status;
    setCampaigns((rows) =>
      rows.map((row) =>
        row.id === campaign.id
          ? { ...row, status: next, ...(next === "running" ? { scheduled_start_at: null } : {}) }
          : row
      )
    );
    setError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaign.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: next,
            outreach_account_id:
              campaign.channel === "email"
                ? mailingAccount?.id ?? null
                : campaign.channel === "whatsapp"
                  ? whatsappAccount?.id ?? null
                  : okLinkedInAccount?.id ?? null,
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Update failed.");
      // Soft refresh in background; toggle already flipped.
      void load(true);
    } catch (err) {
      setCampaigns((rows) =>
        rows.map((row) =>
          row.id === campaign.id ? { ...row, status: prevStatus } : row
        )
      );
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function duplicateCampaign(campaign: Campaign, copy: DuplicateCopy) {
    if (isDemoPreviewId(campaign.id)) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaign.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ action: "duplicate", copy }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Duplicate failed.");
      setDuplicateFor(null);
      await load(true);
      if (body.campaign?.id) {
        router.push(`${prefix}/campaigns/${body.campaign.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Duplicate failed.");
    } finally {
      setBusy(false);
    }
  }

  async function archiveCampaign(campaign: Campaign) {
    if (isDemoPreviewId(campaign.id)) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaign.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ action: "archive" }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Archive failed.");
      setArchivedOpen(true);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Archive failed.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCampaign(campaign: Campaign) {
    if (isDemoPreviewId(campaign.id)) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders();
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
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  async function unarchiveCampaign(campaign: Campaign) {
    if (isDemoPreviewId(campaign.id)) return;
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch(
        `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(campaign.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ action: "unarchive" }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not restore campaign.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore campaign.");
    } finally {
      setBusy(false);
    }
  }

  const campaignsTab = !poolTab && !magnetsTab;

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden">
      {error && !showCreate ? (
        <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="shrink-0">
        <CampaignsSubTabs
          prefix={prefix}
          active={magnetsTab ? "magnets" : poolTab ? "pool" : "campaigns"}
          lead={magnetsTab ? <ContentCrumbs items={[{ label: "Lead magnets" }]} /> : undefined}
          actions={
            magnetsTab ? (
              <LeadMagnetSettingsButton impersonatingCoachId={impersonatingCoachId} prefix={prefix} />
            ) : campaignsTab ? (
              <>
                {preview || okLinkedInAccount ? (
                  <button
                    type="button"
                    onClick={() => setShowSending(true)}
                    aria-label="Sending settings"
                    className={buttonClass("second", "small")}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" strokeWidth={2.25} aria-hidden />
                    Sending settings
                  </button>
                ) : null}
                <button
                  type="button"
                  data-tour="campaigns-new"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setShowCreate(true);
                  }}
                  className={buttonClass("main", "small")}
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
                  New Campaign
                </button>
              </>
            ) : undefined
          }
        />
      </div>

      {campaignsTab ? (
        <div className="min-h-0 flex-1 overflow-y-auto pb-28">
          <div className="campaigns-overview-grid flex flex-col gap-4 pt-4 xl:grid xl:grid-cols-[minmax(0,1fr)_27rem] xl:grid-rows-[auto_1fr]">
            <div data-tour="campaigns-activity" className="xl:col-start-1 xl:row-start-1">
              <CampaignOverviewHero
                connectRate={rates.connect}
                replies={rates.replies}
                preview={preview}
              />
            </div>
            {loading && !preview ? (
              <div className="py-16 text-center text-sm text-slate-500 xl:col-start-1 xl:row-start-2">
                Loading campaigns…
              </div>
            ) : (
              <div data-tour="campaigns-list" className={cardClass("plain", "flex flex-col overflow-hidden xl:col-start-1 xl:row-start-2 xl:h-full xl:min-h-0")}>
                {sorted.length === 0 && archivedCampaigns.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      No campaigns yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Create one to build a sequence and add LinkedIn leads.
                    </p>
                    <button
                      type="button"
                      data-tour="campaigns-new"
                      onClick={() => {
                        setError(null);
                        setShowCreate(true);
                      }}
                      className={buttonClass("main", "normal", "mt-4")}
                    >
                      <Plus
                        className="h-4 w-4"
                        strokeWidth={2.25}
                        aria-hidden
                      />
                      Create campaign
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="overflow-x-auto">
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={onCampaignDragEnd}
                      >
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-100 text-kicker font-semibold uppercase text-slate-400">
                            {canReorder ? (
                              <th scope="col" className="w-5 py-3 pl-1.5 pr-0 font-semibold">
                                <span className="sr-only">Reorder</span>
                              </th>
                            ) : null}
                            <th
                              scope="col"
                              className={
                                canReorder
                                  ? "w-14 py-3 pl-1.5 pr-4 font-semibold"
                                  : "w-14 px-4 py-3 font-semibold"
                              }
                            >
                              <span className="sr-only">On or off</span>
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-3 font-semibold"
                            >
                              Campaign
                            </th>
                            <th
                              scope="col"
                              className="w-[5rem] px-3 py-3 text-center font-semibold"
                            >
                              Via
                            </th>
                            <th
                              scope="col"
                              className="w-[13rem] px-4 py-3 font-semibold"
                            >
                              Connect
                            </th>
                            <th
                              scope="col"
                              className="w-[12rem] px-4 py-3 font-semibold"
                            >
                              Replies
                            </th>
                            <th scope="col" className="sticky right-0 w-12 bg-white py-3 pl-2 pr-3">
                              <span className="sr-only">Actions</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {sorted.length === 0 ? (
                            <tr>
                              <td
                                colSpan={canReorder ? 7 : 6}
                                className="px-6 py-10 text-center"
                              >
                                <p className="text-sm font-medium text-slate-800">
                                  No active campaigns
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  Restore one from Archived, or create a new
                                  campaign.
                                </p>
                              </td>
                            </tr>
                          ) : (
                            <SortableContext
                              items={sorted.map((campaign) => campaign.id)}
                              strategy={verticalListSortingStrategy}
                            >
                            {sorted.map((c) => {
                              const isRunning = c.status === "running";
                              const isEmail = c.channel === "email";
                              const isWhatsApp = c.channel === "whatsapp";
                              const isDemo = isDemoPreviewId(c.id);
                              const canToggle =
                                !isDemo &&
                                c.status !== "completed" &&
                                (isRunning ||
                                  (isEmail
                                    ? Boolean(mailingAccount)
                                    : isWhatsApp
                                      ? Boolean(whatsappAccount)
                                      : Boolean(okLinkedInAccount)));
                              return (
                                <SortableCampaignRow
                                  key={c.id}
                                  campaign={c}
                                  showReorderColumn={canReorder}
                                  reorderable={canReorder && !isDemo}
                                  busy={busy}
                                  menuOpen={menuOpenId === c.id}
                                  onMenuOpenChange={(next) =>
                                    setMenuOpenId(next ? c.id : null)
                                  }
                                  canToggle={canToggle}
                                  onToggle={() => void quickToggle(c)}
                                  onEdit={() => {
                                    if (ignoreRowClick.current || isDemo) return;
                                    if ("bca_new" in c && c.bca_new && !impersonatingCoachId) void markSeen(c.id);
                                    router.push(`${prefix}/campaigns/${c.id}`);
                                  }}
                                  onPrefetch={() => {
                                    if (isDemo) return;
                                    prefetchCampaignDetail(c.id);
                                    try {
                                      router.prefetch(
                                        `${prefix}/campaigns/${c.id}`
                                      );
                                    } catch {
                                      /* prefetch is best-effort */
                                    }
                                  }}
                                  onSettings={() =>
                                    router.push(
                                      `${prefix}/campaigns/${c.id}?settings=1`
                                    )
                                  }
                                  onDuplicate={() => {
                                    setError(null);
                                    setDuplicateFor(c);
                                  }}
                                  onSaveTemplate={() => setSaveTemplateFor(c)}
                                  onArchive={() =>
                                    setConfirmRequest({
                                      kind: "archive",
                                      campaign: c,
                                    })
                                  }
                                  onDelete={() =>
                                    setConfirmRequest({
                                      kind: "delete",
                                      campaign: c,
                                    })
                                  }
                                />
                              );
                            })}
                            </SortableContext>
                          )}
                          {!preview && archivedCampaigns.length > 0 ? (
                            <>
                              <tr>
                                <td colSpan={canReorder ? 7 : 6} className="p-0">
                                  <button
                                    type="button"
                                    aria-expanded={archivedOpen}
                                    onClick={() =>
                                      setArchivedOpen((open) => !open)
                                    }
                                    className="flex w-full items-center justify-center gap-1.5 bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-800"
                                  >
                                    <Archive
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden
                                    />
                                    <span>
                                      Archived
                                      <span className="font-normal text-slate-400">
                                        {" "}
                                        · {archivedCampaigns.length}
                                      </span>
                                    </span>
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition ${
                                        archivedOpen ? "rotate-180" : ""
                                      }`}
                                      aria-hidden
                                    />
                                  </button>
                                </td>
                              </tr>
                              {archivedOpen
                                ? archivedCampaigns.map((c) => (
                                    <CampaignTableRow
                                      key={c.id}
                                      campaign={c}
                                      archived
                                      showReorderColumn={canReorder}
                                      busy={busy}
                                      menuOpen={menuOpenId === c.id}
                                      onMenuOpenChange={(next) =>
                                        setMenuOpenId(next ? c.id : null)
                                      }
                                      canToggle={false}
                                      onToggle={() => undefined}
                                      onEdit={() =>
                                        router.push(
                                          `${prefix}/campaigns/${c.id}`
                                        )
                                      }
                                      onPrefetch={() => {
                                        prefetchCampaignDetail(c.id);
                                        try {
                                          router.prefetch(
                                            `${prefix}/campaigns/${c.id}`
                                          );
                                        } catch {
                                          /* prefetch is best-effort */
                                        }
                                      }}
                                      onSettings={() =>
                                        router.push(
                                          `${prefix}/campaigns/${c.id}?settings=1`
                                        )
                                      }
                                      onDuplicate={() => {
                                        setError(null);
                                        setDuplicateFor(c);
                                      }}
                                      onSaveTemplate={() => setSaveTemplateFor(c)}
                                      onUnarchive={() =>
                                        void unarchiveCampaign(c)
                                      }
                                      onDelete={() =>
                                        setConfirmRequest({
                                          kind: "delete",
                                          campaign: c,
                                        })
                                      }
                                    />
                                  ))
                                : null}
                            </>
                          ) : null}
                        </tbody>
                      </table>
                      </DndContext>
                    </div>
                  </div>
                )}
              </div>
            )}
            <aside className="flex w-full flex-col gap-3 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:w-auto">
              <div data-tour="campaigns-todo" className={cardClass("plain", "flex h-[min(34rem,calc(100dvh-12rem))] shrink-0 flex-col overflow-hidden")}>
                <CampaignActivityPane preview={preview} />
              </div>
              {/* Locked, the cards show sample numbers under the blur. */}
              <ConnectGate
                locked={showConnectLinkedIn}
                size="sm"
                className="rounded-2xl"
                contentClassName="flex flex-col gap-3"
                icon={<LinkedInSolidIcon className="h-full w-full" />}
                title="Connect LinkedIn"
                description="See your Social Selling Index and pending invites, and let your campaigns send for you."
                action={{
                  label: "Connect LinkedIn",
                  onClick: () => void connectLinkedIn(),
                  busy,
                  busyLabel: "Opening LinkedIn…",
                }}
                details={LINKEDIN_CONNECT_DETAILS}
              >
                <CampaignSsiCard
                  preview={preview || showConnectLinkedIn}
                  linkedInConnected={
                    preview ? true : loading ? undefined : Boolean(okLinkedInAccount)
                  }
                />
                <CampaignInvitesRailCard
                  preview={preview || showConnectLinkedIn}
                  linkedInConnected={
                    preview ? true : loading ? undefined : Boolean(okLinkedInAccount)
                  }
                />
              </ConnectGate>
            </aside>
          </div>
        </div>
      ) : null}

      {confirmRequest ? (
        <div className="fixed inset-0 z-[230] flex items-center justify-center bg-slate-900/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="campaign-confirm-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2
              id="campaign-confirm-title"
              className="text-base font-semibold text-slate-900"
            >
              {confirmRequest.kind === "delete"
                ? "Delete campaign?"
                : "Archive campaign?"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {confirmRequest.kind === "delete" ? (
                <>
                  <span className="font-medium text-slate-900">
                    “{confirmRequest.campaign.name}”
                  </span>{" "}
                  will be removed along with its steps and everyone in its
                  queue. Conversations and prospect records stay. This cannot
                  be undone.
                </>
              ) : (
                <>
                  <span className="font-medium text-slate-900">
                    “{confirmRequest.campaign.name}”
                  </span>{" "}
                  will stop sending and move to Archived. You can restore it
                  later.
                </>
              )}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRequest(null)}
                className={buttonClass("quiet", "small")}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const { kind, campaign } = confirmRequest;
                  setConfirmRequest(null);
                  if (kind === "delete") void deleteCampaign(campaign);
                  else void archiveCampaign(campaign);
                }}
                className={buttonClass(
                  confirmRequest.kind === "delete" ? "delete" : "main",
                  "small"
                )}
              >
                {confirmRequest.kind === "delete"
                  ? "Delete campaign"
                  : "Archive campaign"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <CampaignCreateModal
        open={showCreate}
        busy={busy}
        error={showCreate ? error : null}
        onClose={() => {
          if (busy) return;
          setShowCreate(false);
          setError(null);
        }}
        onCreateBlank={(name, channel) =>
          void createCampaign({ name, channel })
        }
        onCreateFromTemplate={(name, template) =>
          void createCampaign({ name, libraryTemplateId: template.id })
        }
      />

      <DuplicateCampaignModal
        campaign={duplicateFor}
        busy={busy}
        error={duplicateFor ? error : null}
        onClose={() => {
          if (busy) return;
          setDuplicateFor(null);
          setError(null);
        }}
        onDuplicate={(copy) => {
          if (duplicateFor) void duplicateCampaign(duplicateFor, copy);
        }}
      />

      <SaveCampaignTemplateModal
        campaign={saveTemplateFor}
        onClose={() => setSaveTemplateFor(null)}
      />

      <AccountSendingModal
        open={showSending}
        onClose={() => setShowSending(false)}
        preview={preview}
        linkedInConnected={preview || Boolean(okLinkedInAccount)}
      />

      {poolHubMounted ? (
        <div
          className={
            poolTab
              ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              : "hidden"
          }
        >
          <CampaignPoolHub
            campaigns={poolCampaigns}
            onToggleCampaign={(campaign) => {
              const full = campaigns.find((row) => row.id === campaign.id);
              if (full) void quickToggle(full);
            }}
            toggleBusy={busy}
            onCreateCampaign={async (name, channel) => {
              const campaign = await postCampaign({ name, channel });
              void load(true);
              return campaign;
            }}
            linkedInConnected={Boolean(okLinkedInAccount)}
            emailConnected={Boolean(mailingAccount)}
            whatsappConnected={Boolean(whatsappAccount)}
          />
        </div>
      ) : null}

      {/* Always built (two rows), so opening the tab never reloads it. */}
      <div
        className={
          magnetsTab
            ? "min-h-0 flex-1 overflow-y-auto pb-28 pt-4"
            : "hidden"
        }
      >
        {loading && !preview && !coachSlug ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Loading lead magnets…
          </div>
        ) : magnetCards ? (
          <div className="mx-auto w-[80%] max-w-6xl pt-7">
            <div data-tour="magnets-url" className="mb-5 flex justify-end">
              <PublicSlugEditor
                slug={coachSlug ?? ""}
                onSlugChange={(next) => setCoachSlug(next)}
                framed={false}
                layout="inline"
              />
            </div>
            {!coachSlug ? (
              <p className="mb-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Add your public URL slug so shareable links work.
              </p>
            ) : null}
            <LeadMagnetsList coachSlug={coachSlug} appOrigin={appOrigin} />
          </div>
        ) : (
          <div className={cardClass("plain", "overflow-hidden")}>
            <div data-tour="magnets-url" className="flex justify-end border-b border-slate-100 px-5 py-3">
              <PublicSlugEditor
                slug={coachSlug ?? ""}
                onSlugChange={(next) => setCoachSlug(next)}
                framed={false}
                layout="inline"
              />
            </div>
            {!coachSlug ? (
              <p className="border-b border-slate-100 bg-amber-50 px-5 py-3 text-sm text-amber-900">
                Add your public URL slug so shareable links work.
              </p>
            ) : null}
            <LeadMagnetsList coachSlug={coachSlug} appOrigin={appOrigin} />
          </div>
        )}
      </div>

      {showSampleToggle ? (
        <CampaignDemoPreviewToggle
          enabled={preview}
          onChange={setPreview}
          coachSlug={coachSlug}
        />
      ) : null}
    </div>
  );
}
