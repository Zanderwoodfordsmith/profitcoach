"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { BookCallFromListModal } from "@/components/calls/BookCallFromListModal";
import { BookProspectModal } from "@/components/prospects/BookProspectModal";
import { CallsTable } from "@/components/calls/CallsTable";
import type { ProspectRow } from "@/lib/prospectRow";
import { CallsWeekView } from "@/components/calls/CallsWeekView";
import { CallsCalendarSettings } from "@/components/calls/CallsCalendarSettings";
import { CallsManageView } from "@/components/calls/CallsManageView";
import {
  CallsToolbar,
  type CallsToolbarMenu,
} from "@/components/calls/CallsToolbar";
import type { CallsWorkspaceView } from "@/components/calls/CallsViewSwitcher";
import { GoogleCalendarBookingCard } from "@/components/booking/GoogleCalendarBookingCard";
import { BookingCalendarProviderCard } from "@/components/settings/BookingCalendarProviderCard";
import { useCallsTableControls } from "@/hooks/useCallsTableControls";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import type { CallRow } from "@/lib/callRow";
import type {
  CalendarFilterItem,
  CalendarViewType,
} from "@/lib/calls/calendarView";
import type { CoachCalendarRow } from "@/lib/booking/coachCalendars";
import {
  callStatusClass,
  formatCallWhen,
  getCallDisplayName,
  getCallStatusLabel,
} from "@/lib/callStatusUi";
import { supabaseClient } from "@/lib/supabaseClient";
import { defaultCommunityCalendarTimezone } from "@/lib/communityCalendarTimezones";
import { fetchProfileRole } from "@/lib/getClients/cachedProfileRole";
import { getSessionUser } from "@/lib/supabaseAccessToken";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { fieldClass } from "@/components/ui/Field";
import { badgeClass } from "@/components/ui/Badge";

const LIST_DROPDOWN =
  "absolute left-0 z-[90] mt-1 w-[min(92vw,20rem)] rounded-md border border-slate-200 bg-white p-3 shadow-lg";
const CALENDAR_DROPDOWN =
  "absolute left-0 z-[90] mt-1 w-[min(92vw,20rem)] max-h-[min(70vh,32rem)] overflow-y-auto rounded-md border border-slate-200 bg-white px-3 shadow-lg";

type HubTab = "calendar" | "list" | "settings";

const CALLS_VIEW_KEY = "calls:last-view";

function parseCallsHubTab(raw: string | null): HubTab {
  if (raw === "settings" || raw === "calendars") return "settings";
  if (raw === "list") return "list";
  return "calendar";
}

type Props = {
  calls: CallRow[];
  loading: boolean;
  error: string | null;
  showCoachColumn?: boolean;
  appOrigin: string;
  callsBasePath: "/coach/calls" | "/admin/calls";
  onRowClick?: (row: CallRow) => void;
  onCallsChange?: (rows: CallRow[]) => void;
  coachFilterOptions?: Array<{ id: string; label: string }>;
  coachFilter?: string | "all";
  onCoachFilterChange?: (coachId: string | "all") => void;
  emptyMessage?: string;
};

