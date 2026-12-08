"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { LinkedInSolidIcon } from "@/components/icons/LinkedInSolidIcon";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { fieldClass } from "@/components/ui/Field";
import { parseClientRosterCreate, parseClientRosterPatch } from "@/lib/clientRoster/fields";

const LABEL = "block text-sm font-medium text-slate-800";

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export async function readError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error ?? fallback;
}

export function Field({
  label,
  htmlFor,
  children,
  hint,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className={LABEL}>
        {label}
      </label>
      {children}
      {hint ? <p className="text-sm text-slate-600">{hint}</p> : null}
    </div>
  );
}

/** Add one client: paste a LinkedIn profile, or type their details in. */
export function AddClientComposer({
  prominent,
  authHeaders,
  onClose,
  onReady,
}: {
  prominent: boolean;
  authHeaders: () => Promise<Record<string, string> | null>;
  onClose?: () => void;
  onReady: (contactId: string, notice?: string) => void;
}) {
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [joinedOn, setJoinedOn] = useState("");
  const [fee, setFee] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"import" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function extras(): Record<string, unknown> {
    const patch: Record<string, unknown> = {};
    if (fullName.trim()) patch.fullName = fullName.trim();
    if (businessName.trim()) patch.businessName = businessName.trim();
    if (joinedOn) patch.joinedOn = joinedOn;
    if (fee.trim()) patch.feeAmount = fee.trim();
    if (notes.trim()) patch.problemNotes = notes.trim();
    return patch;
  }

  async function handleImport() {
    setError(null);
    setBusy("import");
    let importedId: string | null = null;
    try {
      const headers = await authHeaders();
      if (!headers) throw new Error("You must be signed in.");
      const res = await fetch("/api/coach/clients/import-linkedin", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ linkedinUrl }),
      });
      if (!res.ok) {
        throw new Error(await readError(res, "Unable to import from LinkedIn."));
      }
      const body = (await res.json()) as { contactId?: string };
      if (!body.contactId) throw new Error("Unable to import from LinkedIn.");
      importedId = body.contactId;
      const contactId = importedId;

      const extra = extras();
      if (Object.keys(extra).length > 0) {
        const parsed = parseClientRosterPatch(extra);
        const patchRes = await fetch(`/api/coach/clients/${contactId}`, {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        });
        if (!patchRes.ok) {
          const notice = await readError(
            patchRes,
            "Imported the profile. Open the client to add the date and price."
          );
          onReady(contactId, notice);
          return;
        }
      }

      setLinkedinUrl("");
      setFullName("");
      setBusinessName("");
      setJoinedOn("");
      setFee("");
      setNotes("");
      onReady(contactId);
    } catch (err) {
      const message = errorMessage(err, "Unable to import from LinkedIn.");
      if (importedId) onReady(importedId, message);
      else setError(message);
    } finally {
      setBusy(null);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy("save");
    try {
      const parsed = parseClientRosterCreate({
        fullName,
        businessName,
        joinedOn: joinedOn || null,
        feeAmount: fee,
        problemNotes: notes,
        ...(linkedinUrl.trim() ? { linkedinUrl } : {}),
      });
      const headers = await authHeaders();
      if (!headers) throw new Error("You must be signed in.");
      const res = await fetch("/api/coach/clients", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      if (!res.ok) throw new Error(await readError(res, "Unable to save client."));
      const body = (await res.json()) as { contactId?: string };
      if (!body.contactId) throw new Error("Unable to save client.");
      setLinkedinUrl("");
      setFullName("");
      setBusinessName("");
      setJoinedOn("");
      setFee("");
      setNotes("");
      onReady(body.contactId);
    } catch (err) {
      setError(errorMessage(err, "Unable to save client."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      data-tour="clients-add-form"
      className={cardClass("plain", prominent ? "p-6 sm:p-8" : "p-5")}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-subhead font-semibold tracking-tight text-slate-900">
            Add a client
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">
            Paste a LinkedIn profile and import their name and business. Then
            add when they joined, what you charge, and a note on the problem.
          </p>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className={buttonClass("quiet", "small", "shrink-0")}
          >
            Close
          </button>
        ) : null}
      </div>

      <div className="mt-5 flex max-w-3xl flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor="new-client-linkedin" className={LABEL}>
            LinkedIn profile
          </label>
          <div className="relative">
            <LinkedInSolidIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <input
              id="new-client-linkedin"
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (!busy) void handleImport();
                }
              }}
              placeholder="https://www.linkedin.com/in/…"
              autoComplete="off"
              className={fieldClass("input", "normal", "pl-9")}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleImport()}
          disabled={busy != null}
          className={buttonClass("main")}
        >
          {busy === "import" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : null}
          {busy === "import" ? "Importing…" : "Import"}
        </button>
      </div>

      <p className="mt-5 text-sm font-medium text-slate-800">Or add them yourself</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Person" htmlFor="new-client-name">
          <input
            id="new-client-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            autoComplete="name"
            className={fieldClass("input")}
          />
        </Field>
        <Field label="Business" htmlFor="new-client-business">
          <input
            id="new-client-business"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            autoComplete="organization"
            className={fieldClass("input")}
          />
        </Field>
        <Field label="Joined" htmlFor="new-client-joined">
          <input
            id="new-client-joined"
            type="date"
            value={joinedOn}
            onChange={(e) => setJoinedOn(e.target.value)}
            className={fieldClass("input")}
          />
        </Field>
        <Field label="Price / month" htmlFor="new-client-fee" hint="Pounds, what you charge them.">
          <input
            id="new-client-fee"
            inputMode="decimal"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            placeholder="2000"
            className={fieldClass("input")}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Problem notes" htmlFor="new-client-notes">
            <textarea
              id="new-client-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="What's going on, or the problem you are working on."
              className={fieldClass("textarea")}
            />
          </Field>
        </div>
      </div>

      {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}

      <div className="mt-4">
        <button
          type="submit"
          disabled={busy != null}
          className={buttonClass("second")}
        >
          {busy === "save" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : null}
          {busy === "save" ? "Saving…" : "Save client"}
        </button>
      </div>
    </form>
  );
}
