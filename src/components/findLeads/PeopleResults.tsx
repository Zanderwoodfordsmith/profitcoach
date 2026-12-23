"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ListPlus, Loader2, Mail, Phone } from "lucide-react";
import { ProspectTableAvatar } from "@/components/prospects/ProspectTableAvatar";
import { Badge } from "@/components/ui/Badge";
import { LinkedInMark } from "@/components/icons/LinkedInMark";
import { Button } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";
import { EMAIL_CREDITS, PHONE_CREDITS, type FindLeadsUsage } from "@/lib/aleads/allowance";
import type { EmailLookupResult, FindLeadsSearchResponse, FoundPerson } from "@/lib/aleads/types";
import { findLeadsApi, focusRing, formatNumber, type Notice } from "@/components/findLeads/findLeadsApi";

const EMAIL_BATCH = 25;

type ListOption = { id: string; name: string; kind: string; item_count: number };
type RowBusy = "email" | "phone";

const linkButton = `inline-flex items-center gap-1.5 rounded text-sm font-medium text-[#0c5290] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline ${focusRing}`;

function Looking() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      Looking
    </span>
  );
}

function EmailCell({
  person,
  busy,
  skipped,
  onGet,
  disabled,
}: {
  person: FoundPerson;
  busy: boolean;
  skipped?: EmailLookupResult["skipped"];
  onGet: () => void;
  disabled: boolean;
}) {
  if (busy) return <Looking />;
  if (person.email) {
    const checked = person.emailStatus === "verified";
    return (
      <div className="min-w-0">
        <p className="truncate text-sm text-slate-800 select-all" title={person.email}>
          {person.email}
        </p>
        <span
          className="mt-0.5 inline-block"
          title={
            checked
              ? "Checked: this address takes email."
              : person.emailStatus === "catch_all"
                ? "This company's mail server accepts every address, so we can't prove this one works."
                : "We found it, but couldn't check it works."
          }
        >
          <Badge tone={checked ? "green" : "amber"}>{checked ? "Checked" : "Not sure"}</Badge>
        </span>
      </div>
    );
  }
  if (person.emailStatus === "not_found") return <span className="text-sm text-slate-400">None found</span>;
  if (skipped === "limit") return <span className="text-caption text-amber-700">No credits left</span>;
  return (
    <button type="button" onClick={onGet} disabled={disabled} className={linkButton}>
      <Mail className="h-3.5 w-3.5" aria-hidden />
      {skipped === "busy" ? "Try again" : "Get email"}
    </button>
  );
}

function PhoneCell({
  person,
  busy,
  onGet,
  disabled,
}: {
  person: FoundPerson;
  busy: boolean;
  onGet: () => void;
  disabled: boolean;
}) {
  if (busy) return <Looking />;
  if (person.phone) return <span className="text-sm text-slate-800 tabular-nums select-all">{person.phone}</span>;
  if (person.phoneStatus === "not_found") return <span className="text-sm text-slate-400">None found</span>;
  if (!person.phoneAvailable) {
    return (
      <span className="text-sm text-slate-300" title="No phone on file for this person.">
        —
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onGet}
      disabled={disabled}
      title={`Uses ${PHONE_CREDITS} credits if we find a number.`}
      className={`${linkButton} whitespace-nowrap`}
    >
      <Phone className="h-3.5 w-3.5" aria-hidden />
      Get phone
      <span className="text-caption font-normal text-slate-400">{PHONE_CREDITS}</span>
    </button>
  );
}