export function CallsHub({
  calls,
  loading,
  error,
  showCoachColumn = false,
  appOrigin,
  callsBasePath,
  onRowClick,
  onCallsChange,
  coachFilterOptions,
  coachFilter,
  onCoachFilterChange,
  emptyMessage,
}: Props) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { impersonatingCoachId } = useImpersonation();
  const onAdminPath = pathname.startsWith("/admin");
  const [isAdminUser, setIsAdminUser] = useState(onAdminPath);
  const tab = parseCallsHubTab(searchParams.get("tab"));
  const selectedCalendarSlug = searchParams.get("calendar")?.trim() || null;
  const calendarEditorOpen = tab === "settings" && Boolean(selectedCalendarSlug);
  const lastWorkTab = useRef<CallsWorkspaceView>(
    tab === "list" ? "list" : "calendar"
  );
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [menu, setMenu] = useState<CallsToolbarMenu>(null);
  const [viewType, setViewType] = useState<CalendarViewType>("all");
  const [selectedCalendars, setSelectedCalendars] = useState<Set<string>>(
    () => new Set()
  );
  const [bookingCalendars, setBookingCalendars] = useState<CoachCalendarRow[]>(
    []
  );
  const [calendarsLoading, setCalendarsLoading] = useState(true);
  const [detail, setDetail] = useState<CallRow | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [bookProspect, setBookProspect] = useState<ProspectRow | null>(null);

  useEffect(() => {
    if (onAdminPath) {
      setIsAdminUser(true);
      return;
    }
    let cancelled = false;
    void (async () => {
      const user = await getSessionUser();
      if (!user || cancelled) return;
      const roleBody = (await fetchProfileRole(user.id)) as {
        role?: string;
      };
      if (!cancelled) {
        setIsAdminUser(roleBody.role === "admin");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onAdminPath]);

  useEffect(() => {
    let cancelled = false;
    setCalendarsLoading(true);
    void (async () => {
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) {
        if (!cancelled) setCalendarsLoading(false);
        return;
      }
      const res = await fetch("/api/coach/calendars", { headers });
      const body = (await res.json().catch(() => ({}))) as {
        calendars?: CoachCalendarRow[];
      };
      if (cancelled) return;
      setBookingCalendars(res.ok && Array.isArray(body.calendars) ? body.calendars : []);
      setCalendarsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [impersonatingCoachId]);

  function setTab(next: HubTab) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("calendar");
    if (next === "calendar") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Open on whichever view (Calendar or List) the coach was last on.
  const restoredView = useRef(false);
  useEffect(() => {
    if (tab === "calendar" || tab === "list") {
      lastWorkTab.current = tab;
      if (!restoredView.current) return;
      try {
        localStorage.setItem(CALLS_VIEW_KEY, tab);
      } catch {
        /* ignore */
      }
    }
  }, [tab]);

  useEffect(() => {
    if (restoredView.current) return;
    restoredView.current = true;
    if (searchParams.get("tab")) return;
    try {
      if (localStorage.getItem(CALLS_VIEW_KEY) === "list") setTab("list");
    } catch {
      /* storage blocked: stay on Calendar */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!menu) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (toolbarRef.current?.contains(target)) return;
      setMenu(null);
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [menu]);

  const calendarFilters = useMemo<CalendarFilterItem[]>(() => {
    const byName = new Map<string, CalendarFilterItem>();
    const booking = [...bookingCalendars].sort(
      (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)
    );
    for (const cal of booking) {
      const name = cal.name.trim();
      if (!name) continue;
      byName.set(name, { name, enabled: cal.is_enabled });
    }
    for (const row of calls) {
      const name = row.calendar_name?.trim() || row.title?.trim();
      if (!name || byName.has(name)) continue;
      byName.set(name, { name, enabled: true });
    }
    return Array.from(byName.values());
  }, [bookingCalendars, calls]);

  const offeredCalendarNames = useRef(new Set<string>());
  useEffect(() => {
    const toSelect: string[] = [];
    for (const item of calendarFilters) {
      if (offeredCalendarNames.current.has(item.name)) continue;
      offeredCalendarNames.current.add(item.name);
      if (item.enabled) toSelect.push(item.name);
    }
    if (toSelect.length === 0) return;
    setSelectedCalendars((prev) => {
      const next = new Set(prev);
      for (const name of toSelect) next.add(name);
      return next;
    });
  }, [calendarFilters]);

  const timezone = defaultCommunityCalendarTimezone();

  const selectedCoachIds = useMemo(() => {
    if (!showCoachColumn) return null;
    if (!coachFilter || coachFilter === "all") return null;
    return new Set([coachFilter]);
  }, [showCoachColumn, coachFilter]);

  const updateNativeStatus = useCallback(
    async (row: CallRow, status: "booked" | "cancelled" | "completed" | "noshow") => {
      if (row.source !== "native") return;
      setStatusBusy(true);
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) {
        setStatusBusy(false);
        return;
      }
      const res = await fetch(
        `/api/coach/bookings/${encodeURIComponent(row.id)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status }),
        }
      );
      setStatusBusy(false);
      if (!res.ok) return;

      const uiStatus =
        status === "booked"
          ? "confirmed"
          : status === "completed"
            ? "completed"
            : status;

      const next = calls.map((c) =>
        c.id === row.id
          ? {
              ...c,
              status_normalized: uiStatus,
              status_raw: status,
            }
          : c
      );
      onCallsChange?.(next);
      setDetail((d) =>
        d?.id === row.id
          ? { ...d, status_normalized: uiStatus, status_raw: status }
          : d
      );
    },
    [calls, impersonatingCoachId, onCallsChange]
  );

  /** Calendar (GHL) calls: GHL never says if they showed, so the coach marks it. */
  const updateGhlOutcome = useCallback(
    async (row: CallRow, outcome: "completed" | "noshow" | null) => {
      if (row.source !== "ghl") return;
      setStatusBusy(true);
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) {
        setStatusBusy(false);
        return;
      }
      const res = await fetch(
        `/api/coach/calls/ghl/${encodeURIComponent(row.id)}`,
        { method: "PATCH", headers, body: JSON.stringify({ outcome }) }
      );
      setStatusBusy(false);
      if (!res.ok) return;

      const patch = {
        coach_outcome: outcome,
        status_normalized: outcome ?? row.ghl_status ?? "confirmed",
      };
      onCallsChange?.(calls.map((c) => (c.id === row.id ? { ...c, ...patch } : c)));
      setDetail((d) => (d?.id === row.id ? { ...d, ...patch } : d));
    },
    [calls, impersonatingCoachId, onCallsChange]
  );

  const openCallDetail = useCallback(
    async (row: CallRow) => {
      setDetail(row);
      if (row.source !== "native") return;
      const headers = await getCoachAuthHeaders(impersonatingCoachId);
      if (!headers) return;
      try {
        const res = await fetch(`/api/coach/bookings/${row.id}`, { headers });
        const body = (await res.json().catch(() => ({}))) as {
          booking?: {
            zoom_recording_url?: string | null;
            zoom_transcript_text?: string | null;
          };
        };
        if (!res.ok || !body.booking) return;
        setDetail((current) =>
          current?.id === row.id
            ? {
                ...current,
                zoom_recording_url:
                  body.booking?.zoom_recording_url ?? current.zoom_recording_url,
                zoom_transcript_text:
                  body.booking?.zoom_transcript_text ??
                  current.zoom_transcript_text,
              }
            : current
        );
      } catch {
        /* keep the row we already have */
      }
    },
    [impersonatingCoachId]
  );

  function toggleCalendar(name: string) {
    setSelectedCalendars((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  const listFiltered = useMemo(() => {
    if (!isAdminUser || selectedCalendars.size === 0) return calls;
    return calls.filter((c) => {
      const n = c.calendar_name ?? c.title ?? "";
      return selectedCalendars.has(n);
    });
  }, [calls, selectedCalendars, isAdminUser]);

  const listControls = useCallsTableControls({
    calls: listFiltered,
    searchTerm: search,
    coachFilterOptions,
    coachFilter,
    onCoachFilterChange,
  });

  const workspaceView: CallsWorkspaceView = tab === "list" ? "list" : "calendar";

  const calendarFilterCount = useMemo(() => {
    let count = 0;
    const enabled = calendarFilters.filter((item) => item.enabled);
    const allEnabledSelected =
      enabled.length > 0 &&
      enabled.every((item) => selectedCalendars.has(item.name)) &&
      selectedCalendars.size === enabled.length;
    if (calendarFilters.length > 0 && !allEnabledSelected) count += 1;
    if (viewType !== "all") count += 1;
    if (showCoachColumn && coachFilter && coachFilter !== "all") count += 1;
    return count;
  }, [
    calendarFilters,
    selectedCalendars,
    viewType,
    showCoachColumn,
    coachFilter,
  ]);

  const filterCount =
    workspaceView === "list" ? listControls.filterCount : calendarFilterCount;

  const settingsHref = `${callsBasePath}?tab=settings`;

  const callList = (
    <CallsTable
      rows={listControls.sortedCalls}
      loading={loading}
      error={error}
      onRowClick={onRowClick}
      emptyMessage={emptyMessage}
      showCoachColumn={showCoachColumn}
      renderCallStatus={(row) =>
        row.source === "native" ? (
          <select
            className={fieldClass("select", "small", "w-auto")}
            disabled={statusBusy}
            value={
              row.status_normalized === "confirmed"
                ? "booked"
                : row.status_normalized === "completed"
                  ? "completed"
                  : row.status_normalized
            }
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const v = e.target.value as
                | "booked"
                | "cancelled"
                | "completed"
                | "noshow";
              void updateNativeStatus(row, v);
            }}
          >
            <option value="booked">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="noshow">No-show</option>
            <option value="cancelled">Cancelled</option>
          </select>
        ) : (
          <select
            className={fieldClass("select", "small", "w-auto")}
            disabled={statusBusy}
            value={row.coach_outcome ?? ""}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const v = e.target.value;
              void updateGhlOutcome(
                row,
                v === "completed" || v === "noshow" ? v : null
              );
            }}
          >
            <option value="">{getCallStatusLabel(row.ghl_status)}</option>
            <option value="completed">Completed</option>
            <option value="noshow">No-show</option>
          </select>
        )
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {tab === "settings" ? (
        <div className="flex w-full min-w-0 flex-col gap-4">
          <button
            type="button"
            onClick={() => setTab(lastWorkTab.current)}
            className="inline-flex w-fit items-center gap-1 text-sm font-medium text-sky-700 hover:underline"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
            Calls
          </button>
          {!calendarEditorOpen && onAdminPath && !impersonatingCoachId ? (
            <p className={cardClass("plain", "px-4 py-3 text-sm text-slate-600")}>
              These are{" "}
              <span className="font-medium text-slate-800">
                your personal booking calendars
              </span>{" "}
              (same system coaches use). Team support-call pages are managed
              under{" "}
              <a
                href="/admin/support?tab=settings"
                className="font-medium text-sky-700 hover:underline"
              >
                Support → Settings
              </a>
              .
            </p>
          ) : null}
          <CallsCalendarSettings
            appOrigin={appOrigin}
            callsBasePath={callsBasePath}
            selectedCalendarSlug={selectedCalendarSlug}
            sidebarTop={
              calendarEditorOpen ? null : (
                <Suspense
                  fallback={
                    <section className={cardClass("plain", "p-4")}>
                      <p className="text-sm text-slate-600">
                        Loading integrations…
                      </p>
                    </section>
                  }
                >
                  <GoogleCalendarBookingCard
                    returnTo={`${callsBasePath}?tab=settings`}
                  />
                </Suspense>
              )
            }
            sidebarBottom={
              calendarEditorOpen ? null : (
                <BookingCalendarProviderCard compact />
              )
            }
          />
        </div>
      ) : (
        <>
          <div ref={toolbarRef}>
            <CallsToolbar
              search={search}
              onSearchChange={setSearch}
              view={workspaceView}
              onViewChange={(next) => {
                setMenu(null);
                setTab(next);
              }}
              menu={menu}
              onMenuChange={setMenu}
              filterCount={filterCount}
              filterMenu={
                workspaceView === "list" ? (
                  <div role="menu" className={LIST_DROPDOWN}>
                    <div className="space-y-3">
                      {listControls.showCoachFilter ? (
                        <div>
                          <label
                            htmlFor="call-coach-filter"
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            Coach
                          </label>
                          <select
                            id="call-coach-filter"
                            value={listControls.coachFilter}
                            onChange={(e) =>
                              listControls.setCoachFilter(
                                (e.target.value || "all") as string | "all"
                              )
                            }
                            className={fieldClass("select", "normal")}
                          >
                            <option value="all">All coaches</option>
                            {listControls.coachFilterOptions?.map((coach) => (
                              <option key={coach.id} value={coach.id}>
                                {coach.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                      <div>
                        <label
                          htmlFor="call-timing-filter"
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          Timing
                        </label>
                        <select
                          id="call-timing-filter"
                          value={listControls.timingFilter}
                          onChange={(e) =>
                            listControls.setTimingFilter(
                              e.target.value as typeof listControls.timingFilter
                            )
                          }
                          className={fieldClass("select", "normal")}
                        >
                          <option value="all">All</option>
                          <option value="upcoming">Upcoming</option>
                          <option value="past">Past</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="call-status-filter"
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          Call status
                        </label>
                        <select
                          id="call-status-filter"
                          value={listControls.statusFilter}
                          onChange={(e) =>
                            listControls.setStatusFilter(
                              e.target.value as typeof listControls.statusFilter
                            )
                          }
                          className={fieldClass("select", "normal")}
                        >
                          <option value="all">All</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="completed">Completed</option>
                          <option value="noshow">No-show</option>
                          <option value="cancelled">Cancelled</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div role="menu" className={CALENDAR_DROPDOWN}>
                    <CallsManageView
                      calendars={calendarFilters}
                      calendarsLoading={calendarsLoading}
                      settingsHref={settingsHref}
                      selectedCalendars={selectedCalendars}
                      onToggleCalendar={toggleCalendar}
                      viewType={viewType}
                      onViewTypeChange={setViewType}
                      showCoachFilter={Boolean(
                        showCoachColumn &&
                          coachFilterOptions &&
                          onCoachFilterChange
                      )}
                      coachFilterOptions={coachFilterOptions}
                      coachFilter={coachFilter}
                      onCoachFilterChange={onCoachFilterChange}
                    />
                  </div>
                )
              }
              sortActive={listControls.hasActiveSort}
              sortMenu={
                <div role="menu" className={LIST_DROPDOWN}>
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="call-sort-field"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        Sort by
                      </label>
                      <select
                        id="call-sort-field"
                        value={listControls.sortField}
                        onChange={(e) =>
                          listControls.setSortField(
                            e.target.value as typeof listControls.sortField
                          )
                        }
                        className={fieldClass("select", "normal")}
                      >
                        <option value="start_time">Call time</option>
                        <option value="created_at">Date added</option>
                        <option value="prospect">Prospect</option>
                        <option value="status">Call status</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="call-sort-order"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        Order
                      </label>
                      <select
                        id="call-sort-order"
                        value={listControls.sortOrder}
                        onChange={(e) =>
                          listControls.setSortOrder(
                            e.target.value as typeof listControls.sortOrder
                          )
                        }
                        className={fieldClass("select", "normal")}
                      >
                        {listControls.sortOrderOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              }
              onSettings={() => setTab("settings")}
              onBook={() => setBookPickerOpen(true)}
            />
          </div>

          {workspaceView === "calendar" ? (
            <CallsWeekView
              calls={calls}
              timezone={timezone}
              selectedCalendarNames={selectedCalendars}
              selectedCoachIds={selectedCoachIds}
              viewType={viewType}
              search={search}
              settingsHref={settingsHref}
              onSelectCall={(row) => {
                void openCallDetail(row);
              }}
            />
          ) : (
            callList
          )}
        </>
      )}

      {detail ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal
          onClick={() => setDetail(null)}
        >
          <div
            className={cardClass("raised", "w-full max-w-md p-5")}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-slate-900">
              {getCallDisplayName(detail)}
            </h3>
            <p className="mt-1 text-sm text-slate-600">{detail.prospect_name}</p>
            <p className="mt-3 text-sm text-slate-700">
              {formatCallWhen(detail.start_time) ?? "—"}
            </p>
            <p className="mt-2">
              <span
                className={badgeClass("grey", callStatusClass(detail.status_normalized))}
              >
                {getCallStatusLabel(detail.status_normalized)}
              </span>
            </p>
            {detail.meeting_join_url ? (
              <a
                href={detail.meeting_join_url}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-sm font-medium text-sky-700 hover:underline"
              >
                Join meeting
              </a>
            ) : null}
            {detail.zoom_recording_url ? (
              <a
                href={detail.zoom_recording_url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 block text-sm font-medium text-sky-700 hover:underline"
              >
                Watch recording
              </a>
            ) : null}
            {detail.zoom_transcript_text ? (
              <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                {detail.zoom_transcript_text}
              </pre>
            ) : null}
            {detail.prospect_email ? (
              <p className="mt-2 text-sm text-slate-600">{detail.prospect_email}</p>
            ) : null}
            {detail.source === "native" ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {(
                  [
                    ["booked", "Confirmed"],
                    ["completed", "Completed"],
                    ["noshow", "No-show"],
                    ["cancelled", "Cancelled"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    disabled={statusBusy}
                    className={buttonClass("second", "small")}
                    onClick={() => void updateNativeStatus(detail, value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {(
                  [
                    [null, getCallStatusLabel(detail.ghl_status)],
                    ["completed", "Completed"],
                    ["noshow", "No-show"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    disabled={statusBusy}
                    className={buttonClass("second", "small")}
                    onClick={() => void updateGhlOutcome(detail, value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className={buttonClass("main", "normal", "mt-5 w-full")}
              onClick={() => {
                onRowClick?.(detail);
                setDetail(null);
              }}
            >
              {detail.contact_id ? "Open contact" : "Close"}
            </button>
          </div>
        </div>
      ) : null}

      <BookCallFromListModal
        open={bookPickerOpen}
        onClose={() => setBookPickerOpen(false)}
        onPick={(prospect) => {
          setBookPickerOpen(false);
          setBookProspect(prospect);
        }}
      />
      <BookProspectModal
        prospect={bookProspect}
        onClose={() => setBookProspect(null)}
        onBooked={(row, nextCall) => {
          const added: CallRow = {
            id: `${row.id}:${nextCall.start_time}`,
            contact_id: row.id,
            coach_id: row.coach_id ?? null,
            coach_name: row.coach_name ?? null,
            coach_business_name: row.coach_business_name ?? null,
            prospect_name: row.full_name,
            prospect_email: row.email,
            prospect_phone: row.phone,
            business_name: row.business_name,
            calendar_name: nextCall.calendar_name,
            calendar_id: null,
            calendar_slug: null,
            title: nextCall.title,
            status_normalized: nextCall.status_normalized || "confirmed",
            status_raw: "booked",
            start_time: nextCall.start_time,
            end_time: null,
            created_at: new Date().toISOString(),
            match_status: "matched",
            source: "native",
            meeting_join_url: null,
            zoom_recording_url: null,
            zoom_transcript_text: null,
          };
          onCallsChange?.([added, ...calls]);
          setBookProspect(null);
        }}
      />
    </div>
  );
}
