"use client";

import { Check, ChevronDown, FileText, ImagePlus, Mail, MessageSquare, Video, X } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { SupportChatAvatar, supportAuthorShortName } from "@/components/support/SupportChatBubbles";
import { topicFrom } from "@/lib/support/chatTitle";
import { SupportDocumentAttachButton } from "@/components/support/SupportDocumentAttach";
import { FileDropZone } from "@/components/messaging/FileDropZone";
import { PreviewableMedia } from "@/components/media/AttachmentPreviewModal";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import {
  COMMUNITY_POST_MEDIA_MAX,
  inferCommunityPostMediaKindFromUrl,
  uploadSupportMediaFile,
  validateSupportMediaFile,
  type CommunityPostMediaItem,
} from "@/lib/communityPostMedia";
import { notifySupportCountsChanged } from "@/components/layout/useNewFeedbackCount";
import {
  DEFAULT_SUPPORT_ASSIGNEE_ID,
  assigneeDisplayName,
  isSupportAssignable,
  isSupportMessageSender,
  type SupportAssignee,
} from "@/lib/support/assignees";
import { supabaseClient } from "@/lib/supabaseClient";
import {
  SUPPORT_AUTHOR_SELECT,
  authorDisplayName,
  mapSupportTicketRow,
  supportTypeOptionLabel,
  type SupportTicket,
  type SupportTicketType,
} from "@/lib/support/tickets";
import { getSessionUser } from "@/lib/supabaseAccessToken";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";

type PendingMedia = { key: string; file: File; previewUrl: string };

const TYPE_OPTIONS: SupportTicketType[] = [
  "bug",
  "idea",
  "question",
  "billing",
  "other",
];

export type SupportCreateTicketCoachOption = {
  id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
};