function AddMenu({
  disabled,
  busy,
  count,
  onAdd,
}: {
  disabled: boolean;
  busy: boolean;
  count: number;
  onAdd: (target: { listId?: string; listName?: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<ListOption[] | null>(null);
  const [newName, setNewName] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || lists) return;
    findLeadsApi<{ leadLists?: ListOption[] }>("/api/coach/lead-lists")
      .then((res) => setLists((res.leadLists ?? []).filter((list) => list.kind === "audience")))
      .catch(() => setLists([]));
  }, [open, lists]);

  const pick = (target: { listId?: string; listName?: string }) => {
    setOpen(false);
    setNewName("");
    onAdd(target);
  };

  return (
    <div ref={ref} className="relative">
      <Button size="small" onClick={() => setOpen((v) => !v)} disabled={disabled} aria-expanded={open} aria-haspopup="menu">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <ListPlus className="h-3.5 w-3.5" aria-hidden />}
        Add {formatNumber(count)} to Contacts
        <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
      </Button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.28)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => pick({})}
            className="flex w-full flex-col items-start px-3 py-2.5 text-left hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
          >
            <span className="text-sm font-medium text-slate-900">Contacts only</span>
            <span className="text-caption text-slate-500">They show under All contacts.</span>
          </button>
          <div className="border-t border-slate-100 px-3 pt-2.5 pb-1 text-caption font-medium text-slate-500">
            And on a list
          </div>
          <div className="max-h-52 overflow-y-auto pb-1">
            {lists === null ? (
              <p className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Loading your lists
              </p>
            ) : lists.length ? (
              lists.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  role="menuitem"
                  onClick={() => pick({ listId: list.id })}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                >
                  <span className="truncate">{list.name}</span>
                  <span className="shrink-0 text-caption text-slate-400 tabular-nums">
                    {formatNumber(list.item_count ?? 0)}
                  </span>
                </button>
              ))
            ) : (
              <p className="px-3 py-2 text-sm text-slate-500">No lists yet. Make one below.</p>
            )}
          </div>
          <form
            className="flex gap-2 border-t border-slate-100 p-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim()) pick({ listName: newName.trim() });
            }}
          >
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New list name"
              aria-label="New list name"
              className={fieldClass("input", "small", "min-w-0 flex-1")}
            />
            <Button size="small" variant="second" type="submit" disabled={!newName.trim()}>
              Add
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export function Pager({
  page,
  pageCount,
  disabled,
  onPage,
}: {
  page: number;
  pageCount: number;
  disabled: boolean;
  onPage: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-3 py-2.5">
      <span className="text-caption text-slate-500 tabular-nums">
        Page {formatNumber(page + 1)} of {formatNumber(pageCount)}
      </span>
      <div className="flex gap-2">
        <Button size="small" variant="second" disabled={disabled || page === 0} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          Back
        </Button>
        <Button
          size="small"
          variant="second"
          disabled={disabled || page + 1 >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/**
 * The people table. Keeps its own picks, email and phone lookups; the page
 * owns the search. `searchKey` changes on each new search to clear picks.
 */
/** "Leeds, England, United Kingdom" -> "Leeds"; the full place stays in the tooltip. */
function shortPlace(place: string | null): string | null {
  if (!place) return null;
  const parts = place.split(",").map((p) => p.trim()).filter(Boolean);
  const drop = new Set(["United Kingdom", "England", "Scotland", "Wales", "Northern Ireland", "UK"]);
  const kept = parts.filter((p) => !drop.has(p));
  return (kept[0] ?? parts[0] ?? place).replace(/ Area$/, "");
}

export function PeopleResults({
  result,
  searchKey,
  searching,
  onPage,
  onUsage,
  onNotice,
  onError,
  aside,
}: {
  result: FindLeadsSearchResponse;
  searchKey: number;
  searching: boolean;
  onPage: (page: number) => void;
  onUsage: (usage: FindLeadsUsage) => void;
  onNotice: (notice: Notice | null) => void;
  onError: (message: string | null) => void;
  /** Sits at the right end of the count row (the Usage button). */
  aside?: ReactNode;
}) {
  const [known, setKnown] = useState<Map<string, FoundPerson>>(new Map());
  const [skipped, setSkipped] = useState<Map<string, EmailLookupResult["skipped"]>>(new Map());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rowBusy, setRowBusy] = useState<Map<string, RowBusy>>(new Map());
  const [emailRun, setEmailRun] = useState<{ done: number; total: number } | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => setSelected(new Set()), [searchKey]);

  // Fresh rows from the server replace what we held, unless we've learned more since.
  useEffect(() => {
    setKnown((current) => {
      const next = new Map(current);
      for (const person of result.people) {
        const held = current.get(person.id);
        next.set(person.id, held ? { ...person, ...pickLearned(held) } : person);
      }
      return next;
    });
  }, [result]);

  const people = useMemo(() => result.people.map((p) => known.get(p.id) ?? p), [result, known]);
  const pageIds = people.map((p) => p.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const reachable = Math.min(result.total, result.viewable || result.total);
  const pageCount = Math.max(1, Math.ceil(reachable / Math.max(1, result.pageSize)));
  const busy = emailRun !== null || adding;

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((current) => {
      const next = new Set(current);
      if (allOnPage) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });

  const applyEmailResults = (results: EmailLookupResult[]) => {
    setKnown((current) => {
      const next = new Map(current);
      for (const r of results) {
        const person = next.get(r.id);
        if (person && !r.skipped) next.set(r.id, { ...person, email: r.email, emailStatus: r.emailStatus });
      }
      return next;
    });
    setSkipped((current) => {
      const next = new Map(current);
      for (const r of results) {
        if (r.skipped) next.set(r.id, r.skipped);
        else next.delete(r.id);
      }
      return next;
    });
  };

  const needsEmail = (id: string) => {
    const person = known.get(id);
    return Boolean(person && !person.email && person.emailStatus !== "not_found");
  };

  const getEmails = async (ids: string[]) => {
    const wanted = ids.filter(needsEmail);
    if (!wanted.length) {
      onNotice({ tone: "ok", text: "You already have every email we can find for these people." });
      return;
    }
    onNotice(null);
    onError(null);
    const single = wanted.length === 1;
    if (single) setRowBusy((m) => new Map(m).set(wanted[0], "email"));
    else setEmailRun({ done: 0, total: wanted.length });
    let found = 0;
    let stopMessage: string | null = null;
    try {
      for (let i = 0; i < wanted.length; i += EMAIL_BATCH) {
        const batch = wanted.slice(i, i + EMAIL_BATCH);
        const res = await findLeadsApi<{ results: EmailLookupResult[]; message: string | null; usage: FindLeadsUsage }>(
          "/api/coach/find-leads/emails",
          { ids: batch }
        );
        applyEmailResults(res.results);
        onUsage(res.usage);
        found += res.results.filter((r) => r.email).length;
        if (!single) setEmailRun({ done: Math.min(wanted.length, i + batch.length), total: wanted.length });
        if (res.message) {
          stopMessage = res.message;
          break;
        }
      }
      if (!single) {
        onNotice({
          tone: stopMessage ? "warn" : "ok",
          text: `${formatNumber(found)} of ${formatNumber(wanted.length)} emails found.${stopMessage ? ` ${stopMessage}` : ""}`,
        });
      } else if (stopMessage) {
        onNotice({ tone: "warn", text: stopMessage });
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : "Couldn't get the emails.");
    } finally {
      setEmailRun(null);
      if (single) {
        setRowBusy((m) => {
          const next = new Map(m);
          next.delete(wanted[0]);
          return next;
        });
      }
    }
  };

  const getPhone = async (id: string) => {
    setRowBusy((m) => new Map(m).set(id, "phone"));
    onError(null);
    try {
      const res = await findLeadsApi<{ phone: string | null; status: "found" | "not_found"; usage: FindLeadsUsage }>(
        "/api/coach/find-leads/phone",
        { id }
      );
      onUsage(res.usage);
      setKnown((current) => {
        const person = current.get(id);
        if (!person) return current;
        return new Map(current).set(id, { ...person, phone: res.phone, phoneStatus: res.status });
      });
    } catch (e) {
      onError(e instanceof Error ? e.message : "Couldn't get the phone number.");
    } finally {
      setRowBusy((m) => {
        const next = new Map(m);
        next.delete(id);
        return next;
      });
    }
  };

  const addToContacts = async (target: { listId?: string; listName?: string }) => {
    const ids = [...selected];
    setAdding(true);
    onError(null);
    try {
      const res = await findLeadsApi<{
        added: number;
        skipped: number;
        blacklisted: number;
        targetListName: string | null;
      }>("/api/coach/find-leads/add", { ids, list_id: target.listId, list_name: target.listName });
      setKnown((current) => {
        const next = new Map(current);
        for (const id of ids) {
          const person = next.get(id);
          if (person) next.set(id, { ...person, inContacts: true });
        }
        return next;
      });
      setSelected(new Set());
      const where = res.targetListName ? `Contacts and “${res.targetListName}”` : "Contacts";
      const extras = [
        res.skipped ? `${formatNumber(res.skipped)} were there already` : "",
        res.blacklisted ? `${formatNumber(res.blacklisted)} are on your Blacklist` : "",
      ].filter(Boolean);
      onNotice({
        tone: "ok",
        text: `Added ${formatNumber(res.added)} to ${where}.${extras.length ? ` ${extras.join(", ")}.` : ""}`,
        link: true,
      });
    } catch (e) {
      onError(e instanceof Error ? e.message : "Couldn't add them to Contacts.");
    } finally {
      setAdding(false);
    }
  };

  const selectedNeedingEmail = [...selected].filter(needsEmail).length;

  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        {selected.size ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-700">
              <span className="font-semibold tabular-nums text-slate-900">{formatNumber(selected.size)}</span> picked
            </span>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className={`rounded text-sm font-medium text-[#0c5290] hover:underline ${focusRing}`}
            >
              Clear
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            <span className="font-semibold tabular-nums text-slate-900">{formatNumber(result.total)}</span>{" "}
            {result.total === 1 ? "person" : "people"}
            {result.viewable && result.total > result.viewable ? (
              <span
                className="text-slate-500"
                title={`You can page through the first ${formatNumber(result.viewable)}. Narrow the search to reach the rest.`}
              >
                {" "}
                · first {formatNumber(result.viewable)} shown
              </span>
            ) : null}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
        {selected.size ? (
          <div className="flex flex-wrap items-center gap-2">
            {emailRun ? (
              <span className="inline-flex items-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                Getting emails {formatNumber(emailRun.done)} of {formatNumber(emailRun.total)}
              </span>
            ) : (
              <Button
                size="small"
                variant="second"
                onClick={() => void getEmails([...selected])}
                disabled={busy || !selectedNeedingEmail}
                title={`Up to ${formatNumber(selectedNeedingEmail * EMAIL_CREDITS)} credits, only for emails we find.`}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden />
                {selectedNeedingEmail ? `Get ${formatNumber(selectedNeedingEmail)} emails` : "Emails done"}
              </Button>
            )}
            <AddMenu disabled={busy} busy={adding} count={selected.size} onAdd={(t) => void addToContacts(t)} />
          </div>
        ) : null}
          {aside}
        </div>
      </div>

      {people.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 sm:px-10">
          <h2 className="text-subhead text-slate-900">No one matches</h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600">
            Try fewer job titles, more team sizes, or another industry. Revenue and buying intent cut a list
            the most.
          </p>
        </div>
      ) : (
        <div
          className={`overflow-hidden rounded-lg border border-slate-200 bg-white transition-opacity ${searching ? "opacity-60" : ""}`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed border-separate border-spacing-0">
              <colgroup>
                <col style={{ width: 44 }} />
                <col style={{ width: "28%" }} />
                <col style={{ width: "20%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "21%" }} />
                <col style={{ width: "18%" }} />
                <col style={{ width: 40 }} />
              </colgroup>
              <thead className="bg-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-1 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={allOnPage}
                      onChange={toggleAll}
                      aria-label="Pick everyone on this page"
                      className="rounded border-slate-300 text-[#0c5290]"
                    />
                  </th>
                  <th className="py-2 pr-3 pl-1">Person</th>
                  <th className="px-3 py-2">Company</th>
                  <th className="px-3 py-2">Where</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-1 py-2">
                    <span className="sr-only">LinkedIn</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {people.map((person) => {
                  const picked = selected.has(person.id);
                  const rowState = rowBusy.get(person.id);
                  const meta = [person.teamSize?.replace(/ employees$/i, " staff"), person.industry]
                    .filter(Boolean)
                    .join(" · ");
                  const inEmailRun = emailRun !== null && picked && needsEmail(person.id) && !skipped.get(person.id);
                  return (
                    <tr key={person.id} className={picked ? "bg-sky-50/70" : "hover:bg-slate-50/80"}>
                      <td
                        className={`border-t border-slate-100 px-1 py-2.5 text-center ${
                          person.inContacts ? "shadow-[inset_3px_0_0_0_var(--color-emerald-500)]" : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={picked}
                          onChange={() => toggle(person.id)}
                          aria-label={`Pick ${person.name}`}
                          className="rounded border-slate-300 text-[#0c5290]"
                        />
                      </td>
                      <td className="border-t border-slate-100 py-2.5 pr-3 pl-1">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="relative shrink-0">
                            <ProspectTableAvatar name={person.name} />
                            {person.inContacts ? (
                              <span
                                className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white"
                                title="Already in your Contacts"
                              >
                                <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden />
                                <span className="sr-only">In your Contacts</span>
                              </span>
                            ) : null}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900" title={person.name}>
                              {person.name}
                            </p>
                            <p className="truncate text-caption text-slate-500" title={person.title ?? undefined}>
                              {person.title ?? "No title"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        {person.website ? (
                          <a
                            href={person.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-sm text-slate-800 hover:text-[#0c5290] hover:underline"
                            title={person.company ?? person.website}
                          >
                            {person.company ?? person.website}
                          </a>
                        ) : (
                          <p className="truncate text-sm text-slate-800">{person.company ?? "—"}</p>
                        )}
                        {meta ? <p className="truncate text-caption text-slate-500">{meta}</p> : null}
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        <p className="truncate text-sm text-slate-600" title={person.location ?? undefined}>
                          {shortPlace(person.location) ?? "—"}
                        </p>
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        <EmailCell
                          person={person}
                          busy={rowState === "email" || inEmailRun}
                          skipped={skipped.get(person.id)}
                          onGet={() => void getEmails([person.id])}
                          disabled={busy || rowState !== undefined}
                        />
                      </td>
                      <td className="border-t border-slate-100 px-3 py-2.5">
                        <PhoneCell
                          person={person}
                          busy={rowState === "phone"}
                          onGet={() => void getPhone(person.id)}
                          disabled={busy || rowState !== undefined}
                        />
                      </td>
                      <td className="border-t border-slate-100 px-1 py-2.5 text-center">
                        {person.linkedinUrl ? (
                          <a
                            href={person.linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0a66c2] ${focusRing}`}
                            aria-label={`${person.name} on LinkedIn`}
                          >
                            <LinkedInMark className="h-4 w-4" />
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={result.page} pageCount={pageCount} disabled={searching || busy} onPage={onPage} />
        </div>
      )}
    </>
  );
}

/** What a lookup on this screen taught us, kept when the same person comes back. */
function pickLearned(person: FoundPerson): Partial<FoundPerson> {
  const out: Partial<FoundPerson> = {};
  if (person.email || person.emailStatus === "not_found") {
    out.email = person.email;
    out.emailStatus = person.emailStatus;
  }
  if (person.phone || person.phoneStatus === "not_found") {
    out.phone = person.phone;
    out.phoneStatus = person.phoneStatus;
  }
  if (person.inContacts) out.inContacts = true;
  return out;
}
