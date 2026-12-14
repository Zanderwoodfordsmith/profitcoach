"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Bold, Link as LinkIcon, NotebookPen, Reply, X } from "lucide-react";

import {
  ChatComposerTools,
  revokePendingFiles,
  type PendingComposerFile,
  type PendingVideoNote,
  type PendingVoiceNote,
} from "@/components/messaging/ComposerMediaTools";
import { FileDropZone } from "@/components/messaging/FileDropZone";
import { commentWhen } from "@/components/practice/comments/SectionCommentsUI";
import { PageLinkTextarea } from "@/components/support/PageLinkTextarea";
import { SupportChatAvatar, SupportChatBubble } from "@/components/support/SupportChatBubbles";
import { SUPPORT_REPLY_MEDIA_MAX, uploadSupportMediaFile, type CommunityPostMediaItem } from "@/lib/communityPostMedia";
import { SUPPORT_INTERNAL_NOTE_BODY_MAX } from "@/lib/support/internalNotes";
import { parseSupportReplyMedia, supportComposerFallbackBody } from "@/lib/support/supportTicketMedia";
import { applyMarkdownLink, applyTextareaWrap } from "@/lib/support/textareaFormat";
import {
  SUPPORT_AUTHOR_SELECT,
  authorDisplayName,
  normalizeSupportAuthor,
  type SupportReply,
  type SupportTicketAuthor,
} from "@/lib/support/tickets";
import { supabaseClient } from "@/lib/supabaseClient";

const NOTE_SELECT = `id, created_at, edited_at, created_by, body, media, parent_id, author:profiles!created_by (${SUPPORT_AUTHOR_SELECT})`;

type NoteRow = {
  id: string;
  created_at: string;
  edited_at: string | null;
  created_by: string;
  body: string;
  media: unknown;
  parent_id: string | null;
  author: SupportTicketAuthor | SupportTicketAuthor[] | null;
};

/** Shaped like a Support message, so Support's own message row draws it. */
type CoachNote = SupportReply & { parent_id: string | null };

function toNote(row: NoteRow): CoachNote {
  return {
    ...row,
    report_id: "",
    community_comment_id: null,
    author: normalizeSupportAuthor(row.author),
  };
}