export function CoachSearchCombobox({
  coaches,
  value,
  onChange,
  placeholder = "Select coach…",
  allowClear = false,
  trigger,
  triggerTitle,
  autoOpen = false,
}: {
  coaches: SupportCreateTicketCoachOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  /** Small inline button (e.g. an icon) instead of the field. The list then opens under the nearest positioned parent. */
  trigger?: ReactNode;
  triggerTitle?: string;
  /** Open the list with its search box ready, so picking the coach comes first. */
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = coaches.find((c) => c.id === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return coaches;
    return coaches.filter((c) =>
      authorDisplayName(c).toLowerCase().includes(q)
    );
  }, [coaches, query]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      const el = rootRef.current;
      if (!el) return;
      if (e.target instanceof Node && !el.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleSelect(id: string) {
    onChange(id);
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={rootRef} className={trigger ? "inline-flex" : "relative mt-1.5"}>
      {trigger ? (
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            setQuery("");
          }}
          title={triggerTitle}
          aria-label={triggerTitle}
          aria-expanded={open}
          aria-haspopup="listbox"
          className="inline-flex shrink-0 rounded p-0.5 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        >
          {trigger}
        </button>
      ) : (
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery("");
        }}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-ui text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span
          className={`min-w-0 truncate ${
            selected ? "text-slate-900" : "text-slate-400"
          }`}
        >
          {selected ? authorDisplayName(selected) : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden
        />
      </button>
      )}

      {open ? (
        <div
          className={`absolute left-0 right-0 z-[130] mt-1 ${trigger ? "top-full" : ""} overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg ring-1 ring-black/5`}
          role="listbox"
          aria-label="Coaches"
        >
          <div className="border-b border-slate-100 px-2 py-2">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search coaches…"
              className={fieldClass("input")}
              aria-label="Filter coaches"
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-1">
            {allowClear && value ? (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => handleSelect("")}
                  className="flex w-full px-3 py-2 text-left text-sm text-slate-500 transition-colors hover:bg-slate-50"
                >
                  Unlink coach
                </button>
              </li>
            ) : null}
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">No matches.</li>
            ) : (
              filtered.map((c) => {
                const active = c.id === value;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleSelect(c.id)}
                      className={`flex w-full px-3 py-2 text-left text-sm transition-colors ${
                        active
                          ? "bg-sky-50 font-medium text-sky-900"
                          : "text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      {authorDisplayName(c)}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** How the first message went out besides the app (admin New ticket). */
export type SupportCreateTicketResult = {
  emailed?: string | null;
  emailError?: string | null;
  /** Whose phone it went from on WhatsApp. */
  whatsAppFrom?: string | null;
  whatsAppError?: string | null;
};

type Props = {
  /** Effective author (impersonated coach when demo-toggling). Ignored when coachOptions is set. */
  authorId?: string | null;
  /** When set, show coach picker and create the ticket on that coach's behalf. */
  coachOptions?: SupportCreateTicketCoachOption[];
  /** Admin assignees for the create form (admin create only). Defaults to Zander. */
  assigneeOptions?: SupportAssignee[];
  /** Admin profile id for `created_by_admin` when creating on behalf of a coach. */
  createdByAdminId?: string | null;
  onClose: () => void;
  onCreated: (ticket: SupportTicket, result?: SupportCreateTicketResult) => void;
  /** "column": fills the inbox's middle column instead of sitting in a pop-up card. */
  layout?: "card" | "column";
  /** Start with this coach picked (the Timeline's New chat, 11 Dec). */
  initialCoachId?: string | null;
};

export function SupportCreateTicketComposer({
  authorId,
  coachOptions,
  assigneeOptions,
  createdByAdminId,
  onClose,
  onCreated,
  layout = "card",
  initialCoachId = null,
}: Props) {
  const isAdminCreate = Boolean(coachOptions && coachOptions.length > 0);
  const [coachId, setCoachId] = useState(initialCoachId ?? "");
  const [assignedTo, setAssignedTo] = useState(DEFAULT_SUPPORT_ASSIGNEE_ID);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  // The column is BCA writing to a coach, so a question; the right column can change it after.
  const [type, setType] = useState<SupportTicketType>(layout === "column" ? "question" : "bug");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia[]>([]);
  const [pendingVoice, setPendingVoice] = useState<PendingSupportVoice | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Who it's from and how it also goes out, as in a ticket's reply box (19 Nov).
  const [sendAsId, setSendAsId] = useState<string | null>(createdByAdminId ?? null);
  const [sendAsMenuOpen, setSendAsMenuOpen] = useState(false);
  const sendAsMenuRef = useRef<HTMLDivElement>(null);
  const [whatsAppNotify, setWhatsAppNotify] = useState(false);
  const [whatsAppRoute, setWhatsAppRoute] = useState<{
    available: boolean;
    from?: string;
    reason?: string;
  } | null>(null);

  const sendAsPeople = useMemo(() => {
    const preferred = ["zander", "pam"];
    const rank = (a: SupportAssignee) => {
      const i = preferred.indexOf((a.first_name ?? "").toLowerCase());
      return i === -1 ? 99 : i;
    };
    return (assigneeOptions ?? [])
      .filter(isSupportMessageSender)
      .sort((a, b) => rank(a) - rank(b) || assigneeDisplayName(a).localeCompare(assigneeDisplayName(b)));
  }, [assigneeOptions]);
  const activeSendAs =
    sendAsPeople.find((a) => a.id === sendAsId) ??
    sendAsPeople.find((a) => a.id === createdByAdminId) ??
    sendAsPeople[0] ??
    null;
  const sendAsLabel = (a: SupportAssignee) =>
    supportAuthorShortName({
      id: a.id,
      full_name: a.full_name,
      first_name: a.first_name,
      last_name: a.last_name,
      avatar_url: a.avatar_url,
      role: a.role ?? "admin",
    });

  useEffect(() => {
    if (!sendAsMenuOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (e.target instanceof Node && !sendAsMenuRef.current?.contains(e.target)) {
        setSendAsMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [sendAsMenuOpen]);

  // Can this coach get it on WhatsApp, and from whose phone?
  const activeSendAsId = activeSendAs?.id ?? null;
  useEffect(() => {
    setWhatsAppRoute(null);
    if (!isAdminCreate || !coachId) return;
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(
        `/api/admin/support/whatsapp?coach_id=${encodeURIComponent(coachId)}${
          activeSendAsId ? `&as=${encodeURIComponent(activeSendAsId)}` : ""
        }`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      ).catch(() => null);
      const body = (await res?.json().catch(() => null)) as {
        available?: boolean;
        from?: string;
        reason?: string;
      } | null;
      if (!cancelled && body) {
        setWhatsAppRoute({ available: Boolean(body.available), from: body.from, reason: body.reason });
        if (!body.available) setWhatsAppNotify(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdminCreate, coachId, activeSendAsId]);

  useEffect(() => {
    if (isAdminCreate) return;
    void (async () => {
      const user = await getSessionUser();
      setAccountEmail(user?.email?.trim() || null);
    })();
  }, [isAdminCreate]);

  useEffect(() => {
    return () => {
      for (const p of pendingMedia) URL.revokeObjectURL(p.previewUrl);
      revokePendingSupportVoice(pendingVoice);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canSubmit =
    // The column names the ticket from the message when the subject is left empty.
    (title.trim().length > 0 || layout === "column") &&
    (details.trim().length > 0 ||
      pendingMedia.length > 0 ||
      Boolean(pendingVoice)) &&
    (!isAdminCreate || Boolean(coachId)) &&
    !saving;

  const pendingPreviews = useMemo(
    () =>
      pendingMedia.map((p) => ({
        key: p.key,
        previewUrl: p.previewUrl,
        kind: (() => {
          const validated = validateSupportMediaFile(p.file);
          if (!("error" in validated)) return validated.kind;
          if (
            p.file.type.startsWith("video/") ||
            inferCommunityPostMediaKindFromUrl(p.file.name) === "video"
          ) {
            return "video" as const;
          }
          return "image" as const;
        })(),
        name: p.file.name,
      })),
    [pendingMedia]
  );

  function addPendingFiles(files: File[], { allowAudio = false } = {}) {
    const room = COMMUNITY_POST_MEDIA_MAX - pendingMedia.length;
    if (room <= 0) return;
    const next = [...pendingMedia];
    for (const file of files.slice(0, room)) {
      const validated = validateSupportMediaFile(file);
      if ("error" in validated) {
        setError(validated.error);
        continue;
      }
      if (validated.kind === "audio" && !allowAudio) {
        setError("Use the toolbar mic to attach audio.");
        continue;
      }
      next.push({
        key: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setPendingMedia(next);
  }

  const recordingKey = `new-ticket:${isAdminCreate ? "admin" : "member"}`;
  useScreenRecordingFor(recordingKey, (file) => {
    setError(null);
    addPendingFiles([file]);
  });

  function removePending(key: string) {
    const removed = pendingMedia.find((p) => p.key === key);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    setPendingMedia(pendingMedia.filter((p) => p.key !== key));
  }

  async function submit() {
    if (!canSubmit) return;
    setSaving(true);
    setError(null);

    try {
      const user = await getSessionUser();
      if (!user?.id) throw new Error("Could not determine your account.");

      const createdBy = isAdminCreate
        ? coachId
        : authorId?.trim() || user.id;
      if (!createdBy) throw new Error("Select a coach for this ticket.");

      const media: CommunityPostMediaItem[] = [];
      for (const item of pendingMedia) {
        const up = await uploadSupportMediaFile(item.file);
        if ("error" in up) throw new Error(up.error);
        media.push(up.media);
      }
      if (pendingVoice) {
        const up = await uploadSupportMediaFile(
          pendingSupportVoiceToFile(pendingVoice)
        );
        if ("error" in up) throw new Error(up.error);
        media.push(up.media);
      }

      const detailsText =
        details.trim() ||
        (pendingVoice ? "See voice note attached." : "(See attachments.)");
      const ticketTitle = title.trim() || topicFrom(detailsText);

      const insertPayload = isAdminCreate
        ? {
            created_by: createdBy,
            created_by_admin: activeSendAs?.id ?? createdByAdminId ?? user.id,
            type,
            title: ticketTitle,
            details: detailsText,
            media: media.length > 0 ? media : null,
            member_notify_email: notifyEmail,
            source: "admin_created" as const,
            assigned_to: assignedTo || DEFAULT_SUPPORT_ASSIGNEE_ID,
            status: "open" as const,
            page_path:
              typeof window !== "undefined"
                ? window.location.pathname + window.location.search
                : null,
            user_agent:
              typeof navigator !== "undefined" ? navigator.userAgent : null,
          }
        : {
            created_by: createdBy,
            type,
            title: ticketTitle,
            details: detailsText,
            media: media.length > 0 ? media : null,
            member_notify_email: notifyEmail,
            status: "open" as const,
            page_path:
              typeof window !== "undefined"
                ? window.location.pathname + window.location.search
                : null,
            user_agent:
              typeof navigator !== "undefined" ? navigator.userAgent : null,
          };

      const { data, error: insertError } = await supabaseClient
        .from("community_feedback_reports")
        .insert(insertPayload)
        .select(
          isAdminCreate
            ? `
          id, created_at, created_by, ticket_number, type, title, details, page_path, status,
          source, assigned_to, community_post_id, created_by_admin, contact_email, submitter_name,
          importance, ease, media, member_notify_email,
          author:profiles!created_by ( ${SUPPORT_AUTHOR_SELECT} ),
          assignee:profiles!assigned_to ( ${SUPPORT_AUTHOR_SELECT} )
        `
            : `
          id, created_at, created_by, ticket_number, type, title, details, page_path, status,
          media, member_notify_email,
          author:profiles!created_by ( ${SUPPORT_AUTHOR_SELECT} )
        `
        )
        .single();

      if (insertError) throw insertError;
      if (!data) throw new Error("Ticket was not created.");

      const created = mapSupportTicketRow(
        data as unknown as Parameters<typeof mapSupportTicketRow>[0]
      );
      for (const p of pendingMedia) URL.revokeObjectURL(p.previewUrl);
      revokePendingSupportVoice(pendingVoice);
      notifySupportCountsChanged();

      let emailed: string | null = null;
      let emailError: string | null = null;
      let whatsAppFrom: string | null = null;
      let whatsAppError: string | null = null;
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (isAdminCreate && whatsAppNotify && whatsAppRoute?.available) {
        if (!session?.access_token) {
          whatsAppError = "Ticket created, but WhatsApp did not send. Sign in again, then reply on the ticket.";
        } else {
          const waRes = await fetch(`/api/admin/support/tickets/${created.id}/whatsapp-send`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ opening: true }),
          }).catch(() => null);
          const waBody = (await waRes?.json().catch(() => ({}))) as { error?: string; from?: string } | undefined;
          if (!waRes?.ok) {
            whatsAppError = `Ticket created, but WhatsApp did not send: ${waBody?.error || "try again from the ticket."}`;
          } else {
            whatsAppFrom = waBody?.from || whatsAppRoute.from || null;
          }
        }
      }
      if (isAdminCreate && notifyEmail) {
        if (!session?.access_token) {
          emailError =
            "Ticket created, but the email could not be sent. Sign in again, then reply on the ticket to email the coach.";
        } else {
          const notifyRes = await fetch(
            `/api/admin/support/tickets/${created.id}/notify-created`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${session.access_token}`,
              },
            }
          );
          const notifyBody = (await notifyRes.json().catch(() => ({}))) as {
            error?: string;
            emailed?: string | null;
            sent?: boolean;
          };
          if (!notifyRes.ok || !notifyBody.sent) {
            emailError =
              notifyBody.error ||
              "Ticket created, but the email to the coach failed.";
          } else {
            emailed = notifyBody.emailed?.trim() || null;
          }
        }
      }

      onCreated(created, { emailed, emailError, whatsAppFrom, whatsAppError });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send ticket.");
    } finally {
      setSaving(false);
    }
  }

  const previewList = pendingPreviews.length > 0 ? (
      <ul className="flex flex-wrap gap-2">
        {pendingPreviews.map((p) => (
          <li key={p.key} className="relative">
            {p.kind === "video" ? (
              <PreviewableMedia
                url={p.previewUrl}
                kind="video"
                mediaClassName="h-16 w-16 rounded-lg object-cover ring-1 ring-slate-200"
              />
            ) : p.kind === "audio" ? (
              <div className="flex h-16 w-44 flex-col justify-center gap-0.5 rounded-lg bg-slate-50 px-2 py-1 ring-1 ring-slate-200">
                <span className="truncate text-caption font-medium text-slate-500">
                  {p.name}
                </span>
                <audio controls src={p.previewUrl} className="h-8 w-full" />
              </div>
            ) : p.kind === "file" ? (
              <div className="flex h-16 max-w-52 items-center gap-2 rounded-lg bg-slate-50 px-2 ring-1 ring-slate-200">
                <FileText className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} />
                <span className="truncate text-xs font-medium text-slate-700">
                  {p.name}
                </span>
              </div>
            ) : (
              <PreviewableMedia
                url={p.previewUrl}
                kind="image"
                mediaClassName="h-16 w-16 rounded-lg object-cover ring-1 ring-slate-200"
              />
            )}
            <button
              type="button"
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-white shadow hover:bg-slate-900"
              aria-label="Remove attachment"
              onClick={() => removePending(p.key)}
            >
              <X className="h-3 w-3" strokeWidth={2.5} />
            </button>
          </li>
        ))}
      </ul>
    ) : null;

  const attachTools = (micButton: ReactNode) => (
    <div className="flex items-center gap-0.5">
      <label
        className="inline-flex cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        title="Add photo"
      >
        <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
        <span className="sr-only">Photo</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          disabled={pendingMedia.length >= COMMUNITY_POST_MEDIA_MAX}
          onChange={(e) => {
            addPendingFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      <label
        className="inline-flex cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        title="Attach video"
      >
        <Video className="h-4 w-4" strokeWidth={1.75} />
        <span className="sr-only">Video</span>
        <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.mov"
          className="sr-only"
          disabled={pendingMedia.length >= COMMUNITY_POST_MEDIA_MAX}
          onChange={(e) => {
            addPendingFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      <ScreenRecordButton
        target={{ key: recordingKey, label: "your new ticket" }}
        disabled={saving || pendingMedia.length >= COMMUNITY_POST_MEDIA_MAX}
      />
      <SupportDocumentAttachButton
        disabled={saving || pendingMedia.length >= COMMUNITY_POST_MEDIA_MAX}
        onPick={(files) => addPendingFiles(Array.from(files ?? []))}
      />
      {micButton}
    </div>
  );

  const emailToggle = (
    <label
      className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-500"
      title={
        isAdminCreate
          ? "Email this message to the coach now. Later support replies are emailed too."
          : accountEmail
            ? `Email ${accountEmail} when support replies.`
            : "Email me when support replies."
      }
    >
      <input
        type="checkbox"
        checked={notifyEmail}
        onChange={(e) => setNotifyEmail(e.target.checked)}
        className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-600"
      />
      <span className="whitespace-nowrap">
        {isAdminCreate ? "Email the coach" : "Email me on reply"}
      </span>
    </label>
  );

  // Also send by email or WhatsApp, as in a ticket's reply box: click on, click off.
  const alsoViaButtons = [
    {
      id: "email" as const,
      icon: <Mail className="h-3.5 w-3.5" aria-hidden />,
      enabled: true,
      title: "Also send by email. Later replies are emailed too.",
      active: notifyEmail,
      setActive: setNotifyEmail,
    },
    {
      id: "whatsapp" as const,
      icon: <WhatsAppIcon className="h-3.5 w-3.5" />,
      enabled: Boolean(whatsAppRoute?.available),
      title: whatsAppRoute?.available
        ? `Also send on WhatsApp from ${whatsAppRoute.from}'s phone`
        : !coachId
          ? "Choose who it's for first"
          : whatsAppRoute?.reason || "Checking WhatsApp…",
      active: whatsAppNotify,
      setActive: setWhatsAppNotify,
    },
  ];
  const alsoViaToggle = (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Also send">
      {alsoViaButtons.map((option) => {
        const label = option.active ? `${option.title} (on, click to turn off)` : option.title;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.active}
            aria-label={label}
            title={label}
            disabled={!option.enabled}
            onClick={() => option.setActive(!option.active)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
              option.active && option.id === "whatsapp"
                ? "border-[#25D366] bg-[#25D366] text-white"
                : option.active
                  ? "border-sky-600 bg-sky-600 text-white"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700"
            }`}
          >
            {option.icon}
          </button>
        );
      })}
    </div>
  );

  const sendAsPicker =
    sendAsPeople.length > 0 && activeSendAs ? (
      <div className="relative shrink-0" ref={sendAsMenuRef}>
        <button
          type="button"
          aria-label={`From ${sendAsLabel(activeSendAs)}`}
          aria-expanded={sendAsMenuOpen}
          onClick={() => setSendAsMenuOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          <SupportChatAvatar
            name={assigneeDisplayName(activeSendAs)}
            avatarUrl={activeSendAs.avatar_url}
            tone="sky"
            size="xs"
          />
          <span>{sendAsLabel(activeSendAs)}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={2} />
        </button>
        {sendAsMenuOpen ? (
          <div
            role="menu"
            className="absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10"
          >
            {sendAsPeople.map((person) => {
              const active = person.id === activeSendAs.id;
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
                    active ? "bg-sky-50 font-medium text-sky-800" : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <SupportChatAvatar
                    name={assigneeDisplayName(person)}
                    avatarUrl={person.avatar_url}
                    tone="sky"
                    size="xs"
                  />
                  <span className="min-w-0 flex-1">{sendAsLabel(person)}</span>
                  {active ? <Check className="h-3.5 w-3.5 shrink-0 text-sky-600" strokeWidth={2.5} /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    ) : null;

  // Inbox New ticket (18 Nov): drawn like an open ticket. Title bar, who it's
  // for, an empty thread, and the reply box at the bottom.
  if (layout === "column") {
    const coach = coachOptions?.find((c) => c.id === coachId) ?? null;
    return (
      <FileDropZone
        onFiles={(files) => {
          setError(null);
          addPendingFiles(files, { allowAudio: true });
        }}
        className="bp-side-panel ava-ui flex h-full min-h-0 flex-col overflow-hidden"
      >
        <div className="bp-side-head relative z-[2] flex h-12 shrink-0 items-center gap-2 border-b px-4">
          <MessageSquare className="h-4 w-4 shrink-0 text-[var(--ava-muted)]" aria-hidden />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New ticket"
            aria-label="Subject"
            title="Subject. Leave it empty to use the first line of your message."
            className="min-w-0 flex-1 truncate bg-transparent text-[0.8125rem] font-semibold text-[var(--ava-ink)] outline-none placeholder:text-[var(--ava-ink)] focus:placeholder:text-[var(--ava-muted)]"
          />
          <button
            type="button"
            aria-label="Close new ticket"
            title="Close"
            onClick={onClose}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[var(--ava-muted)] hover:bg-white/60 hover:text-[var(--ava-ink)]"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="relative z-[1] flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-3 border-b border-slate-100 bg-white px-4 py-2.5">
            <span className="text-sm text-slate-500">To</span>
            <div className="min-w-0 flex-1">
              <CoachSearchCombobox
                coaches={coachOptions ?? []}
                value={coachId}
                onChange={setCoachId}
                autoOpen={!initialCoachId}
              />
            </div>
            {sendAsPicker ? (
              <>
                <span className="text-sm text-slate-500">From</span>
                {sendAsPicker}
              </>
            ) : null}
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center">
            <p className="text-sm text-slate-400">
              {coach
                ? `Your message starts a new ticket with ${authorDisplayName(coach).split(" ")[0]}.`
                : "Choose who it's for, then write your message below."}
            </p>
          </div>

          <div className="bp-chat-foot support-reply-foot shrink-0">
            <div className="space-y-2 px-3 py-2.5">
              {previewList}
              <div className="relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-sky-400">
                <textarea
                  rows={4}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  // Return is a new line; ⌘ or Ctrl + Return sends, as on a ticket.
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                  placeholder="Write your message…"
                  className="min-h-[5.5rem] w-full resize-none border-0 bg-transparent px-3 py-2.5 text-sm leading-normal text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
              <SupportVoiceRecorder
                pending={null}
                onChange={(note) => {
                  if (!note) return;
                  addPendingFiles([pendingSupportVoiceToFile(note)], { allowAudio: true });
                  revokePendingSupportVoice(note);
                }}
                disabled={saving || pendingMedia.length >= COMMUNITY_POST_MEDIA_MAX}
                onError={setError}
                toolbar={(micButton) => (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {attachTools(micButton)}
                    <div className="flex min-w-0 items-center gap-3">
                      {isAdminCreate ? alsoViaToggle : emailToggle}
                      <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => void submit()}
                        className="rounded-md bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        {saving ? "Sending…" : "Send"}
                      </button>
                    </div>
                  </div>
                )}
              />
              {error ? (
                <p className="text-xs text-rose-600" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </FileDropZone>
    );
  }

  return (
    <FileDropZone
      onFiles={(files) => {
        setError(null);
        addPendingFiles(files, { allowAudio: true });
      }}
      className="w-full rounded-2xl border border-dashed border-slate-300 bg-white p-5 shadow-sm sm:p-6"
    >
      {isAdminCreate ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            Create ticket for coach
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onClose}
          className="absolute -right-3 -top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-md hover:bg-slate-50 hover:text-slate-800"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2.5} />
        </button>
      )}

      <div className="space-y-4">
        {isAdminCreate ? (
          <div>
            <span className="text-sm font-medium text-slate-700">Coach</span>
            <CoachSearchCombobox
              coaches={coachOptions ?? []}
              value={coachId}
              onChange={setCoachId}
            />
          </div>
        ) : null}

        {isAdminCreate && (assigneeOptions?.length ?? 0) > 0 ? (
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Assignee</span>
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className={fieldClass("select", "normal", "mt-1.5")}
            >
              {assigneeOptions!.filter(isSupportAssignable).map((a) => (
                <option key={a.id} value={a.id}>
                  {assigneeDisplayName(a)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Subject</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="A short summary of what's going on…"
            className={fieldClass("input", "normal", "mt-1.5")}
          />
        </label>

        <div>
          <span className="text-sm font-medium text-slate-700">Type</span>
          <div
            className="mt-1.5 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Ticket type"
          >
            {TYPE_OPTIONS.map((option) => {
              const selected = type === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  aria-pressed={selected}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
                    selected
                      ? "bg-sky-700 text-white"
                      : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {supportTypeOptionLabel(option)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-sm font-medium text-slate-700">Description</span>
          <SupportVoiceRecorder
            pending={pendingVoice}
            onChange={(note) => {
              setPendingVoice((prev) => {
                if (prev?.url && prev.url !== note?.url) {
                  URL.revokeObjectURL(prev.url);
                }
                return note;
              });
            }}
            onTranscribed={(spoken) => {
              setDetails((prev) => {
                const base = prev.trim();
                return base ? `${base}\n\n${spoken}` : spoken;
              });
              setError(null);
            }}
            directRecord
            disabled={saving}
            onError={setError}
            layout={({ micButton, chrome }) => (
              <div className="mt-1.5 space-y-2">
                <div className="relative">
                  <textarea
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="What happened? Type here, or tap the mic to speak — we’ll fill the text and keep the recording so support can hear your tone."
                    rows={4}
                    className={fieldClass("textarea", "normal", "resize-y pr-11 pb-10")}
                  />
                  <div className="absolute bottom-2 right-2">{micButton}</div>
                </div>
                {chrome}
              </div>
            )}
          />
        </div>

        {previewList}

        <SupportVoiceRecorder
          pending={null}
          onChange={(note) => {
            if (!note) return;
            addPendingFiles([pendingSupportVoiceToFile(note)], {
              allowAudio: true,
            });
            revokePendingSupportVoice(note);
          }}
          disabled={saving || pendingMedia.length >= COMMUNITY_POST_MEDIA_MAX}
          onError={setError}
          toolbar={(micButton) => (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {attachTools(micButton)}
              <div className="flex min-w-0 items-center gap-2">
                {emailToggle}
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => void submit()}
                  className={buttonClass("main")}
                >
                  {saving
                    ? isAdminCreate
                      ? "Creating…"
                      : "Sending…"
                    : isAdminCreate
                      ? "Create ticket"
                      : "Send ticket"}
                </button>
              </div>
            </div>
          )}
        />

        {error ? (
          <p className="text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </FileDropZone>
  );
}
