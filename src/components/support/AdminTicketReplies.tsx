"use client";

import { SupportBroadcast } from "@/components/support/SupportBroadcast";
import { SupportTaskComposer, SupportTaskList } from "@/components/support/SupportTasks";
import { addSupportTask } from "@/lib/support/tasks";
import { SupportMessageBody } from "@/components/support/SupportMessageBody";
import { SupportReaction } from "@/components/support/SupportReaction";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { extractMentionUserIds } from "@/lib/communityMentions";
import { JobStatusCircle } from "@/components/jobs/jobParts";
import { JOB_STATUS_META } from "@/lib/launch/jobStatus";
import {
  Bold,
  Check,
  ChevronDown,
  Clock,
  Eye,
  CircleCheck,
  FileText,
  Image as ImageIcon,
  Mail,
  Link as LinkIcon,
  Maximize2,
  Minimize2,
  Minus,
  Send,
  Smile,
  Video,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CommunityPostMediaGallery } from "@/components/community/CommunityPostMediaGallery";
import { PreviewableMedia } from "@/components/media/AttachmentPreviewModal";
import { ReplyCopilotButton } from "@/components/messaging/ReplyCopilotButton";
import { badgeClass } from "@/components/ui/Badge";
import { PageLinkTextarea } from "@/components/support/PageLinkTextarea";
import type { SupportReplySuggestion } from "@/lib/support/replySuggestion";
import {
  CommentAttachButton,
  CommentImagePreviews,
  clearPendingCommentImages,
  type PendingCommentImage,
} from "@/components/community/CommentImageComposer";
import {
  ScheduledSupportBubble,
  SupportChatAvatar,
  UseAsCoachLink,
  SupportChatThread,
  SupportViaEmailMark,
  supportAuthorShortName,
  SUPPORT_CHAT_ROW_CLASS,
  type SupportThreadLayout,
} from "@/components/support/SupportChatBubbles";
import { SupportOpeningBody } from "@/components/support/SeeMoreText";
import { MentionTextarea } from "@/components/community/MentionTextarea";
import { notifySupportCountsChanged } from "@/components/layout/useNewFeedbackCount";
import {
  SupportVoiceRecorder,
  pendingSupportVoiceToFile,
  revokePendingSupportVoice,
  type PendingSupportVoice,
} from "@/components/support/SupportVoiceRecorder";
import {
  ScreenRecordButton,
  useScreenRecordingFor,
} from "@/contexts/ScreenRecorderContext";
import { formatCommunityPostTimestamp } from "@/lib/communityRelativeTime";
import { SupportTypingLine, useSupportTyping } from "@/components/support/useSupportTyping";
import { ScheduleMessageModal } from "@/components/messaging/ComposerMediaTools";
import { assertFutureSchedule } from "@/lib/support/scheduleTime";
import {
  SUPPORT_REPLY_MEDIA_MAX,
  uploadSupportMediaFile,
  validateSupportMediaFile,
  type CommunityPostMediaItem,
} from "@/lib/communityPostMedia";
import {
  SupportDocumentAttachButton,
  SupportPendingDocuments,
  takeSupportDocuments,
  type PendingSupportDocument,
} from "@/components/support/SupportDocumentAttach";
import { FileDropZone, sortDroppedFiles, voiceNoteFromFile } from "@/components/messaging/FileDropZone";
import {
  parseSupportReplyMedia,
  parseSupportTicketMedia,
  supportComposerFallbackBody,
} from "@/lib/support/supportTicketMedia";
import {
  clearAdminReplyDraft,
  loadAdminReplyDraft,
  saveAdminReplyDraft,
} from "@/lib/support/adminReplyDrafts";
import { getSessionUser } from "@/lib/supabaseAccessToken";
import {
  deleteSupportInternalNote,
  insertSupportInternalNote,
  loadSupportInternalNotes,
  updateSupportInternalNote,
  type SupportInternalNote,
} from "@/lib/support/internalNotes";
import {
  applyMarkdownLink,
  applyTextareaWrap,
} from "@/lib/support/textareaFormat";
import {
  assigneeDisplayName,
  isSupportAssignable,
  isSupportMessageSender,
  type SupportAssignee,
} from "@/lib/support/assignees";
import {
  SUPPORT_CALL_HOSTS,
  SUPPORT_CALL_PUBLIC_ORIGIN,
  type SupportCallHostSlug,
} from "@/lib/support/supportCallHosts";
import {
  buildSupportCallPrefillQuery,
  type SupportCallContactPrefill,
} from "@/lib/support/supportCallPrefillQuery";
import { supabaseClient } from "@/lib/supabaseClient";
import { isSupabaseAbortError } from "@/lib/supabaseErrorMessage";
import {
  SUPPORT_AUTHOR_SELECT,
  SUPPORT_REPLY_LIST_SELECT,
  SUPPORT_STATUS_ADMIN_LABELS,
  SUPPORT_STATUS_JOB,
  mapSupportReplyRow,
  normalizeSupportAuthor,
  supportStatusAfterStaffReply,
  type SupportReply,
  type SupportTicketAuthor,
  type SupportTicketStatus,
} from "@/lib/support/tickets";
import { cardClass } from "@/components/ui/Card";
import { commentWhen, firstName } from "@/components/practice/comments/SectionCommentsUI";
import { fieldClass } from "@/components/ui/Field";
import { stripGreetingAndSignOff } from "@/lib/support/greetingSignOff";
import { blueprintChatPage, type BlueprintChatPage } from "@/lib/practiceKnowledge/blueprintChat";
import { pageChatKey } from "@/lib/practiceKnowledge/pageChat";
import { BlueprintPageTabs } from "@/components/support/BlueprintPageTabs";

type ComposerMode = "reply" | "note" | "task";

type ScheduledSupportReply = {
  id: string;
  created_by: string;
  body: string;
  media: unknown;
  email_notify: boolean;
  whatsapp_notify: boolean;
  scheduled_for: string;
  status: string;
  last_error: string | null;
  author: SupportTicketAuthor | null;
};

const SCHEDULED_REPLY_SELECT = `
  id,
  created_by,
  body,
  media,
  email_notify,
  whatsapp_notify,
  scheduled_for,
  status,
  last_error,
  author:profiles!created_by (${SUPPORT_AUTHOR_SELECT})
`;

/**
 * Best effort (19 Nov): an edit or delete of BCA's WhatsApp reply also goes to
 * WhatsApp. Edits only take within ~15 minutes; nothing shows if it fails.
 */
