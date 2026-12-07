"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, ImagePlus, Link2, ListOrdered } from "lucide-react";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import {
  FROM_NAME_MAX_CHARS,
  type EmailSignature,
  type SignatureNode,
  type SignatureTemplate,
} from "@/lib/email/emailSignature";
import { CampaignOnOffToggle } from "@/components/campaigns/CampaignOnOffToggle";
import { SectionInfoTip } from "@/components/settings/IntegrationsSettingsTab";
import { ProfileSectionCard } from "@/components/settings/ProfileFormLayout";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";

const TEMPLATES: { id: SignatureTemplate; label: string }[] = [
  { id: "photo", label: "Photo" },
  { id: "logo", label: "Logo" },
  { id: "ps", label: "P.S." },
];

// Same sizes as renderSignature, so the editor is the signature.
const WORDS =
  "min-w-0 flex-1 [&_.tiptap]:outline-none [&_.tiptap]:font-[Arial,Helvetica,sans-serif] [&_.tiptap]:text-[14px] [&_.tiptap]:leading-[1.6] [&_.tiptap]:text-slate-700 [&_.tiptap]:break-words [&_a]:text-[#0c5290] [&_a]:underline [&_ol]:mt-2.5 [&_ol]:list-decimal [&_ol]:pl-[22px] [&_ul]:mt-2.5 [&_ul]:list-disc [&_ul]:pl-[22px] [&_li]:mb-1.5";
const TOOL =
  "flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 aria-pressed:bg-slate-100 aria-pressed:text-slate-900";

type Loaded = { signature: EmailSignature; mailbox: { address: string; outlook: boolean } | null };

/** Bold, link and numbered list for the signature. */
function SignatureTools({ editor }: { editor: Editor | null }) {
  const [href, setHref] = useState<string | null>(null);
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      link: e?.isActive("link") ?? false,
      list: e?.isActive("orderedList") ?? false,
    }),
  });

  function applyLink() {
    const value = (href ?? "").trim();
    const chain = editor?.chain().focus().extendMarkRange("link");
    if (!value) chain?.unsetLink().run();
    else {
      const full = /^(https?:\/\/|mailto:|tel:)/i.test(value)
        ? value
        : /^[^\s/]+@[^\s/]+$/.test(value)
          ? `mailto:${value}`
          : `https://${value}`;
      // Nothing selected: put the address in as the link's words.
      if (editor?.state.selection.empty && !active?.link) {
        chain?.insertContent({ type: "text", text: value, marks: [{ type: "link", attrs: { href: full } }] }).run();
      } else chain?.setLink({ href: full }).run();
    }
    setHref(null);
  }

  return (
    <div className="relative flex items-center">
      <button type="button" title="Bold" aria-label="Bold" aria-pressed={active?.bold} className={TOOL} onClick={() => editor?.chain().focus().toggleBold().run()}>
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Link" aria-label="Link" aria-pressed={active?.link} className={TOOL} onClick={() => setHref(href === null ? String(editor?.getAttributes("link").href ?? "") : null)}>
        <Link2 className="h-4 w-4" />
      </button>
      <button type="button" title="Numbered list" aria-label="Numbered list" aria-pressed={active?.list} className={TOOL} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
        <ListOrdered className="h-4 w-4" />
      </button>
      {href !== null ? (
        <div className="absolute right-0 top-full z-10 mt-1 flex w-72 max-w-[calc(100vw-5rem)] items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
          <input
            autoFocus
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
              if (e.key === "Escape") setHref(null);
            }}
            placeholder="Paste a link"
            aria-label="Link address"
            className={fieldClass("input", "small", "min-w-0 flex-1")}
          />
          <button type="button" onClick={applyLink} className={buttonClass("main", "small", "shrink-0")}>
            {href.trim() || !active?.link ? "Add" : "Remove"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The signature itself: click and type. */
function SignatureEditor({
  doc,
  onChange,
  onReady,
  picture,
  stacked,
}: {
  doc: SignatureNode | undefined;
  onChange: (doc: SignatureNode) => void;
  onReady: (editor: Editor) => void;
  picture: React.ReactNode;
  stacked: boolean;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        trailingNode: false,
        link: { openOnClick: false, autolink: true },
      }),
    ],
    content: doc as JSONContent | undefined,
    immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Your signature", role: "textbox" } },
    onCreate: ({ editor: e }) => onReady(e),
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as SignatureNode),
  });

  return (
    <div
      className={`rounded-lg border border-slate-200 px-4 py-3 focus-within:border-slate-300 ${
        stacked ? "space-y-3" : "flex items-start gap-4"
      }`}
    >
      {picture}
      <EditorContent editor={editor} className={WORDS} />
    </div>
  );
}

