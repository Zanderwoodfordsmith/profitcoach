"use client";

import { buttonClass } from "@/components/ui/Button";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  Inbox,
  Link2,
  ListFilter,
  Loader2,
  Mail,
  MailOpen,
  Maximize2,
  Minimize2,
  Minus,
  Phone,
  RefreshCw,
  Search,
  Send,
  Star,
  StarOff,
  Trash2,
  X,
} from "lucide-react";
import {
  formatDayLabel,
  formatShortDate,
  formatShortDateTime,
  formatShortTime,
} from "@/lib/formatShortDate";
import {
  autoEmailReplySubject,
  consumeMessagingComposeDraft,
  clearMessagingComposeDraft,
  composeDraftPreview,
  getMessagingComposeDraft,
  messagingComposeDraftSummaries,
  nextComposeDraftChannel,
  peekMessagingComposeDraft,
  pruneMessagingComposeDrafts,
  setMessagingComposeDraft,
  type MessagingComposeChannel,
  type MessagingComposeDraftSummary,
} from "@/lib/messaging/composeDraft";
import {
  composerChannelMenuSections,
  composerChannelOptions,
  connectedComposerChannels,
  type ComposerChannelOption,
  type ComposerReplyChannel,
} from "@/lib/messaging/composerChannels";
import {
  conversationPersonName,
  inboundReplyChannels,
  looksLikePersonName,
} from "@/lib/messaging/conversationDisplay";
import {
  displayConversationPreview,
  extractReactionEmoji,
  isStoredReactionEventMessage,
  reactionChipsSummary,
  reactionsFromMessageMetadata,
} from "@/lib/messaging/messageReactions";
import { supabaseClient } from "@/lib/supabaseClient";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { isMailingProvider, providerLabel } from "@/lib/unipile/providers";
import { LinkedInSolidIcon } from "@/components/icons/LinkedInSolidIcon";
import { ConnectGate, ConnectGateIcon } from "@/components/ui/ConnectGate";
import { PROSPECT_INTERNAL_NOTE_EVENT } from "@/lib/messaging/internalNoteEvent";
import { getSessionUser } from "@/lib/supabaseAccessToken";
import {
  clearProspectOpenCaches,
  fetchThreadPage,
  peekProspectConversation,
  rememberProspectConversation,
  type PrefetchedConversation,
} from "@/lib/messaging/prefetchProspectOpen";
import {
  clearThreadCache,
  readThreadCache,
  writeThreadCache,
} from "@/lib/messaging/threadCache";
import {
  prefetchTopThread,
  recallTopConversation,
  rememberTopConversation,
} from "@/lib/messaging/topConversation";
import { fetchHubQuery, peekHubQuery, writeHubQuery } from "@/lib/getClients/hubQueryCache";
import { hubQueryKey } from "@/lib/getClients/hubKeys";
import {
  loadConversationsHubPayload,
  type ConversationsHubPayload,
} from "@/lib/getClients/hubFetchers";
import {
  mergeMessagesChronological,
  shouldAutoloadOlder,
  THREAD_LIST_FAST_LIMIT,
  THREAD_MESSAGE_PAGE_SIZE,
  THREAD_PREFETCH_COUNT,
} from "@/lib/messaging/threadWindow";
import {
  EMPTY_INBOX_FILTERS,
  conversationMatchesFilters,
  inboxFiltersActive,
  isOtherEmailConversation,
  toggleExcludedTag,
  toggleInboxFlag,
  type InboxChannelFilter,
  type InboxFilters,
} from "@/lib/messaging/inboxFilters";
import { isOpenLeadStatus } from "@/lib/unipile/campaignLeadActivity";
import { ProspectCampaignsPanel } from "@/components/messaging/ProspectCampaignsPanel";
import { WhatsAppGlyph } from "@/components/icons/WhatsAppGlyph";
import {
  ChatComposerTools,
  MessageAttachments,
  revokePendingFiles,
  ScheduleMessageModal,
  type PendingComposerFile,
  type PendingVideoNote,
  type PendingVoiceNote,
} from "@/components/messaging/ComposerMediaTools";
import { FileDropZone, sortDroppedFiles, voiceNoteFromFile } from "@/components/messaging/FileDropZone";
import { NewConversationPicker } from "@/components/messaging/NewConversationPicker";
import { ReplySnippetPicker } from "@/components/messaging/ReplySnippetPicker";
import { ReplyDispositionBar } from "@/components/messaging/ReplyDispositionBar";
import { AvaDraftBar } from "@/components/messaging/AvaDraftBar";
import { ReplyCopilotButton } from "@/components/messaging/ReplyCopilotButton";
import { ReplyStyleButton } from "@/components/messaging/ReplyStyleButton";
import { ScorecardInsertButtons } from "@/components/messaging/ScorecardInsertButtons";
import {
  ScheduledMessageCard,
  type ScheduledThreadMessage,
} from "@/components/messaging/ScheduledMessageCard";
import type { ReplyDisposition } from "@/lib/prospects/replyDispositionInfer";
import { inferReplyDisposition } from "@/lib/prospects/replyDispositionInfer";
import {
  EditPersonNameButton,
  EditPersonPhotoButton,
} from "@/components/contacts/EditPersonIdentityButtons";
import { PersonIdentityDialog } from "@/components/contacts/PersonIdentityDialog";
import { savePersonIdentity } from "@/lib/contacts/savePersonIdentity";
import { suggestContactIdentity } from "@/lib/contacts/suggestContactIdentity";
import { ProspectContactFields } from "@/components/prospects/ProspectContactFields";
import { ProspectDetailsHeader } from "@/components/prospects/ProspectDetailsHeader";
import { ProspectMergeDuplicates } from "@/components/prospects/ProspectMergeDuplicates";
import { SamePersonMerge } from "@/components/messaging/SamePersonMerge";
import { DeleteProspectsDialog } from "@/components/prospects/DeleteProspectsDialog";
import { ScorecardGlanceModal } from "@/components/scorecard/ScorecardGlanceModal";
import { fieldClass } from "@/components/ui/Field";
import { badgeClass } from "@/components/ui/Badge";
import { formatPhoneDisplay } from "@/lib/formatPhoneDisplay";
import { copyTextToClipboard } from "@/lib/copyTextToClipboard";
import { bossProHubPath } from "@/lib/isBossWorkshopPath";
import { buildScorecardReportUrl } from "@/lib/scorecardReportLink";
import type { ProspectFieldPatch } from "@/lib/prospects/updateProspectFields";
import {
  PROSPECT_STATUS_OPTIONS,
  prospectStatusBadgeClass,
} from "@/lib/prospectStatus";
import "./prospectViewTransition.css";
import { useTourExamples } from "@/lib/tour/tourExamples";

type InboxTab = "unread" | "all" | "recent" | "starred";
type ChannelFilter = InboxChannelFilter;
type InboxSort = "newest" | "oldest" | "unread";
type ReplyChannel =
  | "email"
  | "sms"
  | "whatsapp"
  | "comment"
  | "linkedin"
  | "instagram"
  | "messenger";

type ConversationRow = {
  id: string;
  subject: string | null;
  prospect_name: string | null;
  prospect_email: string | null;
  prospect_phone: string | null;
  prospect_avatar_url?: string | null;
  prospect_linkedin_url?: string | null;
  prospect_business_name?: string | null;
  last_message_at: string;
  contact_id?: string | null;
  booking_id?: string | null;
  starred?: boolean;
  unread_count?: number;
  last_preview?: string | null;
  last_channel?: string | null;
  last_direction?: string | null;
  has_inbound?: boolean | null;
  prospect_tags?: string[];
  in_campaign?: boolean;
  campaign_ids?: string[];
  in_pool?: boolean;
  contact_type?: string | null;
  reply_channels?: string[];
  unipile_chat_id?: string | null;
  /** How many channel threads were collapsed into this inbox row. */
  thread_count?: number;
  sibling_conversation_ids?: string[];
};

function personNameKey(name: string | null | undefined): string {
  return (name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function samePersonName(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const left = personNameKey(a);
  const right = personNameKey(b);
  if (!left || !right) return true;
  if (left === right) return true;
  return left.split(" ")[0] === right.split(" ")[0];
}

/** Side-panel contact must be the same person as the open inbox row. */
function prospectFitsConversation(
  prospect: ProspectDetails | null,
  conversation: ConversationRow | null | undefined
): boolean {
  if (!prospect) return false;
  if (!conversation) return false;
  if (
    looksLikePersonName(conversation.prospect_name) &&
    looksLikePersonName(prospect.full_name) &&
    !samePersonName(conversation.prospect_name, prospect.full_name)
  ) {
    return false;
  }
  if (conversation.contact_id && prospect.id !== conversation.contact_id) {
    return false;
  }
  return true;
}

function pinnedConversationIdentity(
  current: ConversationRow,
  incoming: ConversationRow | null | undefined,
  contactName?: string | null
): Pick<ConversationRow, "prospect_name" | "prospect_avatar_url"> {
  const incomingName = (contactName || incoming?.prospect_name || "").trim() || null;
  const keepCurrentName =
    looksLikePersonName(current.prospect_name) &&
    looksLikePersonName(incomingName) &&
    !samePersonName(current.prospect_name, incomingName);
  return {
    prospect_name: keepCurrentName
      ? current.prospect_name
      : incomingName || current.prospect_name,
    prospect_avatar_url: keepCurrentName
      ? current.prospect_avatar_url
      : incoming?.prospect_avatar_url || current.prospect_avatar_url,
  };
}

function conversationForContact(
  conversations: Array<Record<string, unknown>> | undefined,
  contactId: string | undefined
): ConversationRow | null {
  if (!contactId || !conversations?.length) return null;
  const match = conversations.find((row) => row.contact_id === contactId);
  return match ? (match as ConversationRow) : null;
}

function asConversationRow(row: PrefetchedConversation): ConversationRow {
  return {
    id: row.id,
    subject: row.subject ?? null,
    prospect_name: row.prospect_name ?? null,
    prospect_email: row.prospect_email ?? null,
    prospect_phone: row.prospect_phone ?? null,
    prospect_avatar_url: row.prospect_avatar_url ?? null,
    prospect_linkedin_url: row.prospect_linkedin_url ?? null,
    prospect_business_name: row.prospect_business_name ?? null,
    last_message_at: row.last_message_at || new Date().toISOString(),
    contact_id: row.contact_id ?? null,
    starred: Boolean(row.starred),
    unread_count: row.unread_count ?? 0,
    last_preview: row.last_preview ?? null,
    last_channel: row.last_channel ?? null,
    last_direction: row.last_direction ?? null,
  };
}

type MessageAttachment = {
  path?: string;
  mime: string;
  size?: number;
  filename: string;
  signedUrl?: string | null;
  kind?: string;
};

type MessageRow = {
  id: string;
  conversation_id?: string;
  channel: string;
  direction: string;
  status: string;
  subject: string | null;
  body_text: string | null;
  from_address: string | null;
  to_address: string | null;
  provider_error: string | null;
  created_at: string;
  /** They read it (Unipile read receipt): shows "Seen". */
  read_at?: string | null;
  metadata?: Record<string, unknown> | null;
  attachments?: MessageAttachment[];
};

/** Client-only outbound bubble shown while upload/send is in flight. */
type OptimisticMessage = MessageRow & {
  conversationId: string;
  localUrls: string[];
};

function isOptimisticId(id: string) {
  return id.startsWith("pending:");
}

type ProspectDetails = {
  id: string;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  job_title: string | null;
  email: string | null;
  business_name: string | null;
  linkedin_url?: string | null;
  company_website?: string | null;
  phone: string | null;
  headline?: string | null;
  about?: string | null;
  location?: string | null;
  photo_url?: string | null;
  prospect_status: string | null;
  boss_score: number | null;
  boss_score_at: string | null;
  boss_score_report_token?: string | null;
  boss_score_premium: number | null;
  boss_score_premium_at: string | null;
  boss_level: string | null;
  revenue: string | null;
  team_size: string | null;
  tags?: string[];
  has_whatsapp?: boolean;
  whatsapp_on?: boolean | null;
  reply_disposition?: string | null;
  /** contacts.type — "prospect" or "client". */
  type?: string;
};

type BookingDetails = {
  id: string;
  starts_at: string;
  ends_at: string | null;
  status: string | null;
  prospect_timezone: string | null;
  meeting_join_url: string | null;
  meeting_location_type: string | null;
};

type ActivityEvent = {
  id: string;
  type: string;
  at: string;
  title: string;
  detail?: string | null;
  href?: string | null;
};

type ProspectCampaignMembership = {
  id: string;
  campaignId: string;
  name: string;
  leadStatus: string;
  addedAt: string;
};

type FeedItem =
  | { kind: "message"; at: string; message: MessageRow }
  | { kind: "activity"; at: string; activity: ActivityEvent }
  | { kind: "scheduled"; at: string; scheduled: ScheduledThreadMessage };

function previewText(body: string | null | undefined, max = 96): string {
  const compact = displayConversationPreview(body);
  if (!compact) return "";
  if (compact.length <= max) return compact;
  return `${compact.slice(0, max).trimEnd()}…`;
}

function MessageReactionChips({
  reactions,
  align,
}: {
  reactions: ReturnType<typeof reactionsFromMessageMetadata>;
  align: "left" | "right";
}) {
  if (!reactions.length) return null;
  const summary = reactionChipsSummary(reactions);
  if (!summary) return null;
  return (
    <div
      className={`mt-1 flex ${
        align === "right" ? "justify-end" : "justify-start"
      }`}
    >
      <span
        className="inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-ui leading-none shadow-sm ring-1 ring-slate-200/90"
        title={reactions
          .map((r) => r.value)
          .filter(Boolean)
          .join(" ")}
      >
        {summary}
      </span>
    </div>
  );
}

function messageAttachmentsOf(m: MessageRow): MessageAttachment[] {
  if (m.attachments?.length) return m.attachments;
  const raw = m.metadata?.attachments;
  if (!Array.isArray(raw)) return [];
  const out: MessageAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const filename =
      typeof r.filename === "string"
        ? r.filename
        : typeof r.path === "string"
          ? r.path.split("/").pop() || "file"
          : "file";
    out.push({
      path: typeof r.path === "string" ? r.path : undefined,
      mime: typeof r.mime === "string" ? r.mime : "application/octet-stream",
      size: typeof r.size === "number" ? r.size : undefined,
      filename,
      signedUrl: typeof r.signedUrl === "string" ? r.signedUrl : null,
      kind: typeof r.kind === "string" ? r.kind : undefined,
    });
  }
  return out;
}

function asNamedFile(blob: Blob, filename: string, mime?: string): Blob {
  const type = (mime || blob.type || "").split(";")[0]!.trim() || blob.type;
  try {
    return new File([blob], filename, { type });
  } catch {
    return blob;
  }
}

function initials(name: string | null | undefined): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function Avatar({
  name,
  url,
  size = "sm",
  tone = "neutral",
}: {
  name: string | null | undefined;
  url?: string | null;
  size?: "sm" | "md" | "lg";
  tone?: "neutral" | "sky";
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [url]);
  const sizeClass =
    size === "lg" ? "h-11 w-11 text-sm" : size === "md" ? "h-9 w-9 text-caption" : "h-8 w-8 text-caption";
  const toneClass =
    tone === "sky"
      ? "bg-sky-100 text-sky-800 ring-sky-200/80"
      : "bg-slate-200 text-slate-700 ring-slate-200/80";
  const ringClass = tone === "sky" ? "ring-sky-200/80" : "ring-slate-200/80";
  if (url && !broken) {
    return (
      <img
        key={url}
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ${ringClass}`}
      />
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ${sizeClass} ${toneClass}`}
    >
      {initials(name)}
    </span>
  );
}

function channelLabelOf(channel: string | null | undefined): string {
  const c = (channel || "").toLowerCase();
  if (c === "sms") return "SMS";
  if (c === "whatsapp") return "WhatsApp";
  if (c === "instagram") return "Instagram";
  if (c === "messenger") return "Messenger";
  if (c === "system" || c === "comment") return "Internal Comment";
  if (c === "linkedin") return "LinkedIn";
  if (c === "email") return "Email";
  return "Message";
}

function ChannelMark({
  channel,
  size = "sm",
}: {
  channel: string | null | undefined;
  size?: "sm" | "md";
}) {
  const c = (channel || "").toLowerCase();
  const box = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";

  if (c === "linkedin") {
    return <LinkedInSolidIcon className={`${box} shrink-0`} />;
  }
  if (c === "whatsapp") {
    return (
      <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
        <circle cx="12" cy="12" r="12" fill="#25D366" />
        <path
          fill="#fff"
          d="M12 5.6A6.4 6.4 0 005.6 12c0 1.13.3 2.18.82 3.1L5.5 18.5l2.87-.9A6.37 6.37 0 0012 18.4 6.4 6.4 0 0012 5.6zm3.7 8.86c-.16.4-.8.77-1.12.82-.3.05-.66.07-1.06-.06-.24-.08-.55-.18-.95-.35-1.66-.72-2.75-2.4-2.83-2.51-.08-.11-.66-.88-.66-1.7 0-.8.4-1.19.55-1.35.15-.16.31-.2.41-.2h.29c.1 0 .23 0 .35.27.14.32.47 1.15.51 1.24.04.08.06.17 0 .28-.06.11-.1.18-.19.28l-.27.3c-.08.08-.19.17-.08.29.16.24.7.8 1.5 1.3.86.52 1.28.58 1.53.68.16.06.32.05.44-.08.13-.12.5-.58.64-.78.13-.2.26-.16.45-.1.18.07 1.15.54 1.35.64.2.1.33.15.38.23.04.09.04.47-.09.87z"
        />
      </svg>
    );
  }
  if (c === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
        <rect width="24" height="24" rx="6" fill="#E4405F" />
        <rect
          x="6.2"
          y="6.2"
          width="11.6"
          height="11.6"
          rx="3.6"
          fill="none"
          stroke="#fff"
          strokeWidth="1.7"
        />
        <circle cx="12" cy="12" r="2.7" fill="none" stroke="#fff" strokeWidth="1.7" />
        <circle cx="16.1" cy="7.9" r=".95" fill="#fff" />
      </svg>
    );
  }
  if (c === "messenger") {
    return (
      <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
        <circle cx="12" cy="12" r="12" fill="#0084FF" />
        <path
          fill="#fff"
          d="M12 6.4c-3.2 0-5.8 2.4-5.8 5.5 0 1.73.86 3.27 2.2 4.28V18.6l2.02-1.1c.5.14 1.03.22 1.58.22 3.2 0 5.8-2.4 5.8-5.5S15.2 6.4 12 6.4zm.58 7.4l-1.48-1.58-2.88 1.58 3.18-3.37 1.52 1.58 2.84-1.58-3.18 3.37z"
        />
      </svg>
    );
  }
  if (c === "sms") {
    return (
      <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
        <circle cx="12" cy="12" r="12" fill="#0c5290" />
        <path
          fill="#fff"
          d="M7.4 7.6h9.2c.72 0 1.3.58 1.3 1.3v5.2c0 .72-.58 1.3-1.3 1.3h-3.1l-2.5 2.1v-2.1H7.4c-.72 0-1.3-.58-1.3-1.3V8.9c0-.72.58-1.3 1.3-1.3z"
        />
      </svg>
    );
  }
  if (c === "comment") {
    return <Eye className={`${box} shrink-0 text-slate-500`} strokeWidth={2} aria-hidden />;
  }
  if (c === "system") {
    return (
      <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
        <circle cx="12" cy="12" r="12" fill="#d97706" />
        <path
          fill="#fff"
          d="M15.1 7.2l1.7 1.7-6.6 6.6H8.5v-1.7l6.6-6.6zM7.4 16.2h9.2v1.2H7.4v-1.2z"
        />
      </svg>
    );
  }
  if (c === "email") {
    return (
      <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
        <circle cx="12" cy="12" r="12" fill="#0c5290" />
        <path
          fill="#fff"
          d="M6.6 8.2l5.4 3.5 5.4-3.5v7.6c0 .55-.45 1-1 1H7.6c-.55 0-1-.45-1-1V8.2zm9.9-1.2H7.5L12 10.4 16.5 7z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={`${box} shrink-0`} aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#475569" />
      <path
        fill="#fff"
        d="M6.6 8.2l5.4 3.5 5.4-3.5v7.6c0 .55-.45 1-1 1H7.6c-.55 0-1-.45-1-1V8.2zm9.9-1.2H7.5L12 10.4 16.5 7z"
      />
    </svg>
  );
}

function ChannelBadgeStack({
  channels,
  size = "sm",
}: {
  channels: string[] | null | undefined;
  size?: "sm" | "md";
}) {
  const unique = [...new Set((channels || []).filter(Boolean))];
  if (!unique.length) return null;
  const wrap =
    size === "md" ? "-bottom-0.5 -right-0.5" : "-bottom-px -right-px";
  const plusClass =
    size === "md"
      ? "h-4 min-w-4 px-0.5 text-[8px]"
      : "h-3.5 min-w-3.5 px-0.5 text-[7px]";

  if (unique.length === 1) {
    return (
      <span
        title={channelLabelOf(unique[0])}
        className={`absolute ${wrap} inline-flex leading-none`}
      >
        <ChannelMark channel={unique[0]} size={size} />
      </span>
    );
  }

  if (unique.length === 2) {
    return (
      <span
        title={`${channelLabelOf(unique[0])}, ${channelLabelOf(unique[1])}`}
        className={`absolute ${wrap} inline-flex leading-none`}
      >
        <span className="relative z-0 inline-flex leading-none">
          <ChannelMark channel={unique[1]} size={size} />
        </span>
        <span className="relative z-10 -ml-1.5 inline-flex leading-none">
          <ChannelMark channel={unique[0]} size={size} />
        </span>
      </span>
    );
  }

  return (
    <span
      title={unique.map(channelLabelOf).join(", ")}
      className={`absolute ${wrap} inline-flex items-end leading-none`}
    >
      <span
        className={`relative z-0 inline-flex items-center justify-center rounded-full bg-slate-800 font-bold leading-none text-white ${plusClass}`}
      >
        +{unique.length - 1}
      </span>
      <span className="relative z-10 -ml-1 inline-flex leading-none">
        <ChannelMark channel={unique[0]} size={size} />
      </span>
    </span>
  );
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-x-3">
      <dt className="text-ui leading-snug text-slate-700">{label}</dt>
      <dd className="min-w-0 break-words text-ui leading-snug text-slate-900">
        {children}
      </dd>
    </div>
  );
}

function DetailEmpty() {
  return <span className="text-slate-500">—</span>;
}

function CollapsibleDetailSection({
  title,
  open,
  onToggle,
  children,
  badge,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <section>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full items-center gap-1.5 text-left ${open ? "mb-2" : ""}`}
      >
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? "" : "-rotate-90"
          }`}
          strokeWidth={2}
        />
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </h4>
        {badge ? <span className="ml-auto">{badge}</span> : null}
      </button>
      {open ? children : null}
    </section>
  );
}

function AvatarWithChannels({
  name,
  url,
  size = "sm",
  tone = "neutral",
  channels,
}: {
  name: string | null | undefined;
  url?: string | null;
  size?: "sm" | "md" | "lg";
  tone?: "neutral" | "sky";
  channels?: string[] | null;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar name={name} url={url} size={size} tone={tone} />
      <ChannelBadgeStack
        channels={channels}
        size={size === "lg" ? "md" : "sm"}
      />
    </span>
  );
}

function ChannelIcon({
  channel,
  className = "",
}: {
  channel: string | null | undefined;
  className?: string;
}) {
  return (
    <span
      title={channelLabelOf(channel)}
      className={`inline-flex items-center justify-center ${className}`}
    >
      <ChannelMark channel={channel} />
      <span className="sr-only">{channelLabelOf(channel)}</span>
    </span>
  );
}