async function syncReplyOnWhatsApp(reportId: string, replyId: string, action: "edit" | "delete") {
  try {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) return;
    await fetch(`/api/admin/support/tickets/${reportId}/whatsapp-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ replyId, action }),
    });
  } catch {
    // Silent: the app's copy is what counts.
  }
}

function mapScheduledReply(raw: {
  id: string;
  created_by: string;
  body: string;
  media?: unknown;
  email_notify?: boolean | null;
  whatsapp_notify?: boolean | null;
  scheduled_for: string;
  status: string;
  last_error?: string | null;
  author?: SupportTicketAuthor | SupportTicketAuthor[] | null;
}): ScheduledSupportReply {
  return {
    id: raw.id,
    created_by: raw.created_by,
    body: raw.body,
    media: raw.media,
    email_notify: Boolean(raw.email_notify),
    whatsapp_notify: Boolean(raw.whatsapp_notify),
    scheduled_for: raw.scheduled_for,
    status: raw.status,
    last_error: raw.last_error ?? null,
    author: normalizeSupportAuthor(raw.author),
  };
}

const ADMIN_REPLY_DRAFT_DEBOUNCE_MS = 500;

const EmojiPicker = dynamic(
  () => import("emoji-picker-react").then((m) => m.default),
  { ssr: false }
);

export type AdminTicketOpening = {
  authorLabel: string;
  authorAvatarUrl?: string | null;
  title: string;
  body: string;
  createdAt: string;
  typeLabel: string;
  media?: unknown;
  /** Original ticket arrived through the support mailbox. */
  viaEmail?: boolean;
  /** A pinned channel thread: no author, just a line on what it's for. */
  pinned?: boolean;
  /** The other side's reaction on this first message (was the "Seen" tick, 5 Nov). */
  seenAt?: string | null;
  /** Which emoji (19 Nov); null on an old tick, shown as 👍. */
  seenReaction?: string | null;
  /** BCA wrote it (New ticket), so the tick is the coach's to give, not ours. */
  byBca?: boolean;
  /** BCA sent the same words to lots of coaches: folded to one line. */
  broadcast?: boolean;
};

type AdminTicketRepliesProps = {
  reportId: string;
  reportStatus: SupportTicketStatus;
  onStatusTouched?: () => void;
  /** Change ticket status from the inbox header control. */
  onStatusChange?: (status: SupportTicketStatus) => void;
  statusSaving?: boolean;
  /** Card = nested under table/card; inbox = full thread pane. */
  variant?: "card" | "inbox";
  openingMessage?: AdminTicketOpening;
  /** Show "Email reply" when we have a member or contact email. */
  canEmailNotify?: boolean;
  /** Default checkbox on (e.g. email_inbox / public_form). */
  emailNotifyDefault?: boolean;
  /** Staff profiles the admin can send as (Zander, Pam, …). */
  sendAsOptions?: SupportAssignee[];
  /** A WhatsApp chat: whose phone it's on, so replies start as them. */
  whatsAppOwnerId?: string | null;
  /** Prefill name/email/phone on support-call booking links from templates. */
  supportCallContact?: SupportCallContactPrefill | null;
  /** Fired after an internal note is saved (for inbox attention refresh). */
  onInternalNoteSaved?: () => void;
  /** A task was added, moved or ticked: the inbox order may change. */
  onTasksChanged?: () => void;
  /** Bump to reload the thread after a support call is booked. */
  threadRefreshKey?: number;
  /**
   * "slack" in Channels: left-aligned messages; status lives in the page header.
   * "cards" in Support V2: the coach's chat look; status lives in the chat's header.
   */
  messageLayout?: SupportThreadLayout;
  /** Messages written elsewhere (Blueprint comments) shown in time order with these. */
  extraReplies?: SupportReply[];  /** No ticket yet (reportId ""): called on first send, draft, schedule or note. */
  createReport?: () => Promise<string | null>;
  /** Shown at the top of the thread in place of the opening message. */
  header?: ReactNode;
  /** The chat's coach: their photo and name open their admin page, notes open. */
  useAs?: { coachId: string; href: string } | null;
  /** A quiet line under the last message, e.g. "Ava marked this Done". */
  footnote?: ReactNode;
  /** The coach whose Blueprint chat this is (15 Dec): its messages are read by page, and a reply goes on one. */
  blueprintCoachId?: string | null;
};

/** Phones keep the reply box folded until it's tapped, so the chat can be read first. */
const onPhone = () => window.matchMedia("(max-width: 1023px)").matches;

export function AdminTicketReplies({
  reportId,
  reportStatus,
  onStatusTouched,
  onStatusChange,
  statusSaving = false,
  variant = "card",
  openingMessage,
  canEmailNotify = false,
  emailNotifyDefault = false,
  sendAsOptions = [],
  whatsAppOwnerId = null,
  supportCallContact = null,
  onInternalNoteSaved,
  onTasksChanged,
  messageLayout = "bubbles",
  extraReplies,
  createReport,
  header,
  footnote,
  useAs = null,
  threadRefreshKey = 0,
  blueprintCoachId = null,
}: AdminTicketRepliesProps) {
  const [replies, setReplies] = useState<SupportReply[]>([]);
  const [internalNotes, setInternalNotes] = useState<SupportInternalNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [composerMode, setComposerMode] = useState<ComposerMode>("reply");
  const [tasksVersion, setTasksVersion] = useState(0);
  const [pendingImages, setPendingImages] = useState<PendingCommentImage[]>([]);
  const [pendingVoice, setPendingVoice] = useState<PendingSupportVoice | null>(
    null
  );
  const [pendingVideo, setPendingVideo] = useState<{
    file: File;
    url: string;
  } | null>(null);
  const [pendingFiles, setPendingFiles] = useState<PendingSupportDocument[]>([]);
  const [busyKind, setBusyKind] = useState<
    null | "send" | "schedule" | "note"
  >(null);
  const busy = busyKind !== null;
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [scheduledReplies, setScheduledReplies] = useState<
    ScheduledSupportReply[]
  >([]);
  const [cancellingScheduleId, setCancellingScheduleId] = useState<
    string | null
  >(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [sendAsId, setSendAsId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [sendAsMenuOpen, setSendAsMenuOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  // "Also send via": email, WhatsApp, both or neither (19 Nov).
  const [emailNotify, setEmailNotify] = useState(
    canEmailNotify && emailNotifyDefault
  );
  const [whatsAppNotify, setWhatsAppNotify] = useState(false);
  // An internal note's own voice note and channels. Kept apart from the reply's,
  // so a note to Pam can never end up in a reply to the coach.
  const [noteVoice, setNoteVoice] = useState<PendingSupportVoice | null>(null);
  const [noteEmail, setNoteEmail] = useState(false);
  const [noteWhatsApp, setNoteWhatsApp] = useState(false);
  const [whatsAppRoute, setWhatsAppRoute] = useState<{
    available: boolean;
    from?: string;
    reason?: string;
    /** Bold line the first WhatsApp reply starts with (chat began in the app or by email). */
    lead?: string | null;
  } | null>(null);
  const [notifyNote, setNotifyNote] = useState<string | null>(null);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const loadGenerationRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const threadScrollRef = useRef<HTMLDivElement>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);
  /** Ava's draft waiting on this chat. Hidden once BCA has her write another. */
  const [suggestion, setSuggestion] = useState<
    (SupportReplySuggestion & { redrafted?: boolean }) | null
  >(null);
  /** The draft as Ava wrote it: untouched, it isn't BCA's own to save or keep. */
  const suggestionBodyRef = useRef<string | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const sendAsMenuRef = useRef<HTMLDivElement>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const templatesWrapRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef(draft);
  const reportIdRef = useRef(reportId);
  const prevReportIdRef = useRef<string | null>(null);
  const draftLoadGenerationRef = useRef(0);
  const draftAutosaveReadyRef = useRef(false);
  draftRef.current = draft;
  reportIdRef.current = reportId;
  const inbox = variant === "inbox";

  // The Blueprint chat (15 Dec, job 430): one chat for the coach's whole
  // Blueprint, read by page. Each message shows its page; a page tab shows
  // just that page, and a reply goes on the page shown (or the latest one).
  // Kept with the chat it was picked in, so another chat opens on All.
  const [pagePick, setPagePick] = useState<{ reportId: string; slug: string | null }>({ reportId, slug: null });
  const pageFilter = pagePick.reportId === reportId ? pagePick.slug : null;
  const setPageFilter = (slug: string | null) => setPagePick({ reportId, slug });
  const blueprint = useMemo(() => {
    if (!blueprintCoachId) return null;
    const pages = new Map<string, BlueprintChatPage & { count: number; lastAt: string }>();
    let lastKey: string | null = null;
    const withPages = replies.map((reply) => {
      const key = reply.section_key ?? lastKey;
      lastKey = key;
      const page = blueprintChatPage(key, blueprintCoachId);
      if (!page) return { reply, slug: null as string | null };
      const had = pages.get(page.slug);
      pages.set(page.slug, { ...page, count: (had?.count ?? 0) + 1, lastAt: reply.created_at });
      return { reply: { ...reply, page: { label: page.label, href: page.href } }, slug: page.slug as string | null };
    });
    const shown = pageFilter ? withPages.filter((r) => r.slug === pageFilter) : withPages;
    const latest = [...withPages].reverse().find((r) => r.slug)?.slug ?? null;
    const target = pageFilter ?? latest;
    return {
      // Busiest first: the page talked about last leads.
      pages: [...pages.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt)),
      replies: shown.map((r) => r.reply),
      target: target ? pages.get(target) ?? null : null,
    };
  }, [blueprintCoachId, replies, pageFilter]);

  // A pinned thread nobody has written in yet has no ticket: make it on first use.
  const createdReportIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (reportId) createdReportIdRef.current = null;
  }, [reportId]);
  async function ensureReportId(): Promise<string | null> {
    if (reportId) return reportId;
    if (createdReportIdRef.current) return createdReportIdRef.current;
    const id = (await createReport?.()) ?? null;
    if (!id) setError("Could not start the thread.");
    createdReportIdRef.current = id;
    return id;
  }

  const sendAsPeople = useMemo(() => {
    const preferred = ["zander", "pam"];
    const ranked = [...sendAsOptions]
      .filter(isSupportMessageSender)
      .sort((a, b) => {
      const ai = preferred.indexOf((a.first_name ?? "").toLowerCase());
      const bi = preferred.indexOf((b.first_name ?? "").toLowerCase());
      const ar = ai === -1 ? 99 : ai;
      const br = bi === -1 ? 99 : bi;
      if (ar !== br) return ar - br;
      return assigneeDisplayName(a).localeCompare(assigneeDisplayName(b));
    });
    const byId = new Map<string, SupportAssignee>();
    for (const a of ranked) byId.set(a.id, a);
    return [...byId.values()];
  }, [sendAsOptions]);

  const activeSendAs =
    sendAsPeople.find((a) => a.id === sendAsId) ??
    sendAsPeople.find((a) => a.id === userId) ??
    sendAsPeople[0] ??
    null;
  /** Whose booking page goes in the "Book a call with me" template. */
  const sendAsHost =
    SUPPORT_CALL_HOSTS.find(
      (h) => h.slug === activeSendAs?.first_name?.trim().toLowerCase()
    ) ?? null;

  useEffect(() => {
    setEmailNotify(canEmailNotify && emailNotifyDefault);
    setWhatsAppNotify(false);
    setNotifyNote(null);
  }, [reportId, emailNotifyDefault, canEmailNotify]);

  // Last message came on WhatsApp: reply on WhatsApp by default (once per chat,
  // so a manual switch sticks).
  const autoWhatsAppForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!reportId || autoWhatsAppForRef.current === reportId) return;
    const last = replies[replies.length - 1];
    // Wait for a phone that can send: a chat on Pam's phone can't until "send as" has moved to Pam.
    if (!last || last.report_id !== reportId || !whatsAppRoute?.available) return;
    autoWhatsAppForRef.current = reportId;
    if (last.via_whatsapp) {
      setWhatsAppNotify(true);
      setEmailNotify(false);
    }
  }, [reportId, replies, whatsAppRoute]);

  // Can this chat go out on WhatsApp, and from whose phone?
  useEffect(() => {
    setWhatsAppRoute(null);
    if (!reportId) return;
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(
        `/api/admin/support/whatsapp?report_id=${encodeURIComponent(reportId)}${
          sendAsId ? `&as=${encodeURIComponent(sendAsId)}` : ""
        }`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      ).catch(() => null);
      const body = (await res?.json().catch(() => null)) as {
        available?: boolean;
        from?: string;
        reason?: string;
        lead?: string | null;
      } | null;
      if (!cancelled && body) {
        setWhatsAppRoute({
          available: Boolean(body.available),
          from: body.from,
          reason: body.reason,
          lead: body.lead ?? null,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reportId, sendAsId]);

  // The first message's reaction, as changed here; otherwise as loaded.
  const [openingSeen, setOpeningSeen] = useState<{ id: string; at: string | null; reaction: string | null } | null>(null);
  const openingSeenAt = openingSeen?.id === reportId ? openingSeen.at : (openingMessage?.seenAt ?? null);
  const openingReaction = openingSeen?.id === reportId ? openingSeen.reaction : (openingMessage?.seenReaction ?? null);
  const [seenError, setSeenError] = useState<string | null>(null);

  /**
   * React to a coach's message (null = the first message; reaction null = take
   * it off, 19 Nov): it stops needing a reply, and nothing new is sent. On a
   * WhatsApp message the reaction goes on it in WhatsApp too.
   */
  async function markSeen(replyId: string | null, reaction: string | null) {
    if (!reportId) return;
    setSeenError(null);
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    const res = session?.access_token
      ? await fetch(`/api/admin/support/tickets/${reportId}/react`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ replyId, reaction }),
        }).catch(() => null)
      : null;
    const result = res?.ok ? ((await res.json().catch(() => null)) as { whatsapp?: string | null } | null) : null;
    if (!result) {
      setSeenError("Couldn't react. Try again.");
      return;
    }
    if (result.whatsapp === "failed") {
      setSeenError("Saved here, but WhatsApp didn't take the reaction.");
    }
    const at = reaction ? new Date().toISOString() : null;
    if (replyId) {
      setReplies((current) =>
        current.map((r) =>
          r.id === replyId ? { ...r, seen_at: at, seen_name: reaction ? "you" : null, seen_reaction: reaction } : r
        )
      );
    } else {
      setOpeningSeen({ id: reportId, at, reaction });
    }
    onStatusTouched?.();
  }

  const openingTick =
    reportId && openingMessage && !openingMessage.pinned ? (
      <div className="group/msg">
        <SupportReaction
          reactedAt={openingSeenAt}
          reaction={openingReaction}
          reactedName={null}
          canReact={!openingMessage.byBca}
          latest={replies.length === 0}
          onReact={(reaction) => void markSeen(null, reaction)}
        />
        {seenError ? <p className="mt-1 text-caption text-rose-600">{seenError}</p> : null}
      </div>
    ) : null;

  // A draft requested on another ticket must not land in this one.
  const copilotTicketRef = useRef<string | null>(null);
  useEffect(() => {
    copilotTicketRef.current = null;
    setCopilotLoading(false);
    setCopilotError(null);
  }, [reportId]);

  const loadReplies = useCallback(async (opts?: { silent?: boolean }) => {
    const generation = ++loadGenerationRef.current;
    if (!reportId) {
      setLoading(false);
      return;
    }
    if (!opts?.silent) {
      setLoading(true);
      setError(null);
    }
    const [repliesResult, notesResult, scheduledResult] = await Promise.all([
      supabaseClient
        .from("community_feedback_replies")
        .select(SUPPORT_REPLY_LIST_SELECT)
        .eq("report_id", reportId)
        .order("created_at", { ascending: true }),
      loadSupportInternalNotes(reportId),
      supabaseClient
        .from("support_scheduled_replies")
        .select(SCHEDULED_REPLY_SELECT)
        .eq("report_id", reportId)
        .in("status", ["scheduled", "failed"])
        .order("scheduled_for", { ascending: true }),
    ]);
    if (generation !== loadGenerationRef.current) return;

    // A newer load (even a silent one) drops the older one, so whichever load
    // finishes last must end "Loading conversation…", or it sticks for good.
    if (repliesResult.error) {
      if (isSupabaseAbortError(repliesResult.error)) return;
      if (!opts?.silent) {
        setReplies([]);
        setInternalNotes([]);
        setScheduledReplies([]);
        setError(repliesResult.error.message);
      }
      setLoading(false);
      return;
    }

    setReplies((repliesResult.data ?? []).map((raw) => mapSupportReplyRow(raw)));
    setInternalNotes(notesResult.notes);
    if (!scheduledResult.error) {
      setScheduledReplies((scheduledResult.data ?? []).map(mapScheduledReply));
    }
    if (notesResult.error && !opts?.silent) {
      setError(notesResult.error);
    }
    setLoading(false);
  }, [reportId]);

  useEffect(() => {
    void loadReplies();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [loadReplies]);

  useEffect(() => {
    if (!threadRefreshKey) return;
    void loadReplies({ silent: true });
  }, [threadRefreshKey, loadReplies]);

  // Live "typing…" both ways; the coach's send reloads this chat so it shows straight away.
  const typing = useSupportTyping(reportId || null, () => void loadReplies({ silent: true }));
  const onComposerInput = composerMode === "reply" ? typing.notifyTyping : undefined;

  useEffect(() => {
    const pending = scheduledReplies.filter((row) => row.status === "scheduled");
    if (!pending.length) return;

    let cancelled = false;

    async function tick() {
      const due = pending.some(
        (row) => new Date(row.scheduled_for).getTime() <= Date.now() + 1_000
      );
      if (due) {
        const {
          data: { session },
        } = await supabaseClient.auth.getSession();
        if (cancelled || !session?.access_token) return;
        await fetch("/api/admin/support/scheduled-replies/flush", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
      }
      if (!cancelled) void loadReplies({ silent: true });
    }

    const earliest = Math.min(
      ...pending.map((row) => new Date(row.scheduled_for).getTime())
    );
    const dueTimer = window.setTimeout(
      () => {
        void tick();
      },
      Math.max(0, earliest - Date.now())
    );
    const interval = window.setInterval(() => {
      void tick();
    }, 15_000);

    return () => {
      cancelled = true;
      window.clearTimeout(dueTimer);
      window.clearInterval(interval);
    };
  }, [loadReplies, scheduledReplies]);

  const updateReplyBody = useCallback(
    async (replyId: string, body: string) => {
      const hasMedia = Boolean(
        parseSupportReplyMedia(
          replies.find((r) => r.id === replyId)?.media
        ).length
      );
      if (!body.trim() && !hasMedia) {
        throw new Error("Message cannot be empty.");
      }
      const { data, error: updateError } = await supabaseClient
        .from("community_feedback_replies")
        .update({ body })
        .eq("id", replyId)
        .eq("report_id", reportId)
        .select(SUPPORT_REPLY_LIST_SELECT)
        .single();
      if (updateError) throw updateError;
      const next = mapSupportReplyRow(data);
      setReplies((current) =>
        current.map((r) => (r.id === replyId ? next : r))
      );
      if (next.via_whatsapp) void syncReplyOnWhatsApp(reportId, replyId, "edit");
    },
    [replies, reportId]
  );

  const deleteReply = useCallback(
    async (replyId: string) => {
      // Before the row goes: it holds the WhatsApp message id.
      if (replies.find((r) => r.id === replyId)?.via_whatsapp) {
        await syncReplyOnWhatsApp(reportId, replyId, "delete");
      }
      const { error: deleteError } = await supabaseClient
        .from("community_feedback_replies")
        .delete()
        .eq("id", replyId)
        .eq("report_id", reportId);
      if (deleteError) throw deleteError;
      setReplies((current) => current.filter((r) => r.id !== replyId));
    },
    [replies, reportId]
  );

  const updateNoteBody = useCallback(
    async (noteId: string, body: string) => {
      const { note, error: updateError } = await updateSupportInternalNote({
        noteId,
        reportId,
        body,
      });
      if (updateError || !note) {
        throw new Error(updateError || "Could not update note.");
      }
      setInternalNotes((current) =>
        current.map((n) => (n.id === noteId ? note : n))
      );
      notifySupportCountsChanged();
      onInternalNoteSaved?.();
    },
    [onInternalNoteSaved, reportId]
  );

  const deleteNote = useCallback(
    async (noteId: string) => {
      const { error: deleteError } = await deleteSupportInternalNote({
        noteId,
        reportId,
      });
      if (deleteError) throw new Error(deleteError);
      setInternalNotes((current) => current.filter((n) => n.id !== noteId));
      notifySupportCountsChanged();
      onInternalNoteSaved?.();
    },
    [onInternalNoteSaved, reportId]
  );

  useEffect(() => {
    void (async () => {
      const user = await getSessionUser();
      setUserId(user?.id ?? null);
      setSendAsId((current) => current ?? user?.id ?? null);
    })();
  }, []);

  useEffect(() => {
    if (!userId) return;
    if (sendAsId && sendAsPeople.some((a) => a.id === sendAsId)) return;
    const preferred =
      sendAsPeople.find((a) => a.id === userId)?.id ??
      sendAsPeople[0]?.id ??
      userId;
    setSendAsId(preferred);
  }, [userId, sendAsPeople, sendAsId]);

  // A chat on Pam's phone can only be answered from it: start as Pam there, as yourself elsewhere.
  const ownerCanSend = sendAsPeople.some((a) => a.id === whatsAppOwnerId);
  useEffect(() => {
    if (!userId) return;
    setSendAsId(ownerCanSend ? whatsAppOwnerId : userId);
  }, [reportId, userId, whatsAppOwnerId, ownerCanSend]);

  function ownDraftText(text: string): string {
    return text === suggestionBodyRef.current ? "" : text;
  }

  const hasScheduledReply = scheduledReplies.some((row) => row.status === "scheduled");

  // Puts Ava's draft in the box when the chat opens or the coach writes again.
  // Only the main inbox: card views can show many tickets at once.
  useEffect(() => {
    if (variant !== "inbox" || !reportId || !draftLoaded || hasScheduledReply) return;
    const boxIsBcasOwn = () =>
      Boolean(draftRef.current.trim()) && draftRef.current !== suggestionBodyRef.current;
    if (boxIsBcasOwn()) return;

    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = async (attempt: number) => {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token || !live) return;
      const res = await fetch(
        `/api/admin/support/tickets/${encodeURIComponent(reportId)}/reply-suggestion`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      ).catch(() => null);
      if (!live || !res?.ok) return;
      const data = (await res.json()) as {
        suggestion: SupportReplySuggestion | null;
        pending: boolean;
      };
      if (!live || boxIsBcasOwn()) return;
      if (data.suggestion) {
        suggestionBodyRef.current = data.suggestion.body;
        setSuggestion(data.suggestion);
        setDraft(data.suggestion.body);
        if (!onPhone()) setComposerOpen(true);
      } else if (data.pending && attempt < 8) {
        retry = setTimeout(() => void load(attempt + 1), 4000);
      } else if (suggestionBodyRef.current) {
        // BCA answered elsewhere, so the untouched draft no longer applies.
        suggestionBodyRef.current = null;
        setSuggestion(null);
        setDraft("");
      }
    };
    void load(0);
    return () => {
      live = false;
      if (retry) clearTimeout(retry);
    };
  }, [variant, reportId, draftLoaded, hasScheduledReply, replies.length]);

  /** Clears Ava's draft and tells the server, so it isn't offered again. */
  async function dismissSuggestion() {
    const id = suggestion?.id;
    suggestionBodyRef.current = null;
    setSuggestion(null);
    setDraft("");
    if (!id) return;
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) return;
    await fetch(`/api/admin/support/tickets/${encodeURIComponent(reportId)}/reply-suggestion`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ action: "dismiss", suggestionId: id }),
    }).catch(() => null);
  }

  useEffect(() => {
    const prevId = prevReportIdRef.current;
    if (prevId && prevId !== reportId && (draftAutosaveReadyRef.current || draftRef.current.trim())) {
      void saveAdminReplyDraft(prevId, ownDraftText(draftRef.current));
    }
    prevReportIdRef.current = reportId;
    suggestionBodyRef.current = null;
    setSuggestion(null);
    setDraftLoaded(false);

    const generation = ++draftLoadGenerationRef.current;
    draftAutosaveReadyRef.current = false;
    setComposerOpen(false);
    setComposerExpanded(false);
    setComposerMode("reply");
    setSendAsMenuOpen(false);
    setScheduleOpen(false);
    setRescheduleId(null);
    setEmojiOpen(false);
    setTemplatesOpen(false);
    setDraft("");
    setNoteDraft("");
    clearNoteExtras();
    clearPendingCommentImages(pendingImages);
    setPendingImages([]);
    revokePendingSupportVoice(pendingVoice);
    setPendingVoice(null);
    if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
    setPendingVideo(null);
    setPendingFiles([]);

    if (!reportId && createReport) setComposerOpen(true);
    void loadAdminReplyDraft(reportId).then((restored) => {
      if (generation !== draftLoadGenerationRef.current) return;
      setDraft((current) => {
        // Keep anything the admin typed while the draft was loading.
        if (current.trim()) return current;
        return restored;
      });
      if (restored.trim() && !onPhone()) {
        setComposerOpen(true);
      }
      draftAutosaveReadyRef.current = true;
      setDraftLoaded(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on ticket change
  }, [reportId]);

  useEffect(() => {
    if (!draftAutosaveReadyRef.current) return;
    const timer = window.setTimeout(() => {
      void saveAdminReplyDraft(reportId, ownDraftText(draft));
    }, ADMIN_REPLY_DRAFT_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, reportId]);

  useEffect(() => {
    return () => {
      // Left before the saved draft loaded: the empty box must not wipe it.
      if (draftAutosaveReadyRef.current || draftRef.current.trim()) {
        void saveAdminReplyDraft(reportIdRef.current, ownDraftText(draftRef.current));
      }
      revokePendingSupportVoice(pendingVoice);
      if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sendAsMenuOpen && !emojiOpen && !statusMenuOpen && !templatesOpen) {
      return;
    }
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        sendAsMenuOpen &&
        sendAsMenuRef.current &&
        !sendAsMenuRef.current.contains(t)
      ) {
        setSendAsMenuOpen(false);
      }
      if (
        statusMenuOpen &&
        statusMenuRef.current &&
        !statusMenuRef.current.contains(t)
      ) {
        setStatusMenuOpen(false);
      }
      if (emojiOpen && emojiWrapRef.current && !emojiWrapRef.current.contains(t)) {
        setEmojiOpen(false);
      }
      if (
        templatesOpen &&
        templatesWrapRef.current &&
        !templatesWrapRef.current.contains(t)
      ) {
        setTemplatesOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [sendAsMenuOpen, emojiOpen, statusMenuOpen, templatesOpen]);

  useEffect(() => {
    if (!inbox) return;
    const scroller = threadScrollRef.current;
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
      return;
    }
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "auto" });
  }, [inbox, reportId, replies.length, internalNotes.length, loading]);

  function switchComposerMode(mode: ComposerMode) {
    setComposerMode(mode);
    setSendAsMenuOpen(false);
    setEmojiOpen(false);
    setTemplatesOpen(false);
    setNotifyNote(null);
    if (mode !== "reply") {
      clearPendingCommentImages(pendingImages);
      setPendingImages([]);
      revokePendingSupportVoice(pendingVoice);
      setPendingVoice(null);
      if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
      setPendingVideo(null);
      setPendingFiles([]);
    }
  }

  function insertEmojiAtCursor(emoji: string) {
    const el = replyTextareaRef.current;
    const current = composerMode === "note" ? noteDraft : draft;
    const setCurrent = composerMode === "note" ? setNoteDraft : setDraft;
    if (!el) {
      setCurrent((d) => d + emoji);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = current.slice(0, start) + emoji + current.slice(end);
    setCurrent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function applyFormatResult(
    result: { next: string; selectStart: number; selectEnd: number } | null
  ) {
    if (!result) return;
    if (composerMode === "note") setNoteDraft(result.next);
    else setDraft(result.next);
    const el = replyTextareaRef.current;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(result.selectStart, result.selectEnd);
    });
  }

  function insertBoldMarkdown() {
    const el = replyTextareaRef.current;
    const current = composerMode === "note" ? noteDraft : draft;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    applyFormatResult(
      applyTextareaWrap(current, start, end, "**", "**", "bold")
    );
  }

  function insertLinkMarkdown() {
    const el = replyTextareaRef.current;
    const current = composerMode === "note" ? noteDraft : draft;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    applyFormatResult(applyMarkdownLink(current, start, end));
  }

  function insertSupportCallTemplate(hostSlug: SupportCallHostSlug) {
    const host = SUPPORT_CALL_HOSTS.find((h) => h.slug === hostSlug);
    if (!host) return;
    const url = `${SUPPORT_CALL_PUBLIC_ORIGIN}${host.path}${buildSupportCallPrefillQuery(
      supportCallContact ?? {}
    )}`;
    insertTemplate(`[Book a support call](${url})`);
  }

  /** The whole message, from whoever the reply is being sent as, with their own link. */
  function insertBookCallMessage(host: (typeof SUPPORT_CALL_HOSTS)[number]) {
    const name = supportCallContact?.firstName?.trim();
    insertTemplate(
      [
        name ? `Hi ${name},` : "Hi,",
        `Please use this link to book a call with me. If you can't find a time that works, hop on the next group call and I'll help you on that.`,
        `${SUPPORT_CALL_PUBLIC_ORIGIN}${host.path}`,
        `Best,\n${host.displayName}`,
      ].join("\n\n")
    );
  }

  function insertTemplate(snippet: string) {
    const el = replyTextareaRef.current;
    const current = composerMode === "note" ? noteDraft : draft;
    const setCurrent = composerMode === "note" ? setNoteDraft : setDraft;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const needsLeadingNewline =
      start > 0 && current.slice(Math.max(0, start - 1), start) !== "\n";
    const insert = `${needsLeadingNewline ? "\n" : ""}${snippet}`;
    const next = current.slice(0, start) + insert + current.slice(end);
    setCurrent(next);
    setTemplatesOpen(false);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + insert.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  /** Draft a reply with AI. Anything already typed is sent as a hint. */
  async function suggestReply() {
    if (copilotLoading || busy) return;
    const targetId = await ensureReportId();
    if (!targetId) return;
    const requestedFor = targetId;
    copilotTicketRef.current = requestedFor;
    setCopilotError(null);
    setCopilotLoading(true);
    try {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Sign in again, then retry.");
      }
      const res = await fetch(
        `/api/admin/support/tickets/${encodeURIComponent(targetId)}/reply-suggest`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ hint: draft, sendAsId: sendAsId ?? userId }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        suggestion?: string;
        error?: string;
      };
      if (copilotTicketRef.current !== requestedFor) return;
      if (!res.ok || !data.suggestion?.trim()) {
        throw new Error(data.error || "Could not draft a reply.");
      }
      const redraft = data.suggestion.trim();
      // BCA's own now, so it saves like anything they typed.
      suggestionBodyRef.current = null;
      setSuggestion((current) => (current ? { ...current, redrafted: true } : current));
      setDraft(redraft);
      setComposerOpen(true);
      requestAnimationFrame(() => {
        const ta = replyTextareaRef.current;
        if (!ta) return;
        ta.focus();
        ta.setSelectionRange(redraft.length, redraft.length);
      });
    } catch (err) {
      if (copilotTicketRef.current !== requestedFor) return;
      setCopilotError(
        err instanceof Error ? err.message : "Could not draft a reply."
      );
    } finally {
      if (copilotTicketRef.current === requestedFor) setCopilotLoading(false);
    }
  }

  function minimizeComposer() {
    setComposerOpen(false);
    setComposerExpanded(false);
    setSendAsMenuOpen(false);
    setEmojiOpen(false);
    setTemplatesOpen(false);
  }

  function addPendingImages(files: FileList | File[] | null) {
    if (!files?.length) return;
    const room = SUPPORT_REPLY_MEDIA_MAX - attachmentSlotsUsed();
    if (files.length > room) {
      setError(`One reply holds ${SUPPORT_REPLY_MEDIA_MAX} files. ${files.length - Math.max(room, 0)} didn't fit: send them in another reply.`);
    }
    if (room <= 0) return;
    const next = [...pendingImages];
    for (const file of Array.from(files).slice(0, room)) {
      const validated = validateSupportMediaFile(file);
      if ("error" in validated) {
        setError(validated.error);
        continue;
      }
      if (validated.kind !== "image") {
        setError("Use the video or voice button for that file type.");
        continue;
      }
      next.push({
        key: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setPendingImages(next);
  }

  function addPendingVideo(file: File | undefined) {
    if (!file) return;
    const validated = validateSupportMediaFile(file);
    if ("error" in validated) {
      setError(validated.error);
      return;
    }
    if (validated.kind !== "video") {
      setError("Please choose a video file (MP4, WebM, or MOV).");
      return;
    }
    if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
    setPendingVideo({ file, url: URL.createObjectURL(file) });
  }

  // Declared after the reset-on-ticket-change effect so it wins when both run.
  const recordingKey = `admin:${reportId}`;
  useScreenRecordingFor(recordingKey, (file) => {
    setError(null);
    addPendingVideo(file);
    setComposerMode("reply");
    setComposerOpen(true);
  });

  function attachmentSlotsUsed() {
    return (
      pendingImages.length +
      pendingFiles.length +
      (pendingVideo ? 1 : 0) +
      (pendingVoice ? 1 : 0)
    );
  }

  function addPendingDocuments(files: FileList | File[] | null) {
    const room = SUPPORT_REPLY_MEDIA_MAX - attachmentSlotsUsed();
    const { accepted, error: fileError } = takeSupportDocuments(files, room);
    if (fileError) setError(fileError);
    else setError(null);
    if (accepted.length > 0) {
      setPendingFiles((current) => [...current, ...accepted]);
    }
  }

  /** Files dropped anywhere on the conversation go into a reply, sorted as if picked with each button. */
  function addDroppedFiles(files: File[]) {
    const { images, videos, audio, documents } = sortDroppedFiles(files);
    setError(null);
    setComposerMode("reply");
    setComposerOpen(true);
    if (images.length) addPendingImages(images);
    if (videos[0]) addPendingVideo(videos[0]);
    const voice = audio[0];
    if (voice) {
      setPendingVoice((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return voiceNoteFromFile(voice);
      });
    }
    if (documents.length) addPendingDocuments(documents);
  }

  async function sendReply() {
    const body = draft.trim();
    const authorId = sendAsId ?? userId;
    const hasMedia =
      pendingImages.length > 0 ||
      pendingFiles.length > 0 ||
      Boolean(pendingVoice) ||
      Boolean(pendingVideo);
    if ((!body && !hasMedia) || busy || !authorId) return;
    const targetId = await ensureReportId();
    if (!targetId) return;
    setBusyKind("send");
    setError(null);

    try {
      // Voice note or video first, then pictures and documents (WhatsApp sends them in this order).
      const uploaded: CommunityPostMediaItem[] = [];
      if (pendingVoice) {
        const up = await uploadSupportMediaFile(
          pendingSupportVoiceToFile(pendingVoice)
        );
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }
      if (pendingVideo) {
        const up = await uploadSupportMediaFile(pendingVideo.file);
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }
      for (const item of pendingImages) {
        const up = await uploadSupportMediaFile(item.file);
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }
      for (const item of pendingFiles) {
        const up = await uploadSupportMediaFile(item.file);
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }

      const replyBody = supportComposerFallbackBody({
        text: body,
        voice: Boolean(pendingVoice),
        video: Boolean(pendingVideo),
        imageCount: pendingImages.length,
        fileCount: pendingFiles.length,
      });

      const emailed = Boolean(canEmailNotify && emailNotify && replyBody);
      const { data, error: insertError } = await supabaseClient
        .from("community_feedback_replies")
        .insert({
          report_id: targetId,
          created_by: authorId,
          body: replyBody,
          media: uploaded.length > 0 ? uploaded : null,
          via_email: emailed,
          // Blueprint chat: on the page shown, or the latest one.
          ...(blueprint?.target ? { section_key: pageChatKey(blueprint.target.slug) } : {}),
        })
        .select(SUPPORT_REPLY_LIST_SELECT)
        .single();

      if (insertError) throw insertError;

      const reply = mapSupportReplyRow(data);
      setReplies((current) => [...current, reply]);
      typing.notifySent();
      setDraft("");
      void clearAdminReplyDraft(targetId);
      if (suggestion) {
        const suggestionId = suggestion.id;
        suggestionBodyRef.current = null;
        setSuggestion(null);
        const {
          data: { session },
        } = await supabaseClient.auth.getSession();
        if (session?.access_token) {
          // Saved beside the draft so we can see how much BCA changes over time.
          void fetch(
            `/api/admin/support/tickets/${encodeURIComponent(targetId)}/reply-suggestion`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({ action: "sent", suggestionId, replyId: reply.id }),
            }
          ).catch(() => null);
        }
      }
      clearPendingCommentImages(pendingImages);
      setPendingImages([]);
      setPendingFiles([]);
      revokePendingSupportVoice(pendingVoice);
      setPendingVoice(null);
      if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
      setPendingVideo(null);
      setComposerOpen(false);
      setComposerExpanded(false);
      setNotifyNote(null);

      const nextStatus = supportStatusAfterStaffReply(reportStatus);
      if (nextStatus) {
        const { error: statusError } = await supabaseClient
          .from("community_feedback_reports")
          .update({ status: nextStatus })
          .eq("id", targetId);
        if (statusError) {
          setError(statusError.message);
        }
      }
      // Refresh inbox sections (age bands / waiting-on-reply) after any reply.
      onStatusTouched?.();

      if (canEmailNotify && emailNotify && replyBody) {
        const {
          data: { session },
        } = await supabaseClient.auth.getSession();
        if (session?.access_token) {
          const notifyRes = await fetch(
            `/api/admin/support/tickets/${targetId}/notify-reply`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({ replyBody }),
            }
          );
          const notifyBody = (await notifyRes.json().catch(() => ({}))) as {
            error?: string;
            emailed?: string;
            sent?: boolean;
          };
          if (!notifyRes.ok) {
            setNotifyNote(
              notifyBody.error ||
                "Reply saved, but the email notification failed."
            );
          } else if (notifyBody.sent) {
            setNotifyNote(
              notifyBody.emailed
                ? `Email sent to ${notifyBody.emailed}.`
                : "Email sent."
            );
          } else {
            setNotifyNote(
              notifyBody.error
                ? `Reply saved, but the email could not be sent: ${notifyBody.error}`
                : notifyBody.emailed
                  ? `Email to ${notifyBody.emailed} will retry shortly.`
                  : "Email notification queued."
            );
          }
          const emailFailed =
            !notifyRes.ok || Boolean(notifyBody.error && !notifyBody.sent);
          if (emailFailed) {
            await supabaseClient
              .from("community_feedback_replies")
              .update({ via_email: false })
              .eq("id", reply.id)
              .eq("report_id", targetId);
            setReplies((current) =>
              current.map((row) =>
                row.id === reply.id ? { ...row, via_email: false } : row
              )
            );
          }
        }
      }
      if (whatsAppNotify && whatsAppRoute?.available) {
        const {
          data: { session },
        } = await supabaseClient.auth.getSession();
        if (session?.access_token) {
          const waRes = await fetch(
            `/api/admin/support/tickets/${targetId}/whatsapp-send`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({ replyId: reply.id }),
            }
          ).catch(() => null);
          const waBody = (await waRes?.json().catch(() => ({}))) as {
            error?: string;
            from?: string;
          };
          if (waRes?.ok) {
            const waNote = `Sent on WhatsApp from ${waBody.from || whatsAppRoute.from}'s phone.`;
            setNotifyNote((prev) => (prev ? `${prev} ${waNote}` : waNote));
            // The chat is on WhatsApp now: later replies need no "About…" line.
            setWhatsAppRoute((prev) => (prev ? { ...prev, lead: null } : prev));
            setReplies((current) =>
              current.map((row) =>
                row.id === reply.id
                  ? { ...row, via_whatsapp: true, whatsapp_with: waBody.from || whatsAppRoute.from || null }
                  : row
              )
            );
          } else {
            const waNote = `WhatsApp did not send: ${waBody.error || "try again."}`;
            setNotifyNote((prev) => (prev ? `${prev} ${waNote}` : `Reply saved, but ${waNote}`));
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reply.");
    } finally {
      setBusyKind(null);
    }
  }

  async function scheduleReply(iso: string) {
    const body = draft.trim();
    const authorId = sendAsId ?? userId;
    const hasMedia =
      pendingImages.length > 0 ||
      pendingFiles.length > 0 ||
      Boolean(pendingVoice) ||
      Boolean(pendingVideo);
    if ((!body && !hasMedia) || busy || !authorId) return;
    const targetId = await ensureReportId();
    if (!targetId) return;

    let when: Date;
    try {
      when = assertFutureSchedule(iso);
    } catch (err) {
      setScheduleError(
        err instanceof Error ? err.message : "Invalid schedule time."
      );
      return;
    }
    setScheduleError(null);

    setBusyKind("schedule");
    setError(null);
    try {
      const uploaded: CommunityPostMediaItem[] = [];
      for (const item of pendingImages) {
        const up = await uploadSupportMediaFile(item.file);
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }
      for (const item of pendingFiles) {
        const up = await uploadSupportMediaFile(item.file);
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }
      if (pendingVoice) {
        const up = await uploadSupportMediaFile(
          pendingSupportVoiceToFile(pendingVoice)
        );
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }
      if (pendingVideo) {
        const up = await uploadSupportMediaFile(pendingVideo.file);
        if ("error" in up) throw new Error(up.error);
        uploaded.push(up.media);
      }

      const replyBody = supportComposerFallbackBody({
        text: body,
        voice: Boolean(pendingVoice),
        video: Boolean(pendingVideo),
        imageCount: pendingImages.length,
        fileCount: pendingFiles.length,
      });
      const willEmail = Boolean(canEmailNotify && emailNotify && replyBody);

      const { data, error: insertError } = await supabaseClient
        .from("support_scheduled_replies")
        .insert({
          report_id: targetId,
          created_by: authorId,
          body: replyBody,
          media: uploaded.length > 0 ? uploaded : null,
          email_notify: willEmail,
          whatsapp_notify: whatsAppNotify && Boolean(whatsAppRoute?.available),
          scheduled_for: when.toISOString(),
          status: "scheduled",
        })
        .select(SCHEDULED_REPLY_SELECT)
        .single();

      if (insertError) throw insertError;

      setScheduledReplies((current) =>
        [...current, mapScheduledReply(data)].sort((a, b) =>
          a.scheduled_for.localeCompare(b.scheduled_for)
        )
      );
      setDraft("");
      void clearAdminReplyDraft(targetId);
      clearPendingCommentImages(pendingImages);
      setPendingImages([]);
      setPendingFiles([]);
      revokePendingSupportVoice(pendingVoice);
      setPendingVoice(null);
      if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
      setPendingVideo(null);
      setRescheduleId(null);
      setScheduleOpen(false);
      setComposerOpen(false);
      setComposerExpanded(false);
      setNotifyNote(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not schedule the reply.";
      setScheduleError(message);
      setError(message);
    } finally {
      setBusyKind(null);
    }
  }

  async function updateScheduledReply(
    id: string,
    body: string,
    channels: { emailNotify: boolean; whatsappNotify: boolean }
  ) {
    const { data, error: updateError } = await supabaseClient
      .from("support_scheduled_replies")
      .update({
        body,
        email_notify: channels.emailNotify,
        whatsapp_notify: channels.whatsappNotify,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("report_id", reportId)
      .in("status", ["scheduled", "failed"])
      .select(SCHEDULED_REPLY_SELECT)
      .single();
    if (updateError) throw updateError;
    const next = mapScheduledReply(data);
    setScheduledReplies((current) =>
      current.map((row) => (row.id === id ? next : row))
    );
  }

  async function rescheduleReply(id: string, iso: string) {
    let when: Date;
    try {
      when = assertFutureSchedule(iso);
    } catch (err) {
      setScheduleError(
        err instanceof Error ? err.message : "Invalid schedule time."
      );
      return;
    }
    setScheduleError(null);
    setBusyKind("schedule");
    const { data, error: updateError } = await supabaseClient
      .from("support_scheduled_replies")
      .update({
        scheduled_for: when.toISOString(),
        status: "scheduled",
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("report_id", reportId)
      .in("status", ["scheduled", "failed"])
      .select(SCHEDULED_REPLY_SELECT)
      .single();
    setBusyKind(null);
    if (updateError) {
      setScheduleError(updateError.message);
      return;
    }
    const next = mapScheduledReply(data);
    setScheduledReplies((current) =>
      current
        .map((row) => (row.id === id ? next : row))
        .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for))
    );
    setRescheduleId(null);
    setScheduleOpen(false);
  }

  async function cancelScheduledReply(id: string) {
    setCancellingScheduleId(id);
    setError(null);
    const { error: updateError } = await supabaseClient
      .from("support_scheduled_replies")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("report_id", reportId)
      .in("status", ["scheduled", "failed"]);
    setCancellingScheduleId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setScheduledReplies((current) => current.filter((row) => row.id !== id));
  }

  function clearNoteExtras() {
    revokePendingSupportVoice(noteVoice);
    setNoteVoice(null);
    setNoteEmail(false);
    setNoteWhatsApp(false);
  }

  // Who an internal note also goes to: whoever is @mentioned, or the other one of Pam and Zander.
  const noteMentioned = extractMentionUserIds(noteDraft);
  const notePeople = sendAsPeople.filter((p) => p.id !== userId && noteMentioned.includes(p.id));
  const noteOthers = sendAsPeople.filter((p) => p.id !== userId && isSupportAssignable(p));
  const noteDefault = notePeople.length === 0 && noteOthers.length === 1 ? noteOthers[0]! : null;
  const noteTo = noteDefault ? [noteDefault] : notePeople;
  const noteToNames = noteTo
    .map((p) => p.first_name?.trim() || assigneeDisplayName(p))
    .join(" and ");

  async function sendInternalNote() {
    const typed = noteDraft.trim();
    if ((!typed && !noteVoice) || busy || !userId) return;
    const channels = noteTo.length
      ? [...(noteWhatsApp ? ["whatsapp"] : []), ...(noteEmail ? ["email"] : [])]
      : [];
    const targetId = await ensureReportId();
    if (!targetId) return;
    setBusyKind("note");
    setError(null);
    try {
      const media: CommunityPostMediaItem[] = [];
      if (noteVoice) {
        const up = await uploadSupportMediaFile(pendingSupportVoiceToFile(noteVoice));
        if ("error" in up) throw new Error(up.error);
        media.push(up.media);
      }
      // Sent to someone without an @: add it, so the note shows who it's for and lands in their list.
      const to =
        channels.length && noteDefault
          ? `[@${assigneeDisplayName(noteDefault)}](mention:${noteDefault.id})`
          : "";
      const body =
        [to, typed].filter(Boolean).join(" ") || supportComposerFallbackBody({ text: "", voice: true });
      const { note, error: insertError } = await insertSupportInternalNote({
        reportId: targetId,
        createdBy: userId,
        body,
        media,
      });
      if (insertError || !note) throw new Error(insertError || "Could not save note.");
      setInternalNotes((current) => [...current, note]);
      setNoteDraft("");
      clearNoteExtras();
      setComposerOpen(false);
      setComposerExpanded(false);
      setNotifyNote(null);
      notifySupportCountsChanged();
      onInternalNoteSaved?.();
      if (channels.length) await sendNoteToStaff(targetId, note.id, channels);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setBusyKind(null);
    }
  }

  /** The note is saved by now, so a failed send only says so. */
  async function sendNoteToStaff(targetId: string, noteId: string, channels: string[]) {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    const res = await fetch(`/api/admin/support/tickets/${encodeURIComponent(targetId)}/note-send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ noteId, channels }),
    }).catch(() => null);
    const data = ((await res?.json().catch(() => null)) ?? {}) as {
      whatsappTo?: string[];
      emailedTo?: string[];
      errors?: string[];
      error?: string;
    };
    if (reportIdRef.current !== targetId) return;
    if (!res?.ok) {
      setError(`Note saved, but it didn't send: ${data.error || "try again."}`);
      return;
    }
    setInternalNotes((current) =>
      current.map((n) =>
        n.id === noteId ? { ...n, whatsapp_to: data.whatsappTo ?? [], emailed_to: data.emailedTo ?? [] } : n
      )
    );
    if (data.errors?.length) setError(`Note saved. ${data.errors.join(" ")}`);
  }

  async function saveTask(body: string, dueOn: string) {
    if (busy || !userId) return;
    const targetId = await ensureReportId();
    if (!targetId) return;
    setBusyKind("note");
    setError(null);
    try {
      await addSupportTask({ reportId: targetId, createdBy: userId, body, dueOn });
      setTasksVersion((n) => n + 1);
      setComposerMode("reply");
      setComposerOpen(false);
      setComposerExpanded(false);
      onTasksChanged?.();
    } catch {
      setError("Could not save the task. Try again.");
    } finally {
      setBusyKind(null);
    }
  }

  function submitComposer() {
    if (composerMode === "note") {
      void sendInternalNote();
      return;
    }
    void sendReply();
  }

  const canSend =
    composerMode === "note"
      ? Boolean(noteDraft.trim() || noteVoice)
      : Boolean(
          draft.trim() ||
            pendingImages.length > 0 ||
            pendingFiles.length > 0 ||
            pendingVoice ||
            pendingVideo
        );

  const modeToggle = (
    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
      <button
        type="button"
        onClick={() => switchComposerMode("reply")}
        className={`rounded-md px-2.5 py-1 ${
          composerMode === "reply"
            ? "bg-sky-700 text-white shadow-sm"
            : "text-slate-500 hover:text-slate-800"
        }`}
      >
        Reply
      </button>
      <button
        type="button"
        onClick={() => switchComposerMode("note")}
        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
          composerMode === "note"
            ? "bg-amber-50 text-amber-900 shadow-sm ring-1 ring-amber-200/80"
            : "text-slate-500 hover:text-slate-800"
        }`}
      >
        <Eye className="h-3 w-3" strokeWidth={2} aria-hidden />
        Internal note
      </button>
      {variant === "inbox" ? (
        <button
          type="button"
          onClick={() => switchComposerMode("task")}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
            composerMode === "task" ? "bg-sky-700 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <CircleCheck className="h-3 w-3" strokeWidth={2} aria-hidden />
          Task
        </button>
      ) : null}
    </div>
  );

  const activeSendAsLabel = activeSendAs
    ? supportAuthorShortName({
        id: activeSendAs.id,
        full_name: activeSendAs.full_name,
        first_name: activeSendAs.first_name,
        last_name: activeSendAs.last_name,
        avatar_url: activeSendAs.avatar_url,
        role: activeSendAs.role ?? "admin",
      })
    : "Send as";

  const sendAsSelect =
    sendAsPeople.length > 0 ? (
      <label className="inline-flex items-center gap-2 text-xs text-slate-600">
        <select
          value={activeSendAs?.id ?? ""}
          onChange={(e) => setSendAsId(e.target.value)}
          className={fieldClass("select", "small", "w-auto! max-w-[10rem] [color-scheme:light]")}
          aria-label="Send as"
        >
          {sendAsPeople.map((person) => (
            <option key={person.id} value={person.id}>
              {supportAuthorShortName({
                id: person.id,
                full_name: person.full_name,
                first_name: person.first_name,
                last_name: person.last_name,
                avatar_url: person.avatar_url,
                role: person.role ?? "admin",
              })}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  // Also send by email or WhatsApp: click to turn on, click again to turn off.
  const alsoViaButtons: Array<{
    id: "email" | "whatsapp";
    icon: ReactNode;
    enabled: boolean;
    title: string;
  }> = [
    {
      id: "email",
      icon: <Mail className="h-3.5 w-3.5" aria-hidden />,
      enabled: canEmailNotify,
      title: canEmailNotify ? "Also send by email" : "No email for this chat",
    },
    {
      id: "whatsapp",
      icon: <WhatsAppIcon className="h-3.5 w-3.5" />,
      enabled: Boolean(whatsAppRoute?.available),
      title: whatsAppRoute?.available
        ? `Also send on WhatsApp from ${whatsAppRoute.from}'s phone`
        : whatsAppRoute?.reason || "WhatsApp is not linked",
    },
  ];
  const notifyToggle =
    canEmailNotify || whatsAppRoute?.available ? (
      <div className="inline-flex items-center gap-1" role="group" aria-label="Also send">
        {alsoViaButtons.map((option) => {
          const active = option.id === "email" ? emailNotify : whatsAppNotify;
          const setActive = option.id === "email" ? setEmailNotify : setWhatsAppNotify;
          const label = active ? `${option.title} (on, click to turn off)` : option.title;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              aria-label={label}
              title={label}
              disabled={!option.enabled}
              onClick={() => setActive(!active)}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                active && option.id === "whatsapp"
                  ? "border-[#25D366] bg-[#25D366] text-white"
                  : active
                  ? "border-sky-600 bg-sky-600 text-white"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700"
              }`}
            >
              {option.icon}
            </button>
          );
        })}
      </div>
    ) : null;

  // The same two buttons on an internal note, but they only ever go to BCA.
  const noteSendToggle = (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Also send this note">
      {(["email", "whatsapp"] as const).map((id) => {
        const active = noteTo.length > 0 && (id === "email" ? noteEmail : noteWhatsApp);
        const setActive = id === "email" ? setNoteEmail : setNoteWhatsApp;
        const label = !noteTo.length
          ? "Type @ to choose who gets it"
          : `${id === "email" ? "Also email" : "Also WhatsApp"} ${noteToNames}, not the coach${active ? " (on, click to turn off)" : ""}`;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            aria-label={label}
            title={label}
            disabled={busy || !noteTo.length}
            onClick={() => setActive(!active)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
              active && id === "whatsapp"
                ? "border-[#25D366] bg-[#25D366] text-white"
                : active
                  ? "border-sky-600 bg-sky-600 text-white"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700"
            }`}
          >
            {id === "email" ? <Mail className="h-3.5 w-3.5" aria-hidden /> : <WhatsAppIcon className="h-3.5 w-3.5" />}
          </button>
        );
      })}
    </div>
  );

  const sendAsPicker =
    sendAsPeople.length > 0 ? (
      <div className="relative" ref={sendAsMenuRef}>
        <button
          type="button"
          aria-label={`Send as ${activeSendAsLabel}`}
          aria-expanded={sendAsMenuOpen}
          onClick={() => setSendAsMenuOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          {activeSendAs ? (
            <SupportChatAvatar
              name={assigneeDisplayName(activeSendAs)}
              avatarUrl={activeSendAs.avatar_url}
              tone="sky"
              size="xs"
            />
          ) : null}
          <span>{activeSendAsLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={2} />
        </button>
        {sendAsMenuOpen ? (
          <div
            role="menu"
            className="absolute left-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10"
          >
            {sendAsPeople.map((person) => {
              const label = supportAuthorShortName({
                id: person.id,
                full_name: person.full_name,
                first_name: person.first_name,
                last_name: person.last_name,
                avatar_url: person.avatar_url,
                role: person.role ?? "admin",
              });
              const active = person.id === activeSendAs?.id;
              return (
                <button
                  key={person.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSendAsId(person.id);
                    setSendAsMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${
                    active
                      ? "bg-sky-50 font-medium text-sky-800"
                      : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <SupportChatAvatar
                    name={assigneeDisplayName(person)}
                    avatarUrl={person.avatar_url}
                    tone="sky"
                    size="xs"
                  />
                  <span className="min-w-0 flex-1">{label}</span>
                  {active ? (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-sky-600"
                      strokeWidth={2.5}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    ) : null;

  const showDraftBadge =
    composerMode === "reply" && Boolean(suggestion) && !suggestion?.redrafted && Boolean(draft.trim());

  const composer = inbox ? (
    <div
      className={`relative flex flex-col ${
        messageLayout === "slack"
          ? "bg-white [&>*]:w-full [&>*]:max-w-2xl"
          : messageLayout === "cards"
            ? "bp-chat-foot support-reply-foot"
            : "border-t border-slate-200 bg-white"
      } ${composerOpen && composerExpanded ? "min-h-0 flex-1" : "shrink-0"}`}
    >
      {reportStatus === "resolved" && composerOpen && composerMode === "reply" ? (
        <p className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          This ticket is resolved — sending a message will reopen it.
        </p>
      ) : null}
      {composerOpen && composerMode === "note" ? (
        <p className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          Internal only — coaches cannot see this note.
        </p>
      ) : null}
      {blueprint?.target && composerMode === "reply" ? (
        <p className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-xs text-slate-500">
          <span>
            Replying on: <span className="font-medium text-slate-800">{blueprint.target.label}</span>
          </span>
          <a
            href={blueprint.target.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-sky-700 hover:underline"
          >
            Open page
          </a>
        </p>
      ) : null}
      {!composerOpen ? (
        <div className="px-3 py-2.5">
          <div
            className={`flex overflow-hidden rounded-xl bg-white ${
              messageLayout === "cards"
                ? "shadow-[0_1px_2px_rgba(5,30,54,0.06),0_6px_18px_-8px_rgba(5,30,54,0.18)]"
                : "border border-slate-200"
            }`}
          >
            {sendAsPeople.length > 0 ? (
              <div className="relative shrink-0" ref={sendAsMenuRef}>
                <button
                  type="button"
                  aria-label={`Send as ${activeSendAsLabel}`}
                  aria-expanded={sendAsMenuOpen}
                  onClick={() => setSendAsMenuOpen((v) => !v)}
                  className="flex h-full items-center gap-1.5 border-r border-slate-200 px-2.5 py-2 hover:bg-slate-50"
                >
                  {activeSendAs ? (
                    <SupportChatAvatar
                      name={assigneeDisplayName(activeSendAs)}
                      avatarUrl={activeSendAs.avatar_url}
                      tone="sky"
                      size="xs"
                    />
                  ) : null}
                  <ChevronDown
                    className="h-3.5 w-3.5 text-slate-400"
                    strokeWidth={2}
                  />
                </button>
                {sendAsMenuOpen ? (
                  <div
                    role="menu"
                    className="absolute bottom-full left-0 z-30 mb-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10"
                  >
                    {sendAsPeople.map((person) => {
                      const label = supportAuthorShortName({
                        id: person.id,
                        full_name: person.full_name,
                        first_name: person.first_name,
                        last_name: person.last_name,
                        avatar_url: person.avatar_url,
                        role: person.role ?? "admin",
                      });
                      const active = person.id === activeSendAs?.id;
                      return (
                        <button
                          key={person.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSendAsId(person.id);
                            setSendAsMenuOpen(false);
                            switchComposerMode("reply");
                            setComposerOpen(true);
                          }}
                          className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${
                            active
                              ? "bg-sky-50 font-medium text-sky-800"
                              : "text-slate-800 hover:bg-slate-50"
                          }`}
                        >
                          <SupportChatAvatar
                            name={assigneeDisplayName(person)}
                            avatarUrl={person.avatar_url}
                            tone="sky"
                            size="xs"
                          />
                          <span className="min-w-0 flex-1">{label}</span>
                          {active ? (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-sky-600"
                              strokeWidth={2.5}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => {
                switchComposerMode("reply");
                setComposerOpen(true);
                setSendAsMenuOpen(false);
              }}
              className={`min-w-0 flex-1 truncate px-3 py-2 text-left text-sm hover:bg-slate-50 ${draft.trim() ? "text-slate-700" : "text-slate-400"}`}
            >
              {draft.trim() ? `Draft: ${draft.trim()}` : "Type a message"}
            </button>
            <button
              type="button"
              title="Add internal note"
              onClick={() => {
                switchComposerMode("note");
                setComposerOpen(true);
                setSendAsMenuOpen(false);
              }}
              className="flex shrink-0 items-center justify-center border-l border-slate-200 px-3 py-2 text-amber-700 hover:bg-amber-50"
              aria-label="Add internal note"
            >
              <Eye className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              title="Add a task"
              onClick={() => {
                switchComposerMode("task");
                setComposerOpen(true);
                setSendAsMenuOpen(false);
              }}
              className="flex shrink-0 items-center justify-center border-l border-slate-200 px-3 py-2 text-slate-500 hover:bg-slate-50"
              aria-label="Add a task"
            >
              <CircleCheck className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => {
                switchComposerMode("reply");
                setComposerOpen(true);
                setSendAsMenuOpen(false);
              }}
              className="flex shrink-0 items-center justify-center border-l border-slate-200 px-3 py-2 text-sky-600 hover:bg-sky-50"
              aria-label="Compose"
            >
              <Send className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`flex min-h-0 flex-col ${
            composerExpanded ? "h-full flex-1" : ""
          }`}
        >
          <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {modeToggle}
              {composerMode === "reply" ? sendAsPicker : null}
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                title="Minimize"
                onClick={minimizeComposer}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
              >
                <Minus className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                title={
                  composerExpanded ? "Shrink composer" : "Expand composer"
                }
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
          </div>

          {composerMode === "task" ? (
            <div className="p-3">
              <SupportTaskComposer key={reportId} busy={busy} onSave={(body, dueOn) => void saveTask(body, dueOn)} />
              {error ? <p className="mt-2 text-xs text-rose-600">{error}</p> : null}
            </div>
          ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
            {composerMode === "reply" && pendingImages.length > 0 ? (
              <CommentImagePreviews
                pending={pendingImages}
                onChange={setPendingImages}
                disabled={busy}
              />
            ) : null}

            {composerMode === "reply" && pendingFiles.length > 0 ? (
              <SupportPendingDocuments
                files={pendingFiles}
                disabled={busy}
                onRemove={(key) =>
                  setPendingFiles((current) => current.filter((item) => item.key !== key))
                }
              />
            ) : null}

            {composerMode === "reply" && pendingVideo ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                <PreviewableMedia
                  url={pendingVideo.url}
                  kind="video"
                  mediaClassName="h-14 w-20 rounded object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-xs text-slate-700">
                  {pendingVideo.file.name}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    URL.revokeObjectURL(pendingVideo.url);
                    setPendingVideo(null);
                  }}
                  className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-700"
                  aria-label="Remove video"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <div
              className={`relative flex min-h-0 flex-col overflow-hidden rounded-xl border bg-white focus-within:border-sky-400 ${
                composerMode === "note"
                  ? "border-amber-300 focus-within:border-amber-500"
                  : "border-slate-200"
              } ${composerExpanded ? "flex-1" : ""}`}
            >
              {composerMode === "note" ? (
                <MentionTextarea
                  value={noteDraft}
                  onChange={setNoteDraft}
                  disabled={busy}
                  rows={composerExpanded ? 12 : 4}
                  placeholder="Add an internal note… Type @ to mention Pam or Zander"
                  allowBroadcastMentions={false}
                  className="min-h-[5.5rem] w-full resize-none border-0 bg-transparent px-3 py-2.5 text-sm leading-normal text-slate-900 outline-none placeholder:text-slate-400"
                />
              ) : (
                <>
                {/* First WhatsApp reply on an app or email chat: the line it starts with. */}
                {whatsAppNotify && whatsAppRoute?.available && whatsAppRoute.lead ? (
                  <p
                    className={`px-3 pt-2.5 text-xs text-slate-400 ${showDraftBadge ? "pr-28" : "pr-12"}`}
                    title="Added at the top on WhatsApp only, so the coach knows what it's about"
                  >
                    <span className="font-medium text-slate-500">Starts with: </span>
                    <span className="font-semibold text-slate-500">{whatsAppRoute.lead.replace(/^\*|\*$/g, "")}</span>
                  </p>
                ) : null}
                <PageLinkTextarea
                  textareaRef={replyTextareaRef}
                  rows={composerExpanded ? undefined : 4}
                  value={draft}
                  onValueChange={setDraft}
                  // Return is a new line; ⌘ or Ctrl + Return sends, as in the coach's chat.
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void sendReply();
                    }
                  }}
                  autoFocus
                  placeholder="Write a message, type @@ to link a page, or jot notes and tap Ava to draft it..."
                  className={`min-h-[5.5rem] w-full resize-none border-0 bg-transparent px-3 py-2.5 pb-10 text-sm leading-normal text-slate-900 outline-none placeholder:text-slate-400 ${
                    showDraftBadge ? "pr-28" : "pr-12"
                  } ${composerExpanded ? "min-h-0 flex-1" : ""}`}
                />
                </>
              )}
              {/* Ava's draft: how sure she is, top right; why on hover (11 Nov). */}
              {showDraftBadge && suggestion ? (
                <div className="absolute right-2 top-2 flex items-center gap-1">
                  <span
                    title={`Ava's draft. ${suggestion.reason}`}
                    className={`cursor-help ${badgeClass(
                      suggestion.confidence === "high"
                        ? "green"
                        : suggestion.confidence === "medium"
                          ? "amber"
                          : "red"
                    )}`}
                  >
                    {suggestion.confidence === "high"
                      ? "High"
                      : suggestion.confidence === "medium"
                        ? "Medium"
                        : "Low"}
                  </span>
                  <button
                    type="button"
                    onClick={() => void dismissSuggestion()}
                    aria-label="Clear Ava's draft"
                    title="Clear Ava's draft"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              ) : null}
              {composerMode === "reply" ? (
                <ReplyCopilotButton
                  loading={copilotLoading}
                  disabled={busy}
                  onClick={() => void suggestReply()}
                />
              ) : null}
            </div>
            {composerMode === "reply" && copilotError ? (
              <p className="shrink-0 text-xs text-rose-600">{copilotError}</p>
            ) : null}

            {composerMode === "note" ? (
              // Its own key: without it, switching to Reply mid-recording would carry the recording over.
              <SupportVoiceRecorder
                key="note-voice"
                pending={noteVoice}
                onChange={(next) =>
                  setNoteVoice((prev) => {
                    if (prev?.url && prev.url !== next?.url) URL.revokeObjectURL(prev.url);
                    return next;
                  })
                }
                disabled={busy}
                onError={setError}
                toolbar={(micButton) => (
                  <div className="flex shrink-0 items-center justify-between gap-2 max-sm:flex-wrap">
                    {micButton}
                    <div className="flex min-w-0 items-center gap-3 max-sm:ml-auto">
                      {noteSendToggle}
                      <button
                        type="button"
                        disabled={busy || !canSend}
                        onClick={() => void sendInternalNote()}
                        className="shrink-0 rounded-md bg-amber-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-50"
                      >
                        {noteTo.length && (noteWhatsApp || noteEmail)
                          ? busy
                            ? "Sending…"
                            : `Send to ${noteToNames}`
                          : busy
                            ? "Saving…"
                            : "Save note"}
                      </button>
                    </div>
                  </div>
                )}
              />
            ) : (
            <SupportVoiceRecorder
              key="reply-voice"
              pending={pendingVoice}
              onChange={(note) => {
                setPendingVoice((prev) => {
                  if (prev?.url && prev.url !== note?.url) {
                    URL.revokeObjectURL(prev.url);
                  }
                  return note;
                });
              }}
              disabled={busy}
              onError={setError}
              onInteract={() => setComposerOpen(true)}
              toolbar={(micButton) => (
                <div className="flex shrink-0 items-center justify-between gap-2 max-sm:flex-wrap">
                  <div className="flex items-center gap-0.5">
                    <div className="relative" ref={templatesWrapRef}>
                      <button
                        type="button"
                        title="Support templates"
                        disabled={busy}
                        aria-expanded={templatesOpen}
                        onClick={() => {
                          setTemplatesOpen((v) => !v);
                          setEmojiOpen(false);
                        }}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                      >
                        <FileText className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      {templatesOpen ? (
                        <div
                          role="menu"
                          className="absolute bottom-full left-0 z-40 mb-2 min-w-[14rem] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg shadow-slate-900/10"
                        >
                          <p className="px-2.5 py-1.5 text-kicker font-semibold uppercase text-slate-400">
                            Templates
                          </p>
                          {sendAsHost ? (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={() => insertBookCallMessage(sendAsHost)}
                              className="flex w-full flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 disabled:opacity-40"
                            >
                              <span className="text-sm font-medium text-slate-900">
                                Book a call with me
                              </span>
                              <span className="text-xs text-slate-500">
                                Full message from {sendAsHost.displayName}
                              </span>
                            </button>
                          ) : null}
                          {SUPPORT_CALL_HOSTS.map((host) => (
                            <button
                              key={host.slug}
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={() =>
                                insertSupportCallTemplate(host.slug)
                              }
                              className="flex w-full flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 disabled:opacity-40"
                            >
                              <span className="text-sm font-medium text-slate-900">
                                Book a support call
                              </span>
                              <span className="text-xs text-slate-500">
                                Link to {host.displayName}&apos;s calendar
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      title="Bold"
                      disabled={busy}
                      onClick={insertBoldMarkdown}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                    >
                      <Bold className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      title="Add link"
                      disabled={busy}
                      onClick={insertLinkMarkdown}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                    >
                      <LinkIcon className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      disabled={
                        busy ||
                        attachmentSlotsUsed() >= SUPPORT_REPLY_MEDIA_MAX
                      }
                      onChange={(e) => {
                        addPendingImages(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      title="Add image"
                      disabled={
                        busy ||
                        attachmentSlotsUsed() >= SUPPORT_REPLY_MEDIA_MAX
                      }
                      onClick={() => imageInputRef.current?.click()}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                    >
                      <ImageIcon className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.mov"
                      className="hidden"
                      disabled={busy || Boolean(pendingVideo)}
                      onChange={(e) => {
                        addPendingVideo(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      title="Attach video"
                      disabled={busy || Boolean(pendingVideo)}
                      onClick={() => videoInputRef.current?.click()}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                    >
                      <Video className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <ScreenRecordButton
                      target={{ key: recordingKey, label: "the ticket" }}
                      disabled={busy}
                    />
                    <SupportDocumentAttachButton
                      disabled={busy || attachmentSlotsUsed() >= SUPPORT_REPLY_MEDIA_MAX}
                      onPick={addPendingDocuments}
                    />
                    {micButton}
                    <div className="relative" ref={emojiWrapRef}>
                      <button
                        type="button"
                        title="Emoji"
                        onClick={() => {
                          setEmojiOpen((v) => !v);
                          setTemplatesOpen(false);
                        }}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        <Smile className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      {emojiOpen ? (
                        <div className="absolute bottom-full left-0 z-40 mb-2">
                          <EmojiPicker
                            onEmojiClick={(emojiData) => {
                              insertEmojiAtCursor(emojiData.emoji);
                              setEmojiOpen(false);
                            }}
                            width={320}
                            height={360}
                            previewConfig={{ showPreview: false }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex min-w-0 items-center gap-3 max-sm:ml-auto">
                    {notifyToggle}
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        disabled={busy || !canSend}
                        onClick={() => void sendReply()}
                        className="rounded-l-md bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        {busyKind === "schedule"
                          ? "Scheduling…"
                          : busyKind === "send"
                            ? "Sending…"
                            : "Send"}
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canSend}
                        onClick={() => {
                          setScheduleError(null);
                          setScheduleOpen(true);
                        }}
                        aria-label="Schedule send"
                        title="Schedule send"
                        className="rounded-r-md border-l border-sky-500 bg-sky-600 px-2 py-1.5 text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            />
            )}

            {notifyNote ? (
              <p className="text-xs text-slate-600">{notifyNote}</p>
            ) : null}
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
          </div>
          )}
        </div>
      )}
      {!composerOpen && (error || notifyNote) ? (
        <div className="space-y-1 px-3 pb-2">
          {notifyNote ? (
            <p className="text-xs text-slate-600">{notifyNote}</p>
          ) : null}
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
        </div>
      ) : null}
    </div>
  ) : (
    <div className="mt-3 space-y-2">
      {modeToggle}
      {composerMode === "note" ? (
        <>
          <p className="text-caption text-amber-800">
            Internal only — coaches cannot see this note.
          </p>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <MentionTextarea
                value={noteDraft}
                onChange={setNoteDraft}
                disabled={busy}
                rows={2}
                placeholder="Add an internal note… Type @ to mention Pam or Zander"
                allowBroadcastMentions={false}
                className="min-h-[2.5rem] w-full resize-none rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
            <button
              type="button"
              disabled={busy || !canSend}
              onClick={() => void sendInternalNote()}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-amber-700 px-3 text-xs font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              aria-label="Save internal note"
            >
              Save note
            </button>
          </div>
        </>
      ) : (
        <>
          {reportStatus === "resolved" ? (
            <p className="text-caption text-slate-500">
              This ticket is resolved — sending a reply will reopen it.
            </p>
          ) : null}
          <CommentImagePreviews
            pending={pendingImages}
            onChange={setPendingImages}
            disabled={busy}
          />
          <SupportPendingDocuments
            files={pendingFiles}
            disabled={busy}
            onRemove={(key) =>
              setPendingFiles((current) => current.filter((item) => item.key !== key))
            }
          />
          <div className="flex flex-wrap items-center gap-3">
            {sendAsSelect}
            {notifyToggle}
          </div>
          <div className="flex items-end gap-2">
            <PageLinkTextarea
              rows={2}
              value={draft}
              onValueChange={setDraft}
              placeholder="Reply to the coach…"
              className="min-h-[2.5rem] flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
            <CommentAttachButton
              pending={pendingImages}
              onChange={setPendingImages}
              disabled={busy}
              onError={setError}
              size="sm"
            />
            <SupportDocumentAttachButton
              disabled={busy || attachmentSlotsUsed() >= SUPPORT_REPLY_MEDIA_MAX}
              onPick={addPendingDocuments}
            />
            <div className="flex shrink-0">
              <button
                type="button"
                disabled={busy || !canSend}
                onClick={() => void sendReply()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-l-lg bg-sky-700 text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                aria-label="Send reply"
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy || !canSend}
                onClick={() => {
                  setScheduleError(null);
                  setScheduleOpen(true);
                }}
                aria-label="Schedule send"
                title="Schedule send"
                className="inline-flex h-9 w-8 items-center justify-center rounded-r-lg border-l border-sky-600 bg-sky-700 text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </div>
          {notifyNote ? (
            <p className="text-caption text-slate-600">{notifyNote}</p>
          ) : null}
        </>
      )}
    </div>
  );

  const scheduledBubbles =
    scheduledReplies.length > 0 ? (
      <div className={messageLayout === "cards" ? "mt-1 space-y-1" : "mt-3 space-y-3"}>
        {scheduledReplies.map((row) => (
          <ScheduledSupportBubble
            key={row.id}
            id={row.id}
            body={row.body}
            media={row.media}
            scheduledFor={row.scheduled_for}
            status={row.status}
            lastError={row.last_error}
            emailNotify={row.email_notify}
            whatsappNotify={row.whatsapp_notify}
            canEmail={canEmailNotify}
            whatsAppFrom={whatsAppRoute?.available ? whatsAppRoute.from ?? null : null}
            whatsAppOffReason={whatsAppRoute?.reason}
            author={row.author}
            layout={messageLayout}
            busy={cancellingScheduleId === row.id || busyKind === "schedule"}
            onSave={updateScheduledReply}
            onReschedule={(id) => {
              setScheduleError(null);
              setRescheduleId(id);
              setScheduleOpen(true);
            }}
            onDelete={cancelScheduledReply}
          />
        ))}
      </div>
    ) : null;

  const scheduleModal = (
    <ScheduleMessageModal
      open={scheduleOpen}
      onClose={() => {
        if (busyKind === "schedule") return;
        setScheduleOpen(false);
        setRescheduleId(null);
      }}
      onSchedule={(iso) =>
        void (rescheduleId
          ? rescheduleReply(rescheduleId, iso)
          : scheduleReply(iso))
      }
      busy={busyKind === "schedule"}
      initialIso={
        rescheduleId
          ? scheduledReplies.find((row) => row.id === rescheduleId)
              ?.scheduled_for
          : null
      }
      title={rescheduleId ? "Change send time" : "Schedule this reply"}
      confirmLabel={rescheduleId ? "Save time" : "Schedule send"}
      error={scheduleError}
    />
  );

  if (inbox) {
    // The same chip colours and circle as the launch jobs (11 Nov).
    const statusStyles = Object.fromEntries(
      (Object.keys(SUPPORT_STATUS_JOB) as SupportTicketStatus[]).map((st) => {
        const job = SUPPORT_STATUS_JOB[st];
        return [
          st,
          {
            trigger: `${JOB_STATUS_META[job].chip} ring-black/5`,
            option: `${JOB_STATUS_META[job].chip} hover:brightness-95`,
            icon: <JobStatusCircle status={job} audience="admin" />,
          },
        ];
      })
    ) as Record<SupportTicketStatus, { trigger: string; option: string; icon: ReactNode }>;

    const activeStatus = statusStyles[reportStatus];

    const statusSelect = onStatusChange ? (
      <div className="relative shrink-0" ref={statusMenuRef}>
        <button
          type="button"
          disabled={statusSaving}
          aria-label="Ticket status"
          aria-expanded={statusMenuOpen}
          onClick={() => setStatusMenuOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-3 pr-2 text-sm font-semibold ring-1 ring-inset disabled:opacity-60 ${activeStatus.trigger}`}
        >
          {activeStatus.icon}
          {SUPPORT_STATUS_ADMIN_LABELS[reportStatus]}
          <ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={2} />
        </button>
        {statusMenuOpen ? (
          <div
            role="menu"
            className="absolute right-0 top-full z-30 mt-1.5 w-max min-w-[10.5rem] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg shadow-slate-900/10"
          >
            {(
              Object.keys(SUPPORT_STATUS_ADMIN_LABELS) as SupportTicketStatus[]
            ).map((s) => {
              const style = statusStyles[s];
              const active = s === reportStatus;
              return (
                <button
                  key={s}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setStatusMenuOpen(false);
                    if (s !== reportStatus) onStatusChange(s);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold ${style.option} ${
                    active ? "ring-1 ring-inset ring-black/10" : ""
                  }`}
                >
                  {style.icon}
                  <span className="whitespace-nowrap">
                    {SUPPORT_STATUS_ADMIN_LABELS[s]}
                  </span>
                  {active ? (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 opacity-80"
                      strokeWidth={2.5}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    ) : (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${activeStatus.trigger}`}
      >
        {activeStatus.icon}
        {SUPPORT_STATUS_ADMIN_LABELS[reportStatus]}
      </span>
    );

    const openingMedia = openingMessage
      ? parseSupportTicketMedia(openingMessage.media)
      : [];
    const openingBody = openingMessage?.body.trim() ?? "";
    // Shown without "Hi Zander," and their name at the end (18 Nov).
    const openingShown = openingMessage
      ? stripGreetingAndSignOff(openingMessage.body, openingMessage.authorLabel)
      : "";

    const slack = messageLayout === "slack";
    const cards = messageLayout === "cards";
    const openingBroadcast = openingMessage?.broadcast ? (
      <SupportBroadcast
        key={reportId}
        body={openingMessage.body}
        senderName={firstName(openingMessage.authorLabel) || openingMessage.authorLabel}
        createdAt={openingMessage.createdAt}
      >
        <SupportMessageBody body={openingMessage.body} />
        {openingMedia.length > 0 ? (
          <div className="mt-2">
            <CommunityPostMediaGallery items={openingMedia} variant="compact" transcripts />
          </div>
        ) : null}
      </SupportBroadcast>
    ) : null;
    // Cards: the opening message is the first card, as the coach's chat shows it.
    const cardsOpening = cards && openingMessage ? (
      openingMessage.pinned ? (
        <p className="px-2 pb-2 pt-3 text-sm text-slate-500">{openingMessage.body}</p>
      ) : openingMessage.broadcast ? (
        openingBroadcast
      ) : (
        <div className="group/msg mb-1">
          <article className={SUPPORT_CHAT_ROW_CLASS}>
            <div className="flex items-start gap-3">
              <UseAsCoachLink href={openingMessage.byBca ? null : useAs?.href} photo>
                <SupportChatAvatar
                  name={openingMessage.authorLabel}
                  avatarUrl={openingMessage.authorAvatarUrl}
                  size="sm"
                  tone={openingMessage.byBca ? "sky" : "slate"}
                />
              </UseAsCoachLink>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-baseline gap-x-2">
                  <span className="bp-chat-name min-w-0 truncate">
                    <UseAsCoachLink href={openingMessage.byBca ? null : useAs?.href}>
                      {firstName(openingMessage.authorLabel) || openingMessage.authorLabel}
                    </UseAsCoachLink>
                  </span>
                  <time
                    dateTime={openingMessage.createdAt}
                    title={new Date(openingMessage.createdAt).toLocaleString("en-GB")}
                    className="shrink-0 text-xs text-[#8595a8]"
                  >
                    {commentWhen(openingMessage.createdAt)}
                  </time>
                  {openingMessage.viaEmail ? (
                    <SupportViaEmailMark className="text-[#8595a8]" label="Received by email" />
                  ) : null}
                  {reportId && !openingMessage.pinned ? (
                    <span className="ml-auto flex shrink-0 self-center">
                      <SupportReaction
                        inline
                        reactedAt={openingSeenAt}
                        reaction={openingReaction}
                        reactedName={null}
                        canReact={!openingMessage.byBca}
                        latest={replies.length === 0}
                        onReact={(reaction) => void markSeen(null, reaction)}
                      />
                    </span>
                  ) : null}
                </div>
                <div className="bp-chat-body [&_p]:text-[length:inherit] [&_p]:leading-[inherit] [&_p]:text-[color:inherit]">
                  <SupportOpeningBody key={reportId} text={openingShown}>
                    {openingMedia.length > 0 ? (
                      <div className={openingBody ? "mt-2" : undefined}>
                        <CommunityPostMediaGallery items={openingMedia} variant="compact" transcripts />
                      </div>
                    ) : null}
                  </SupportOpeningBody>
                </div>
                {seenError ? <p className="mt-1 text-caption text-rose-600">{seenError}</p> : null}
              </div>
            </div>
          </article>
        </div>
      )
    ) : null;
    const slackOpening = slack && openingMessage ? (
      openingMessage.pinned ? (
        <p className="px-2 pb-1 pt-4 text-sm text-slate-500">{openingMessage.body}</p>
      ) : openingMessage.broadcast ? (
        openingBroadcast
      ) : (
        <div className="flex gap-3 px-2 pb-1 pt-4">
          <SupportChatAvatar
            name={openingMessage.authorLabel}
            avatarUrl={openingMessage.authorAvatarUrl}
          />
          <div className="min-w-0 flex-1 text-sm text-slate-900">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-[15px] font-bold text-slate-900">{openingMessage.authorLabel}</span>
              <span className="shrink-0 text-caption tabular-nums text-slate-400">
                {formatCommunityPostTimestamp(openingMessage.createdAt)}
              </span>
              {openingMessage.viaEmail ? (
                <SupportViaEmailMark className="text-slate-400" label="Received by email" />
              ) : null}
            </div>
            <p className="font-semibold">{openingMessage.title}</p>
            <div className="[&_p]:text-[15px] [&_p]:leading-normal [&_p]:text-slate-700">
            <SupportOpeningBody key={reportId} text={openingShown}>
              {openingMedia.length > 0 ? (
                <div className={openingBody ? "mt-3" : undefined}>
                  <CommunityPostMediaGallery items={openingMedia} variant="compact" transcripts />
                </div>
              ) : null}
            </SupportOpeningBody>
            </div>
            {openingTick}
          </div>
        </div>
      )
    ) : null;

    return (
      <FileDropZone
        onFiles={addDroppedFiles}
        // Cards: the coach chat's grey shows through, here and docked beside a page.
        className={`flex h-full min-h-0 flex-1 flex-col overflow-hidden ${cards ? "bp-chat-panel" : "bg-white"}`}
      >
        {openingMessage && !slack && !cards ? (
          <div className="shrink-0 border-b border-slate-200/80 bg-white px-4 py-4 sm:px-6">
            <div className="flex items-start gap-3">
              <SupportChatAvatar
                name={openingMessage.authorLabel}
                avatarUrl={openingMessage.authorAvatarUrl}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold leading-none text-slate-900">
                      {openingMessage.authorLabel}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs leading-none text-slate-500">
                      {formatCommunityPostTimestamp(openingMessage.createdAt)}
                      {openingMessage.viaEmail ? (
                        <SupportViaEmailMark
                          className="text-slate-400"
                          label="Received by email"
                        />
                      ) : null}
                      <span className="select-none text-slate-400">·</span>
                      <span className="font-medium text-slate-600">
                        {openingMessage.typeLabel}
                      </span>
                    </p>
                  </div>
                  {statusSelect}
                </div>
              </div>
            </div>
            <h2 className="mt-3 text-subhead font-semibold text-slate-900">
              {openingMessage.title}
            </h2>
            <SupportOpeningBody key={reportId} text={openingShown}>
              {openingMedia.length > 0 ? (
                <div className={openingBody ? "mt-3" : undefined}>
                  <CommunityPostMediaGallery
                    items={openingMedia}
                    variant="compact"
                    transcripts
                  />
                </div>
              ) : null}
            </SupportOpeningBody>
            {openingTick}
          </div>
        ) : null}

        {reportId ? (
          <SupportTaskList
            reportId={reportId}
            userId={userId}
            refreshKey={tasksVersion + threadRefreshKey}
            onChanged={() => onTasksChanged?.()}
          />
        ) : null}

        <div
          ref={threadScrollRef}
          className={`min-h-0 overflow-y-auto overscroll-contain ${
            slack ? "bg-white" : cards ? "bp-chat-feed" : "bg-[#f7f8fa]"
          } ${
            composerOpen && composerExpanded ? "max-h-[45%] shrink-0" : "flex-1"
          }`}
        >
          <div
            className={
              slack
                ? "w-full max-w-2xl px-3 py-2 sm:px-4"
                : cards
                  ? "px-1 py-1"
                  : "px-4 py-4 sm:px-6"
            }
          >
            <div>
            {header ?? slackOpening ?? cardsOpening}
            {blueprint && blueprint.pages.length > 0 ? (
              <BlueprintPageTabs
                pages={blueprint.pages}
                total={replies.length}
                active={pageFilter}
                onPick={setPageFilter}
              />
            ) : null}
            {loading ? (
              <p className="text-sm text-slate-500">Loading conversation…</p>
            ) : (
              <SupportChatThread
                layout={messageLayout}
                useAs={useAs}
                openedAt={slack && openingMessage && !openingMessage.pinned ? openingMessage.createdAt : undefined}
                replies={
                  blueprint
                    ? blueprint.replies
                    : extraReplies?.length
                      ? [...replies, ...extraReplies]
                      : replies
                }
                notes={internalNotes}
                viewerId={userId}
                perspective="admin"
                onUpdateReplyBody={updateReplyBody}
                onDeleteReply={deleteReply}
                onUpdateNoteBody={updateNoteBody}
                onDeleteNote={deleteNote}
                onSeen={reportId ? (id, reaction) => void markSeen(id, reaction) : undefined}
              />
            )}
            {scheduledBubbles}
            {footnote}
            <SupportTypingLine names={typing.typingNames} className="mt-3" />
            </div>
            <div ref={bottomRef} aria-hidden className="h-px w-full shrink-0" />
          </div>
        </div>
        <div className="contents" onInput={onComposerInput}>{composer}</div>
        {scheduleModal}
      </FileDropZone>
    );
  }

  return (
    <FileDropZone onFiles={addDroppedFiles} className={cardClass("soft", "mt-3 p-3")}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Conversation
      </p>
      {loading ? (
        <p className="mt-2 text-xs text-slate-500">Loading replies…</p>
      ) : (
        <div className="mt-2">
          <SupportChatThread
            replies={replies}
            notes={internalNotes}
            viewerId={userId}
            perspective="admin"
            emptyLabel="No replies yet."
            onUpdateReplyBody={updateReplyBody}
            onDeleteReply={deleteReply}
            onUpdateNoteBody={updateNoteBody}
            onDeleteNote={deleteNote}
            onSeen={reportId ? (id, reaction) => void markSeen(id, reaction) : undefined}
          />
        </div>
      )}
      {scheduledBubbles}
      {footnote}
      <SupportTypingLine names={typing.typingNames} className="mt-2" />
      <div className="contents" onInput={onComposerInput}>{composer}</div>
      {scheduleModal}
      {error ? <p className="mt-2 text-xs text-rose-600">{error}</p> : null}
    </FileDropZone>
  );
}