/** Settings → Profile: the name on the coach's emails, and the signature under them. */
export function EmailSignatureCard({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const { impersonatingCoachId } = useImpersonation();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [fromDraft, setFromDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<Partial<EmailSignature>>({});
  const timer = useRef<number | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers || cancelled) return;
      const res = await fetch("/api/coach/email-signature", { headers }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as (Loaded & { error?: string }) | null;
      if (cancelled) return;
      if (!body?.signature) setError(body?.error ?? "Could not load your signature.");
      else setLoaded(body);
    })();
    return () => {
      cancelled = true;
    };
  }, [impersonatingCoachId]);

  async function send(method: "PATCH" | "POST", body: BodyInit): Promise<EmailSignature | null> {
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) return null;
    // The browser sets its own content type for a file.
    if (method === "POST") delete headers["Content-Type"];
    setStatus("saving");
    setError(null);
    const res = await fetch("/api/coach/email-signature", { method, headers, body }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { signature?: EmailSignature; error?: string } | null;
    if (!res?.ok || !data?.signature) {
      setStatus("idle");
      setError(data?.error ?? "Could not save. Check your connection.");
      return null;
    }
    setStatus("saved");
    return data.signature;
  }

  function flush() {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    if (Object.keys(pending.current).length === 0) return;
    const body = JSON.stringify(pending.current);
    pending.current = {};
    // One at a time, so an older save never lands on top of a newer one.
    queue.current = queue.current.then(async () => void (await send("PATCH", body)));
  }

  /** Shows at once, saves a moment later. */
  function change(changes: Partial<EmailSignature>) {
    setLoaded((prev) =>
      prev ? { ...prev, signature: { ...prev.signature, ...changes, docs: { ...prev.signature.docs, ...changes.docs } } } : prev
    );
    pending.current = { ...pending.current, ...changes, docs: { ...pending.current.docs, ...changes.docs } };
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  }

  function uploadLogo(file: File | undefined) {
    if (!file) return;
    flush();
    const form = new FormData();
    form.append("file", file);
    queue.current = queue.current.then(async () => {
      const saved = await send("POST", form);
      if (saved) setLoaded((prev) => (prev ? { ...prev, signature: { ...prev.signature, logo_url: saved.logo_url } } : prev));
    });
  }

  if (!loaded) {
    return (
      <ProfileSectionCard>
        <p className={`py-2 text-sm ${error ? "text-rose-600" : "text-slate-500"}`}>{error ?? "Loading…"}</p>
      </ProfileSectionCard>
    );
  }

  const { signature, mailbox } = loaded;
  const { template, docs } = signature;

  const picture =
    template === "photo" && avatarUrl ? (
      // eslint-disable-next-line @next/next/no-img-element -- shown exactly as the email shows it
      <img src={avatarUrl} alt="" className="h-[72px] w-[72px] shrink-0 rounded-full object-cover" />
    ) : template === "logo" ? (
      <button type="button" onClick={() => fileRef.current?.click()} title={signature.logo_url ? "Change logo" : undefined} className="block">
        {signature.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- shown exactly as the email shows it
          <img src={signature.logo_url} alt="Your logo. Click to change it." className="h-auto w-[180px]" />
        ) : (
          <span className="flex h-14 w-[180px] items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 text-sm text-slate-500 hover:border-slate-400 hover:text-slate-700">
            <ImagePlus className="h-4 w-4" />
            Add your logo
          </span>
        )}
      </button>
    ) : null;

  return (
    <ProfileSectionCard>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">Emails</h3>
          <span className="text-xs" aria-live="polite">
            {error ? (
              <span className="text-rose-600">{error}</span>
            ) : status === "saving" ? (
              <span className="text-slate-500">Saving…</span>
            ) : status === "saved" ? (
              <span className="text-green-700">Saved</span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex w-20 shrink-0 items-center gap-1 text-xs text-slate-600">
            <label htmlFor="email-from-name">From</label>
            <SectionInfoTip
              label="From"
              text="The name people see in their inbox. You can add your business, like John Smith at Smith Coaching."
            />
          </span>
          {mailbox?.outlook ? (
            <p className="text-sm text-slate-600">Outlook uses the name on your Outlook account.</p>
          ) : (
            <input
              id="email-from-name"
              value={fromDraft ?? (signature.from_name || name)}
              maxLength={FROM_NAME_MAX_CHARS}
              onChange={(e) => {
                setFromDraft(e.target.value);
                const value = e.target.value.trim();
                change({ from_name: value === name ? "" : value });
              }}
              onBlur={() => setFromDraft(null)}
              className={fieldClass("input", "small", "min-w-0 flex-1")}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex w-20 shrink-0 items-center gap-1 text-xs text-slate-600">
            Signature
            <SectionInfoTip
              label="Signature"
              text="Goes at the bottom of emails the app sends from your Gmail or Outlook. Pick a style, then click in the box to change the words."
            />
          </span>
          <div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Signature template">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={template === t.id}
                // The words go along too: a template they never typed in still has to be saved.
                onClick={() => change({ template: t.id, docs: { [t.id]: docs[t.id] } })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  template === t.id ? "bg-sky-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <SignatureTools key={template} editor={editor} />
            <CampaignOnOffToggle
              on={signature.on}
              size="sm"
              ariaLabel="Add my signature to emails"
              onChange={() => change({ on: !signature.on, template, docs: { [template]: docs[template] } })}
            />
          </div>
        </div>

        <SignatureEditor
          key={template}
          doc={docs[template]}
          onChange={(doc) => change({ docs: { [template]: doc } })}
          onReady={setEditor}
          picture={picture}
          stacked={template === "logo"}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            uploadLogo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </ProfileSectionCard>
  );
}