function ChannelPickerRow({
  item,
  current,
  draftChannel,
  onPick,
}: {
  item: ComposerChannelOption;
  current: ReplyChannel;
  draftChannel?: MessagingComposeChannel | null;
  onPick: (id: ReplyChannel) => void;
}) {
  const active = current === item.id;
  const hasDraft = draftChannel === item.id;
  const canPick = !item.noContact;
  if (!canPick) {
    return (
      <div
        role="menuitem"
        aria-disabled="true"
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-400"
      >
        <span className="opacity-50">
          <ChannelMark channel={item.id} />
        </span>
        <span className="min-w-0 flex-1">{item.label}</span>
        {hasDraft ? <DraftChip /> : null}
        {item.blockedLabel ? (
          <span className="max-w-[7.5rem] shrink-0 truncate text-right text-caption leading-tight text-slate-400">
            {item.blockedLabel}
          </span>
        ) : null}
      </div>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => onPick(item.id)}
      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${
        active
          ? "bg-sky-50 font-medium text-sky-800"
          : "text-slate-800 hover:bg-slate-50"
      }`}
    >
      <ChannelMark channel={item.id} />
      <span className="min-w-0 flex-1">{item.label}</span>
      {hasDraft ? <DraftChip /> : null}
      {!item.sendable && item.blockedLabel ? (
        <span className="max-w-[7.5rem] shrink-0 truncate text-right text-caption leading-tight text-slate-500">
          {item.blockedLabel}
        </span>
      ) : null}
      {active ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-sky-600" strokeWidth={2.5} />
      ) : null}
    </button>
  );
}

function DraftChip() {
  return (
    <span className={badgeClass("amber", "shrink-0")}>
      Draft
    </span>
  );
}

function ChannelPickerMenu({
  open,
  current,
  options,
  draftChannel,
  onPick,
}: {
  open: boolean;
  current: ReplyChannel;
  options: ComposerChannelOption[];
  draftChannel?: MessagingComposeChannel | null;
  onPick: (id: ReplyChannel) => void;
}) {
  const [showBlocked, setShowBlocked] = useState(false);
  useEffect(() => {
    if (!open) setShowBlocked(false);
  }, [open]);
  if (!open) return null;
  const sections = composerChannelMenuSections(
    options,
    current as ComposerReplyChannel,
    draftChannel
  );
  return (
    <div
      role="menu"
      className="absolute bottom-full left-0 z-20 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10"
    >
      {sections.visible.map((item) => (
        <ChannelPickerRow
          key={item.id}
          item={item}
          current={current}
          draftChannel={draftChannel}
          onPick={onPick}
        />
      ))}
      {sections.hidden.length > 0 ? (
        <>
          <button
            type="button"
            role="menuitem"
            aria-expanded={showBlocked}
            onClick={() => setShowBlocked((value) => !value)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50"
          >
            <span className="min-w-0 flex-1">Can't send</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                showBlocked ? "rotate-180" : ""
              }`}
              strokeWidth={2}
            />
          </button>
          {showBlocked
            ? sections.hidden.map((item) => (
                <ChannelPickerRow
                  key={item.id}
                  item={item}
                  current={current}
                  draftChannel={draftChannel}
                  onPick={onPick}
                />
              ))
            : null}
        </>
      ) : null}
      {sections.comment.length > 0 &&
      (sections.visible.length > 0 || sections.hidden.length > 0) ? (
        <div className="my-1 border-t border-slate-100" />
      ) : null}
      {sections.comment.map((item) => (
        <ChannelPickerRow
          key={item.id}
          item={item}
          current={current}
          draftChannel={draftChannel}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

function MessageErrorBadge({
  message,
  align = "left",
}: {
  message: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className={`relative inline-flex ${align === "right" ? "ml-auto" : ""}`}>
      <button
        type="button"
        title={message}
        aria-label="Delivery error"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-amber-600 hover:bg-amber-50 hover:text-amber-700"
      >
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
          aria-hidden
        >
          <path
            fillRule="evenodd"
            d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 10-2 0 1 1 0 002 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {open ? (
        <span
          role="tooltip"
          className={`absolute z-20 mt-1 w-56 rounded-md bg-slate-900 px-2.5 py-2 text-caption leading-snug text-white shadow-lg ${
            align === "right" ? "right-0" : "left-0"
          } top-full`}
        >
          {message}
        </span>
      ) : null}
    </span>
  );
}

function activityGlyph(type: string): string {
  switch (type) {
    case "boss_score_completed":
    case "boss_pro_completed":
    case "assessment_started":
      return "◎";
    case "call_booked":
      return "◷";
    case "form_filled":
      return "▣";
    case "prospect_created":
      return "✦";
    default:
      return "•";
  }
}

const TABS: {
  id: InboxTab;
  label: string;
  icon: typeof Mail;
}[] = [
  { id: "unread", label: "Unread", icon: Mail },
  { id: "all", label: "All", icon: Inbox },
  { id: "recent", label: "Recent", icon: Clock },
  { id: "starred", label: "Starred", icon: Star },
];

const CHANNEL_FILTERS: { id: ChannelFilter; label: string }[] = [
  { id: "all", label: "All channels" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "email", label: "Email" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "instagram", label: "Instagram" },
  { id: "messenger", label: "Messenger" },
  { id: "sms", label: "SMS" },
];

const SORT_OPTIONS: { id: InboxSort; label: string }[] = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "unread", label: "Unread first" },
];

/** Shown blurred under the connect card when nothing is connected yet. */
const SAMPLE_INBOX_ROWS = [
  { name: "Sarah Mitchell", channel: "linkedin", preview: "Thanks for reaching out. Tuesday works for a call.", when: "09:42" },
  { name: "James Okafor", channel: "whatsapp", preview: "Sounds good, send me the scorecard link.", when: "Yesterday" },
  { name: "Priya Shah", channel: "email", preview: "Re: Your BOSS Score results", when: "Mon" },
  { name: "Tom Hughes", channel: "linkedin", preview: "Happy to connect. What do you help owners with?", when: "Sun" },
  { name: "Claire Dawson", channel: "whatsapp", preview: "Can we move our call to Thursday?", when: "Fri" },
];

function inboxEmptyCopy(
  tab: InboxTab,
  filters: InboxFilters,
  searching: boolean,
  otherEmailCount: number
): string {
  if (searching) return "No conversations match that search.";
  if (filters.otherEmail) {
    return filters.needsReply ||
      filters.replied ||
      filters.hasBooking ||
      filters.channel !== "all" ||
      Boolean(filters.tag) ||
      filters.excludeTags.length > 0
      ? "No other emails match these filters."
      : "No other emails.";
  }
  if (inboxFiltersActive(filters)) {
    return "No conversations match these filters.";
  }
  const hints: string[] = [];
  if (otherEmailCount === 1) hints.push("1 other email");
  else if (otherEmailCount > 1) hints.push(`${otherEmailCount} other emails`);
  const otherHint =
    hints.length > 0 ? `Open Filters for ${hints.join(" and ")}.` : null;
  if (tab === "unread") {
    return otherHint
      ? `No unread conversations. ${otherHint}`
      : "No unread conversations.";
  }
  if (tab === "starred") return "No starred conversations.";
  if (tab === "recent") return "No recent conversations.";
  return otherHint
    ? `No conversations in this list. ${otherHint}`
    : "No conversations yet. Book a call to create the first thread.";
}

function capitalise(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function syncChannelName(channel: string): string {
  switch (channel) {
    case "linkedin":
      return "LinkedIn";
    case "email":
      return "email";
    case "whatsapp":
      return "WhatsApp";
    case "instagram":
      return "Instagram";
    case "messenger":
      return "Messenger";
    default:
      return channel;
  }
}

function formatInboxSyncedAt(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Not synced yet";
  const ms = Date.now() - then;
  if (ms < 45_000) return "just now";
  if (ms < 60 * 60 * 1000) {
    const minutes = Math.max(1, Math.round(ms / 60_000));
    return `${minutes} min ago`;
  }
  if (ms < 24 * 60 * 60 * 1000) {
    const hours = Math.max(1, Math.round(ms / (60 * 60 * 1000)));
    return `${hours}h ago`;
  }
  return formatShortDateTime(iso);
}

/**
 * Rolling age bands for the newest-first inbox list — not calendar weeks,
 * so a Monday reply isn't still "this week" on Sunday.
 * Labels name the range (e.g. Last 7 days), not a point in time.
 */
function inboxAgeBand(iso: string, now = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "Older";

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const startOfThen = new Date(
    then.getFullYear(),
    then.getMonth(),
    then.getDate()
  );
  const dayDiff = Math.round(
    (startOfToday.getTime() - startOfThen.getTime()) / 86_400_000
  );

  if (dayDiff <= 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff <= 7) return "Last 7 days";
  if (dayDiff <= 30) return "Last 30 days";
  return "Older";
}

type InboxAccountRow = {
  id?: string;
  unipile_account_id: string;
  provider: string;
  status: string;
  display_name: string | null;
  last_synced_at: string | null;
};

function mailboxFromLabel(account: InboxAccountRow): string {
  const provider = providerLabel(account.provider);
  return account.display_name ? `${provider} · ${account.display_name}` : provider;
}

function conversationMatchesSearch(
  conversation: ConversationRow,
  query: string
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const name = conversationPersonName({
    prospectName: conversation.prospect_name,
    prospectEmail: conversation.prospect_email,
    channel: conversation.last_channel,
  }).toLowerCase();
  const hay = [
    name,
    conversation.prospect_name,
    conversation.prospect_email,
    conversation.prospect_phone,
    conversation.subject,
    conversation.last_preview,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(needle);
}

export type MessagingInboxProps = {
  /** Lock the inbox to one prospect: hide the conversation list, open their thread. */
  contactId?: string;
  /** Where the shared Details pane sits. Inbox default is right. */
  detailsSide?: "left" | "right";
  hideConversationList?: boolean;
  /** Hide the “View prospect” link when we are already on the prospect page. */
  hideProspectLink?: boolean;
  /** Third pane on the prospect page (Activity / Calls / Notes). */
  journeyPane?: ReactNode;
  /** Prospect already loaded by the workspace — paint the real name immediately. */
  initialProspect?: ProspectDetails | null;
  /** Coach public slug for Boss Score report links (from prospect contact payload). */
  initialCoachSlug?: string | null;
  /** Replaces the Details heading with a back link (prospect page). */
  detailsBackHref?: string;
  /** Label for that back link. Defaults to Prospects. */
  detailsBackLabel?: string;
};

export function MessagingInbox({
  contactId,
  detailsSide: _detailsSide = "right",
  hideConversationList = false,
  hideProspectLink = false,
  journeyPane,
  detailsBackHref,
  detailsBackLabel = "Prospects",
  initialProspect = null,
  initialCoachSlug = null,
}: MessagingInboxProps = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const campaignQuery = (searchParams.get("campaign") || "").trim() || null;
  const { impersonatingCoachId } = useImpersonation();
  const conversationsCacheKey = hubQueryKey(
    "conversations",
    impersonatingCoachId
  );
  const cachedConversations = peekHubQuery<ConversationsHubPayload>(
    conversationsCacheKey
  );
  const cachedProspectConversation = conversationForContact(
    cachedConversations?.conversations,
    contactId
  );
  const warmedConversation = contactId
    ? peekProspectConversation(contactId, impersonatingCoachId)
    : null;
  const warmedRow = warmedConversation
    ? asConversationRow(warmedConversation)
    : cachedProspectConversation;
  const warmedThread = warmedRow
    ? readThreadCache<MessageRow>(warmedRow.id)
    : null;
  const prospectMode = Boolean(contactId) || hideConversationList;
  const [loading, setLoading] = useState(
    () =>
      Boolean(contactId)
        ? !warmedRow
        : !cachedConversations
  );
  const [campaignFilterLabel, setCampaignFilterLabel] = useState<string | null>(
    null
  );

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlHeight: html.style.height,
      bodyHeight: body.style.height,
      overscroll: html.style.overscrollBehavior,
    };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.height = "100%";
    body.style.height = "100%";
    html.style.overscrollBehavior = "none";
    html.scrollTop = 0;
    body.scrollTop = 0;

    const scrollableAncestor = (target: EventTarget | null) => {
      let node = target instanceof HTMLElement ? target : null;
      while (node && node !== document.body) {
        const overflowY = getComputedStyle(node).overflowY;
        if (
          (overflowY === "auto" || overflowY === "scroll") &&
          node.scrollHeight > node.clientHeight + 1
        ) {
          return node;
        }
        node = node.parentElement;
      }
      return null;
    };

    const onWheel = (event: WheelEvent) => {
      const pane = scrollableAncestor(event.target);
      if (!pane) {
        event.preventDefault();
        return;
      }
      const atTop = pane.scrollTop <= 0 && event.deltaY < 0;
      const atBottom =
        pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 1 &&
        event.deltaY > 0;
      if (atTop || atBottom) event.preventDefault();
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      html.style.height = prev.htmlHeight;
      body.style.height = prev.bodyHeight;
      html.style.overscrollBehavior = prev.overscroll;
    };
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationRow[]>(
    () =>
      warmedRow
        ? [warmedRow]
        : contactId
          ? []
          : (cachedConversations?.conversations as unknown as ConversationRow[]) ??
            []
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    () => warmedRow?.id ?? null
  );
  const [messages, setMessages] = useState<MessageRow[]>(
    () => (warmedThread?.messages as MessageRow[] | undefined) ?? []
  );
  /** Conversation whose messages are currently in `messages`. Blocks stale paints. */
  const [openThreadId, setOpenThreadId] = useState<string | null>(
    () => warmedRow?.id ?? null
  );
  /** Conversation whose side-panel prospect is currently in `prospectDetails`. */
  const [openSideId, setOpenSideId] = useState<string | null>(
    () => cachedProspectConversation?.id ?? null
  );
  const [prospectDetails, setProspectDetails] = useState<ProspectDetails | null>(
    () => initialProspect ?? null
  );
  const [businessDraft, setBusinessDraft] = useState(
    () => initialProspect?.business_name?.trim() || ""
  );
  const [bookingDetails, setBookingDetails] = useState<BookingDetails | null>(
    null
  );
  const [activityEvents, setActivityEvents] = useState<ActivityEvent[]>([]);
  const [loadingThread, setLoadingThread] = useState(
    () => Boolean(contactId && warmedRow && !warmedThread)
  );
  const [hasOlder, setHasOlder] = useState(() => warmedThread?.hasOlder ?? false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [tab, setTab] = useState<InboxTab>("all");
  // Section guide running: an empty inbox shows example rows to point at.
  const tourExamples = useTourExamples();
  const [inboxFilters, setInboxFilters] = useState<InboxFilters>(() =>
    campaignQuery
      ? { ...EMPTY_INBOX_FILTERS, campaignId: campaignQuery, replied: true }
      : EMPTY_INBOX_FILTERS
  );
  const [inboxSort, setInboxSort] = useState<InboxSort>("newest");
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionsOpen, setActionsOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [whatsAppBlockBusy, setWhatsAppBlockBusy] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  // The Filters panel is portalled to <body> so the narrow, overflow-hidden
  // inbox column can't clip it or leave it under the left menu (SUP-0745).
  const filterPanelRef = useRef<HTMLDivElement>(null);
  const [filterPanelPos, setFilterPanelPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const threadScrollRef = useRef<HTMLDivElement>(null);
  const threadBottomRef = useRef<HTMLDivElement>(null);
  /** Keep the viewport glued to the newest message until the user scrolls up. */
  const pinThreadToBottomRef = useRef(true);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [channelMenuOpen, setChannelMenuOpen] = useState(false);
  const [replyChannel, setReplyChannel] = useState<ReplyChannel>("email");
  const [replyBody, setReplyBody] = useState("");
  const [replySubject, setReplySubject] = useState("");
  const [scheduleSending, setScheduleSending] = useState(false);
  const [connectingMailbox, setConnectingMailbox] = useState<
    "GOOGLE" | "OUTLOOK" | null
  >(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<PendingComposerFile[]>([]);
  const [pendingVoice, setPendingVoice] = useState<PendingVoiceNote | null>(
    null
  );
  const [pendingVideo, setPendingVideo] = useState<PendingVideoNote | null>(
    null
  );
  const [optimisticMessages, setOptimisticMessages] = useState<
    OptimisticMessage[]
  >([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [assessmentUrl, setAssessmentUrl] = useState<string | null>(null);
  const [personalisedAssessmentUrl, setPersonalisedAssessmentUrl] = useState<
    string | null
  >(null);
  const [coachSlug, setCoachSlug] = useState<string | null>(
    () => initialCoachSlug?.trim() || null
  );
  const [scorecardModalContactId, setScorecardModalContactId] = useState<
    string | null
  >(null);
  const [copiedBossReportLink, setCopiedBossReportLink] = useState(false);
  const [copyFailedBossReportLink, setCopyFailedBossReportLink] =
    useState(false);
  const [copiedBossProDashboardLink, setCopiedBossProDashboardLink] =
    useState(false);
  const [copyFailedBossProDashboardLink, setCopyFailedBossProDashboardLink] =
    useState(false);
  const [sharingBossProDashboard, setSharingBossProDashboard] = useState(false);
  const [scheduledMessages, setScheduledMessages] = useState<
    ScheduledThreadMessage[]
  >([]);
  const [replyDisposition, setReplyDisposition] =
    useState<ReplyDisposition | null>(null);
  const [replyDispositionBusy, setReplyDispositionBusy] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [draftsByConversation, setDraftsByConversation] = useState<
    Record<string, MessagingComposeDraftSummary>
  >(() => messagingComposeDraftSummaries());

  useEffect(() => {
    pruneMessagingComposeDrafts();
    setDraftsByConversation(messagingComposeDraftSummaries());
  }, []);
  const [detailSectionsOpen, setDetailSectionsOpen] = useState({
    contact: true,
    profile: true,
    campaigns: true,
    assessment: true,
    booking: true,
    notes: true,
  });
  const [coachTags, setCoachTags] = useState<string[]>([]);
  const [prospectCampaigns, setProspectCampaigns] = useState<
    ProspectCampaignMembership[]
  >([]);
  const [savingTags, setSavingTags] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [coachProfile, setCoachProfile] = useState<{
    name: string;
    avatarUrl: string | null;
  }>({ name: "You", avatarUrl: null });
  const [liSyncing, setLiSyncing] = useState(false);
  const [liSyncNote, setLiSyncNote] = useState<string | null>(null);
  /** Red + link: only when the coach must do something (reconnect, sign in). */
  const [liSyncNeedsAction, setLiSyncNeedsAction] = useState(false);
  const [inboxAccounts, setInboxAccounts] = useState<InboxAccountRow[]>([]);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncNowTick, setSyncNowTick] = useState(0);
  /** Unipile mailing account id. Empty lets the server pick this coach's mailbox. */
  const [emailFromAccountId, setEmailFromAccountId] = useState<string>("");
  const liSoftSyncAttempted = useRef(false);
  /** Avoid mid-sync list flashes; apply one refresh when sync finishes. */
  const liSyncingRef = useRef(false);
  const selectedIdRef = useRef<string | null>(selectedId);
  /** Bumped on every conversation switch so in-flight fetches cannot paint the previous person. */
  const paneGenRef = useRef(0);
  const conversationsRef = useRef<ConversationRow[]>([]);
  const composerDirtyRef = useRef(false);
  const pendingDraftChannelRef = useRef<ReplyChannel | null>(null);
  const pendingListRefreshRef = useRef(false);
  const replyBodyRef = useRef("");
  const replySubjectRef = useRef("");
  const replyChannelRef = useRef<ReplyChannel>("email");
  const prevSelectedIdRef = useRef<string | null>(null);
  const threadInflightRef = useRef(new Map<string, Promise<void>>());
  const warmupDoneRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const loadThreadRef = useRef<
    (id: string, opts?: { silent?: boolean; prefetch?: boolean }) => Promise<void>
  >(async () => {});
  const syncInboxRef = useRef<(force: boolean) => Promise<void>>(async () => {});
  const settingsIntegrationsHref = pathname?.startsWith("/admin")
    ? "/admin/account?tab=profile"
    : "/coach/settings?tab=profile";
  const adminOrgWideInbox =
    Boolean(pathname?.startsWith("/admin")) && !impersonatingCoachId;
  // Nothing connected and nothing to read: show what the inbox will hold.
  const inboxLocked =
    accountsLoaded &&
    inboxAccounts.length === 0 &&
    !adminOrgWideInbox &&
    !loading &&
    conversations.length === 0;

  conversationsRef.current = conversations;

  const resetThreadPane = useCallback((opts?: { keepProspect?: boolean }) => {
    setMessages([]);
    setOpenThreadId(null);
    setHasOlder(false);
    setLoadingOlder(false);
    setExpandedIds(new Set());
    setScheduledMessages([]);
    setActivityEvents([]);
    setBookingDetails(null);
    setAssessmentUrl(null);
    setPersonalisedAssessmentUrl(null);
    setReplyDisposition(null);
    setCoachTags([]);
    setCopilotError(null);
    setCopilotLoading(false);
    if (!opts?.keepProspect) {
      setProspectDetails(null);
      setOpenSideId(null);
      setBusinessDraft("");
      setProspectCampaigns([]);
    }
  }, []);

  const openConversation = useCallback(
    (id: string | null, opts?: { keepProspect?: boolean }) => {
      if (selectedIdRef.current === id) {
        setSelectedId(id);
        return;
      }
      selectedIdRef.current = id;
      paneGenRef.current += 1;
      resetThreadPane({ keepProspect: opts?.keepProspect ?? prospectMode });
      setSelectedId(id);
    },
    [prospectMode, resetThreadPane]
  );

  const selectConversation = useCallback(
    (id: string) => {
      openConversation(id, { keepProspect: prospectMode });
      const draft = getMessagingComposeDraft(id);
      if (draft?.body?.trim()) {
        setComposerOpen(true);
      }
    },
    [openConversation, prospectMode]
  );
  replyBodyRef.current = replyBody;
  replySubjectRef.current = replySubject;
  replyChannelRef.current = replyChannel;
  composerDirtyRef.current =
    Boolean(replyBody.trim()) ||
    pendingFiles.length > 0 ||
    Boolean(pendingVoice) ||
    Boolean(pendingVideo) ||
    scheduleOpen ||
    scheduleSending;

  const seenImpersonationRef = useRef(impersonatingCoachId);
  useEffect(() => {
    if (seenImpersonationRef.current === impersonatingCoachId) return;
    seenImpersonationRef.current = impersonatingCoachId;
    clearThreadCache();
    clearProspectOpenCaches();
    warmupDoneRef.current = false;
    liSoftSyncAttempted.current = false;
    threadInflightRef.current.clear();
    paneGenRef.current += 1;
  }, [impersonatingCoachId]);

  useEffect(() => {
    setInboxFilters((prev) => {
      if (prev.campaignId === campaignQuery) return prev;
      return {
        ...prev,
        campaignId: campaignQuery,
        // "View replies" on a campaign: only people who have written back.
        replied: campaignQuery ? true : prev.replied,
        otherEmail: campaignQuery ? false : prev.otherEmail,
      };
    });
  }, [campaignQuery]);

  useEffect(() => {
    const id = inboxFilters.campaignId;
    if (!id) {
      setCampaignFilterLabel(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const headers = await getCoachAuthHeaders(impersonatingCoachId);
        if (!headers) return;
        const res = await fetch(
          `/api/coach/linkedin-outreach/campaigns/${encodeURIComponent(id)}`,
          { headers }
        );
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && body.campaign?.name) {
          setCampaignFilterLabel(String(body.campaign.name));
        } else {
          setCampaignFilterLabel("Campaign");
        }
      } catch {
        if (!cancelled) setCampaignFilterLabel("Campaign");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inboxFilters.campaignId, impersonatingCoachId]);

  function clearCampaignFilterFromUrl() {
    if (!campaignQuery) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("campaign");
    const next = params.toString();
    router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  }

  function clearInboxFilters() {
    setInboxFilters(EMPTY_INBOX_FILTERS);
    clearCampaignFilterFromUrl();
  }

  const selected = useMemo(
    () =>
      conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const otherEmailCount = useMemo(
    () => conversations.filter((c) => isOtherEmailConversation(c)).length,
    [conversations]
  );

  const unreadTotal = useMemo(
    () =>
      conversations.filter(
        (c) =>
          conversationMatchesFilters(c, inboxFilters) &&
          (c.unread_count ?? 0) > 0
      ).length,
    [conversations, inboxFilters]
  );

  const availableTags = useMemo(() => {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const row of conversations) {
      for (const tag of row.prospect_tags || []) {
        const key = tag.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        tags.push(tag);
      }
    }
    return tags.sort((a, b) => a.localeCompare(b));
  }, [conversations]);

  const filtered = useMemo(() => {
    let list = conversations.filter((c) =>
      conversationMatchesFilters(c, inboxFilters, {
        searching: Boolean(searchQuery.trim()),
      })
    );
    // Opening a chat marks it read: keep the open one in Unread until the
    // coach moves on, or it vanishes as they click it (SUP-0710).
    if (tab === "unread") {
      list = list.filter((c) => (c.unread_count ?? 0) > 0 || c.id === selectedId);
    }
    if (tab === "starred") list = list.filter((c) => !!c.starred);
    if (searchQuery.trim()) {
      list = list.filter((c) => conversationMatchesSearch(c, searchQuery));
    }
    list = [...list].sort((a, b) => {
      const byDate =
        new Date(b.last_message_at).getTime() -
        new Date(a.last_message_at).getTime();
      if (inboxSort === "oldest") return -byDate;
      if (inboxSort === "unread") {
        const aUnread = (a.unread_count ?? 0) > 0 ? 1 : 0;
        const bUnread = (b.unread_count ?? 0) > 0 ? 1 : 0;
        if (aUnread !== bUnread) return bUnread - aUnread;
      }
      return byDate;
    });
    if (tab === "recent") return list.slice(0, 20);
    return list;
  }, [conversations, tab, inboxFilters, inboxSort, searchQuery, selectedId]);

  useEffect(() => {
    if (!filterOpen && !sortOpen && !actionsOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        filterOpen &&
        filterMenuRef.current &&
        !filterMenuRef.current.contains(target) &&
        !filterPanelRef.current?.contains(target)
      ) {
        setFilterOpen(false);
      }
      if (
        sortOpen &&
        sortMenuRef.current &&
        !sortMenuRef.current.contains(target)
      ) {
        setSortOpen(false);
      }
      if (
        actionsOpen &&
        actionsMenuRef.current &&
        !actionsMenuRef.current.contains(target)
      ) {
        setActionsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [filterOpen, sortOpen, actionsOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFilterOpen(false);
      setSortOpen(false);
      setActionsOpen(false);
      if (searchOpen) {
        if (searchQuery) setSearchQuery("");
        else setSearchOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchOpen, searchQuery]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const checkedCount = checkedIds.size;
  const allVisibleChecked =
    filtered.length > 0 && filtered.every((c) => checkedIds.has(c.id));

  useEffect(() => {
    const el = selectAllRef.current;
    if (!el) return;
    el.indeterminate = checkedCount > 0 && !allVisibleChecked;
  }, [checkedCount, allVisibleChecked]);

  const listLoadGenerationRef = useRef(0);
  const appliedIdentityRef = useRef("");
  const dismissedBusinessRef = useRef<Set<string>>(new Set());
  const authHeaders = useCallback(async () => {
    return getCoachAuthHeaders(impersonatingCoachId);
  }, [impersonatingCoachId]);

  const connectMailbox = useCallback(
    async (provider: "GOOGLE" | "OUTLOOK") => {
      setConnectingMailbox(provider);
      setSendError(null);
      try {
        const headers = await authHeaders();
        if (!headers) {
          setSendError("Sign in again, then retry.");
          setConnectingMailbox(null);
          return;
        }
        const res = await fetch("/api/coach/integrations/accounts", {
          method: "POST",
          headers,
          body: JSON.stringify({ provider }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          url?: string;
        };
        if (!res.ok || !body.url) {
          throw new Error(body.error || "Could not start connect.");
        }
        window.location.href = body.url;
      } catch (err) {
        setSendError(err instanceof Error ? err.message : "Connect failed.");
        setConnectingMailbox(null);
      }
    },
    [authHeaders]
  );

  const loadList = useCallback(
    async (opts?: { silent?: boolean; fromSync?: boolean; limit?: number }) => {
      if (contactId) return;
      // While Unipile is writing chats, hold refreshes so the inbox doesn't
      // grow one row at a time under the user's cursor.
      if (liSyncingRef.current && !opts?.fromSync) {
        pendingListRefreshRef.current = true;
        return;
      }
      const silent = Boolean(opts?.silent);
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      const generation = ++listLoadGenerationRef.current;
      try {
        const headers = await authHeaders();
        if (!headers) {
          if (!silent) setError("Sign in again, then retry.");
          return;
        }
        let list: ConversationRow[];
        if (opts?.limit === THREAD_LIST_FAST_LIMIT) {
          // The first page is what the Get Clients warmup fetches: share its
          // request (or its answer from a moment ago) instead of asking again.
          const payload = await fetchHubQuery(
            conversationsCacheKey,
            loadConversationsHubPayload
          );
          if (generation !== listLoadGenerationRef.current) return;
          list = payload.conversations as unknown as ConversationRow[];
        } else {
          const qs =
            typeof opts?.limit === "number"
              ? `?limit=${encodeURIComponent(String(opts.limit))}`
              : "";
          const res = await fetch(`/api/messaging/conversations${qs}`, { headers });
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
            conversations?: ConversationRow[];
          };
          if (generation !== listLoadGenerationRef.current) return;
          if (!res.ok) {
            if (!silent) {
              setError(body.error || `Request failed (${res.status}).`);
              setConversations([]);
            }
            return;
          }
          list = Array.isArray(body.conversations) ? body.conversations : [];
          writeHubQuery(conversationsCacheKey, { conversations: list });
        }
        setConversations(list);
        rememberTopConversation(list[0]?.id, impersonatingCoachId);
        const pending = peekMessagingComposeDraft();
        const prev = selectedIdRef.current;
        let next = prev;
        if (!prev) {
          if (
            pending?.conversationId &&
            list.some((c) => c.id === pending.conversationId)
          ) {
            next = pending.conversationId;
          } else if (!silent) {
            next = list[0]?.id ?? null;
          }
        } else if (!list.some((c) => c.id === prev)) {
          next = silent ? prev : list[0]?.id ?? null;
        }
        openConversation(next, { keepProspect: prospectMode });
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && /aborted/i.test(err.message))
        ) {
          return;
        }
        if (generation !== listLoadGenerationRef.current) return;
        if (!silent) {
          setError(err instanceof Error ? err.message : "Load failed.");
        }
      } finally {
        if (!silent && generation === listLoadGenerationRef.current) {
          setLoading(false);
        }
      }
    },
    [
      authHeaders,
      contactId,
      conversationsCacheKey,
      impersonatingCoachId,
      openConversation,
      prospectMode,
    ]
  );

  const loadInboxAccounts = useCallback(async () => {
    try {
      const headers = await authHeaders();
      if (!headers) {
        setAccountsLoaded(true);
        return;
      }
      const res = await fetch("/api/coach/integrations/accounts", { headers });
      const body = (await res.json().catch(() => ({}))) as {
        accounts?: InboxAccountRow[];
      };
      const list = Array.isArray(body.accounts) ? body.accounts : [];
      setInboxAccounts(list);
      const latest = list.reduce<string | null>((acc, row) => {
        const at = row.last_synced_at;
        if (!at) return acc;
        if (!acc || new Date(at) > new Date(acc)) return at;
        return acc;
      }, null);
      setLastSyncedAt(latest);
    } catch {
      // Status bar still works from the last successful sync note.
    } finally {
      setAccountsLoaded(true);
    }
  }, [authHeaders]);

  const loadThreadSide = useCallback(
    async (id: string) => {
      const gen = paneGenRef.current;
      const stillOpen = () =>
        selectedIdRef.current === id && paneGenRef.current === gen;
      try {
        const headers = await authHeaders();
        if (!headers) return;
        const res = await fetch(
          `/api/messaging/conversations/${encodeURIComponent(id)}?part=side`,
          { headers }
        );
        const body = (await res.json().catch(() => ({}))) as {
          conversation?: ConversationRow;
          prospect?: ProspectDetails | null;
          booking?: BookingDetails | null;
          activity?: ActivityEvent[];
          coachTags?: string[];
          coach_slug?: string | null;
          assessment_url?: string | null;
          personalised_assessment_url?: string | null;
        };
        if (!res.ok || !stillOpen()) return;
        if (body.prospect !== undefined) {
          setProspectDetails(body.prospect ?? null);
          setOpenSideId(id);
        }
        if (!stillOpen()) return;
        if (typeof body.coach_slug === "string" && body.coach_slug.trim()) {
          setCoachSlug(body.coach_slug.trim());
        }
        if (body.booking !== undefined) {
          setBookingDetails(body.booking ?? null);
        }
        if (Array.isArray(body.activity)) {
          setActivityEvents(body.activity);
        }
        if (Array.isArray(body.coachTags)) {
          setCoachTags(body.coachTags);
        }
        if (typeof body.assessment_url === "string" && body.assessment_url) {
          setAssessmentUrl(body.assessment_url);
        }
        if (
          typeof body.personalised_assessment_url === "string" &&
          body.personalised_assessment_url
        ) {
          setPersonalisedAssessmentUrl(body.personalised_assessment_url);
        }
        setReplyDisposition(
          inferReplyDisposition({
            replyDisposition: body.prospect?.reply_disposition,
            prospectStatus: body.prospect?.prospect_status,
          })
        );
        const prospectPhone = body.prospect?.phone?.trim();
        const prospectId = body.prospect?.id;
        if (
          prospectId &&
          prospectPhone &&
          !body.prospect?.has_whatsapp &&
          stillOpen()
        ) {
          void (async () => {
            const h = await authHeaders();
            if (!h) return;
            const checkRes = await fetch(
              `/api/coach/contacts/${encodeURIComponent(prospectId)}/whatsapp-check`,
              { method: "POST", headers: h, body: "{}" }
            );
            if (!checkRes.ok || !stillOpen()) return;
            const checkBody = (await checkRes.json().catch(() => ({}))) as {
              has_whatsapp?: boolean;
            };
            if (typeof checkBody.has_whatsapp === "boolean") {
              setProspectDetails((prev) =>
                prev && prev.id === prospectId
                  ? { ...prev, has_whatsapp: checkBody.has_whatsapp }
                  : prev
              );
            }
          })();
        }
        if (body.conversation) {
          const contactName = body.prospect?.full_name?.trim() || null;
          const contactBusiness = body.prospect?.business_name?.trim() || null;
          if (!stillOpen()) return;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === id
                ? {
                    ...c,
                    ...body.conversation,
                    id: c.id,
                    unread_count: 0,
                    ...pinnedConversationIdentity(
                      c,
                      body.conversation,
                      contactName
                    ),
                    prospect_business_name:
                      contactBusiness ||
                      body.conversation?.prospect_business_name ||
                      c.prospect_business_name,
                  }
                : c
            )
          );
        }
      } catch {
        /* side panel is optional for first paint */
      }
    },
    [authHeaders]
  );

  const loadOlderMessages = useCallback(
    async (id: string, before: string) => {
      if (loadingOlderRef.current) return;
      const gen = paneGenRef.current;
      const stillOpen = () =>
        selectedIdRef.current === id && paneGenRef.current === gen;
      loadingOlderRef.current = true;
      if (stillOpen()) setLoadingOlder(true);
      try {
        const headers = await authHeaders();
        if (!headers) return;
        const res = await fetch(
          `/api/messaging/conversations/${encodeURIComponent(id)}?limit=${THREAD_MESSAGE_PAGE_SIZE}&before=${encodeURIComponent(before)}`,
          { headers }
        );
        const body = (await res.json().catch(() => ({}))) as {
          messages?: MessageRow[];
          has_older?: boolean;
        };
        if (!res.ok) return;
        const list = Array.isArray(body.messages) ? body.messages : [];
        const nextHasOlder = Boolean(body.has_older);
        writeThreadCache(id, list, nextHasOlder);
        if (!stillOpen()) return;
        const el = threadScrollRef.current;
        const prevHeight = el?.scrollHeight ?? 0;
        const prevTop = el?.scrollTop ?? 0;
        setMessages((prev) => mergeMessagesChronological(prev, list));
        setOpenThreadId(id);
        setHasOlder(nextHasOlder);
        requestAnimationFrame(() => {
          if (!el || pinThreadToBottomRef.current) return;
          el.scrollTop = prevTop + (el.scrollHeight - prevHeight);
        });
      } finally {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      }
    },
    [authHeaders]
  );

  const loadThread = useCallback(
    async (
      id: string,
      opts?: { silent?: boolean; prefetch?: boolean }
    ) => {
      const silent = Boolean(opts?.silent);
      const prefetch = Boolean(opts?.prefetch);
      const gen = paneGenRef.current;
      const inflightKey = prefetch ? `prefetch:${id}` : `ui:${id}:${gen}`;
      const existing = threadInflightRef.current.get(inflightKey);
      if (existing && (prefetch || !silent)) return existing;

      if (!prefetch) {
        const prefetchInflight = threadInflightRef.current.get(`prefetch:${id}`);
        if (prefetchInflight) await prefetchInflight;
        if (selectedIdRef.current !== id || paneGenRef.current !== gen) return;
        const existingUi = threadInflightRef.current.get(inflightKey);
        if (existingUi && !silent) return existingUi;
      }

      const run = (async () => {
        const isActive = () =>
          selectedIdRef.current === id && paneGenRef.current === gen;
        const wasUnread =
          (conversationsRef.current.find((c) => c.id === id)?.unread_count ?? 0) > 0;
        const cached = readThreadCache<MessageRow>(id);
        if (!prefetch && isActive()) {
          if (cached) {
            setMessages(cached.messages);
            setOpenThreadId(id);
            setHasOlder(cached.hasOlder);
            if (!silent) setLoadingThread(false);
          } else if (!silent) {
            setLoadingThread(true);
            setMessages([]);
            setOpenThreadId(null);
            setHasOlder(false);
            setExpandedIds(new Set());
          }
          if (!silent && !contactId) {
            setProspectDetails(null);
            setOpenSideId(null);
            setBookingDetails(null);
            setActivityEvents([]);
            setCoachTags([]);
          }
        }

        if (!prefetch && !isActive()) return;

        try {
          const headers = await authHeaders();
          if (!headers) return;
          if (!prefetch && isActive()) void loadThreadSide(id);
          const page = await fetchThreadPage(id, headers, {
            fresh: silent,
            // Loading ahead must not mark a thread read the coach hasn't opened.
            peek: prefetch,
          });
          // Opened from a page loaded ahead: mark it read now.
          if (!prefetch && page.ok && page.peeked && wasUnread) {
            void fetch(`/api/messaging/conversations/${encodeURIComponent(id)}`, {
              method: "PATCH",
              headers,
              body: JSON.stringify({ unread_count: 0 }),
            }).catch(() => undefined);
          }
          const body = {
            error: page.error,
            conversation: page.conversation
              ? asConversationRow(page.conversation)
              : undefined,
            messages: page.messages as MessageRow[],
            has_older: page.has_older,
            scheduled: page.scheduled as ScheduledThreadMessage[],
          };
          if (!page.ok) {
            if (!silent && !prefetch && isActive()) {
              setError(body.error || `Thread failed (${page.status}).`);
              if (!cached) {
                setMessages([]);
                setHasOlder(false);
                setExpandedIds(new Set());
              }
            }
            return;
          }

          const list = Array.isArray(body.messages) ? body.messages : [];
          const pageHasOlder = Boolean(body.has_older);
          const prior = readThreadCache<MessageRow>(id);
          const merged = mergeMessagesChronological(
            prior?.messages ?? [],
            list
          );
          writeThreadCache(
            id,
            merged,
            prior ? prior.hasOlder : pageHasOlder,
            "replace"
          );

          if (prefetch || !isActive()) return;

          setMessages(merged);
          setOpenThreadId(id);
          setHasOlder(prior ? prior.hasOlder : pageHasOlder);
          if (Array.isArray(body.scheduled)) {
            setScheduledMessages(body.scheduled);
          }
          setExpandedIds((prev) => {
            if (silent) {
              const known = new Set(merged.map((m) => m.id));
              const next = new Set([...prev].filter((mid) => known.has(mid)));
              const newest = merged[merged.length - 1];
              if (newest && !prev.has(newest.id)) next.add(newest.id);
              return next;
            }
            const newest = merged[merged.length - 1];
            return newest ? new Set([newest.id]) : new Set();
          });
          if (body.conversation) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === id
                  ? {
                      ...c,
                      ...body.conversation,
                      id: c.id,
                      unread_count: 0,
                      ...pinnedConversationIdentity(c, body.conversation),
                    }
                  : c
              )
            );
            if (
              !silent &&
              body.conversation.subject &&
              (body.conversation.last_channel || "").toLowerCase() === "email"
            ) {
              setReplySubject((s) =>
                s || autoEmailReplySubject("email", body.conversation!.subject)
              );
            }
          } else {
            setConversations((prev) =>
              prev.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c))
            );
          }

          if (!silent && !prefetch) {
            let current = merged;
            let older = prior ? prior.hasOlder : pageHasOlder;
            while (shouldAutoloadOlder(current, older) && isActive()) {
              const oldest = current[0]?.created_at;
              if (!oldest) break;
              const olderRes = await fetch(
                `/api/messaging/conversations/${encodeURIComponent(id)}?limit=${THREAD_MESSAGE_PAGE_SIZE}&before=${encodeURIComponent(oldest)}`,
                { headers }
              );
              const olderBody = (await olderRes.json().catch(() => ({}))) as {
                messages?: MessageRow[];
                has_older?: boolean;
              };
              if (!olderRes.ok) break;
              const olderList = Array.isArray(olderBody.messages)
                ? olderBody.messages
                : [];
              older = Boolean(olderBody.has_older);
              current = mergeMessagesChronological(current, olderList);
              writeThreadCache(id, current, older, "replace");
              if (!isActive()) return;
              setMessages(current);
              setOpenThreadId(id);
              setHasOlder(older);
            }
            if (isActive() && !warmupDoneRef.current) {
              warmupDoneRef.current = true;
              void (async () => {
                const next = conversationsRef.current
                  .filter((row) => row.id !== id)
                  .slice(0, THREAD_PREFETCH_COUNT);
                for (const row of next) {
                  await loadThreadRef.current(row.id, { prefetch: true });
                }
                if (liSoftSyncAttempted.current) return;
                liSoftSyncAttempted.current = true;
                void syncInboxRef.current(false);
              })();
            }
          }
        } catch (err) {
          if (!silent && !prefetch && isActive()) {
            setError(err instanceof Error ? err.message : "Thread load failed.");
          }
        } finally {
          if (!prefetch && isActive()) setLoadingThread(false);
        }
      })();

      threadInflightRef.current.set(inflightKey, run);
      try {
        await run;
      } finally {
        threadInflightRef.current.delete(inflightKey);
      }
    },
    [authHeaders, contactId, loadThreadSide]
  );

  loadThreadRef.current = loadThread;

  const syncLinkedInInbox = useCallback(
    async (force: boolean) => {
      if (liSyncingRef.current) return;
      liSyncingRef.current = true;
      setLiSyncing(true);
      setLiSyncNote(null);
      setLiSyncNeedsAction(false);
      type SyncBody = {
        error?: string;
        skipped?: boolean;
        reason?: string;
        chats?: number;
        messages?: number;
        last_synced_at?: string | null;
        more?: boolean;
        accounts?: Array<{ channel: string; outcome: string }>;
      };
      const wait = (ms: number) =>
        new Promise<void>((resolve) => window.setTimeout(resolve, ms));
      const refreshAfterWrite = async () => {
        pendingListRefreshRef.current = false;
        await loadList({ silent: true, fromSync: true });
        const openId = selectedIdRef.current;
        if (openId && !composerDirtyRef.current) {
          await loadThread(openId, { silent: true });
        }
      };
      try {
        const headers = await authHeaders();
        if (!headers) return;
        const callOnce = async (): Promise<{
          ok: boolean;
          status: number;
          body: SyncBody;
        }> => {
          try {
            const row = conversationsRef.current.find(
              (c) => c.id === selectedIdRef.current
            );
            const res = await fetch("/api/coach/linkedin-outreach/inbox-sync", {
              method: "POST",
              headers,
              body: JSON.stringify({
                force,
                priority_conversation_id: selectedIdRef.current,
                priority_conversation_ids: row?.sibling_conversation_ids ?? [],
              }),
            });
            const body = (await res.json().catch(() => ({}))) as SyncBody;
            return { ok: res.ok, status: res.status, body };
          } catch {
            return { ok: false, status: 0, body: {} };
          }
        };

        // One sync can need a few calls: carry on while a channel says
        // "more" (up to 3 times), wait out another sync already running,
        // and retry a dropped connection once before saying anything.
        let msgCount = 0;
        let last: { ok: boolean; status: number; body: SyncBody } | null =
          null;
        let carryOns = 0;
        let busyWaits = 0;
        let networkRetries = 0;
        for (let call = 0; call < 8; call += 1) {
          const r = await callOnce();
          if (r.body.last_synced_at) setLastSyncedAt(r.body.last_synced_at);
          if (!r.ok) {
            if (r.status === 401 || r.status === 403) {
              if (!force) return;
              last = r;
              break;
            }
            if (networkRetries < 1) {
              networkRetries += 1;
              await wait(3000);
              continue;
            }
            last = r;
            break;
          }
          if (r.body.skipped && r.body.reason === "busy" && busyWaits < 2) {
            busyWaits += 1;
            await wait(8000);
            continue;
          }
          last = r;
          msgCount += r.body.messages ?? 0;
          if ((r.body.chats ?? 0) > 0 || (r.body.messages ?? 0) > 0) {
            await refreshAfterWrite();
          }
          if (r.body.more && carryOns < 3) {
            carryOns += 1;
            const behind = (r.body.accounts ?? [])
              .filter((a) => a.outcome === "more" || a.outcome === "error")
              .map((a) => syncChannelName(a.channel));
            setLiSyncNote(
              behind.length
                ? `Catching up on ${behind.join(" and ")}…`
                : "Catching up…"
            );
            continue;
          }
          break;
        }

        if (!last) return;
        if (!last.ok) {
          // Not something the coach can fix: say it plainly, no red.
          if (force) {
            setLiSyncNote(
              last.status === 401 || last.status === 403
                ? "Please sign in again to sync."
                : "Sync didn't finish. It will try again on its own."
            );
            setLiSyncNeedsAction(last.status === 401 || last.status === 403);
          }
          return;
        }
        const body = last.body;
        if (body.skipped) {
          if (body.reason === "no_account") {
            if (force) {
              setLiSyncNote("Connect a channel in Settings to sync.");
              setLiSyncNeedsAction(true);
            }
          } else if (body.reason === "busy") {
            if (force) {
              setLiSyncNote("Another sync is running. New messages will appear shortly.");
            }
          } else if (force) {
            setLiSyncNote("Synced a moment ago. Try again in a minute.");
          }
          await loadInboxAccounts();
          return;
        }

        const accounts = body.accounts ?? [];
        const reconnect = accounts
          .filter((a) => a.outcome === "reconnect")
          .map((a) => syncChannelName(a.channel));
        const paused = accounts
          .filter((a) => a.outcome === "backoff")
          .map((a) => syncChannelName(a.channel));
        const behind = accounts
          .filter((a) => a.outcome === "more" || a.outcome === "error")
          .map((a) => syncChannelName(a.channel));
        const newLine =
          msgCount === 1 ? "1 new message" : `${msgCount} new messages`;

        if (reconnect.length) {
          setLiSyncNote(
            `${capitalise(reconnect.join(" and "))} ${reconnect.length > 1 ? "need" : "needs"} reconnecting.`
          );
          setLiSyncNeedsAction(true);
        } else if (paused.length) {
          setLiSyncNote(
            `${capitalise(paused.join(" and "))} asked us to slow down. We'll try again in a few minutes.`
          );
        } else if (behind.length) {
          setLiSyncNote(
            `${msgCount > 0 ? `${newLine} · ` : ""}Older ${behind.join(" and ")} messages will finish arriving within the hour.`
          );
        } else if (force) {
          setLiSyncNote(msgCount > 0 ? `Up to date · ${newLine}` : "Up to date");
        } else if (msgCount > 0) {
          setLiSyncNote(newLine);
        } else {
          // Quiet visit with nothing new: keep the "Last synced" status.
          setLiSyncNote(null);
        }
        await loadInboxAccounts();
      } finally {
        liSyncingRef.current = false;
        setLiSyncing(false);
        if (pendingListRefreshRef.current) {
          pendingListRefreshRef.current = false;
          void loadList({ silent: true });
        }
      }
    },
    [authHeaders, loadInboxAccounts, loadList, loadThread]
  );

  syncInboxRef.current = syncLinkedInInbox;

  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleChecked = useCallback((id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setCheckedIds((prev) => {
      if (filtered.every((c) => prev.has(c.id)) && filtered.length > 0) {
        return new Set();
      }
      return new Set(filtered.map((c) => c.id));
    });
  }, [filtered]);

  const patchConversation = useCallback(
    async (
      id: string,
      patch: { starred?: boolean; unread_count?: number; business_name?: string | null }
    ) => {
      const headers = await authHeaders();
      if (!headers) return;
      if (patch.starred !== undefined || patch.unread_count !== undefined) {
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
        );
      }
      const res = await fetch(
        `/api/messaging/conversations/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify(patch),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        conversation?: { prospect_business_name?: string | null };
        prospect?: { business_name?: string | null };
      };
      if (patch.business_name !== undefined) {
        const saved =
          body.prospect?.business_name ??
          body.conversation?.prospect_business_name ??
          patch.business_name;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === id ? { ...c, prospect_business_name: saved } : c
          )
        );
        setProspectDetails((prev) =>
          prev ? { ...prev, business_name: saved ?? null } : prev
        );
      }
    },
    [authHeaders]
  );

  const patchScheduledMessage = useCallback(
    async (
      scheduledId: string,
      patch: { body_text?: string; scheduled_for?: string }
    ) => {
      if (!selectedId) throw new Error("No conversation selected.");
      const headers = await authHeaders();
      if (!headers) throw new Error("Please sign in again.");
      const res = await fetch(
        `/api/messaging/conversations/${encodeURIComponent(selectedId)}/scheduled/${encodeURIComponent(scheduledId)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify(patch),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        scheduled?: ScheduledThreadMessage;
      };
      if (!res.ok || !body.scheduled) {
        throw new Error(body.error || "Could not update scheduled message.");
      }
      setScheduledMessages((prev) =>
        prev.map((row) => (row.id === scheduledId ? body.scheduled! : row))
      );
    },
    [authHeaders, selectedId]
  );

  const deleteScheduledMessage = useCallback(
    async (scheduledId: string) => {
      if (!selectedId) throw new Error("No conversation selected.");
      const headers = await authHeaders();
      if (!headers) throw new Error("Please sign in again.");
      const res = await fetch(
        `/api/messaging/conversations/${encodeURIComponent(selectedId)}/scheduled/${encodeURIComponent(scheduledId)}`,
        { method: "DELETE", headers }
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || "Could not delete scheduled message.");
      }
      setScheduledMessages((prev) => prev.filter((row) => row.id !== scheduledId));
    },
    [authHeaders, selectedId]
  );

  const markReplyDisposition = useCallback(
    async (disposition: ReplyDisposition | null) => {
      if (!selectedId) return;
      setReplyDispositionBusy(true);
      try {
        const headers = await authHeaders();
        if (!headers) return;
        const res = await fetch(
          `/api/messaging/conversations/${encodeURIComponent(selectedId)}/reply-disposition`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ disposition }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          prospect_status?: string | null;
          reply_disposition?: ReplyDisposition | null;
        };
        if (!res.ok) {
          setSendError(body.error || "Could not save reply.");
          return;
        }
        setReplyDisposition(body.reply_disposition ?? disposition);
        setProspectDetails((prev) =>
          prev
            ? {
                ...prev,
                prospect_status: body.prospect_status ?? prev.prospect_status,
                reply_disposition: body.reply_disposition ?? disposition,
              }
            : prev
        );
      } finally {
        setReplyDispositionBusy(false);
      }
    },
    [authHeaders, selectedId]
  );

  const applyBulkAction = useCallback(
    async (
      action:
        | "read"
        | "unread"
        | "star"
        | "unstar"
        | "delete"
    ) => {
      const ids = [...checkedIds];
      if (!ids.length || bulkBusy) return;
      if (action === "delete") {
        const noun = ids.length === 1 ? "conversation" : "conversations";
        if (
          !window.confirm(
            `Delete ${ids.length} ${noun}? They will leave this inbox.`
          )
        ) {
          return;
        }
      }
      const headers = await authHeaders();
      if (!headers) return;
      setBulkBusy(true);
      setActionsOpen(false);
      try {
        if (action === "delete") {
          await Promise.all(
            ids.map((id) =>
              fetch(`/api/messaging/conversations/${encodeURIComponent(id)}`, {
                method: "DELETE",
                headers,
              })
            )
          );
          const removed = new Set(ids);
          setConversations((prev) => {
            const remaining = prev.filter((c) => !removed.has(c.id));
            const cur = selectedIdRef.current;
            const next =
              cur && removed.has(cur) ? remaining[0]?.id ?? null : cur;
            if (next !== cur) {
              openConversation(next, { keepProspect: prospectMode });
            }
            return remaining;
          });
          setCheckedIds(new Set());
          return;
        }
        const patch =
          action === "read"
            ? { unread_count: 0 }
            : action === "unread"
              ? { unread_count: 1 }
              : action === "star"
                ? { starred: true }
                : { starred: false };
        setConversations((prev) =>
          prev.map((c) => (ids.includes(c.id) ? { ...c, ...patch } : c))
        );
        await Promise.all(
          ids.map((id) =>
            fetch(`/api/messaging/conversations/${encodeURIComponent(id)}`, {
              method: "PATCH",
              headers,
              body: JSON.stringify(patch),
            })
          )
        );
      } finally {
        setBulkBusy(false);
      }
    },
    [authHeaders, bulkBusy, checkedIds, openConversation, prospectMode]
  );

  const blockWhatsAppImport = useCallback(
    async (ids: string[]) => {
      const targets = ids.filter((id) => {
        const row = conversations.find((c) => c.id === id);
        return (row?.last_channel || "").toLowerCase() === "whatsapp";
      });
      if (!targets.length || whatsAppBlockBusy) return;
      const noun = targets.length === 1 ? "this WhatsApp chat" : `${targets.length} WhatsApp chats`;
      if (
        !window.confirm(
          `Stop importing ${noun}? Messages already stored will be removed. If you message them later, new replies can come back in.`
        )
      ) {
        return;
      }
      const headers = await authHeaders();
      if (!headers) return;
      setWhatsAppBlockBusy(true);
      setActionsOpen(false);
      setError(null);
      try {
        const res = await fetch("/api/messaging/whatsapp-import-block", {
          method: "POST",
          headers,
          body: JSON.stringify({ conversation_ids: targets }),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(body.error || "Could not stop importing that chat.");
          return;
        }
        const removed = new Set(targets);
        setConversations((prev) => {
          const remaining = prev.filter((c) => !removed.has(c.id));
          const cur = selectedIdRef.current;
          const next = cur && removed.has(cur) ? remaining[0]?.id ?? null : cur;
          if (next !== cur) {
            openConversation(next, { keepProspect: prospectMode });
          }
          return remaining;
        });
        setCheckedIds((prev) => {
          const next = new Set(prev);
          for (const id of targets) next.delete(id);
          return next;
        });
      } finally {
        setWhatsAppBlockBusy(false);
      }
    },
    [
      authHeaders,
      conversations,
      openConversation,
      prospectMode,
      whatsAppBlockBusy,
    ]
  );

  const checkedHasWhatsApp = useMemo(
    () =>
      conversations.some(
        (c) =>
          checkedIds.has(c.id) &&
          (c.last_channel || "").toLowerCase() === "whatsapp"
      ),
    [checkedIds, conversations]
  );

  const mediaComposerEnabled =
    replyChannel === "linkedin" ||
    replyChannel === "whatsapp" ||
    replyChannel === "instagram" ||
    replyChannel === "messenger";

  const clearPendingFiles = useCallback(() => {
    setPendingFiles((prev) => {
      revokePendingFiles(prev);
      return [];
    });
    setPendingVoice((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setPendingVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const dismissOptimistic = useCallback(
    (id: string, opts?: { revoke?: boolean }) => {
      setOptimisticMessages((prev) => {
        const victim = prev.find((m) => m.id === id);
        if (victim && opts?.revoke !== false) {
          for (const url of victim.localUrls) {
            try {
              URL.revokeObjectURL(url);
            } catch {
              /* ignore */
            }
          }
        }
        return prev.filter((m) => m.id !== id);
      });
    },
    []
  );

  const addPendingFiles = useCallback(
    (list: FileList | File[] | null) => {
      if (!list?.length) return;
      const next: PendingComposerFile[] = [];
      for (const file of Array.from(list)) {
        if (pendingFiles.length + next.length >= 5) break;
        next.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
          file,
          previewUrl: file.type.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        });
      }
      if (next.length) setPendingFiles((prev) => [...prev, ...next].slice(0, 5));
    },
    [pendingFiles.length]
  );

  /** Files dropped on the thread open the reply box and go in, as if picked with its buttons. */
  function dropIntoReply(files: File[]) {
    const { images, videos, audio, documents } = sortDroppedFiles(files);
    setComposerOpen(true);
    if (images.length || documents.length) addPendingFiles([...images, ...documents]);
    const video = videos[0];
    if (video) {
      setPendingVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { file: video, url: URL.createObjectURL(video) };
      });
    }
    const voice = audio[0];
    if (voice) {
      setPendingVoice((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return voiceNoteFromFile(voice);
      });
    }
  }

  const insertEmojiAtCursor = useCallback((emoji: string) => {
    const el = replyTextareaRef.current;
    if (!el) {
      setReplyBody((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? replyBody.length;
    const end = el.selectionEnd ?? replyBody.length;
    const next = replyBody.slice(0, start) + emoji + replyBody.slice(end);
    setReplyBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  }, [replyBody]);

  /** Insert a reply template — replaces empty composer, otherwise inserts at cursor. */
  const insertSnippetText = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setComposerOpen(true);
      const el = replyTextareaRef.current;
      if (!replyBody.trim()) {
        setReplyBody(trimmed);
        requestAnimationFrame(() => {
          const ta = replyTextareaRef.current;
          if (!ta) return;
          ta.focus();
          const pos = trimmed.length;
          ta.setSelectionRange(pos, pos);
        });
        return;
      }
      if (!el) {
        setReplyBody((prev) => `${prev.trimEnd()}\n\n${trimmed}`);
        return;
      }
      const start = el.selectionStart ?? replyBody.length;
      const end = el.selectionEnd ?? replyBody.length;
      const before = replyBody.slice(0, start);
      const after = replyBody.slice(end);
      const padBefore =
        before.length && !before.endsWith("\n") ? "\n\n" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "";
      const insert = `${padBefore}${trimmed}`;
      const next = before + insert + after;
      setReplyBody(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = before.length + insert.length;
        el.setSelectionRange(pos, pos);
      });
    },
    [replyBody]
  );

  const suggestReply = useCallback(async () => {
    if (!selected?.id || replyChannel === "comment" || copilotLoading) return;
    const headers = await authHeaders();
    if (!headers) {
      setCopilotError("Sign in again, then retry.");
      return;
    }
    setCopilotError(null);
    setCopilotLoading(true);
    try {
      const res = await fetch(
        `/api/messaging/conversations/${encodeURIComponent(selected.id)}/reply-suggest`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ channel: replyChannel }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        suggestion?: string;
        error?: string;
      };
      if (!res.ok || !data.suggestion?.trim()) {
        throw new Error(data.error || "Could not draft a reply.");
      }
      const suggestion = data.suggestion.trim();
      setReplyBody(suggestion);
      setComposerOpen(true);
      requestAnimationFrame(() => {
        const ta = replyTextareaRef.current;
        if (!ta) return;
        ta.focus();
        const pos = suggestion.length;
        ta.setSelectionRange(pos, pos);
      });
    } catch (err) {
      setCopilotError(
        err instanceof Error ? err.message : "Could not draft a reply."
      );
    } finally {
      setCopilotLoading(false);
    }
  }, [authHeaders, copilotLoading, replyChannel, selected?.id]);

  const scrollThreadToBottom = useCallback(() => {
    const el = threadScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    threadBottomRef.current?.scrollIntoView({ block: "end", behavior: "auto" });
    // Layout can settle a frame later (avatars, images, fonts).
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, []);

  const sendReply = useCallback(
    async (opts?: { scheduledFor?: string }) => {
      if (!selected?.id) return;
      if (
        !replyBody.trim() &&
        pendingFiles.length === 0 &&
        !pendingVoice &&
        !pendingVideo
      ) {
        return;
      }

      const conversationId = selected.id;
      const bodyText = replyBody;
      const subjectText = replySubject;
      const channel =
        replyChannel === "comment" ? "comment" : replyChannel;
      if (channel === "email") {
        const hasMailbox = inboxAccounts.some(
          (row) =>
            isMailingProvider(row.provider) &&
            (row.status || "").toUpperCase() === "OK" &&
            Boolean(row.unipile_account_id)
        );
        if (!hasMailbox && !adminOrgWideInbox) {
          setSendError("Connect Gmail or Outlook to send email from your inbox.");
          setComposerOpen(true);
          return;
        }
      }
      const emailAccountIdText =
        channel === "email"
          ? emailFromAccountId || undefined
          : undefined;
      const filesSnap = pendingFiles;
      const voiceSnap = pendingVoice;
      const videoSnap = pendingVideo;
      const useMultipart =
        filesSnap.length > 0 ||
        Boolean(voiceSnap) ||
        Boolean(videoSnap) ||
        Boolean(opts?.scheduledFor);

      // Snapshot media into the thread immediately (except schedule — no bubble yet).
      let optimisticId: string | null = null;
      const localUrls: string[] = [];
      if (!opts?.scheduledFor) {
        const attachments: MessageAttachment[] = [];
        for (const p of filesSnap) {
          const url =
            p.previewUrl ||
            (p.file.type || p.file.size
              ? URL.createObjectURL(p.file)
              : null);
          if (url && url !== p.previewUrl) localUrls.push(url);
          if (p.previewUrl) localUrls.push(p.previewUrl);
          attachments.push({
            mime: p.file.type || "application/octet-stream",
            size: p.file.size,
            filename: p.file.name,
            signedUrl: url,
          });
        }
        if (voiceSnap) {
          localUrls.push(voiceSnap.url);
          attachments.push({
            mime: voiceSnap.mime || "audio/webm",
            size: voiceSnap.blob.size,
            filename: voiceSnap.filename,
            signedUrl: voiceSnap.url,
            kind: "voice",
          });
        }
        if (videoSnap) {
          localUrls.push(videoSnap.url);
          attachments.push({
            mime: videoSnap.file.type || "video/mp4",
            size: videoSnap.file.size,
            filename: videoSnap.file.name,
            signedUrl: videoSnap.url,
            kind: "video",
          });
        }

        optimisticId = `pending:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const optimistic: OptimisticMessage = {
          id: optimisticId,
          conversationId,
          localUrls: [...new Set(localUrls)],
          channel,
          direction: "outbound",
          status: "sending",
          subject: subjectText || null,
          body_text: bodyText.trim() || null,
          from_address: null,
          to_address: null,
          provider_error: null,
          created_at: new Date().toISOString(),
          attachments,
          metadata: attachments.length
            ? { attachments }
            : null,
        };
        setOptimisticMessages((prev) => [...prev, optimistic]);
        setExpandedIds((prev) => new Set(prev).add(optimisticId!));
        pinThreadToBottomRef.current = true;
        requestAnimationFrame(() => scrollThreadToBottom());

        // Free the composer right away — don't wait on upload.
        setPendingFiles([]);
        setPendingVoice(null);
        setPendingVideo(null);
        setReplyBody("");
        setComposerOpen(false);
        setComposerExpanded(false);
        setScheduleOpen(false);
        setSendError(null);
      } else {
        setScheduleSending(true);
        setSendError(null);
        setScheduleNotice(null);
      }

      const restoreComposer = (err: string) => {
        if (optimisticId) {
          dismissOptimistic(optimisticId, { revoke: false });
        }
        setPendingFiles(filesSnap);
        setPendingVoice(voiceSnap);
        setPendingVideo(videoSnap);
        setReplyBody(bodyText);
        setReplySubject(subjectText);
        setComposerOpen(true);
        setSendError(err);
      };

      try {
        const headers = await authHeaders();
        if (!headers) {
          restoreComposer("Sign in again, then retry.");
          return;
        }

        let res: Response;
        if (useMultipart) {
          const form = new FormData();
          form.append("channel", channel);
          form.append("body", bodyText);
          if (subjectText && channel === "email") {
            form.append("subject", subjectText);
          }
          if (emailAccountIdText) {
            form.append("email_account_id", emailAccountIdText);
          }
          if (opts?.scheduledFor) {
            form.append("scheduled_for", opts.scheduledFor);
          }
          for (const p of filesSnap) {
            form.append("attachments", p.file, p.file.name);
          }
          if (voiceSnap) {
            form.append(
              "voice_message",
              asNamedFile(voiceSnap.blob, voiceSnap.filename, voiceSnap.mime),
              voiceSnap.filename
            );
          }
          if (videoSnap) {
            form.append(
              "video_message",
              videoSnap.file,
              videoSnap.file.name
            );
          }
          const { Authorization } = headers as Record<string, string>;
          res = await fetch(
            `/api/messaging/conversations/${encodeURIComponent(conversationId)}`,
            {
              method: "POST",
              headers: Authorization ? { Authorization } : {},
              body: form,
            }
          );
        } else {
          res = await fetch(
            `/api/messaging/conversations/${encodeURIComponent(conversationId)}`,
            {
              method: "POST",
              headers,
              body: JSON.stringify({
                channel,
                body: bodyText,
                subject: channel === "email" ? subjectText || undefined : undefined,
                email_account_id: emailAccountIdText,
              }),
            }
          );
        }

        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          message?: MessageRow;
          scheduled?: ScheduledThreadMessage & { scheduled_for?: string };
        };
        if (!res.ok) {
          const err = body.error || `Send failed (${res.status}).`;
          if (body.message && selectedId === conversationId) {
            setMessages((prev) => [...prev, body.message!]);
          }
          restoreComposer(err);
          return;
        }
        if (opts?.scheduledFor && body.scheduled) {
          clearPendingFiles();
          setReplyBody("");
          setComposerOpen(false);
          setComposerExpanded(false);
          setScheduleOpen(false);
          setScheduleNotice(null);
          clearMessagingComposeDraft(conversationId);
          setDraftsByConversation(messagingComposeDraftSummaries());
          setScheduledMessages((prev) => {
            const next = body.scheduled!;
            if (prev.some((row) => row.id === next.id)) {
              return prev.map((row) => (row.id === next.id ? next : row));
            }
            return [...prev, next];
          });
          return;
        }
        if (body.message) {
          if (optimisticId) {
            setOptimisticMessages((prev) => {
              const victim = prev.find((m) => m.id === optimisticId);
              if (victim) {
                for (const url of victim.localUrls) {
                  try {
                    URL.revokeObjectURL(url);
                  } catch {
                    /* ignore */
                  }
                }
              }
              return prev.filter((m) => m.id !== optimisticId);
            });
          }
          if (selectedId === conversationId) {
            setMessages((prev) => [...prev, body.message!]);
            setExpandedIds((prev) => new Set(prev).add(body.message!.id));
          }
          writeThreadCache(conversationId, [body.message!]);
        } else if (optimisticId) {
          dismissOptimistic(optimisticId);
        }
        if (opts?.scheduledFor) {
          clearPendingFiles();
          setReplyBody("");
          setComposerOpen(false);
          setComposerExpanded(false);
          setScheduleOpen(false);
        }
        await loadList();
        clearMessagingComposeDraft(conversationId);
        setDraftsByConversation(messagingComposeDraftSummaries());
      } catch (err) {
        restoreComposer(err instanceof Error ? err.message : "Send failed.");
      } finally {
        setScheduleSending(false);
      }
    },
    [
      adminOrgWideInbox,
      authHeaders,
      clearPendingFiles,
      dismissOptimistic,
      emailFromAccountId,
      inboxAccounts,
      loadList,
      pendingFiles,
      pendingVideo,
      pendingVoice,
      replyBody,
      replyChannel,
      replySubject,
      selected?.id,
      selectedId,
      scrollThreadToBottom,
    ]
  );

  useEffect(() => {
    clearPendingFiles();
    setScheduleNotice(null);
    setSendError(null);
    setComposerExpanded(false);
  }, [selectedId, clearPendingFiles]);

  useEffect(() => {
    if (contactId) return;
    let cancelled = false;
    async function boot() {
      // Paint the first page of conversations; do not wait for Unipile import.
      const cached = peekHubQuery<ConversationsHubPayload>(conversationsCacheKey);
      // Fresh load: ask for last time's top thread alongside the list.
      if (!cached) {
        prefetchTopThread(
          recallTopConversation(impersonatingCoachId),
          impersonatingCoachId
        );
      }
      await loadList({
        silent: Boolean(cached),
        limit: THREAD_LIST_FAST_LIMIT,
      });
      if (cancelled) return;
      void loadList({ silent: true });
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [contactId, impersonatingCoachId, loadList]);

  useEffect(() => {
    if (contactId || loading || liSoftSyncAttempted.current) return;
    if (conversations.length > 0) return;
    liSoftSyncAttempted.current = true;
    void syncLinkedInInbox(false);
  }, [contactId, loading, conversations.length, syncLinkedInInbox]);

  useEffect(() => {
    if (initialProspect) {
      setProspectDetails(initialProspect);
      setBusinessDraft(initialProspect.business_name?.trim() || "");
    }
  }, [initialProspect]);

  useEffect(() => {
    const slug = initialCoachSlug?.trim();
    if (slug) setCoachSlug(slug);
  }, [initialCoachSlug]);

  useEffect(() => {
    if (!contactId) return;
    const openedContactId = contactId;
    let cancelled = false;
    async function bootProspect() {
      const prefetched = peekProspectConversation(
        openedContactId,
        impersonatingCoachId
      );
      const cachedRow = prefetched
        ? asConversationRow(prefetched)
        : conversationForContact(
            peekHubQuery<ConversationsHubPayload>(conversationsCacheKey)
              ?.conversations,
            openedContactId
          );
      if (cachedRow) {
        setConversations([cachedRow]);
        openConversation(cachedRow.id, { keepProspect: true });
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      const headers = await authHeaders();
      if (!headers) {
        if (!cancelled) {
          setError("Sign in again, then retry.");
          setLoading(false);
        }
        return;
      }
      try {
        const res = await fetch("/api/messaging/conversations", {
          method: "POST",
          headers,
          body: JSON.stringify({ contact_id: openedContactId, lite: true }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          conversation?: ConversationRow;
        };
        if (cancelled) return;
        if (!res.ok || !body.conversation?.id) {
          if (!cancelled) {
            setError(body.error || "Could not open this conversation.");
            setConversations([]);
            openConversation(null, { keepProspect: true });
          }
          return;
        }
        rememberProspectConversation(
          openedContactId,
          body.conversation,
          impersonatingCoachId
        );
        setConversations([body.conversation]);
        openConversation(body.conversation.id, { keepProspect: true });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Load failed.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void bootProspect();
    return () => {
      cancelled = true;
    };
  }, [
    authHeaders,
    contactId,
    conversationsCacheKey,
    impersonatingCoachId,
    openConversation,
  ]);

  const campaignLoadGen = useRef(0);
  const loadProspectCampaigns = useCallback(async () => {
    const campaignContactId = (contactId || selected?.contact_id || "").trim();
    const gen = ++campaignLoadGen.current;
    if (!campaignContactId) {
      setProspectCampaigns([]);
      return;
    }
    const headers = await authHeaders();
    if (!headers || gen !== campaignLoadGen.current) return;
    try {
      const res = await fetch(
        `/api/messaging/contacts/${encodeURIComponent(campaignContactId)}/feed?part=campaigns`,
        { headers, cache: "no-store" }
      );
      const body = (await res.json().catch(() => ({}))) as {
        campaigns?: ProspectCampaignMembership[];
      };
      if (gen !== campaignLoadGen.current) return;
      if (!res.ok) {
        setProspectCampaigns([]);
        return;
      }
      setProspectCampaigns(Array.isArray(body.campaigns) ? body.campaigns : []);
    } catch {
      if (gen === campaignLoadGen.current) setProspectCampaigns([]);
    }
  }, [authHeaders, contactId, selected?.contact_id]);

  useEffect(() => {
    void loadProspectCampaigns();
  }, [loadProspectCampaigns]);

  useEffect(() => {
    void loadInboxAccounts();
  }, [loadInboxAccounts]);

  useEffect(() => {
    const id = window.setInterval(() => setSyncNowTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCoach() {
      const user = await getSessionUser();
      if (!user || cancelled) return;
      const { data } = await supabaseClient
        .from("profiles")
        .select("full_name, first_name, last_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled || !data) return;
      const name =
        (data.full_name as string | null)?.trim() ||
        [data.first_name, data.last_name].filter(Boolean).join(" ").trim() ||
        "You";
      setCoachProfile({
        name,
        avatarUrl: (data.avatar_url as string | null) ?? null,
      });
    }
    void loadCoach();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadAssessmentUrl() {
      try {
        const headers = await authHeaders();
        if (!headers || cancelled) return;
        const res = await fetch("/api/coach/linkedin-outreach/interest", {
          headers,
        });
        const body = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        if (typeof body.assessment_url === "string" && body.assessment_url) {
          setAssessmentUrl(body.assessment_url);
        }
      } catch {
        /* optional for templates */
      }
    }
    void loadAssessmentUrl();
    return () => {
      cancelled = true;
    };
  }, [authHeaders]);

  useEffect(() => {
    let cancelled = false;
    async function tick() {
      try {
        const headers = await authHeaders();
        if (!headers || cancelled) return;
        const [, inboundRes] = await Promise.all([
          fetch("/api/cron/booking-reminders", { headers }),
          fetch("/api/cron/bird-inbound", { headers }),
        ]);
        const inbound = (await inboundRes.json().catch(() => ({}))) as {
          ingested?: number;
        };
        if (cancelled || (inbound.ingested ?? 0) <= 0) return;
        // Don't reshuffle the inbox while a LinkedIn/Unipile sync is in flight.
        if (liSyncingRef.current) {
          pendingListRefreshRef.current = true;
          return;
        }
        if (!contactId) {
          await loadList({ silent: true });
        }
        const openId = selectedIdRef.current;
        if (openId && !composerDirtyRef.current) {
          await loadThread(openId, { silent: true });
        }
      } catch {
        /* ignore */
      }
    }
    // Vercel cron runs both jobs every minute in production; calling them from
    // every open inbox only re-ran them for admins (and 401'd for coaches).
    // Locally there's no cron, so keep the tick there.
    if (process.env.NODE_ENV !== "production") {
      void tick();
      const id = window.setInterval(() => void tick(), 30_000);
      return () => {
        cancelled = true;
        window.clearInterval(id);
      };
    }
    // Coming back to the tab: pick up anything that arrived meanwhile.
    const onVisible = () => {
      if (document.hidden || cancelled || contactId) return;
      if (liSyncingRef.current) {
        pendingListRefreshRef.current = true;
        return;
      }
      void loadList({ silent: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authHeaders, contactId, loadList, loadThread]);

  const persistComposerDraft = useCallback(
    (conversationId: string | null | undefined) => {
      const id = conversationId?.trim();
      if (!id) return;
      const body = replyBodyRef.current;
      const subject = replySubjectRef.current;
      const channel = replyChannelRef.current;
      if (!body.trim() && !subject.trim()) {
        clearMessagingComposeDraft(id);
      } else {
        const existing = getMessagingComposeDraft(id);
        setMessagingComposeDraft({
          conversationId: id,
          body,
          channel: nextComposeDraftChannel({
            existing,
            body,
            subject,
            channel,
          }),
          subject: subject || undefined,
        });
      }
      setDraftsByConversation(messagingComposeDraftSummaries());
    },
    []
  );

  const pickReplyChannel = useCallback(
    (id: ReplyChannel) => {
      setReplyChannel(id);
      setChannelMenuOpen(false);
      setComposerOpen(true);
      if (
        id === "email" &&
        !replySubjectRef.current.trim() &&
        selected?.subject
      ) {
        setReplySubject(autoEmailReplySubject("email", selected.subject));
      }
    },
    [selected?.subject]
  );

  useEffect(() => {
    if (selected?.id) {
      const prevId = prevSelectedIdRef.current;
      const switched = prevId !== selected.id;
      if (prevId && switched) {
        persistComposerDraft(prevId);
      }
      prevSelectedIdRef.current = selected.id;
      if (!switched) return;
      const draft = consumeMessagingComposeDraft(selected.id);
      pendingDraftChannelRef.current = draft?.channel ?? null;
      setComposerOpen(Boolean(draft?.body?.trim()));
      setChannelMenuOpen(false);
      setSendError(null);
      setCopilotError(null);
      setCopilotLoading(false);
      setReplyBody(draft?.body ?? "");
      setReplySubject(
        draft?.subject ??
          autoEmailReplySubject(selected.last_channel, selected.subject)
      );
      setScheduledMessages([]);
      setScheduleNotice(null);
      void loadThread(selected.id);
    }
  }, [selected?.id, loadThread, selected?.subject, persistComposerDraft]);

  useEffect(() => {
    if (!selected?.id) return;
    const id = selected.id;
    const timer = window.setTimeout(() => persistComposerDraft(id), 400);
    return () => window.clearTimeout(timer);
  }, [selected?.id, replyBody, replySubject, replyChannel, persistComposerDraft]);

  useEffect(() => {
    const flush = () => persistComposerDraft(selectedIdRef.current);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [persistComposerDraft]);

  useEffect(() => {
    if (!selected) return;
    const pendingChannel = pendingDraftChannelRef.current;
    if (pendingChannel) {
      pendingDraftChannelRef.current = null;
      setReplyChannel(pendingChannel);
      return;
    }
    const last = (selected.last_channel || "").toLowerCase();
    if (
      last === "linkedin" ||
      last === "whatsapp" ||
      last === "instagram" ||
      last === "messenger" ||
      last === "email"
    ) {
      setReplyChannel(last as ReplyChannel);
      return;
    }
    if (selected.prospect_phone && !selected.prospect_email) {
      setReplyChannel("sms");
      return;
    }
    setReplyChannel("email");
    // Only when switching threads — do not fight the user's channel picker.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selected.id only
  }, [selected?.id]);

  useEffect(() => {
    if (prospectMode && replyChannel === "comment") {
      setReplyChannel("email");
    }
  }, [prospectMode, replyChannel]);

  // Deep link from Ava's alerts: /coach/conversations?conversation=<id>
  const avaDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    const id = (searchParams.get("conversation") || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(id) || avaDeepLinkRef.current === id) return;
    // Mark it done only once it opens: a re-render can cancel the timer first.
    const t = setTimeout(() => {
      avaDeepLinkRef.current = id;
      openConversation(id);
    }, 0);
    return () => clearTimeout(t);
  }, [searchParams, openConversation]);

  const composeAppliedRef = useRef<string | null>(null);
  const [campaignCompose, setCampaignCompose] = useState<{
    key: string;
    body: string;
    channel: ReplyChannel;
  } | null>(null);

  useEffect(() => {
    const leadId = (searchParams.get("composeLead") || "").trim();
    if (!leadId || !selected?.id) return;
    const key = `${selected.id}:${leadId}`;
    if (composeAppliedRef.current === key) return;
    let cancelled = false;
    void (async () => {
      const headers = await authHeaders();
      if (!headers || cancelled) return;
      const res = await fetch(
        `/api/coach/linkedin-outreach/compose-preview?leadId=${encodeURIComponent(leadId)}`,
        { headers }
      );
      const body = (await res.json().catch(() => ({}))) as {
        body?: string;
        channel?: string;
      };
      if (cancelled) return;
      composeAppliedRef.current = key;
      const text = typeof body.body === "string" ? body.body.trim() : "";
      const channel = body.channel;
      if (
        res.ok &&
        text &&
        (channel === "email" ||
          channel === "whatsapp" ||
          channel === "linkedin" ||
          channel === "instagram" ||
          channel === "messenger")
      ) {
        setCampaignCompose({ key, body: text, channel });
      }
      const params = new URLSearchParams(searchParams.toString());
      if (!params.has("composeLead")) return;
      params.delete("composeLead");
      const next = params.toString();
      router.replace(next ? `${pathname}?${next}` : pathname || "", {
        scroll: false,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [authHeaders, pathname, router, searchParams, selected?.id]);

  useEffect(() => {
    if (!campaignCompose || !selected?.id) return;
    if (!campaignCompose.key.startsWith(`${selected.id}:`)) return;
    setReplyChannel(campaignCompose.channel);
    setReplyBody(campaignCompose.body);
    setComposerOpen(true);
    if (
      campaignCompose.channel === "email" &&
      !replySubjectRef.current.trim() &&
      selected.subject
    ) {
      setReplySubject(autoEmailReplySubject("email", selected.subject));
    }
    setCampaignCompose(null);
  }, [campaignCompose, selected?.id, selected?.subject]);

  const threadMessages =
    openThreadId === selectedId
      ? messages.filter(
          (m) => !m.conversation_id || m.conversation_id === selectedId
        )
      : [];
  const threadActivity = openSideId === selectedId ? activityEvents : [];
  const threadScheduled =
    openThreadId === selectedId ? scheduledMessages : [];
  const threadProspect =
    prospectMode && contactId && prospectDetails?.id === contactId
      ? prospectDetails
      : openSideId === selectedId &&
          prospectFitsConversation(prospectDetails, selected)
        ? prospectDetails
        : null;
  const campaignContactId = (contactId || selected?.contact_id || "").trim();
  const activeCampaignCount = prospectCampaigns.filter((campaign) =>
    isOpenLeadStatus(campaign.leadStatus)
  ).length;

  const isAdminPath = Boolean(pathname?.startsWith("/admin"));
  const bossProHref = threadProspect?.id
    ? bossProHubPath(threadProspect.id, { admin: isAdminPath })
    : null;

  function getBossReportPath(prospect: ProspectDetails): string | null {
    const token = prospect.boss_score_report_token?.trim();
    const slug = coachSlug?.trim();
    if (!token || !slug) return null;
    return `/assessment/${encodeURIComponent(slug)}/report?token=${encodeURIComponent(token)}`;
  }

  function getBossReportUrl(prospect: ProspectDetails): string | null {
    const path = getBossReportPath(prospect);
    if (!path) return null;
    if (typeof window !== "undefined") {
      return `${window.location.origin}${path}`;
    }
    const token = prospect.boss_score_report_token?.trim();
    const slug = coachSlug?.trim();
    if (!token || !slug) return null;
    return buildScorecardReportUrl(slug, token);
  }

  async function copyBossReportLink(prospect: ProspectDetails) {
    setCopyFailedBossReportLink(false);
    const link = getBossReportUrl(prospect);
    if (!link) {
      setCopyFailedBossReportLink(true);
      window.setTimeout(() => setCopyFailedBossReportLink(false), 2500);
      return;
    }
    const ok = await copyTextToClipboard(link);
    if (!ok) {
      window.prompt("Copy this Boss report link:", link);
      setCopyFailedBossReportLink(true);
      window.setTimeout(() => setCopyFailedBossReportLink(false), 2500);
      return;
    }
    setCopiedBossReportLink(true);
    window.setTimeout(() => setCopiedBossReportLink(false), 2000);
  }

  async function copyBossProDashboardLink(prospect: ProspectDetails) {
    setCopyFailedBossProDashboardLink(false);
    setSharingBossProDashboard(true);
    try {
      const headers = await authHeaders();
      if (!headers) {
        setCopyFailedBossProDashboardLink(true);
        window.setTimeout(() => setCopyFailedBossProDashboardLink(false), 2500);
        return;
      }
      const res = await fetch(
        `/api/coach/contacts/${encodeURIComponent(prospect.id)}/dashboard-share-link`,
        { headers, cache: "no-store" }
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        url?: string;
      };
      if (!res.ok || !body.url) {
        setCopyFailedBossProDashboardLink(true);
        window.setTimeout(() => setCopyFailedBossProDashboardLink(false), 2500);
        return;
      }
      let link = body.url;
      try {
        const parsed = new URL(body.url);
        link = `${window.location.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
      } catch {
        /* keep absolute url from API */
      }
      const ok = await copyTextToClipboard(link);
      if (!ok) {
        window.prompt("Copy this Boss Pro dashboard link:", link);
        setCopyFailedBossProDashboardLink(true);
        window.setTimeout(() => setCopyFailedBossProDashboardLink(false), 2500);
        return;
      }
      setCopiedBossProDashboardLink(true);
      window.setTimeout(() => setCopiedBossProDashboardLink(false), 2000);
    } catch {
      setCopyFailedBossProDashboardLink(true);
      window.setTimeout(() => setCopyFailedBossProDashboardLink(false), 2500);
    } finally {
      setSharingBossProDashboard(false);
    }
  }

  const bossReportPath = threadProspect
    ? getBossReportPath(threadProspect)
    : null;

  const feedByDay = useMemo(() => {
    const optimisticForThread = selectedId
      ? optimisticMessages.filter((m) => m.conversationId === selectedId)
      : [];
    const items: FeedItem[] = [
      ...threadMessages
        .filter(
          (message) =>
            !(prospectMode && (message.channel || "").toLowerCase() === "system")
        )
        .map(
          (message): FeedItem => ({
            kind: "message",
            at: message.created_at,
            message,
          })
        ),
      ...optimisticForThread
        .filter(
          (message) =>
            !(
              prospectMode &&
              ((message.channel || "").toLowerCase() === "system" ||
                (message.channel || "").toLowerCase() === "comment")
            )
        )
        .map(
          (message): FeedItem => ({
            kind: "message",
            at: message.created_at,
            message,
          })
        ),
      ...threadActivity.map(
        (activity): FeedItem => ({
          kind: "activity",
          at: activity.at,
          activity,
        })
      ),
      ...threadScheduled.map(
        (scheduled): FeedItem => ({
          kind: "scheduled",
          at: scheduled.scheduled_for,
          scheduled,
        })
      ),
    ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

    const groups: { label: string; items: FeedItem[] }[] = [];
    for (const item of items) {
      const label = formatDayLabel(item.at);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(item);
      else groups.push({ label, items: [item] });
    }
    return groups;
  }, [threadMessages, threadActivity, optimisticMessages, selectedId, prospectMode, threadScheduled]);

  useEffect(() => {
    pinThreadToBottomRef.current = true;
  }, [selectedId]);

  useEffect(() => {
    const el = threadScrollRef.current;
    if (!el || loadingThread) return;

    const stickIfPinned = () => {
      if (!pinThreadToBottomRef.current) return;
      scrollThreadToBottom();
    };

    stickIfPinned();
    const raf = requestAnimationFrame(() => {
      stickIfPinned();
      requestAnimationFrame(stickIfPinned);
    });
    // Catch late layout from images / signed media / fonts.
    const t1 = window.setTimeout(stickIfPinned, 80);
    const t2 = window.setTimeout(stickIfPinned, 250);
    const t3 = window.setTimeout(stickIfPinned, 600);

    const content = el.firstElementChild;
    let ro: ResizeObserver | null = null;
    if (content && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => stickIfPinned());
      ro.observe(content);
    }

    const onScroll = () => {
      const distFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      // Only unpin when the user clearly scrolls away from the bottom.
      pinThreadToBottomRef.current = distFromBottom < 96;
    };
    el.addEventListener("scroll", onScroll, { passive: true });

    const onMediaLoad = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement) && !(target instanceof HTMLVideoElement)) {
        return;
      }
      if (!el.contains(target)) return;
      stickIfPinned();
    };
    el.addEventListener("load", onMediaLoad, true);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      ro?.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("load", onMediaLoad, true);
    };
  }, [
    selectedId,
    threadMessages.length,
    loadingThread,
    feedByDay.length,
    optimisticMessages.length,
    scheduledMessages.length,
    scrollThreadToBottom,
  ]);

  useEffect(() => {
    function onInternalNote(event: Event) {
      const detail = (event as CustomEvent<{
        conversationId?: string;
        message?: MessageRow;
      }>).detail;
      const incoming = detail?.message;
      const conversationId = detail?.conversationId;
      if (!incoming?.id || !conversationId) return;
      if (selectedIdRef.current !== conversationId) return;
      setMessages((prev) =>
        prev.some((row) => row.id === incoming.id) ? prev : [...prev, incoming]
      );
      setOpenThreadId(conversationId);
    }
    window.addEventListener(PROSPECT_INTERNAL_NOTE_EVENT, onInternalNote);
    return () => {
      window.removeEventListener(PROSPECT_INTERNAL_NOTE_EVENT, onInternalNote);
    };
  }, []);

  const noteCount = useMemo(
    () => threadMessages.filter((m) => m.channel === "system").length,
    [threadMessages]
  );
  const noteMessages = useMemo(
    () => threadMessages.filter((m) => m.channel === "system").slice(-8).reverse(),
    [threadMessages]
  );

  const toggleDetailSection = useCallback(
    (key: keyof typeof detailSectionsOpen) => {
      setDetailSectionsOpen((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    []
  );

  const identitySuggestion = useMemo(
    () =>
      suggestContactIdentity({
        fullName: threadProspect?.full_name || selected?.prospect_name,
        firstName: threadProspect?.first_name,
        lastName: threadProspect?.last_name,
        email: threadProspect?.email || selected?.prospect_email,
        businessName:
          threadProspect?.business_name ?? selected?.prospect_business_name,
      }),
    [
      threadProspect?.full_name,
      threadProspect?.first_name,
      threadProspect?.last_name,
      threadProspect?.email,
      threadProspect?.business_name,
      selected?.prospect_name,
      selected?.prospect_email,
      selected?.prospect_business_name,
    ]
  );
  const displayName =
    identitySuggestion.displayName ||
    conversationPersonName({
      prospectFullName: looksLikePersonName(selected?.prospect_name)
        ? selected?.prospect_name
        : threadProspect?.full_name,
      prospectName: selected?.prospect_name,
      prospectEmail: selected?.prospect_email,
      channel: selected?.last_channel,
    });
  const prospectAvatarUrl =
    selected?.prospect_avatar_url || threadProspect?.photo_url || null;
  const replyChannels = useMemo(() => {
    if (threadMessages.length) {
      return inboundReplyChannels(threadMessages, selected?.last_channel);
    }
    if (selected?.reply_channels?.length) return selected.reply_channels;
    return inboundReplyChannels([], selected?.last_channel);
  }, [threadMessages, selected]);

  const storedBusiness =
    threadProspect?.business_name?.trim() ||
    selected?.prospect_business_name?.trim() ||
    "";
  const identityKey =
    threadProspect?.id || selected?.contact_id || contactId || "";
  const subtitle =
    storedBusiness ||
    (identitySuggestion.persistBusiness &&
    !dismissedBusinessRef.current.has(identityKey)
      ? identitySuggestion.shownBusiness
      : null);

  const email =
    threadProspect?.email || selected?.prospect_email || null;
  const phone =
    threadProspect?.phone || selected?.prospect_phone || null;
  const linkedIn =
    threadProspect?.linkedin_url?.trim() ||
    selected?.prospect_linkedin_url?.trim() ||
    null;

  const snippetFirstName = useMemo(() => {
    const fromDetails = threadProspect?.full_name?.trim().split(/\s+/)[0];
    if (fromDetails) return fromDetails;
    const fromConv = selected?.prospect_name?.trim().split(/\s+/)[0];
    if (fromConv) return fromConv;
    return displayName.split(/\s+/)[0] || null;
  }, [threadProspect?.full_name, selected?.prospect_name, displayName]);

  const lastInboundSnippet = useMemo(() => {
    for (let i = threadMessages.length - 1; i >= 0; i--) {
      const m = threadMessages[i];
      if (m.direction === "inbound" && m.body_text?.trim()) {
        const t = m.body_text.trim();
        return t.length > 160 ? `${t.slice(0, 157)}…` : t;
      }
    }
    return null;
  }, [threadMessages]);

  // Keep denormalized conversation fields aligned with live contact details so
  // WhatsApp/SMS stay enabled after a phone is added on the prospect.
  useEffect(() => {
    if (!selected?.id || !threadProspect) return;
    const nextPhone = threadProspect.phone?.trim() || null;
    const nextEmail = threadProspect.email?.trim() || null;
    const nextLinkedIn = threadProspect.linkedin_url?.trim() || null;
    if (
      (nextPhone || null) === (selected.prospect_phone || null) &&
      (nextEmail || null) === (selected.prospect_email || null) &&
      (nextLinkedIn || null) === (selected.prospect_linkedin_url || null)
    ) {
      return;
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.id === selected.id
          ? {
              ...c,
              prospect_phone: nextPhone ?? c.prospect_phone,
              prospect_email: nextEmail ?? c.prospect_email,
              prospect_linkedin_url: nextLinkedIn ?? c.prospect_linkedin_url,
            }
          : c
      )
    );
  }, [
    selected?.id,
    selected?.prospect_phone,
    selected?.prospect_email,
    selected?.prospect_linkedin_url,
    threadProspect?.phone,
    threadProspect?.email,
    threadProspect?.linkedin_url,
  ]);

  useEffect(() => {
    setBusinessDraft(
      threadProspect?.business_name?.trim() ||
        selected?.prospect_business_name?.trim() ||
        ""
    );
  }, [
    selected?.id,
    threadProspect?.business_name,
    selected?.prospect_business_name,
  ]);

  const saveBusinessName = useCallback(async () => {
    if (!selected?.id) return;
    const next = businessDraft.trim() || null;
    const current =
      threadProspect?.business_name?.trim() ||
      selected.prospect_business_name?.trim() ||
      null;
    if (next === current) return;
    if (!next && identityKey) {
      dismissedBusinessRef.current.add(identityKey);
    }
    setProspectDetails((prev) =>
      prev ? { ...prev, business_name: next } : prev
    );
    setConversations((prev) =>
      prev.map((c) =>
        c.id === selected.id ? { ...c, prospect_business_name: next } : c
      )
    );
    await patchConversation(selected.id, { business_name: next });
  }, [
    selected?.id,
    selected?.prospect_business_name,
    identityKey,
    businessDraft,
    threadProspect?.business_name,
    patchConversation,
  ]);

  const patchProspectContact = useCallback(
    async (patch: ProspectFieldPatch) => {
      const contactId = threadProspect?.id || selected?.contact_id;
      if (!contactId) {
        throw new Error("Link a prospect before editing details.");
      }
      const headers = await authHeaders();
      if (!headers) throw new Error("Please sign in again.");
      const contactUrl = pathname?.startsWith("/admin")
        ? `/api/admin/contacts/${encodeURIComponent(contactId)}`
        : `/api/coach/contacts/${encodeURIComponent(contactId)}`;
      const res = await fetch(contactUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify(patch),
      });
      const body = (await res.json().catch(() => ({}))) as {
        full_name?: string;
        first_name?: string | null;
        last_name?: string | null;
        photo_url?: string | null;
        email?: string | null;
        phone?: string | null;
        job_title?: string | null;
        business_name?: string | null;
        linkedin_url?: string | null;
        company_website?: string | null;
        prospect_status?: string | null;
        tags?: string[];
        has_whatsapp?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? "Unable to update prospect.");
      }
      setProspectDetails((prev) =>
        prev
          ? {
              ...prev,
              full_name: body.full_name ?? prev.full_name,
              first_name:
                body.first_name !== undefined ? body.first_name : prev.first_name,
              last_name:
                body.last_name !== undefined ? body.last_name : prev.last_name,
              photo_url:
                body.photo_url !== undefined ? body.photo_url : prev.photo_url,
              email: body.email !== undefined ? body.email : prev.email,
              phone: body.phone !== undefined ? body.phone : prev.phone,
              job_title:
                body.job_title !== undefined ? body.job_title : prev.job_title,
              business_name:
                body.business_name !== undefined
                  ? body.business_name
                  : prev.business_name,
              linkedin_url:
                body.linkedin_url !== undefined
                  ? body.linkedin_url
                  : prev.linkedin_url,
              company_website:
                body.company_website !== undefined
                  ? body.company_website
                  : prev.company_website,
              prospect_status:
                body.prospect_status !== undefined
                  ? body.prospect_status
                  : prev.prospect_status,
              tags: Array.isArray(body.tags) ? body.tags : prev.tags,
              has_whatsapp:
                body.has_whatsapp !== undefined
                  ? body.has_whatsapp
                  : prev.has_whatsapp,
            }
          : prev
      );
      if (selected?.id) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === selected.id
              ? {
                  ...c,
                  prospect_name: body.full_name ?? c.prospect_name,
                  prospect_avatar_url:
                    body.photo_url !== undefined
                      ? body.photo_url
                      : c.prospect_avatar_url,
                  prospect_email:
                    body.email !== undefined ? body.email : c.prospect_email,
                  prospect_phone:
                    body.phone !== undefined ? body.phone : c.prospect_phone,
                  prospect_linkedin_url:
                    body.linkedin_url !== undefined
                      ? body.linkedin_url
                      : c.prospect_linkedin_url,
                  prospect_business_name:
                    body.business_name !== undefined
                      ? body.business_name
                      : c.prospect_business_name,
                }
              : c
          )
        );
      }
      if (body.business_name !== undefined) {
        setBusinessDraft(body.business_name ?? "");
      }
      if (Array.isArray(body.tags)) {
        setCoachTags((prev) => {
          const have = new Set(prev.map((tag) => tag.toLowerCase()));
          const next = [...prev];
          for (const tag of body.tags!) {
            if (!have.has(tag.toLowerCase())) next.push(tag);
          }
          return next;
        });
      }
    },
    [authHeaders, pathname, threadProspect?.id, selected?.contact_id, selected?.id]
  );

  const saveProspectTags = useCallback(
    async (tags: string[]) => {
      setSavingTags(true);
      try {
        await patchProspectContact({ tags });
      } finally {
        setSavingTags(false);
      }
    },
    [patchProspectContact]
  );

  const saveProspectContact = useCallback(
    async (patch: ProspectFieldPatch) => {
      setSavingContact(true);
      try {
        await patchProspectContact(patch);
      } finally {
        setSavingContact(false);
      }
    },
    [patchProspectContact]
  );

  const [identityEditorOpen, setIdentityEditorOpen] = useState(false);
  const [identitySaving, setIdentitySaving] = useState(false);
  const [deleteProspectOpen, setDeleteProspectOpen] = useState(false);
  const [deletingProspect, setDeletingProspect] = useState(false);
  const [deleteProspectError, setDeleteProspectError] = useState<string | null>(
    null
  );
  const canDeleteThreadProspect =
    Boolean(threadProspect?.id) && threadProspect?.type === "prospect";
  const identityContactId =
    threadProspect?.id || selected?.contact_id || contactId || null;
  const canEditIdentity = Boolean(prospectMode && identityContactId);

  const savePersonIdentityFields = useCallback(
    async (input: {
      firstName: string;
      lastName: string;
      businessName: string;
      photoFile: File | null;
      removePhoto: boolean;
    }) => {
      if (!identityContactId) {
        throw new Error("This person is not linked yet.");
      }
      setIdentitySaving(true);
      try {
        const headers = await authHeaders();
        if (!headers) throw new Error("Please sign in again.");
        const updated = await savePersonIdentity({
          contactId: identityContactId,
          headers,
          admin: Boolean(pathname?.startsWith("/admin")),
          input,
        });
        setProspectDetails((prev) =>
          prev
            ? {
                ...prev,
                full_name: updated.full_name,
                first_name: updated.first_name,
                last_name: updated.last_name,
                business_name: updated.business_name,
                photo_url: updated.photo_url,
              }
            : prev
        );
        setBusinessDraft(updated.business_name ?? "");
        if (selected?.id) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === selected.id
                ? {
                    ...c,
                    prospect_name: updated.full_name,
                    prospect_business_name: updated.business_name,
                    prospect_avatar_url: updated.photo_url,
                  }
                : c
            )
          );
        }
        if (!input.businessName.trim()) {
          dismissedBusinessRef.current.add(identityContactId);
        }
        setIdentityEditorOpen(false);
      } finally {
        setIdentitySaving(false);
      }
    },
    [authHeaders, identityContactId, pathname, selected?.id]
  );

  useEffect(() => {
    if (!identityContactId) return;
    if (!(threadProspect?.id || selected?.contact_id)) return;
    const persistBusiness =
      identitySuggestion.persistBusiness &&
      !dismissedBusinessRef.current.has(identityContactId);
    if (!identitySuggestion.persistName && !persistBusiness) return;
    const token = [
      identityContactId,
      identitySuggestion.persistName ? identitySuggestion.displayName : "",
      persistBusiness ? identitySuggestion.shownBusiness : "",
    ].join("|");
    if (appliedIdentityRef.current === token) return;
    appliedIdentityRef.current = token;
    void patchProspectContact({
      ...(identitySuggestion.persistName
        ? {
            first_name: identitySuggestion.firstName,
            last_name: identitySuggestion.lastName,
          }
        : {}),
      ...(persistBusiness
        ? { business_name: identitySuggestion.shownBusiness }
        : {}),
    }).catch(() => {});
  }, [
    identityContactId,
    identitySuggestion,
    patchProspectContact,
    selected?.contact_id,
    threadProspect?.id,
  ]);

  const deleteThreadProspect = useCallback(async () => {
    const deletedId = threadProspect?.id;
    if (!deletedId) return;
    setDeletingProspect(true);
    setDeleteProspectError(null);
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("Please sign in again.");
      const url = pathname?.startsWith("/admin")
        ? `/api/admin/contacts/${encodeURIComponent(deletedId)}`
        : `/api/coach/contacts/${encodeURIComponent(deletedId)}`;
      const res = await fetch(url, { method: "DELETE", headers });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Unable to delete prospect.");
      setDeleteProspectOpen(false);
      if (prospectMode && detailsBackHref) {
        router.push(detailsBackHref);
        return;
      }
      setProspectDetails(null);
      setConversations((prev) =>
        prev.map((c) =>
          c.contact_id === deletedId ? { ...c, contact_id: null } : c
        )
      );
      void loadList({ silent: true });
    } catch (err) {
      setDeleteProspectError(
        err instanceof Error ? err.message : "Unable to delete prospect."
      );
    } finally {
      setDeletingProspect(false);
    }
  }, [
    authHeaders,
    detailsBackHref,
    loadList,
    pathname,
    prospectMode,
    router,
    threadProspect?.id,
  ]);

  const prospectHref =
    hideProspectLink || !selected?.contact_id
      ? null
      : pathname?.startsWith("/admin")
        ? `/admin/pipeline/${selected.contact_id}?from=conversations`
        : `/coach/pipeline/${selected.contact_id}?from=conversations`;
  const canOpenProspectProfile = Boolean(prospectHref);

  const openProspectProfile = useCallback(() => {
    if (!prospectHref) return;
    const go = () => router.push(prospectHref);
    if (
      typeof document.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      document.startViewTransition(go);
      return;
    }
    go();
  }, [prospectHref, router]);

  const connectedChannelLabels = useMemo(() => {
    const names = [
      ...new Set(
        inboxAccounts
          .filter((row) => (row.status || "").toUpperCase() === "OK")
          .map((row) => providerLabel(row.provider))
      ),
    ];
    return names.join(", ");
  }, [inboxAccounts]);

  const mailingAccounts = useMemo(
    () =>
      inboxAccounts.filter(
        (row) =>
          isMailingProvider(row.provider) &&
          (row.status || "").toUpperCase() === "OK" &&
          Boolean(row.unipile_account_id)
      ),
    [inboxAccounts]
  );

  const replyChannelOptions = useMemo(
    () =>
      selected
        ? composerChannelOptions({
            lastChannel: selected.last_channel,
            prospectEmail: email,
            prospectPhone: phone,
            prospectLinkedInUrl: linkedIn,
            connected: connectedComposerChannels({
              accounts: inboxAccounts,
              adminOrgWideEmail: adminOrgWideInbox,
              accountsLoaded,
            }),
            includeInternalNote: !prospectMode,
          })
        : [],
    [
      selected,
      email,
      phone,
      linkedIn,
      inboxAccounts,
      adminOrgWideInbox,
      accountsLoaded,
      prospectMode,
    ]
  );
  const selectedDraft = selected?.id
    ? draftsByConversation[selected.id]
    : undefined;

  useEffect(() => {
    if (replyChannel !== "email") return;
    const stillValid =
      emailFromAccountId !== "" &&
      mailingAccounts.some(
        (row) => row.unipile_account_id === emailFromAccountId
      );
    if (stillValid) return;
    // Prefer a connected mailbox. Empty lets the server pick for this coach
    // (important on admin org-wide inbox without impersonation).
    setEmailFromAccountId(mailingAccounts[0]?.unipile_account_id || "");
  }, [replyChannel, mailingAccounts, emailFromAccountId]);

  useLayoutEffect(() => {
    if (!filterOpen) {
      setFilterPanelPos(null);
      return;
    }
    const margin = 8;
    function updatePosition() {
      const trigger = filterMenuRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      // Keep the panel inside the inbox column's left edge, never over the menu.
      const columnLeft =
        trigger.closest("aside")?.getBoundingClientRect().left ?? margin;
      const width = Math.min(256, window.innerWidth - margin * 2);
      let left = rect.right - width;
      left = Math.max(left, columnLeft + margin);
      left = Math.min(left, window.innerWidth - width - margin);
      left = Math.max(margin, left);
      const top = rect.bottom + 4;
      const maxHeight = Math.max(
        160,
        Math.min(window.innerHeight * 0.8, 640, window.innerHeight - top - margin)
      );
      setFilterPanelPos((cur) =>
        cur &&
        cur.top === top &&
        cur.left === left &&
        cur.width === width &&
        cur.maxHeight === maxHeight
          ? cur
          : { top, left, width, maxHeight }
      );
    }
    updatePosition();
    const scrollOpts = { capture: true } as const;
    window.addEventListener("scroll", updatePosition, scrollOpts);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, scrollOpts);
      window.removeEventListener("resize", updatePosition);
    };
  }, [filterOpen]);

  const lastSyncedLabel = useMemo(
    () => formatInboxSyncedAt(lastSyncedAt),
    [lastSyncedAt, syncNowTick]
  );

  const deleteProspectFooter = canDeleteThreadProspect ? (
    <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3">
      <button
        type="button"
        onClick={() => {
          setDeleteProspectError(null);
          setDeleteProspectOpen(true);
        }}
        className={buttonClass("delete", "small", "w-full justify-center")}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden />
        Delete prospect
      </button>
    </div>
  ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
        <div className="grid h-full min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden lg:grid-cols-[minmax(0,25%)_minmax(0,1fr)] xl:grid-cols-[minmax(0,25%)_minmax(0,50%)_minmax(0,25%)]">
          {/* Left: inbox list (hidden on the prospect page) */}
          {prospectMode ? null : (
          <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-b border-slate-200 max-lg:max-h-[40vh] lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
            {searchOpen ? (
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200 focus-within:ring-sky-400">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
                <input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search conversations"
                  className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                  aria-label="Search conversations"
                />
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchOpen(false);
                  }}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <h2 className="min-w-0 text-ui font-semibold tracking-tight text-slate-900">
                Inbox
              </h2>
            )}
            <div className="flex shrink-0 items-center">
              {searchOpen ? null : (
                <NewConversationPicker
                  getHeaders={authHeaders}
                  onStarted={(conversation) => {
                    const row = conversation as ConversationRow;
                    setConversations((prev) =>
                      prev.some((c) => c.id === row.id)
                        ? prev
                        : [row, ...prev]
                    );
                    selectConversation(row.id);
                    setComposerOpen(true);
                    setChannelMenuOpen(false);
                  }}
                />
              )}
              {searchOpen ? null : (
                <button
                  type="button"
                  aria-label="Search conversations"
                  onClick={() => {
                    setSearchOpen(true);
                    setFilterOpen(false);
                    setSortOpen(false);
                  }}
                  className="relative rounded-md p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                >
                  <Search className="h-4 w-4" strokeWidth={1.75} />
                  {searchQuery.trim() ? (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-sky-600" />
                  ) : null}
                </button>
              )}
              <div className="relative" ref={filterMenuRef}>
                <button
                  type="button"
                  aria-label="Filter conversations"
                  aria-expanded={filterOpen}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setFilterOpen((open) => !open);
                    setSortOpen(false);
                  }}
                  className="relative rounded-md p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                >
                  <ListFilter className="h-4 w-4" strokeWidth={1.75} />
                  {inboxFiltersActive(inboxFilters) ? (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-sky-600" />
                  ) : null}
                </button>
                {filterOpen && filterPanelPos ? createPortal(
                  <div
                    ref={filterPanelRef}
                    role="dialog"
                    aria-label="Inbox filters"
                    style={{
                      top: filterPanelPos.top,
                      left: filterPanelPos.left,
                      width: filterPanelPos.width,
                      maxHeight: filterPanelPos.maxHeight,
                    }}
                    className="fixed z-[80] overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white shadow-lg shadow-slate-900/10"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
                      <p className="text-ui font-semibold text-slate-900">
                        Filters
                      </p>
                      {inboxFiltersActive(inboxFilters) ? (
                        <button
                          type="button"
                          onClick={() => clearInboxFilters()}
                          className="text-caption font-medium text-sky-700 hover:text-sky-800"
                        >
                          Clear
                        </button>
                      ) : null}
                    </div>
                    <div className="space-y-1 border-b border-slate-100 px-2 py-2">
                      {(
                        [
                          {
                            key: "needsReply" as const,
                            label: "Needs reply",
                            hint: "Last message was inbound",
                          },
                          {
                            key: "replied" as const,
                            label: "Replied",
                            hint: "They've written back at least once",
                          },
                          {
                            key: "hasBooking" as const,
                            label: "Has booking",
                            hint: "Linked to a booked call",
                          },
                          {
                            key: "inCampaign" as const,
                            label: "In campaign",
                            hint: "Active LinkedIn outreach",
                          },
                          {
                            key: "inPool" as const,
                            label: "In Contacts",
                            hint: "Person is in your Contacts",
                          },
                          {
                            key: "isProspect" as const,
                            label: "Prospects",
                            hint: "Linked to a prospect, not a client",
                          },
                          {
                            key: "otherEmail" as const,
                            label: "Other email",
                            hint:
                              otherEmailCount > 0
                                ? `Not a prospect or in the pool · ${otherEmailCount}`
                                : "Not a prospect or in the pool",
                          },
                        ] as const
                      ).map((item) => {
                        const active = inboxFilters[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              const turningOnOther =
                                item.key === "otherEmail" &&
                                !inboxFilters.otherEmail;
                              setInboxFilters((prev) =>
                                toggleInboxFlag(prev, item.key)
                              );
                              if (turningOnOther) clearCampaignFilterFromUrl();
                            }}
                            className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left ${
                              active
                                ? "bg-sky-50 text-sky-900"
                                : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                active
                                  ? "border-sky-600 bg-sky-600 text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                              aria-hidden
                            >
                              {active ? (
                                <span className="text-caption font-bold leading-none">
                                  ✓
                                </span>
                              ) : null}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-ui font-medium">
                                {item.label}
                              </span>
                              <span className="block text-caption text-slate-500">
                                {item.hint}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="mb-1.5 text-kicker font-semibold uppercase text-slate-400">
                        Last channel
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {CHANNEL_FILTERS.map((item) => {
                          const active = inboxFilters.channel === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setInboxFilters((prev) => ({
                                  ...prev,
                                  channel: item.id,
                                }))
                              }
                              className={`rounded-md px-2 py-1 text-caption ${
                                active
                                  ? "bg-sky-50 font-medium text-sky-800 ring-1 ring-sky-200"
                                  : "text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {item.label.replace(" channels", "")}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="px-3 py-2">
                      <p className="mb-1.5 text-kicker font-semibold uppercase text-slate-400">
                        Tag
                      </p>
                      {availableTags.length === 0 ? (
                        <p className="text-caption text-slate-500">
                          No prospect tags yet.
                        </p>
                      ) : (
                        <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                          <button
                            type="button"
                            aria-pressed={!inboxFilters.tag}
                            onClick={() =>
                              setInboxFilters((prev) => ({
                                ...prev,
                                tag: null,
                              }))
                            }
                            className={`rounded-md px-2 py-1 text-caption ${
                              !inboxFilters.tag
                                ? "bg-sky-50 font-medium text-sky-800 ring-1 ring-sky-200"
                                : "text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            Any
                          </button>
                          {availableTags.map((tag) => {
                            const active =
                              (inboxFilters.tag || "").toLowerCase() ===
                              tag.toLowerCase();
                            return (
                              <button
                                key={tag}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  setInboxFilters((prev) => ({
                                    ...prev,
                                    tag: active ? null : tag,
                                    excludeTags: active
                                      ? prev.excludeTags
                                      : prev.excludeTags.filter(
                                          (t) =>
                                            t.toLowerCase() !==
                                            tag.toLowerCase()
                                        ),
                                  }))
                                }
                                className={`rounded-md px-2 py-1 text-caption ${
                                  active
                                    ? "bg-sky-50 font-medium text-sky-800 ring-1 ring-sky-200"
                                    : "text-slate-600 hover:bg-slate-50"
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {availableTags.length > 0 ? (
                      <div className="border-t border-slate-100 px-3 py-2">
                        <p className="mb-1.5 text-kicker font-semibold uppercase text-slate-400">
                          Exclude tags
                        </p>
                        <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                          {availableTags.map((tag) => {
                            const excluded = inboxFilters.excludeTags.some(
                              (t) => t.toLowerCase() === tag.toLowerCase()
                            );
                            return (
                              <button
                                key={tag}
                                type="button"
                                aria-pressed={excluded}
                                aria-label={`${excluded ? "Stop excluding" : "Exclude"} ${tag}`}
                                onClick={() =>
                                  setInboxFilters((prev) =>
                                    toggleExcludedTag(prev, tag)
                                  )
                                }
                                className={`rounded-md px-2 py-1 text-caption ${
                                  excluded
                                    ? "bg-rose-50 font-medium text-rose-800 line-through decoration-rose-400 ring-1 ring-rose-200"
                                    : "text-slate-600 hover:bg-slate-50"
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>,
                  document.body
                ) : null}
              </div>
              <div className="relative" ref={sortMenuRef}>
                <button
                  type="button"
                  aria-label="Sort conversations"
                  aria-expanded={sortOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setSortOpen((open) => !open);
                    setFilterOpen(false);
                  }}
                  className="relative rounded-md p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                >
                  <ArrowUpDown className="h-4 w-4" strokeWidth={1.75} />
                  {inboxSort !== "newest" ? (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-sky-600" />
                  ) : null}
                </button>
                {sortOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10"
                  >
                    {SORT_OPTIONS.map((item) => {
                      const active = inboxSort === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setInboxSort(item.id);
                            setSortOpen(false);
                          }}
                          className={`flex w-full px-3 py-1.5 text-left text-ui ${
                            active
                              ? "bg-sky-50 font-medium text-sky-800"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSortOpen(false);
                        void loadList();
                      }}
                      disabled={loading}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ui text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
                      {loading ? "Refreshing…" : "Refresh list"}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div data-tour="inbox-sync" className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-1.5">
            <p
              className={`min-w-0 truncate text-caption ${
                liSyncNote && liSyncNeedsAction
                  ? "text-rose-600"
                  : "text-slate-500"
              }`}
              aria-live="polite"
              title={liSyncNote ?? undefined}
            >
              {liSyncing
                ? liSyncNote || "Checking for updates…"
                : liSyncNote
                  ? liSyncNote
                  : !accountsLoaded
                    ? "Checking connected channels…"
                    : inboxAccounts.length === 0
                      ? "Connect LinkedIn or WhatsApp to pull messages"
                      : lastSyncedAt
                        ? `Last synced ${lastSyncedLabel}${
                            connectedChannelLabels ? ` · ${connectedChannelLabels}` : ""
                          }`
                        : "Ready to sync connected channels"}
            </p>
            {(accountsLoaded && inboxAccounts.length === 0) ||
            (liSyncNeedsAction && !liSyncing) ? (
              <Link
                href={settingsIntegrationsHref}
                className="shrink-0 text-caption font-medium text-sky-700 hover:text-sky-800"
              >
                {inboxAccounts.length === 0 ? "Connect" : "Reconnect"}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void syncLinkedInInbox(true)}
                disabled={liSyncing}
                className="inline-flex shrink-0 items-center gap-1 text-caption font-medium text-sky-700 hover:text-sky-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${liSyncing ? "animate-spin" : ""}`}
                  aria-hidden
                />
                {liSyncing ? "Updating" : "Sync now"}
              </button>
            )}
          </div>

          <div data-tour="inbox-tabs" className="grid grid-cols-4 border-b border-slate-100">
            {TABS.map((item) => {
              const active = tab === item.id;
              const Icon = item.icon;
              const badge =
                item.id === "unread" && unreadTotal > 0 ? unreadTotal : null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-caption font-medium ${
                    active
                      ? "text-sky-700"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <span className="relative">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    {badge != null ? (
                      <span className="absolute -right-2.5 -top-1.5 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-sky-600 px-0.5 text-[8px] font-semibold leading-none text-white">
                        {badge > 99 ? "99+" : badge}
                      </span>
                    ) : null}
                  </span>
                  {item.label}
                  {active ? (
                    <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-sky-600" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {inboxFilters.campaignId || inboxFilters.otherEmail ? (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2">
              {inboxFilters.campaignId ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-caption font-medium text-sky-800 ring-1 ring-sky-200/80">
                  <span className="truncate">
                    {campaignFilterLabel
                      ? `Campaign: ${campaignFilterLabel}`
                      : "Campaign replies"}
                  </span>
                  <button
                    type="button"
                    aria-label="Clear campaign filter"
                    onClick={() => {
                      setInboxFilters((prev) => ({ ...prev, campaignId: null, replied: false }));
                      clearCampaignFilterFromUrl();
                    }}
                    className="rounded-full p-0.5 text-sky-600 hover:bg-sky-100 hover:text-sky-900"
                  >
                    <X className="h-3 w-3" strokeWidth={2} />
                  </button>
                </span>
              ) : null}
              {inboxFilters.otherEmail ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-caption font-medium text-sky-800 ring-1 ring-sky-200/80">
                  <span className="truncate">Other email</span>
                  <button
                    type="button"
                    aria-label="Clear other email filter"
                    onClick={() =>
                      setInboxFilters((prev) => ({
                        ...prev,
                        otherEmail: false,
                      }))
                    }
                    className="rounded-full p-0.5 text-sky-600 hover:bg-sky-100 hover:text-sky-900"
                  >
                    <X className="h-3 w-3" strokeWidth={2} />
                  </button>
                </span>
              ) : null}
            </div>
          ) : null}

          {checkedCount > 0 ? (
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allVisibleChecked}
                  onChange={toggleSelectAll}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-600"
                />
                <span className="font-medium">
                  {checkedCount} selected
                </span>
              </label>
              <div className="relative" ref={actionsMenuRef}>
                <button
                  type="button"
                  aria-expanded={actionsOpen}
                  aria-haspopup="menu"
                  disabled={bulkBusy}
                  onClick={() => {
                    setActionsOpen((open) => !open);
                    setFilterOpen(false);
                    setSortOpen(false);
                  }}
                  className={buttonClass("main", "small")}
                >
                  Actions
                  <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
                {actionsOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10"
                  >
                    {(
                      [
                        ["read", "Mark as read", MailOpen],
                        ["unread", "Mark as unread", Mail],
                        ["star", "Add star", Star],
                        ["unstar", "Remove star", StarOff],
                        ["delete", "Delete conversations", Trash2],
                      ] as const
                    ).map(([id, label, Icon]) => (
                      <button
                        key={id}
                        type="button"
                        role="menuitem"
                        disabled={bulkBusy}
                        onClick={() => void applyBulkAction(id)}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Icon className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                        {label}
                      </button>
                    ))}
                    {checkedHasWhatsApp ? (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={bulkBusy || whatsAppBlockBusy}
                        onClick={() => void blockWhatsAppImport([...checkedIds])}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Don't import WhatsApp
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2 text-xs text-slate-500">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allVisibleChecked}
                  onChange={toggleSelectAll}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-600"
                />
                Select all
              </label>
              {error ? <span className="text-red-600">{error}</span> : null}
            </div>
          )}

          <ConnectGate
            locked={inboxLocked}
            className="min-h-0 flex-1 grid-rows-1"
            icon={
              <ConnectGateIcon>
                <Inbox className="h-5 w-5" strokeWidth={2} />
              </ConnectGateIcon>
            }
            title="Connect your inbox"
            description="Bring your LinkedIn, WhatsApp and email messages into one place, and reply to everyone from here."
            action={{ label: "Connect a channel", href: settingsIntegrationsHref }}
            details="Pick the channels you use in Settings. LinkedIn also runs your campaigns. Gmail or Outlook also sends your booking emails. WhatsApp only brings in chats with people already in your pool, prospects or clients."
          >
          <ul data-tour="inbox-list" className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
            {inboxLocked
              ? SAMPLE_INBOX_ROWS.map((row) => (
                  <li key={row.name} className="px-2.5 py-0.5">
                    <div className="flex items-start gap-2.5 rounded-lg px-2 py-2">
                      <AvatarWithChannels
                        name={row.name}
                        size="md"
                        channels={[row.channel]}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {row.name}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">
                          {row.preview}
                        </span>
                      </span>
                      <span className="shrink-0 text-caption text-slate-400">
                        {row.when}
                      </span>
                    </div>
                  </li>
                ))
              : null}
            {loading && conversations.length === 0 ? (
              <li className="flex items-center gap-2 px-4 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                Loading conversations…
              </li>
            ) : null}
            {conversations.length === 0 &&
            !loading &&
            !inboxLocked &&
            tourExamples ? (
              <>
                <li className="mx-2.5 my-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Examples for the tour. These aren&apos;t real people.
                </li>
                {SAMPLE_INBOX_ROWS.slice(0, 3).map((row, i) => (
                  <li key={row.name} className="px-2.5 py-0.5" aria-hidden>
                    <div className="flex items-start gap-2.5 rounded-lg px-2 py-2">
                      <AvatarWithChannels name={row.name} size="md" channels={[row.channel]} />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm text-slate-900 ${
                            i === 0 ? "font-semibold" : "font-medium"
                          }`}
                        >
                          {row.name}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">
                          {row.preview}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-caption text-slate-400">{row.when}</span>
                        {i === 0 ? <span className="h-2 w-2 rounded-full bg-sky-600" /> : null}
                      </span>
                    </div>
                  </li>
                ))}
              </>
            ) : filtered.length === 0 && !loading && !inboxLocked ? (
              <li className="px-4 py-8 text-sm text-slate-500">
                {inboxEmptyCopy(
                  tab,
                  inboxFilters,
                  Boolean(searchQuery.trim()),
                  otherEmailCount
                )}
              </li>
            ) : null}
            {filtered.map((c, index) => {
              const active = selected?.id === c.id;
              const unread = (c.unread_count ?? 0) > 0;
              const checked = checkedIds.has(c.id);
              const personName = conversationPersonName({
                prospectName: c.prospect_name,
                prospectEmail: c.prospect_email,
                channel: c.last_channel,
              });
              const showAgeBands = inboxSort === "newest";
              const ageBand = showAgeBands
                ? inboxAgeBand(c.last_message_at)
                : null;
              const prevBand =
                showAgeBands && index > 0
                  ? inboxAgeBand(filtered[index - 1].last_message_at)
                  : null;
              const showBandHeader = Boolean(
                ageBand && ageBand !== prevBand
              );
              return (
                <Fragment key={c.id}>
                  {showBandHeader ? (
                    <li className="sticky top-0 z-[1] bg-slate-100 px-3.5 py-1.5">
                      <p className="text-kicker font-semibold uppercase text-slate-500">
                        {ageBand}
                      </p>
                    </li>
                  ) : null}
                  <li className="px-2.5 py-0.5">
                    <div
                      className={`relative flex items-start gap-2 rounded-lg px-2 py-2 ${
                        checked
                          ? "bg-sky-50 ring-1 ring-sky-300"
                          : active
                            ? "bg-sky-50/80"
                            : "hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checkedIds.has(c.id)}
                        onChange={() => toggleChecked(c.id)}
                        className="mt-2.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-sky-600"
                        aria-label={`Select ${personName}`}
                      />
                      <button
                        type="button"
                        onClick={() => selectConversation(c.id)}
                        data-tour-row={unread ? "unread" : "read"}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-start gap-2.5">
                          <AvatarWithChannels
                            key={`${c.id}:${c.prospect_avatar_url || ""}`}
                            name={personName}
                            url={c.prospect_avatar_url}
                            size="md"
                            channels={
                              c.reply_channels?.length
                                ? c.reply_channels
                                : c.last_channel
                                  ? [c.last_channel]
                                  : []
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span
                                className={`truncate text-sm ${
                                  unread
                                    ? "font-semibold text-slate-900"
                                    : "font-medium text-slate-800"
                                }`}
                              >
                                {personName}
                              </span>
                              {draftsByConversation[c.id] ? (
                                <span className={badgeClass("amber", "shrink-0")}>
                                  {draftsByConversation[c.id]?.channel ? (
                                    <ChannelMark
                                      channel={
                                        draftsByConversation[c.id]?.channel
                                      }
                                    />
                                  ) : null}
                                  Draft
                                </span>
                              ) : null}
                            </span>
                            <span
                              className={`mt-0.5 block truncate text-xs ${
                                draftsByConversation[c.id]
                                  ? "text-amber-800"
                                  : "text-slate-500"
                              }`}
                            >
                              {draftsByConversation[c.id]?.preview ||
                                previewText(c.last_preview || c.subject, 72) ||
                                "No messages yet"}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-caption text-slate-400">
                              {formatShortDate(c.last_message_at)}
                            </span>
                            <span className="flex items-center gap-1">
                              {unread ? (
                                <span className="inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-sky-600 px-1 text-caption font-semibold text-white">
                                  {c.unread_count}
                                </span>
                              ) : null}
                              {/* Space for the star button, which sits over this
                                  spot outside the row button (buttons can't nest). */}
                              <span className="inline-block w-3.5 text-sm" aria-hidden>
                                {"\u00a0"}
                              </span>
                            </span>
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void patchConversation(c.id, {
                            starred: !c.starred,
                          })
                        }
                        className={`absolute bottom-2 right-2 w-3.5 text-sm leading-5 ${
                          c.starred
                            ? "text-amber-500"
                            : "text-slate-300 hover:text-slate-500"
                        }`}
                        aria-label={c.starred ? `Unstar ${personName}` : `Star ${personName}`}
                        aria-pressed={Boolean(c.starred)}
                      >
                        {c.starred ? "★" : "☆"}
                      </button>
                    </div>
                  </li>
                </Fragment>
              );
            })}
          </ul>
          </ConnectGate>
        </aside>
          )}

        {/* Center: thread + composer. Files dropped anywhere here go into the reply. */}
        <FileDropZone
          data-tour="inbox-thread"
          onFiles={selected && mediaComposerEnabled ? dropIntoReply : undefined}
          className={`flex min-h-0 min-w-0 flex-col overflow-hidden max-lg:h-[min(70dvh,36rem)] lg:min-h-0 lg:border-b-0 xl:border-b-0 [view-transition-name:inbox-prospect-thread] ${
            prospectMode ? "max-lg:order-1 lg:order-2" : ""
          }`}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            {selected ? (
              <>
                {/* Names this person for the Support chat on the right, whichever header shows (18 Nov). */}
                <span
                  hidden
                  data-chat-about={displayName || undefined}
                  data-chat-path={prospectMode ? undefined : `/coach/conversations?conversation=${selected.id}`}
                  data-chat-conversation={selected.id}
                />
                {canOpenProspectProfile ? (
                  <button
                    type="button"
                    onClick={openProspectProfile}
                    className="group flex min-w-0 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    aria-label={`Open ${displayName} profile`}
                  >
                    <AvatarWithChannels
                      key={`${selected.id}:${prospectAvatarUrl || ""}`}
                      name={displayName}
                      url={prospectAvatarUrl}
                      size="md"
                      channels={replyChannels}
                    />
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-0.5">
                        <div className="truncate text-sm font-semibold text-slate-900 group-hover:text-sky-800">
                          {displayName}
                        </div>
                        <ChevronRight
                          className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:text-sky-700"
                          aria-hidden
                        />
                      </div>
                      {subtitle ? (
                        <div className="truncate text-ui text-slate-700">
                          {subtitle}
                        </div>
                      ) : null}
                      <div className="truncate text-xs text-slate-500 xl:hidden">
                        {[
                          selected.prospect_email,
                          selected.prospect_phone
                            ? formatPhoneDisplay(selected.prospect_phone) ??
                              selected.prospect_phone
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                  </button>
                ) : (
                  <div className="flex min-w-0 items-center gap-3">
                    {canEditIdentity ? (
                      <EditPersonPhotoButton
                        onClick={() => setIdentityEditorOpen(true)}
                        label={`Change photo for ${displayName}`}
                      >
                        <AvatarWithChannels
                          key={`${selected.id}:${prospectAvatarUrl || ""}`}
                          name={displayName}
                          url={prospectAvatarUrl}
                          size="md"
                          channels={replyChannels}
                        />
                      </EditPersonPhotoButton>
                    ) : (
                      <AvatarWithChannels
                        key={`${selected.id}:${prospectAvatarUrl || ""}`}
                        name={displayName}
                        url={prospectAvatarUrl}
                        size="md"
                        channels={replyChannels}
                      />
                    )}
                    <div className="min-w-0">
                      {canEditIdentity ? (
                        <EditPersonNameButton
                          name={displayName}
                          onClick={() => setIdentityEditorOpen(true)}
                          nameClassName="text-sm font-semibold leading-tight text-slate-900"
                        />
                      ) : (
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {displayName}
                        </div>
                      )}
                      {subtitle ? (
                        <div className="truncate text-ui text-slate-700">
                          {subtitle}
                        </div>
                      ) : null}
                      <div className="truncate text-xs text-slate-500 xl:hidden">
                        {[
                          selected.prospect_email,
                          selected.prospect_phone
                            ? formatPhoneDisplay(selected.prospect_phone) ??
                              selected.prospect_phone
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex shrink-0 items-center gap-1.5">
                  {(selected.last_channel || "").toLowerCase() === "whatsapp" ? (
                    <button
                      type="button"
                      disabled={whatsAppBlockBusy}
                      title="Remove this WhatsApp chat and don't import it again"
                      onClick={() => void blockWhatsAppImport([selected.id])}
                      className={buttonClass("quiet", "small")}
                    >
                      Don't import
                    </button>
                  ) : null}
                  {selected ? (
                    <ReplyDispositionBar
                      value={replyDisposition}
                      busy={replyDispositionBusy}
                      onChange={(next) => void markReplyDisposition(next)}
                    />
                  ) : null}
                  <button
                    type="button"
                    title={selected.starred ? "Unstar" : "Star"}
                    aria-label={selected.starred ? "Unstar" : "Star"}
                    onClick={() =>
                      void patchConversation(selected.id, {
                        starred: !selected.starred,
                      })
                    }
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-sky-300 ${
                      selected.starred
                        ? "text-amber-500 hover:text-amber-600"
                        : "text-slate-400 hover:text-slate-700"
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${
                        selected.starred ? "fill-amber-400" : ""
                      }`}
                      aria-hidden
                    />
                  </button>
                </div>
              </>
            ) : prospectMode && (threadProspect || displayName) ? (
              <div className="flex min-w-0 items-center gap-3">
                <span hidden data-chat-about={displayName || undefined} />
                <AvatarWithChannels
                  name={displayName || "Prospect"}
                  url={prospectAvatarUrl}
                  size="md"
                  channels={replyChannels}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900">
                    {displayName || "Opening…"}
                  </div>
                  {subtitle ? (
                    <div className="truncate text-ui text-slate-700">
                      {subtitle}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="text-sm text-slate-500">Select a conversation</div>
            )}
          </div>

          <div
            ref={threadScrollRef}
            className={`flex min-h-0 flex-col overflow-y-auto overscroll-contain bg-[#f7f8fa] ${
              composerOpen && composerExpanded
                ? "hidden"
                : "flex-1"
            }`}
          >
            <div className="mt-auto space-y-5 px-3 py-4 sm:px-4">
            {!selected ? (
              prospectMode ? (
                <p className="text-sm text-slate-500">Loading thread…</p>
              ) : null
            ) : loadingThread && feedByDay.length === 0 ? (
              <p className="text-sm text-slate-500">Loading thread…</p>
            ) : feedByDay.length === 0 ? (
              <p className="text-sm text-slate-500">
                No messages or activity yet.
              </p>
            ) : (
              <>
              {hasOlder || loadingOlder ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      const oldest = messages[0]?.created_at;
                      if (!selected.id || !oldest) return;
                      void loadOlderMessages(selected.id, oldest);
                    }}
                    disabled={loadingOlder}
                    className={buttonClass("second", "small")}
                  >
                    {loadingOlder ? "Loading earlier…" : "Load earlier messages"}
                  </button>
                </div>
              ) : null}
              {feedByDay.map((group) => (
                <div key={group.label} className="space-y-3">
                  <div className="flex justify-center py-1">
                    <span className="rounded-full bg-white/90 px-3 py-0.5 text-caption font-medium text-slate-500 shadow-sm ring-1 ring-slate-200/80">
                      {group.label}
                    </span>
                  </div>
                  {group.items.map((item) => {
                    if (item.kind === "activity") {
                      const a = item.activity;
                      const icon = activityGlyph(a.type);
                      const href =
                        a.type === "boss_pro_completed" &&
                        (threadProspect?.id || selected?.contact_id)
                          ? bossProHubPath(
                              threadProspect?.id || selected?.contact_id,
                              { admin: isAdminPath }
                            )
                          : a.href?.trim() || null;
                      const linked = Boolean(href);
                      const body = (
                        <>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-caption font-semibold ${
                              linked
                                ? "bg-sky-100 text-sky-700"
                                : "bg-slate-200/80 text-slate-600"
                            }`}
                          >
                            {icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`font-medium ${
                                linked ? "text-sky-700" : "text-slate-700"
                              }`}
                            >
                              {a.title}
                            </span>
                            {a.detail ? (
                              <span
                                className={
                                  linked ? "text-sky-600/80" : "text-slate-500"
                                }
                              >
                                {" "}
                                · {a.detail}
                              </span>
                            ) : null}
                          </span>
                          <span className="shrink-0 text-caption tabular-nums text-slate-400">
                            {formatShortTime(a.at)}
                          </span>
                        </>
                      );
                      return (
                        <div key={a.id} className="flex justify-center px-2">
                          {href ? (
                            <a
                              href={href}
                              target={
                                href.startsWith("http") ||
                                href.startsWith("/assessment/")
                                  ? "_blank"
                                  : undefined
                              }
                              rel={
                                href.startsWith("http") ||
                                href.startsWith("/assessment/")
                                  ? "noopener noreferrer"
                                  : undefined
                              }
                              className="flex w-full max-w-[min(84%,36rem)] items-center gap-2 rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-left text-xs text-sky-800 shadow-sm hover:border-sky-300 hover:bg-sky-50"
                              title={
                                a.type === "boss_score_completed"
                                  ? "Open Boss score report"
                                  : a.type === "boss_pro_completed"
                                    ? "Open Boss Pro"
                                    : undefined
                              }
                            >
                              {body}
                            </a>
                          ) : (
                            <div className="flex w-full max-w-[min(84%,36rem)] items-center gap-2 rounded-lg border border-slate-200/80 bg-white/70 px-3 py-2 text-xs text-slate-600 shadow-sm">
                              {body}
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (item.kind === "scheduled") {
                      return (
                        <ScheduledMessageCard
                          key={item.scheduled.id}
                          message={item.scheduled}
                          busy={scheduleSending}
                          onSaveBody={(id, body) =>
                            patchScheduledMessage(id, { body_text: body })
                          }
                          onReschedule={(id) => setRescheduleId(id)}
                          onDelete={(id) => deleteScheduledMessage(id)}
                        />
                      );
                    }

                    const m = item.message;
                    const open = expandedIds.has(m.id);
                    const outbound = m.direction === "outbound";
                    const isComment = m.channel === "system";
                    const isEmail = (m.channel || "").toLowerCase() === "email";
                    const attachments = messageAttachmentsOf(m);
                    const body =
                      (m.body_text || "").trim() ||
                      (attachments.length ? "" : "(empty)");
                    const subject = m.subject?.trim() || null;
                    const isSending = m.status === "sending";
                    const failed =
                      m.status === "failed" || Boolean(m.provider_error);
                    const uploading = isSending && attachments.length > 0;
                    const messageReactions = reactionsFromMessageMetadata(
                      m.metadata
                    );
                    // Emails (and notes) always collapse; SMS only if very long.
                    const collapsible =
                      isComment || isEmail || body.length > 280;
                    const showFull = open || !collapsible;

                    if (
                      isStoredReactionEventMessage({
                        body_text: m.body_text,
                        metadata: m.metadata,
                      })
                    ) {
                      const meta = m.metadata || {};
                      const emoji =
                        (typeof meta.reaction === "string" &&
                          meta.reaction.trim()) ||
                        extractReactionEmoji(m.body_text);
                      const label = outbound ? "You reacted" : "Reacted";
                      return (
                        <div key={m.id} className="flex justify-center px-2">
                          <div className="inline-flex max-w-[min(84%,36rem)] items-center gap-2 rounded-full bg-slate-100/90 px-3 py-1 text-caption text-slate-500">
                            <span className="text-sm leading-none">{emoji}</span>
                            <span className="font-medium text-slate-600">
                              {label}
                            </span>
                            <span className="tabular-nums text-slate-400">
                              {formatShortTime(m.created_at)}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    if (isComment) {
                      return (
                        <div key={m.id} className="flex justify-center px-4">
                          <div className="w-full max-w-[min(84%,36rem)] overflow-hidden rounded-xl border border-dashed border-amber-200 bg-amber-50/80 text-sm text-amber-950">
                            <button
                              type="button"
                              onClick={() => toggleExpanded(m.id)}
                              aria-expanded={open}
                              className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left hover:bg-amber-50"
                            >
                              <span className="text-caption text-amber-600/80">
                                {open ? "▾" : "▸"}
                              </span>
                              <ChannelIcon
                                channel="system"
                                className="text-amber-600"
                              />
                              <span className="min-w-0 flex-1 truncate text-caption font-medium text-amber-800">
                                Internal note
                                {!open ? (
                                  <span className="font-normal text-amber-700/70">
                                    {" · "}
                                    {previewText(body, 72)}
                                  </span>
                                ) : null}
                              </span>
                              <span className="shrink-0 text-caption tabular-nums text-amber-600/70">
                                {formatShortTime(m.created_at)}
                              </span>
                            </button>
                            {open ? (
                              <div className="border-t border-amber-200/60 px-3.5 py-2.5 whitespace-pre-wrap">
                                {body}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    }

                    // Emails: wider card with subject header + collapse.
                    // SMS/etc: chat bubble; collapse only when very long.
                    if (isEmail) {
                      return (
                        <div
                          key={m.id}
                          className={`flex items-end gap-2 ${
                            outbound ? "justify-end" : "justify-start"
                          }`}
                        >
                          {!outbound ? (
                            <AvatarWithChannels
                              name={displayName}
                              url={prospectAvatarUrl}
                              size="md"
                              channels={replyChannels}
                            />
                          ) : null}
                          <div className="flex min-w-0 flex-1 flex-col">
                          <div
                            className={`w-full max-w-[min(84%,36rem)] overflow-hidden rounded-2xl text-sm shadow-sm ring-1 ${
                              outbound
                                ? failed
                                  ? "rounded-br-md bg-sky-50 ring-rose-300/80"
                                  : "rounded-br-md bg-sky-100/90 ring-sky-200/70"
                                : failed
                                  ? "rounded-bl-md bg-white ring-rose-300/80"
                                  : "rounded-bl-md bg-white ring-slate-200/80"
                            }`}
                          >
                            <div
                              className={`flex w-full items-start gap-2 px-3.5 py-2.5 ${
                                outbound
                                  ? "hover:bg-sky-100"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => toggleExpanded(m.id)}
                                aria-expanded={open}
                                className="mt-0.5 shrink-0 text-caption text-slate-400"
                              >
                                {open ? "▾" : "▸"}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleExpanded(m.id)}
                                aria-expanded={open}
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className="flex items-center gap-1.5">
                                  <ChannelIcon
                                    channel="email"
                                    className={
                                      outbound
                                        ? "text-sky-700/70"
                                        : "text-slate-400"
                                    }
                                  />
                                  <span
                                    className={`truncate text-sm font-semibold ${
                                      outbound
                                        ? "text-sky-950"
                                        : "text-slate-900"
                                    }`}
                                  >
                                    {subject || "Email"}
                                  </span>
                                  <span
                                    className={`ml-auto shrink-0 text-caption tabular-nums ${
                                      outbound
                                        ? "text-sky-800/55"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {isSending ? (
                                      <span className="inline-flex items-center gap-1 font-medium text-sky-700/70">
                                        <Loader2
                                          className="h-3 w-3 animate-spin"
                                          strokeWidth={2}
                                        />
                                        Sending…
                                      </span>
                                    ) : (
                                      formatShortTime(m.created_at)
                                    )}
                                  </span>
                                </span>
                                {!open ? (
                                  <span
                                    className={`mt-0.5 block truncate text-xs ${
                                      outbound
                                        ? "text-sky-900/55"
                                        : "text-slate-500"
                                    }`}
                                  >
                                    {previewText(body, 110)}
                                  </span>
                                ) : null}
                              </button>
                              {failed ? (
                                <div className="flex shrink-0 flex-col items-end gap-1">
                                  <MessageErrorBadge
                                    message={
                                      m.provider_error || "Failed to send"
                                    }
                                    align="right"
                                  />
                                  {isOptimisticId(m.id) ? (
                                    <button
                                      type="button"
                                      onClick={() => dismissOptimistic(m.id)}
                                      className="text-caption font-medium text-slate-500 underline-offset-2 hover:underline"
                                    >
                                      Dismiss
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                            {open ? (
                              <div
                                className={`border-t px-3.5 py-3 ${
                                  outbound
                                    ? "border-sky-200/60"
                                    : "border-slate-100"
                                }`}
                              >
                                {(m.from_address || m.to_address) && (
                                  <div className="mb-2.5 space-y-0.5 text-caption text-slate-500">
                                    {m.from_address ? (
                                      <div>
                                        <span className="text-slate-400">
                                          From{" "}
                                        </span>
                                        {m.from_address}
                                      </div>
                                    ) : null}
                                    {m.to_address ? (
                                      <div>
                                        <span className="text-slate-400">
                                          To{" "}
                                        </span>
                                        {m.to_address}
                                      </div>
                                    ) : null}
                                  </div>
                                )}
                                <div className="whitespace-pre-wrap leading-relaxed text-slate-800">
                                  {body}
                                </div>
                                <MessageAttachments
                                  attachments={attachments}
                                  tone={outbound ? "sky" : "neutral"}
                                  uploading={uploading}
                                />
                              </div>
                            ) : null}
                          </div>
                          <MessageReactionChips
                            reactions={messageReactions}
                            align={outbound ? "right" : "left"}
                          />
                          </div>
                          {outbound ? (
                            <Avatar
                              name={coachProfile.name}
                              url={coachProfile.avatarUrl}
                              size="md"
                              tone="sky"
                            />
                          ) : null}
                        </div>
                      );
                    }

                    // SMS / WhatsApp-style bubble
                    return (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${
                          outbound ? "justify-end" : "justify-start"
                        }`}
                      >
                        {!outbound ? (
                          <AvatarWithChannels
                            name={displayName}
                            url={prospectAvatarUrl}
                            size="md"
                            channels={replyChannels}
                          />
                        ) : null}
                        <div className="flex max-w-[min(70%,26rem)] flex-col">
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ring-1 ${
                            outbound
                              ? failed
                                ? "rounded-br-md bg-sky-50 text-slate-900 ring-rose-300/80"
                                : isSending
                                  ? "rounded-br-md bg-sky-100/70 text-slate-900 ring-sky-200/50"
                                  : "rounded-br-md bg-sky-100/90 text-slate-900 ring-sky-200/70"
                              : failed
                                ? "rounded-bl-md bg-white text-slate-900 ring-rose-300/80"
                                : "rounded-bl-md bg-white text-slate-900 ring-slate-200/80"
                          }`}
                        >
                          {failed ? (
                            <div
                              className={`mb-1.5 flex items-center gap-2 ${
                                outbound ? "justify-end" : "justify-start"
                              }`}
                            >
                              <span className="text-caption font-medium text-rose-700">
                                Couldn’t send
                              </span>
                              <MessageErrorBadge
                                message={
                                  m.provider_error || "Failed to send"
                                }
                                align={outbound ? "right" : "left"}
                              />
                              {isOptimisticId(m.id) ? (
                                <button
                                  type="button"
                                  onClick={() => dismissOptimistic(m.id)}
                                  className="text-caption font-medium text-slate-500 underline-offset-2 hover:underline"
                                >
                                  Dismiss
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              if (collapsible) toggleExpanded(m.id);
                            }}
                            aria-expanded={collapsible ? open : undefined}
                            className={`w-full text-left ${
                              collapsible ? "" : "cursor-default"
                            }`}
                          >
                            {body ? (
                              <div className="whitespace-pre-wrap leading-relaxed">
                                {showFull ? body : previewText(body, 240)}
                              </div>
                            ) : null}
                            {(showFull || !body) && attachments.length ? (
                              <MessageAttachments
                                attachments={attachments}
                                tone={outbound ? "sky" : "neutral"}
                                uploading={uploading}
                              />
                            ) : null}
                            {collapsible && !open ? (
                              <div className="mt-1 text-caption font-medium text-sky-700">
                                Show more
                              </div>
                            ) : null}
                          </button>
                          <div
                            className={`mt-1.5 flex items-center gap-1.5 ${
                              outbound ? "justify-end" : "justify-start"
                            }`}
                          >
                            {outbound ? (
                              <ChannelIcon
                                channel={m.channel}
                                className="text-sky-700/60"
                              />
                            ) : null}
                            {isSending ? (
                              <span className="inline-flex items-center gap-1 text-caption font-medium text-sky-700/70">
                                <Loader2
                                  className="h-3 w-3 animate-spin"
                                  strokeWidth={2}
                                />
                                {uploading ? "Uploading…" : "Sending…"}
                              </span>
                            ) : (
                              <span
                                className={`text-caption tabular-nums ${
                                  outbound
                                    ? "text-sky-800/55"
                                    : "text-slate-400"
                                }`}
                              >
                                {formatShortTime(m.created_at)}
                                {outbound && m.read_at ? " · Seen" : ""}
                              </span>
                            )}
                          </div>
                        </div>
                        <MessageReactionChips
                          reactions={messageReactions}
                          align={outbound ? "right" : "left"}
                        />
                        </div>
                        {outbound ? (
                          <Avatar
                            name={coachProfile.name}
                            url={coachProfile.avatarUrl}
                            size="md"
                            tone="sky"
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
              </>
            )}
            <div ref={threadBottomRef} aria-hidden className="h-px w-full shrink-0" />
          </div>
          </div>

          {/* Composer */}
          {selected ? (
            <div
              className={`relative flex flex-col border-t border-slate-200 bg-white ${
                composerOpen && composerExpanded
                  ? "min-h-0 flex-1"
                  : "shrink-0"
              }`}
            >
              {!composerOpen ? (
                <div className="px-3 py-2.5">
                  <div className="relative">
                    <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <button
                        type="button"
                        aria-label={`Message on ${channelLabelOf(replyChannel)}`}
                        aria-expanded={channelMenuOpen}
                        onClick={() => setChannelMenuOpen((v) => !v)}
                        className="flex shrink-0 items-center gap-1 border-r border-slate-200 px-2.5 py-2 hover:bg-slate-50"
                      >
                        <ChannelMark channel={replyChannel} />
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        data-tour="inbox-reply-open"
                        onClick={() => {
                          setComposerOpen(true);
                          setChannelMenuOpen(false);
                        }}
                        className={`min-w-0 flex-1 px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                          replyBody.trim()
                            ? "text-slate-800"
                            : "text-slate-400"
                        }`}
                      >
                        {replyBody.trim() ? (
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="min-w-0 truncate">
                              {composeDraftPreview({
                                body: replyBody,
                                subject: replySubject,
                              })}
                            </span>
                            <DraftChip />
                          </span>
                        ) : (
                          "Type a message"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setComposerOpen(true);
                          setChannelMenuOpen(false);
                        }}
                        className="flex shrink-0 items-center justify-center border-l border-slate-200 px-3 py-2 text-sky-600 hover:bg-sky-50"
                        aria-label="Compose"
                      >
                        <Send className="h-4 w-4" strokeWidth={2} />
                      </button>
                    </div>
                    <ChannelPickerMenu
                      open={channelMenuOpen}
                      current={replyChannel}
                      options={replyChannelOptions}
                      draftChannel={selectedDraft?.channel}
                      onPick={pickReplyChannel}
                    />
                  </div>
                </div>
              ) : (
                <div
                  className={`flex min-h-0 flex-col ${
                    composerExpanded ? "h-full flex-1" : ""
                  }`}
                >
                  <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
                    <button
                      type="button"
                      aria-label={`Channel: ${channelLabelOf(replyChannel)}`}
                      aria-expanded={channelMenuOpen}
                      onClick={() => setChannelMenuOpen((v) => !v)}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <ChannelMark channel={replyChannel} size="md" />
                      <span>{channelLabelOf(replyChannel)}</span>
                      {selectedDraft?.channel === replyChannel ? (
                        <DraftChip />
                      ) : null}
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={2} />
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        title="Minimize"
                        onClick={() => {
                          setComposerOpen(false);
                          setComposerExpanded(false);
                          setChannelMenuOpen(false);
                        }}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                      >
                        <Minus className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        title={composerExpanded ? "Shrink composer" : "Expand composer"}
                        onClick={() => setComposerExpanded((v) => !v)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                      >
                        {composerExpanded ? (
                          <Minimize2 className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
                        )}
                      </button>
                    </div>
                    <ChannelPickerMenu
                      open={channelMenuOpen}
                      current={replyChannel}
                      options={replyChannelOptions}
                      draftChannel={selectedDraft?.channel}
                      onPick={pickReplyChannel}
                    />
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
                    {replyChannel === "email" ? (
                      <div className="shrink-0 space-y-2 text-sm">
                        {mailingAccounts.length > 1 ? (
                          <label className="flex items-center gap-2">
                            <span className="w-20 shrink-0 text-xs text-slate-500">
                              From
                            </span>
                            <select
                              value={
                                emailFromAccountId ||
                                mailingAccounts[0]?.unipile_account_id ||
                                ""
                              }
                              onChange={(e) =>
                                setEmailFromAccountId(e.target.value)
                              }
                              className={fieldClass("select", "small", "min-w-0 flex-1")}
                            >
                              {mailingAccounts.map((account) => (
                                <option
                                  key={account.unipile_account_id}
                                  value={account.unipile_account_id}
                                >
                                  {mailboxFromLabel(account)}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : mailingAccounts.length === 1 ? (
                          <div className="flex items-center gap-2">
                            <span className="w-20 shrink-0 text-xs text-slate-500">
                              From
                            </span>
                            <span className="truncate text-sm text-slate-700">
                              {mailboxFromLabel(mailingAccounts[0])}
                            </span>
                          </div>
                        ) : !accountsLoaded ? (
                          <p className="text-xs text-slate-400">
                            Checking connected mailbox…
                          </p>
                        ) : adminOrgWideInbox ? (
                          <p className="text-xs text-slate-500">
                            Sends from this coach’s connected Gmail or Outlook.
                          </p>
                        ) : (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
                            <p className="text-xs leading-relaxed text-amber-950">
                              Connect Gmail or Outlook first.
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void connectMailbox("GOOGLE")}
                                disabled={connectingMailbox !== null}
                                className={buttonClass("second", "small")}
                              >
                                {connectingMailbox === "GOOGLE"
                                  ? "Connecting…"
                                  : "Connect Google"}
                              </button>
                              <button
                                type="button"
                                onClick={() => void connectMailbox("OUTLOOK")}
                                disabled={connectingMailbox !== null}
                                className={buttonClass("second", "small")}
                              >
                                {connectingMailbox === "OUTLOOK"
                                  ? "Connecting…"
                                  : "Connect Outlook"}
                              </button>
                            </div>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <span className="w-20 shrink-0 text-xs text-slate-500">
                            To
                          </span>
                          <span className="truncate text-sm text-slate-700">
                            {selected.prospect_email || "—"}
                          </span>
                        </div>
                        <label className="flex items-center gap-2">
                          <span className="w-20 shrink-0 text-xs text-slate-500">
                            Subject
                          </span>
                          <input
                            value={replySubject}
                            onChange={(e) => setReplySubject(e.target.value)}
                            className={fieldClass("input", "small", "flex-1")}
                          />
                        </label>
                      </div>
                    ) : null}

                    {replyChannel === "sms" ? (
                      <div className="shrink-0 text-xs text-slate-500">
                        To {selected.prospect_phone}
                      </div>
                    ) : null}

                    {replyChannel === "comment" ? (
                      <div className="shrink-0 text-xs text-amber-700">
                        Internal only — not sent to the contact.
                      </div>
                    ) : null}

                    {selected?.id && replyChannel !== "comment" ? (
                      <AvaDraftBar
                        conversationId={selected.id}
                        getHeaders={authHeaders}
                        onUseDraft={(text) => {
                          setReplyBody(text);
                          replyTextareaRef.current?.focus();
                        }}
                      />
                    ) : null}
                    <div
                      data-tour="inbox-composer"
                      className={`relative flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-sky-400 ${
                        composerExpanded ? "flex-1" : ""
                      }`}
                    >
                      <textarea
                        ref={replyTextareaRef}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        rows={
                          composerExpanded
                            ? undefined
                            : replyChannel === "email"
                              ? 8
                              : 4
                        }
                        autoFocus
                        placeholder={
                          replyChannel === "comment"
                            ? "Add an internal note…"
                            : mediaComposerEnabled
                              ? "Write a message..."
                              : "Type a message"
                        }
                        className={`min-h-[5.5rem] w-full resize-none border-0 bg-transparent px-3 py-2.5 text-sm outline-none ${
                          replyChannel === "comment" ? "" : "pr-12 pb-10"
                        } ${composerExpanded ? "min-h-0 flex-1" : ""}`}
                      />
                      {replyChannel !== "comment" ? (
                        <>
                          <ReplyStyleButton getHeaders={authHeaders} />
                          <ReplyCopilotButton
                            loading={copilotLoading}
                            disabled={scheduleSending}
                            onClick={() => void suggestReply()}
                          />
                        </>
                      ) : null}
                    </div>

                    {copilotError ? (
                      <p className="shrink-0 text-xs text-red-600">{copilotError}</p>
                    ) : null}
                    {sendError ? (
                      <p className="shrink-0 text-xs text-red-600">{sendError}</p>
                    ) : null}
                    {scheduleNotice ? (
                      <p className="shrink-0 text-xs text-emerald-700">
                        {scheduleNotice}
                      </p>
                    ) : null}

                    <div className="shrink-0">
                      <ChatComposerTools
                        enabled={mediaComposerEnabled}
                        pendingFiles={pendingFiles}
                        pendingVoice={pendingVoice}
                        pendingVideo={pendingVideo}
                        leadingTools={
                          <>
                            <ReplySnippetPicker
                            replyChannel={replyChannel}
                            vars={{
                              firstName: snippetFirstName,
                              company:
                                subtitle ||
                                selected?.prospect_business_name ||
                                null,
                              theirReply: lastInboundSnippet,
                              coachName: coachProfile.name,
                              assessmentUrl,
                              personalisedAssessmentUrl,
                              reviewName: "Business Clarity Review",
                            }}
                            onInsert={insertSnippetText}
                            disabled={scheduleSending}
                          />
                            <ScorecardInsertButtons
                              assessmentUrl={assessmentUrl}
                              personalisedUrl={personalisedAssessmentUrl}
                              onInsert={insertSnippetText}
                              disabled={scheduleSending}
                            />
                          </>
                        }
                        onAddFiles={(list) => addPendingFiles(list)}
                        onRemoveFile={(id) => {
                          setPendingFiles((prev) => {
                            const victim = prev.find((p) => p.id === id);
                            if (victim?.previewUrl)
                              URL.revokeObjectURL(victim.previewUrl);
                            return prev.filter((p) => p.id !== id);
                          });
                        }}
                        onVoiceChange={(note) => {
                          setPendingVoice((prev) => {
                            if (prev?.url && prev.url !== note?.url) {
                              URL.revokeObjectURL(prev.url);
                            }
                            return note;
                          });
                        }}
                        onVideoChange={(note) => {
                          setPendingVideo((prev) => {
                            if (prev?.url && prev.url !== note?.url) {
                              URL.revokeObjectURL(prev.url);
                            }
                            return note;
                          });
                        }}
                        onInsertEmoji={insertEmojiAtCursor}
                        onDiscard={() => {
                          clearPendingFiles();
                          setReplyBody("");
                          setComposerOpen(false);
                          setComposerExpanded(false);
                          setSendError(null);
                          if (selected?.id) {
                            clearMessagingComposeDraft(selected.id);
                            setDraftsByConversation(
                              messagingComposeDraftSummaries()
                            );
                          }
                        }}
                        onSend={() => void sendReply()}
                        onOpenSchedule={() => setScheduleOpen(true)}
                        sending={scheduleSending}
                        canSend={
                          Boolean(
                            replyBody.trim() ||
                              pendingFiles.length ||
                              pendingVoice ||
                              pendingVideo
                          ) &&
                          (replyChannel !== "email" ||
                            mailingAccounts.length > 0 ||
                            adminOrgWideInbox)
                        }
                        showSchedule={mediaComposerEnabled}
                      />
                    </div>
                  </div>
                  <ScheduleMessageModal
                    open={scheduleOpen}
                    onClose={() => setScheduleOpen(false)}
                    busy={scheduleSending}
                    onSchedule={(iso) => void sendReply({ scheduledFor: iso })}
                  />
                  <ScheduleMessageModal
                    open={Boolean(rescheduleId)}
                    onClose={() => setRescheduleId(null)}
                    busy={scheduleSending}
                    initialIso={
                      scheduledMessages.find((row) => row.id === rescheduleId)
                        ?.scheduled_for
                    }
                    title="Change send time"
                    confirmLabel="Save time"
                    onSchedule={(iso) => {
                      const id = rescheduleId;
                      if (!id) return;
                      setScheduleSending(true);
                      void patchScheduledMessage(id, { scheduled_for: iso })
                        .then(() => setRescheduleId(null))
                        .catch((err) => {
                          setSendError(
                            err instanceof Error
                              ? err.message
                              : "Could not reschedule."
                          );
                        })
                        .finally(() => setScheduleSending(false));
                    }}
                  />
                </div>
              )}
            </div>
          ) : null}
        </FileDropZone>

        {/* Contact / prospect details — right in inbox, left on the prospect page */}
        <aside
          data-tour="inbox-details"
          className={`min-h-0 min-w-0 flex-col overflow-hidden border-slate-200 bg-white [view-transition-name:inbox-prospect-details] ${
            prospectMode
              ? "flex max-lg:order-2 max-lg:max-h-[40vh] max-lg:border-t lg:order-1 lg:border-r lg:border-t-0"
              : "hidden border-t xl:flex xl:border-l xl:border-t-0"
          }`}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            {detailsBackHref ? (
              <Link
                href={detailsBackHref}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-sky-800"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {detailsBackLabel}
              </Link>
            ) : (
              <h2 className="text-sm font-semibold text-slate-900">Details</h2>
            )}
          </div>
          {deleteProspectOpen && threadProspect ? (
            <DeleteProspectsDialog
              rows={[threadProspect]}
              busy={deletingProspect}
              error={deleteProspectError}
              onCancel={() => setDeleteProspectOpen(false)}
              onConfirm={() => void deleteThreadProspect()}
            />
          ) : null}

          {!selected ? (
            <div className="flex flex-1 items-center justify-center px-6 py-10 text-center text-sm text-slate-400">
              Select a conversation to see contact details.
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div
                className={`px-4 pb-3 pt-3 ${
                  canOpenProspectProfile
                    ? "cursor-pointer hover:bg-slate-50/90"
                    : ""
                }`}
                onClick={(event) => {
                  if (!canOpenProspectProfile) return;
                  const target = event.target as HTMLElement;
                  if (
                    target.closest(
                      "a, button, input, textarea, [role='listbox']"
                    )
                  ) {
                    return;
                  }
                  openProspectProfile();
                }}
              >
                <ProspectDetailsHeader
                  avatar={
                    <Avatar
                      key={`${selected.id}:${prospectAvatarUrl || ""}`}
                      name={displayName}
                      url={prospectAvatarUrl}
                      size="lg"
                    />
                  }
                  displayName={displayName}
                  jobTitle={threadProspect?.job_title}
                  businessDraft={businessDraft}
                  onBusinessChange={setBusinessDraft}
                  onBusinessSave={() => void saveBusinessName()}
                  phone={phone}
                  email={email}
                  linkedIn={linkedIn}
                  prospectHref={prospectHref}
                  onOpenProfile={
                    canOpenProspectProfile ? openProspectProfile : undefined
                  }
                  onEditIdentity={
                    canEditIdentity
                      ? () => setIdentityEditorOpen(true)
                      : undefined
                  }
                  tags={threadProspect?.tags ?? []}
                  tagCatalog={coachTags}
                  tagsSaving={savingTags}
                  canEditTags={Boolean(
                    threadProspect?.id || selected.contact_id
                  )}
                  onTagsChange={saveProspectTags}
                  onEmail={() => {
                    setReplyChannel("email");
                    setComposerOpen(true);
                    setChannelMenuOpen(false);
                  }}
                />
              </div>

              <div className="space-y-5 border-t border-slate-100 px-4 py-4">
                <CollapsibleDetailSection
                  title="Contact"
                  open={detailSectionsOpen.contact}
                  onToggle={() => toggleDetailSection("contact")}
                >
                  {threadProspect?.id || selected.contact_id ? (
                    <>
                      <ProspectContactFields
                        values={{
                          email: threadProspect?.email ?? email,
                          phone: threadProspect?.phone ?? phone,
                          job_title: threadProspect?.job_title ?? null,
                          business_name:
                            threadProspect?.business_name ?? subtitle,
                          company_website:
                            threadProspect?.company_website ?? null,
                          linkedin_url:
                            threadProspect?.linkedin_url ?? linkedIn,
                        }}
                        saving={savingContact}
                        whatsappKnown={
                          Boolean(threadProspect?.has_whatsapp) ||
                          replyChannels.includes("whatsapp") ||
                          selected.last_channel === "whatsapp"
                        }
                        onSave={saveProspectContact}
                      />
                      {(threadProspect?.id || selected.contact_id) && (
                        <div className="mt-3">
                          <ProspectMergeDuplicates
                            contactId={
                              (threadProspect?.id || selected.contact_id)!
                            }
                            authHeaders={authHeaders}
                            onMerged={() => {
                              void loadList({ silent: true });
                              if (selected?.id) {
                                void loadThread(selected.id, { silent: true });
                              }
                            }}
                          />
                        </div>
                      )}
                      <dl className="mt-3 space-y-2.5">
                        <DetailRow label="Status">
                          <select
                            aria-label="Prospect status"
                            value={threadProspect?.prospect_status ?? ""}
                            disabled={savingContact}
                            onChange={(e) => {
                              const value = e.target.value || null;
                              void saveProspectContact({
                                prospect_status: value,
                              });
                            }}
                            className={fieldClass(
                              "select",
                              "small",
                              // SUP-0847: tight padding, or a narrow panel cuts "Booked" to "Bool".
                              `pl-2 pr-0 lg:max-xl:-ml-5 lg:max-xl:w-[calc(100%+1.25rem)] ${
                                threadProspect?.prospect_status
                                  ? prospectStatusBadgeClass(
                                      threadProspect.prospect_status
                                    )
                                  : "text-slate-600"
                              }`
                            )}
                          >
                            <option value="">Auto</option>
                            {PROSPECT_STATUS_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </DetailRow>
                      </dl>
                    </>
                  ) : (
                    <>
                      <dl className="space-y-2.5">
                        <DetailRow label="Email">
                          {email ? (
                            <a
                              href={`mailto:${email}`}
                              className="hover:text-sky-700"
                            >
                              {email}
                            </a>
                          ) : (
                            <DetailEmpty />
                          )}
                        </DetailRow>
                        <DetailRow label="Phone">
                          {phone ? (
                            <span className="inline-flex items-center gap-1.5">
                              <a
                                href={`tel:${phone}`}
                                className="hover:text-sky-700"
                              >
                                {formatPhoneDisplay(phone) ?? phone}
                              </a>
                              {Boolean(threadProspect?.has_whatsapp) ||
                              replyChannels.includes("whatsapp") ||
                              selected.last_channel === "whatsapp" ? (
                                <span title="WhatsApp available">
                                  <WhatsAppGlyph className="h-3.5 w-3.5" />
                                  <span className="sr-only">
                                    WhatsApp available
                                  </span>
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <DetailEmpty />
                          )}
                        </DetailRow>
                        <DetailRow label="Business">
                          {subtitle?.trim() || <DetailEmpty />}
                        </DetailRow>
                        <DetailRow label="LinkedIn">
                          {linkedIn ? (
                            <a
                              href={linkedIn}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:text-sky-700"
                            >
                              View profile
                            </a>
                          ) : (
                            <DetailEmpty />
                          )}
                        </DetailRow>
                      </dl>
                      <p className="mt-2.5 text-xs leading-snug text-slate-500">
                        No linked prospect record yet — fields above use inbox
                        details only.
                      </p>
                    </>
                  )}
                  <SamePersonMerge
                    conversationId={selected.id}
                    authHeaders={authHeaders}
                    onMerged={() => {
                      void loadList({ silent: true });
                      if (selected?.id) {
                        void loadThread(selected.id, { silent: true });
                      }
                    }}
                  />
                </CollapsibleDetailSection>

                {threadProspect?.about?.trim() ||
                threadProspect?.headline?.trim() ||
                threadProspect?.location?.trim() ? (
                  <CollapsibleDetailSection
                    title="Profile"
                    open={detailSectionsOpen.profile}
                    onToggle={() => toggleDetailSection("profile")}
                  >
                    <dl className="space-y-2.5">
                      {threadProspect?.headline?.trim() ? (
                        <DetailRow label="Headline">
                          <span className="whitespace-pre-wrap text-sm leading-snug text-slate-800">
                            {threadProspect.headline.trim()}
                          </span>
                        </DetailRow>
                      ) : null}
                      {threadProspect?.location?.trim() ? (
                        <DetailRow label="Location">
                          {threadProspect.location.trim()}
                        </DetailRow>
                      ) : null}
                      {threadProspect?.about?.trim() ? (
                        <DetailRow label="About">
                          <span className="whitespace-pre-wrap text-sm leading-snug text-slate-800">
                            {threadProspect.about.trim()}
                          </span>
                        </DetailRow>
                      ) : null}
                    </dl>
                  </CollapsibleDetailSection>
                ) : null}

                <CollapsibleDetailSection
                  title="Campaigns"
                  open={detailSectionsOpen.campaigns}
                  onToggle={() => toggleDetailSection("campaigns")}
                  badge={
                    activeCampaignCount > 0 ? (
                      <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-slate-100 px-1.5 text-caption font-semibold text-slate-600">
                        {activeCampaignCount}
                      </span>
                    ) : null
                  }
                >
                  {campaignContactId ? (
                    <ProspectCampaignsPanel
                      contactId={campaignContactId}
                      campaigns={prospectCampaigns}
                      onChanged={() => void loadProspectCampaigns()}
                    />
                  ) : (
                    <p className="text-sm text-slate-600">
                      Not in a campaign yet.
                    </p>
                  )}
                </CollapsibleDetailSection>

                <CollapsibleDetailSection
                  title="Assessment"
                  open={detailSectionsOpen.assessment}
                  onToggle={() => toggleDetailSection("assessment")}
                >
                  <dl className="space-y-2.5">
                    <DetailRow label="Boss Score">
                      {threadProspect?.boss_score != null ? (
                        <div className="flex min-w-0 flex-col gap-0.5">
                          {bossReportPath ? (
                            <a
                              href={bossReportPath}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-fit font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                              title="Open Boss score report"
                            >
                              {`${Math.round(threadProspect.boss_score)}%`}
                              {threadProspect.boss_score_at ? (
                                <span className="font-normal text-slate-500">
                                  {" "}
                                  ·{" "}
                                  {formatShortDate(threadProspect.boss_score_at)}
                                </span>
                              ) : null}
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setScorecardModalContactId(threadProspect.id)
                              }
                              className="w-fit text-left font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                              title="View Boss scorecard"
                            >
                              {`${Math.round(threadProspect.boss_score)}%`}
                              {threadProspect.boss_score_at ? (
                                <span className="font-normal text-slate-500">
                                  {" "}
                                  ·{" "}
                                  {formatShortDate(threadProspect.boss_score_at)}
                                </span>
                              ) : null}
                            </button>
                          )}
                          {bossReportPath ? (
                            <button
                              type="button"
                              onClick={() =>
                                void copyBossReportLink(threadProspect)
                              }
                              className="inline-flex w-fit items-center gap-1 text-left text-caption font-medium text-slate-400 hover:text-slate-600 hover:underline"
                              title="Copy shareable Boss report link for the client"
                            >
                              {copiedBossReportLink ? (
                                "Copied!"
                              ) : copyFailedBossReportLink ? (
                                "Couldn't copy"
                              ) : (
                                <>
                                  <Link2
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden
                                  />
                                  Report link
                                </>
                              )}
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <DetailEmpty />
                      )}
                    </DetailRow>
                    <DetailRow label="Boss Pro">
                      {threadProspect?.boss_score_premium != null && bossProHref ? (
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <Link
                            href={bossProHref}
                            className="w-fit font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                            title="Open Boss Pro"
                          >
                            {Math.round(threadProspect.boss_score_premium)}
                            {threadProspect.boss_score_premium_at ? (
                              <span className="font-normal text-slate-500">
                                {" "}
                                ·{" "}
                                {formatShortDate(
                                  threadProspect.boss_score_premium_at
                                )}
                              </span>
                            ) : null}
                          </Link>
                          <button
                            type="button"
                            disabled={sharingBossProDashboard}
                            onClick={() =>
                              void copyBossProDashboardLink(threadProspect)
                            }
                            className="inline-flex w-fit items-center gap-1 text-left text-caption font-medium text-slate-400 hover:text-slate-600 hover:underline disabled:opacity-60"
                            title="Copy public Boss Pro dashboard link for the client"
                          >
                            {sharingBossProDashboard ? (
                              <>
                                <Loader2
                                  className="h-3 w-3 shrink-0 animate-spin"
                                  aria-hidden
                                />
                                Sharing…
                              </>
                            ) : copiedBossProDashboardLink ? (
                              "Copied!"
                            ) : copyFailedBossProDashboardLink ? (
                              "Couldn't copy"
                            ) : (
                              <>
                                <Link2 className="h-3 w-3 shrink-0" aria-hidden />
                                Client link
                              </>
                            )}
                          </button>
                        </div>
                      ) : bossProHref && threadProspect ? (
                        <Link
                          href={bossProHref}
                          className="text-caption font-medium text-slate-400 hover:text-slate-600 hover:underline"
                          title="Open Boss Pro for this prospect"
                        >
                          Open Boss Pro
                        </Link>
                      ) : (
                        <DetailEmpty />
                      )}
                    </DetailRow>
                    <DetailRow label="Revenue">
                      {threadProspect?.revenue?.trim() || <DetailEmpty />}
                    </DetailRow>
                    <DetailRow label="Team size">
                      {threadProspect?.team_size?.trim() || <DetailEmpty />}
                    </DetailRow>
                  </dl>
                </CollapsibleDetailSection>

                {bookingDetails && !prospectMode ? (
                  <CollapsibleDetailSection
                    title="Booking"
                    open={detailSectionsOpen.booking}
                    onToggle={() => toggleDetailSection("booking")}
                  >
                    <dl className="space-y-2.5">
                      <DetailRow label="When">
                        {formatShortDateTime(bookingDetails.starts_at)}
                      </DetailRow>
                      {bookingDetails.status ? (
                        <DetailRow label="Status">
                          <span className="capitalize">
                            {bookingDetails.status.replace(/_/g, " ")}
                          </span>
                        </DetailRow>
                      ) : null}
                      {bookingDetails.meeting_join_url ? (
                        <DetailRow label="Meeting">
                          <a
                            href={bookingDetails.meeting_join_url}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:text-sky-700"
                          >
                            Join link
                          </a>
                        </DetailRow>
                      ) : null}
                    </dl>
                  </CollapsibleDetailSection>
                ) : null}

                {journeyPane ? null : (
                  <CollapsibleDetailSection
                    title="Notes"
                    open={detailSectionsOpen.notes}
                    onToggle={() => toggleDetailSection("notes")}
                    badge={
                      <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-slate-100 px-1.5 text-caption font-semibold text-slate-600">
                        {noteCount}
                      </span>
                    }
                  >
                    <div className="space-y-2.5">
                      {noteMessages.length === 0 ? (
                        <p className="text-sm text-slate-500">No notes yet.</p>
                      ) : (
                        <ul className="space-y-2">
                          {noteMessages.map((n) => (
                            <li
                              key={n.id}
                              className="rounded-lg border border-amber-100 bg-amber-50/70 px-2.5 py-2 text-xs leading-snug text-amber-950"
                            >
                              <p className="whitespace-pre-wrap">
                                {(n.body_text || "").trim() || "(empty)"}
                              </p>
                              <p className="mt-1 text-caption tabular-nums text-amber-700/70">
                                {formatShortDateTime(n.created_at)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReplyChannel("comment");
                          setComposerOpen(true);
                          setChannelMenuOpen(false);
                        }}
                        className="text-xs font-medium text-sky-700 hover:text-sky-800"
                      >
                        Add note
                      </button>
                    </div>
                  </CollapsibleDetailSection>
                )}
              </div>
            </div>
          )}
          {/* Inbox: pinned to the bottom of the details panel. */}
          {selected && !(prospectMode && journeyPane) ? deleteProspectFooter : null}
        </aside>

        {prospectMode && journeyPane ? (
          <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-t border-slate-200 bg-white max-xl:col-span-full max-xl:max-h-[42vh] xl:order-3 xl:border-l xl:border-t-0 [view-transition-name:inbox-prospect-journey]">
            <div className="flex min-h-0 flex-1 flex-col">{journeyPane}</div>
            {/* Prospect page: pinned to the bottom of the right panel. */}
            {deleteProspectFooter}
          </aside>
        ) : null}

        {/* Mobile details (below thread when the right sidebar is hidden) */}
        {selected && !prospectMode ? (
          <div className="col-span-full border-t border-slate-200 bg-white px-4 py-5 lg:hidden">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">Details</h2>
            <ProspectDetailsHeader
              avatar={
                <Avatar
                  key={`${selected.id}:${prospectAvatarUrl || ""}`}
                  name={displayName}
                  url={prospectAvatarUrl}
                  size="md"
                />
              }
              displayName={displayName}
              jobTitle={threadProspect?.job_title}
              businessDraft={businessDraft}
              onBusinessChange={setBusinessDraft}
              onBusinessSave={() => void saveBusinessName()}
              phone={phone}
              email={email}
              linkedIn={linkedIn}
              prospectHref={prospectHref}
              onOpenProfile={
                canOpenProspectProfile ? openProspectProfile : undefined
              }
              onEditIdentity={
                canEditIdentity ? () => setIdentityEditorOpen(true) : undefined
              }
              tags={threadProspect?.tags ?? []}
              tagCatalog={coachTags}
              tagsSaving={savingTags}
              canEditTags={Boolean(threadProspect?.id || selected.contact_id)}
              onTagsChange={saveProspectTags}
              onEmail={() => {
                setReplyChannel("email");
                setComposerOpen(true);
                setChannelMenuOpen(false);
              }}
            />
            {threadProspect?.id || selected.contact_id ? (
              <div className="mt-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Contact
                </h3>
                <ProspectContactFields
                  values={{
                    email: threadProspect?.email ?? email,
                    phone: threadProspect?.phone ?? phone,
                    job_title: threadProspect?.job_title ?? null,
                    business_name:
                      threadProspect?.business_name ?? subtitle,
                    company_website:
                      threadProspect?.company_website ?? null,
                    linkedin_url:
                      threadProspect?.linkedin_url ?? linkedIn,
                  }}
                  saving={savingContact}
                  whatsappKnown={
                    Boolean(threadProspect?.has_whatsapp) ||
                    replyChannels.includes("whatsapp") ||
                    selected.last_channel === "whatsapp"
                  }
                  onSave={saveProspectContact}
                />
                <label className="mt-3 block">
                  <span className="mb-1 block text-xs font-medium text-slate-500">
                    Status
                  </span>
                  <select
                    aria-label="Prospect status"
                    value={threadProspect?.prospect_status ?? ""}
                    disabled={savingContact}
                    onChange={(e) => {
                      const value = e.target.value || null;
                      void saveProspectContact({
                        prospect_status: value,
                      });
                    }}
                    className={fieldClass("select", "small")}
                  >
                    <option value="">Auto</option>
                    {PROSPECT_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
          </div>
        ) : null}
        </div>
      </div>
      <ScorecardGlanceModal
        contactId={scorecardModalContactId}
        onClose={() => setScorecardModalContactId(null)}
      />
      <PersonIdentityDialog
        open={identityEditorOpen}
        saving={identitySaving}
        fullName={identitySuggestion.displayName || threadProspect?.full_name || displayName}
        email={email}
        firstName={identitySuggestion.firstName || threadProspect?.first_name}
        lastName={identitySuggestion.lastName || threadProspect?.last_name}
        businessName={subtitle}
        photoUrl={prospectAvatarUrl}
        onClose={() => {
          if (!identitySaving) setIdentityEditorOpen(false);
        }}
        onSave={savePersonIdentityFields}
      />
    </div>
  );
}
