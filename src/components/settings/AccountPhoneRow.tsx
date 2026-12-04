"use client";

import { useEffect, useState } from "react";
import { Pencil, Smartphone } from "lucide-react";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";

/**
 * The coach's mobile (profiles.phone): Ava's WhatsApp alerts and Support's
 * WhatsApp use it. One line with a phone icon, under the coach's name.
 */
export function AccountPhoneRow({ impersonatingCoachId }: { impersonatingCoachId?: string | null }) {
  const [phone, setPhone] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) return;
      const res = await fetch("/api/coach/ava-settings", { headers });
      const body = (await res.json().catch(() => null)) as { phone?: string } | null;
      if (!cancelled) setPhone(res.ok ? (body?.phone ?? "") : "");
    })();
    return () => {
      cancelled = true;
    };
  }, [impersonatingCoachId]);

  async function save() {
    if (draft == null) return;
    const headers = await getCoachAuthHeaders(impersonatingCoachId);
    if (!headers) return;
    setSaving(true);
    const res = await fetch("/api/coach/ava-settings", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ phone: draft }),
    });
    const body = (await res.json().catch(() => null)) as { phone?: string; error?: string } | null;
    setSaving(false);
    if (!res.ok || body?.phone === undefined) {
      setError(body?.error ?? "Could not save your number.");
      return;
    }
    setError(null);
    setPhone(body.phone);
    setDraft(null);
  }

  return (
    <div className="flex min-w-0 items-start gap-1.5">
      <Smartphone className="mt-[3px] h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Mobile" />
      {draft != null ? (
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <input
              id="account-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              autoFocus
              placeholder="e.g. +44 7700 900123"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void save();
                }
                if (e.key === "Escape") setDraft(null);
              }}
              className={fieldClass("input", "small", "min-w-0 max-w-xs flex-1")}
            />
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className={buttonClass("main", "small", "shrink-0")}
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              className={buttonClass("quiet", "small", "shrink-0")}
            >
              Cancel
            </button>
          </div>
          {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-1.5">
          <p className={`truncate text-sm ${phone ? "text-slate-600" : "text-slate-400"}`}>
            {phone == null ? "…" : phone || "Add your mobile"}
          </p>
          <button
            type="button"
            onClick={() => setDraft(phone ?? "")}
            disabled={phone == null}
            className="shrink-0 rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Change mobile"
            title="Change mobile"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