/** A coach's internal notes. Held by the page, so the Notes button can show how many there are. */
export function useCoachNotes(coachId: string | null) {
  const [loaded, setLoaded] = useState<{ coachId: string; notes: CoachNote[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Half-written notes, one per thread ("" is a new note). Here, so closing the panel keeps them.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!coachId) return;
    const { data, error: failed } = await supabaseClient
      .from("coach_internal_notes")
      .select(NOTE_SELECT)
      .eq("coach_id", coachId)
      .order("created_at", { ascending: true });
    if (failed) {
      setError("Couldn't load the notes. Refresh to try again.");
      return;
    }
    setError(null);
    setLoaded({ coachId, notes: ((data ?? []) as NoteRow[]).map(toNote) });
  }, [coachId]);

  useEffect(() => {
    void load();
  }, [load]);

  const change = (next: (notes: CoachNote[]) => CoachNote[]) =>
    setLoaded((now) => (now && now.coachId === coachId ? { ...now, notes: next(now.notes) } : now));

  async function add(body: string, media: CommunityPostMediaItem[], parentId: string | null): Promise<string> {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!coachId || !session) throw new Error("Please sign in again.");
    const { data, error: failed } = await supabaseClient
      .from("coach_internal_notes")
      .insert({ coach_id: coachId, created_by: session.user.id, body, media: media.length ? media : null, parent_id: parentId })
      .select(NOTE_SELECT)
      .single();
    if (failed) throw new Error("Couldn't save the note. Try again.");
    const note = toNote(data as NoteRow);
    change((notes) => [...notes, note]);
    return note.id;
  }

  async function update(id: string, body: string) {
    const media = parseSupportReplyMedia(loaded?.notes.find((n) => n.id === id)?.media);
    const { data, error: failed } = await supabaseClient
      .from("coach_internal_notes")
      .update({
        // Words taken out, with only what's attached left.
        body: supportComposerFallbackBody({
          text: body,
          voice: media.some((m) => m.kind === "audio"),
          video: media.some((m) => m.kind === "video"),
          imageCount: media.filter((m) => m.kind === "image").length,
          fileCount: media.length,
        }),
        edited_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select(NOTE_SELECT)
      .single();
    if (failed) throw new Error("Couldn't save the change. Try again.");
    change((notes) => notes.map((n) => (n.id === id ? toNote(data as NoteRow) : n)));
  }

  async function remove(id: string) {
    const { error: failed } = await supabaseClient.from("coach_internal_notes").delete().eq("id", id);
    if (failed) throw new Error("Couldn't delete the note. Try again.");
    change((notes) => notes.filter((n) => n.id !== id && n.parent_id !== id));
  }

  const notes = loaded && loaded.coachId === coachId ? loaded.notes : null;
  return { notes, count: notes?.filter((n) => !n.parent_id).length ?? 0, error, drafts, setDrafts, load, add, update, remove };
}

type Store = ReturnType<typeof useCoachNotes>;

/**
 * Admin → a coach → Notes (14 Dec): BCA's own feed about this coach, beside
 * whichever tab is open, drawn as Support's chat. The feed shows notes only;
 * a note's replies open as a thread in the same panel. Only admins can read
 * it; nothing here goes to the coach.
 */
export function CoachNotesPanel({ coachName, store, onClose }: { coachName: string; store: Store; onClose: () => void }) {
  const { notes, count, error, load, update, remove } = store;
  const feedRef = useRef<HTMLDivElement | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const cameFrom = useRef<string | null>(null);

  // Null again if the note is deleted while its thread is open.
  const thread = notes?.find((n) => n.id === threadId) ?? null;
  const repliesTo = (id: string) => notes?.filter((n) => n.parent_id === id) ?? [];
  const threadReplies = thread ? repliesTo(thread.id) : [];

  // Someone else may have added one since the page loaded.
  useEffect(() => {
    void load();
  }, [load]);

  // Newest at the bottom, in view; back from a thread, the note it was on.
  const openId = thread?.id ?? null;
  useLayoutEffect(() => {
    const feed = feedRef.current;
    const back = openId ? null : cameFrom.current;
    cameFrom.current = openId;
    const note = back ? document.getElementById(`coach-note-${back}`) : null;
    if (note) note.scrollIntoView({ block: "center" });
    else if (feed) feed.scrollTop = feed.scrollHeight;
  }, [count, openId, threadReplies.length]);

  const row = (note: CoachNote) => {
    const replies = repliesTo(note.id).length;
    return (
      <SupportChatBubble
        reply={note}
        outbound
        layout="cards"
        canManage
        onUpdateBody={update}
        onDelete={remove}
        deleteConfirm={
          replies ? `Delete this note and the ${replies === 1 ? "reply" : `${replies} replies`} under it? This cannot be undone.` : undefined
        }
      />
    );
  };

  return (
    <aside
      aria-label={`Notes on ${coachName}`}
      className="bp-doc bp-clean-side bp-chat-side flex flex-col max-lg:fixed max-lg:inset-0 max-lg:z-[95] lg:sticky lg:top-[99px] lg:-mb-6 lg:-mr-8 lg:-mt-4 lg:h-[calc(100dvh-99px)] lg:w-[25rem] lg:shrink-0 lg:self-start lg:border-l"
    >
      <FileDropZone className="bp-side-panel ava-ui flex h-full min-h-0 flex-col overflow-hidden">
        <div className="bp-side-head flex h-12 shrink-0 items-center gap-2 border-b px-4">
          {thread ? (
            <button
              type="button"
              onClick={() => setThreadId(null)}
              aria-label="Back to all notes"
              title="Back to all notes"
              className="-ml-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-md text-[var(--ava-muted)] hover:bg-white/60 hover:text-[var(--ava-ink)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
            </button>
          ) : (
            <NotebookPen className="h-4 w-4 shrink-0 text-[var(--ava-muted)]" aria-hidden />
          )}
          <h2 className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-[var(--ava-ink)]">{thread ? "Thread" : `Notes on ${coachName}`}</h2>
          <span className="shrink-0 text-xs text-[var(--ava-muted)]">Only admins see this</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notes"
            title="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[var(--ava-muted)] hover:bg-white/60 hover:text-[var(--ava-ink)]"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div ref={feedRef} className="bp-chat-feed min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {error ? (
            <p className="px-2 py-3 text-sm text-rose-600">{error}</p>
          ) : !notes ? (
            <p className="px-2 py-3 text-sm text-slate-500">Loading notes…</p>
          ) : thread ? (
            <>
              {row(thread)}
              {threadReplies.length ? (
                <>
                  <div className="flex items-center gap-3 px-2 pb-1 pt-3">
                    <span className="text-xs font-medium text-slate-500">{replyCount(threadReplies.length)}</span>
                    <span className="h-px flex-1 bg-slate-300/70" aria-hidden />
                  </div>
                  <ol>
                    {threadReplies.map((reply) => (
                      <li key={reply.id}>{row(reply)}</li>
                    ))}
                  </ol>
                </>
              ) : null}
            </>
          ) : count === 0 ? (
            <p className="px-2 py-12 text-center text-sm text-slate-500">No notes yet. Write the first one below.</p>
          ) : (
            <ol className="space-y-2">
              {notes
                .filter((n) => !n.parent_id)
                .map((note) => (
                  <li key={note.id} id={`coach-note-${note.id}`}>
                    {row(note)}
                    <ThreadButton replies={repliesTo(note.id)} onOpen={() => setThreadId(note.id)} />
                  </li>
                ))}
            </ol>
          )}
        </div>

        <NoteBox key={openId ?? "new"} store={store} threadId={openId} onBack={() => setThreadId(null)} />
      </FileDropZone>
    </aside>
  );
}

