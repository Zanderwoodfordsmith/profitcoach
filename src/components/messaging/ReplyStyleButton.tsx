"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";

/**
 * The coach's notes for every reply Ava drafts (sign-off, what never to pitch,
 * phrases they like). Sits beside Ava's reply button. Moved here from Settings (4 Dec).
 */
export function ReplyStyleButton({
  getHeaders,
  position = "absolute bottom-2 right-11 z-10",
}: {
  getHeaders: () => Promise<Record<string, string> | null>;
  position?: string;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    void (async () => {
      const headers = await getHeaders();
      if (!headers || cancelled) return;
      const res = await fetch("/api/coach/profile", { headers });
      const body = (await res.json().catch(() => null)) as { reply_copilot_notes?: string | null } | null;
      if (cancelled) return;
      setNotes(body?.reply_copilot_notes ?? "");
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, loaded, getHeaders]);

  useEffect(() => {
    if (!open) return;
    function onDown(ev: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  async function save() {
    setSaving(true);
    setError(null);
    const headers = await getHeaders();
    if (!headers) {
      setSaving(false);
      setError("Sign in again, then retry.");
      return;
    }
    const res = await fetch("/api/coach/profile", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ reply_copilot_notes: notes.trim() || null }),
    });
    setSaving(false);
    if (!res.ok) {
      setError("Could not save. Try again.");
      return;
    }
    setOpen(false);
  }

  return (
    <div ref={wrapRef} className={position}>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        aria-label="Reply style"
        title="Reply style: how Ava writes your replies"
        aria-expanded={open}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open ? (
        <div className="absolute bottom-10 right-0 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
          <p className="text-sm font-semibold text-slate-900">Reply style</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
            Notes for every reply Ava writes for you: how you sign off, what you never pitch, phrases you like.
          </p>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={!loaded}
            placeholder={loaded ? "e.g. Sign off as Dan. Never pitch a call in the first reply." : "Loading…"}
            className={fieldClass("textarea", "small", "mt-2 resize-y")}
          />
          {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={buttonClass("quiet", "small")}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={!loaded || saving}
              className={buttonClass("main", "small")}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
