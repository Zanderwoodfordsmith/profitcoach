"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** The details down the right of the client page. Click a value, change it, and it saves itself. */

const VALUE =
  "block w-full min-w-0 truncate rounded-md px-2 py-1 text-left text-ui outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#0c5290]/30";

/** A property's dropdown: no box, grey on hover, like the text values (Support's chat settings use it too). */
export const propertySelectClass = `${VALUE} cursor-pointer appearance-none border-0 bg-transparent bg-none`;

function saveError(err: unknown): string {
  return err instanceof Error ? err.message : "That didn't save. Try again.";
}

export function PropertyGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-slate-200 py-4 first:border-t-0 first:pt-0">
      <h2 className="mb-1.5 text-ui font-semibold text-slate-900">{title}</h2>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

/** A label with something on its right that isn't edited here. */
export function PropertyRow({ label, htmlFor, error, children }: { label: string; htmlFor?: string; error?: string | null; children: ReactNode }) {
  return (
    <div>
      <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-ui text-slate-500">
            {label}
          </label>
        ) : (
          <span className="text-ui text-slate-500">{label}</span>
        )}
        <div className="min-w-0">{children}</div>
      </div>
      {error ? (
        <p role="alert" className="pb-1 pl-[7rem] text-caption text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextProperty({
  label,
  value,
  display,
  empty = "Add",
  type = "text",
  placeholder,
  onSave,
}: {
  label: string;
  /** What goes in the box. */
  value: string;
  /** What shows when it isn't being edited, if that's different. */
  display?: ReactNode;
  empty?: string;
  type?: "text" | "date" | "email" | "tel" | "url" | "decimal";
  placeholder?: string;
  onSave: (next: string) => Promise<void>;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  // Escape blurs the box too, and that must not save.
  const cancelled = useRef(false);

  async function finish() {
    setEditing(false);
    if (cancelled.current || draft.trim() === value.trim()) return;
    try {
      await onSave(draft.trim());
    } catch (err) {
      setError(saveError(err));
    }
  }

  return (
    <PropertyRow label={label} htmlFor={id} error={error}>
      {editing ? (
        <input
          id={id}
          autoFocus
          type={type === "decimal" ? "text" : type}
          inputMode={type === "decimal" ? "decimal" : undefined}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void finish()}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
          className="block w-full rounded-md bg-white px-2 py-1 text-ui text-slate-900 outline-none ring-2 ring-[#0c5290]/40 placeholder:text-slate-500"
        />
      ) : (
        <button
          id={id}
          type="button"
          onClick={() => {
            cancelled.current = false;
            setDraft(value);
            setError(null);
            setEditing(true);
          }}
          className={`${VALUE} ${value ? "text-slate-900" : "text-slate-500"}`}
        >
          {value ? (display ?? value) : empty}
        </button>
      )}
    </PropertyRow>
  );
}

export function ChoiceProperty({
  label,
  value,
  options,
  onSave,
}: {
  label: string;
  value: string;
  options: [value: string, label: string][];
  onSave: (next: string) => Promise<void>;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  return (
    <PropertyRow label={label} htmlFor={id} error={error}>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          setError(null);
          onSave(e.target.value).catch((err) => setError(saveError(err)));
        }}
        className={`${propertySelectClass} ${value ? "text-slate-900" : "text-slate-500"}`}
      >
        <option value="">{value ? "Not set" : "Add"}</option>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </PropertyRow>
  );
}

/** A heading with words under it that you type straight into. Saves when you click away. */
export function WriteUp({
  title,
  value,
  placeholder,
  maxLength,
  onSave,
}: {
  title: string;
  value: string;
  placeholder: string;
  maxLength: number;
  onSave: (next: string) => Promise<void>;
}) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(value);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  const [shownValue, setShownValue] = useState(value);
  if (value !== shownValue) {
    setShownValue(value);
    setDraft(value);
  }

  // The box is as tall as its words, so it reads like a page and not a form.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [draft]);

  async function save() {
    if (draft.trim() === value.trim()) return;
    setState("saving");
    setError(null);
    try {
      await onSave(draft.trim());
      setState("saved");
      window.setTimeout(() => setState("idle"), 2000);
    } catch (err) {
      setState("idle");
      setError(saveError(err));
    }
  }

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-ui font-semibold text-slate-900">
          {title}
        </label>
        <span aria-live="polite" className="text-caption text-slate-500">
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}
        </span>
      </div>
      <textarea
        id={id}
        ref={box}
        rows={1}
        value={draft}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void save()}
        className="-mx-2 mt-1 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-md border-0 bg-transparent px-2 py-1 text-read text-slate-800 outline-none transition-colors placeholder:text-slate-500 hover:bg-slate-50 focus:bg-slate-50"
      />
      {error ? (
        <p role="alert" className="mt-1 text-caption text-rose-700">
          {error} Your words are still here; click back in and out to try again.
        </p>
      ) : null}
    </section>
  );
}