function replyCount(n: number): string {
  return n === 1 ? "1 reply" : `${n} replies`;
}

/** Under a note: Reply, or who has replied and how many. Either opens its thread. */
function ThreadButton({ replies, onOpen }: { replies: CoachNote[]; onOpen: () => void }) {
  const people = [...new Map(replies.map((r) => [r.created_by, r.author])).values()].slice(0, 3);
  const last = replies.at(-1);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="ml-[3.25rem] mt-0.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-sky-700 hover:bg-white/60"
    >
      {last ? (
        <>
          <span className="flex -space-x-1">
            {people.map((author, i) => (
              <SupportChatAvatar key={author?.id ?? i} name={authorDisplayName(author) || "Admin"} avatarUrl={author?.avatar_url} size="xs" />
            ))}
          </span>
          <span className="font-semibold">{replyCount(replies.length)}</span>
          <span className="font-normal text-slate-500">{commentWhen(last.created_at)}</span>
        </>
      ) : (
        <>
          <Reply className="h-3.5 w-3.5" aria-hidden />
          Reply
        </>
      )}
    </button>
  );
}

/** Support's message box and its tools, for a new note or a reply in the thread that's open. */
function NoteBox({
  store: { drafts, setDrafts, add },
  threadId,
  onBack,
}: {
  store: Store;
  threadId: string | null;
  onBack: () => void;
}) {
  const draftKey = threadId ?? "";
  const draft = drafts[draftKey] ?? "";
  const setDraft = (next: string) => setDrafts((all) => ({ ...all, [draftKey]: next }));
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const [files, setFiles] = useState<PendingComposerFile[]>([]);
  const [voice, setVoice] = useState<PendingVoiceNote | null>(null);
  const [video, setVideo] = useState<PendingVideoNote | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ready to type when the notes or a thread open.
  useEffect(() => {
    boxRef.current?.focus();
  }, []);

  const attached = files.length + (voice ? 1 : 0) + (video ? 1 : 0);
  const canSave = Boolean(draft.trim() || attached) && !saving;

  function addFiles(list: FileList | File[] | null) {
    const picked = Array.from(list ?? []);
    const fits = picked.slice(0, Math.max(0, SUPPORT_REPLY_MEDIA_MAX - attached));
    setError(fits.length < picked.length ? `Up to ${SUPPORT_REPLY_MEDIA_MAX} attachments on one note.` : null);
    setFiles((now) => [
      ...now,
      ...fits.map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      })),
    ]);
  }

  function clearAttached() {
    revokePendingFiles(files);
    setFiles([]);
    if (voice) URL.revokeObjectURL(voice.url);
    setVoice(null);
    if (video) URL.revokeObjectURL(video.url);
    setVideo(null);
  }

  function format(result: { next: string; selectStart: number; selectEnd: number } | null) {
    if (!result) return;
    setDraft(result.next);
    requestAnimationFrame(() => {
      boxRef.current?.focus();
      boxRef.current?.setSelectionRange(result.selectStart, result.selectEnd);
    });
  }
  const selection = () => [boxRef.current?.selectionStart ?? draft.length, boxRef.current?.selectionEnd ?? draft.length] as const;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const media: CommunityPostMediaItem[] = [];
      for (const file of [
        ...files.map((f) => f.file),
        ...(voice ? [new File([voice.blob], voice.filename, { type: voice.mime })] : []),
        ...(video ? [video.file] : []),
      ]) {
        const up = await uploadSupportMediaFile(file);
        if ("error" in up) throw new Error(up.error);
        media.push(up.media);
      }
      const images = files.filter((f) => f.file.type.startsWith("image/")).length;
      await add(
        supportComposerFallbackBody({
          text: draft,
          voice: Boolean(voice),
          video: Boolean(video),
          imageCount: images,
          fileCount: files.length - images,
        }),
        media,
        threadId
      );
      // Anything typed while it was saving stays for the next note.
      setDrafts((all) => (all[draftKey] === draft ? { ...all, [draftKey]: "" } : all));
      clearAttached();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the note. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const toolClass = "rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40";

  return (
    <div className="bp-chat-foot support-reply-foot shrink-0 max-lg:pb-[env(safe-area-inset-bottom)]">
      <div className="space-y-2 px-3 py-2.5">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-sky-400">
          <PageLinkTextarea
            textareaRef={boxRef}
            rows={4}
            value={draft}
            onValueChange={setDraft}
            maxLength={SUPPORT_INTERNAL_NOTE_BODY_MAX}
            // As in Support: Return is a new line, ⌘ or Ctrl + Return saves.
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void save();
              }
              if (e.key === "Escape" && threadId && !draft.trim() && !attached) onBack();
            }}
            aria-label={threadId ? "Write a reply" : "Write a note"}
            placeholder={threadId ? "Write a reply…" : "Write a note…"}
            className="block min-h-[5.5rem] w-full resize-none border-0 bg-transparent px-3 py-2.5 text-sm leading-normal text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>
        {/* The emoji list opens leftwards: it's wider than the room to the right of its button. */}
        <div className="[&_div:has(>.EmojiPickerReact)]:-left-44">
          <ChatComposerTools
            enabled
            pendingFiles={files}
            pendingVoice={voice}
            pendingVideo={video}
            onAddFiles={addFiles}
            onRemoveFile={(id) => {
              revokePendingFiles(files.filter((f) => f.id === id));
              setFiles((now) => now.filter((f) => f.id !== id));
            }}
            onVoiceChange={setVoice}
            onVideoChange={setVideo}
            onInsertEmoji={(emoji) => format(applyTextareaWrap(draft, selection()[1], selection()[1], emoji, ""))}
            onDiscard={clearAttached}
            onSend={() => void save()}
            onOpenSchedule={() => {}}
            sending={saving}
            canSend={canSave}
            showSchedule={false}
            leadingTools={
              <>
                <button type="button" title="Bold" disabled={saving} onClick={() => format(applyTextareaWrap(draft, ...selection(), "**", "**", "bold"))} className={toolClass}>
                  <Bold className="h-4 w-4" strokeWidth={1.75} />
                </button>
                <button type="button" title="Add link" disabled={saving} onClick={() => format(applyMarkdownLink(draft, ...selection()))} className={toolClass}>
                  <LinkIcon className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </>
            }
            trailing={
              <button
                type="button"
                onClick={() => void save()}
                disabled={!canSave}
                title="⌘ Enter"
                className="shrink-0 rounded-md bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {saving ? "Saving…" : threadId ? "Reply" : "Add note"}
              </button>
            }
          />
        </div>
        {error ? <p className="text-xs text-rose-600">{error}</p> : null}
      </div>
    </div>
  );
}
