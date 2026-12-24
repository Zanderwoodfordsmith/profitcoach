"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ExternalLink, Link2, Plus, X } from "lucide-react";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { MAX_POOL_ITEMS_PER_REQUEST } from "@/lib/leadLists/audienceListShared";
import type { ParsedProspectCsvRow } from "@/lib/prospects/parseProspectsCsv";
import { CsvColumnMatch } from "@/components/prospects/CsvColumnMatch";
import { CsvUploadDropzone } from "@/components/prospects/CsvUploadDropzone";
import {
  applyCsvColumnMap,
  guessCsvColumnMap,
  readCsvForMatching,
  type CsvColumnMapping,
} from "@/lib/prospects/csvColumnMatch";
import { splitPersonName } from "@/lib/leadLists/audienceListShared";
import { poolIdentityKey } from "@/lib/pool/identity";
import {
  extraImportTeamSizeOptions,
  formatImportTeamSizeList,
  implicitImportTeamSizes,
  salesNavUrlWithImportTeamSizes,
} from "@/lib/salesNavigator/importHeadcounts";
import {
  classifySalesNavUrl,
  salesNavSingleSearchNote,
} from "@/lib/salesNavigator/classifySalesNavUrl";
import {
  unwatchSalesNavImport,
  watchSalesNavImport,
  poolImportStatusPath,
  type PoolImportKind,
} from "@/lib/salesNavigator/importJobWatch";
import {
  SALES_NAV_POOL_LIMIT_OPTIONS,
  type SalesNavPoolSizeValue,
} from "@/lib/salesNavigator/importSizing";
import {
  SALES_NAV_BASE_SEARCH_1ST_URL,
  SALES_NAV_BASE_SEARCH_URL,
} from "@/lib/salesNavigator/salesNavLinks";
import {
  GOOGLE_MAPS_COUNTRIES,
  GOOGLE_MAPS_COUNTRY_OTHER,
  GOOGLE_MAPS_DEFAULT_COUNTRY,
  GOOGLE_MAPS_US_STATES,
  formatGoogleMapsLocationHint,
  googleMapsNeedsUsState,
  isGoogleMapsCountryCode,
  isGoogleMapsUsStateCode,
  resolveGoogleMapsLocation,
  type GoogleMapsCountryCode,
  type GoogleMapsUsStateCode,
} from "@/lib/googleMaps/location";
import { GOOGLE_MAPS_SIZE_OPTIONS, formatGoogleMapsSizeOption } from "@/lib/googleMaps/cost";
import {
  formatGoogleSearchSizeOption,
  GOOGLE_SEARCH_SIZE_OPTIONS,
} from "@/lib/googleSearch/cost";
import { formatGoogleSearchSplitHint } from "@/lib/googleSearch/searchTerms";
import {
  GOOGLE_MAPS_MAX_SEARCH_TERMS,
  formatGoogleMapsSplitHint,
  parseGoogleMapsSearchTerms,
} from "@/lib/googleMaps/searchTerms";
import { GoogleMapsImportWaitPanel } from "@/components/campaigns/GoogleMapsImportWaitPanel";
import { SalesNavBlueprintSuggest } from "@/components/campaigns/SalesNavBlueprintSuggest";
import { SalesNavLeadListPicker } from "@/components/campaigns/SalesNavLeadListPicker";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { useGlassPlacement } from "@/components/ui/Modal";
import "@/components/ui/glassModal.css";
import {
  PoolImportPicker,
  type PoolImportPreset,
} from "@/components/campaigns/PoolImportPicker";
import {
  POOL_IMPORT_OPTIONS,
  type PoolImportMode,
} from "@/components/campaigns/poolImportOptions";
import { fieldClass } from "@/components/ui/Field";

export { POOL_IMPORT_OPTIONS, type PoolImportMode };

const MAPS_TERM_PLACEHOLDERS = [
  "dentists",
  "orthodontist",
  "dental clinic",
  "gyms",
  "cafes",
];

type Mode = "pick" | PoolImportMode;
type SalesNavSource = "first" | "custom";

const SALES_NAV_IMPORT_SOURCES: Array<{
  id: SalesNavSource;
  title: string;
  body: string;
  url: string | null;
}> = [
  {
    id: "first",
    title: "1st degree",
    body: "Classroom filters, your connections only. Company sizes 1-10, 11-50 and 51-200.",
    url: SALES_NAV_BASE_SEARCH_1ST_URL,
  },
  {
    id: "custom",
    title: "Custom URL",
    body: "Paste a people-search link, including a saved search.",
    url: null,
  },
];

const MODE_TITLES: Record<Mode, string> = {
  pick: "Add people",
  search: "Sales Navigator import",
  maps: "Google Maps",
  google: "Google Search",
  csv: "Upload CSV",
  one: "Add one person",
};

type ImportProgress = {
  progressCount: number;
  targetCount: number;
  phase: "scraping" | "finalizing";
  segmentLabel: string | null;
  segmentIndex: number;
  segmentTotal: number;
  peopleFound?: number;
};

type PlaceDraft = {
  terms: string[];
  location: string;
  maxPlaces: number;
  country: GoogleMapsCountryCode;
  countryOther: string;
  usState: GoogleMapsUsStateCode | "";
};

type BusinessKind = "google_maps" | "google_search";

type BusinessRun = {
  id: string;
  kind: BusinessKind;
  startedAt: string;
  progress: ImportProgress;
  saveListId: string;
  saveListName: string;
  draft: PlaceDraft;
};

function emptyPlaceDraft(): PlaceDraft {
  return {
    terms: [""],
    location: "",
    maxPlaces: 100,
    country: GOOGLE_MAPS_DEFAULT_COUNTRY,
    countryOther: "",
    usState: "",
  };
}

const MAPS_SELECT_CLASS = fieldClass("select", "normal", "[color-scheme:light]");
const MAPS_COUNTRY_STORAGE_KEY = "profit-coach.google-maps-country";
const MAPS_US_STATE_STORAGE_KEY = "profit-coach.google-maps-us-state";
const UNIPILE_POLL_MS = 5_000;

function supportTicketLink(message: string, href: string) {
  const needle = "support ticket";
  const index = message.toLowerCase().indexOf(needle);
  if (index === -1) return message;
  return (
    <>
      {message.slice(0, index)}
      <a href={href} className="font-medium underline">
        {message.slice(index, index + needle.length)}
      </a>
      {message.slice(index + needle.length)}
    </>
  );
}

function loadStoredMapsCountry(): GoogleMapsCountryCode {
  if (typeof window === "undefined") return GOOGLE_MAPS_DEFAULT_COUNTRY;
  try {
    const raw = window.localStorage.getItem(MAPS_COUNTRY_STORAGE_KEY);
    if (isGoogleMapsCountryCode(raw)) return raw;
  } catch {
    // ignore
  }
  return GOOGLE_MAPS_DEFAULT_COUNTRY;
}

function storeMapsCountry(code: GoogleMapsCountryCode) {
  try {
    window.localStorage.setItem(MAPS_COUNTRY_STORAGE_KEY, code);
  } catch {
    // ignore
  }
}

function loadStoredMapsUsState(): GoogleMapsUsStateCode | "" {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.localStorage.getItem(MAPS_US_STATE_STORAGE_KEY);
    if (isGoogleMapsUsStateCode(raw)) return raw;
  } catch {
    // ignore
  }
  return "";
}

function storeMapsUsState(code: GoogleMapsUsStateCode) {
  try {
    window.localStorage.setItem(MAPS_US_STATE_STORAGE_KEY, code);
  } catch {
    // ignore
  }
}

type CsvListChoice = { id: string; name: string };

type Props = {
  open: boolean;
  onClose: () => void;
  onImported: (info?: { listId?: string | null }) => void | Promise<void>;
  /** Opens on this step instead of the chooser. */
  initialMode?: Mode;
  /** Google Maps search terms to fill in when it opens. */
  initialMapsTerms?: string[];
  /** Sales Navigator source to pick when it opens. */
  initialSalesNavSource?: PoolImportPreset["salesNavSource"];
  pickTitle?: string;
  pickSubtitle?: string;
  /** Extra row on the chooser, above the pool import methods. */
  leadingOption?: { title: string; body: string; onSelect: () => void };
  /** People just written by Add one person, paste, or CSV — not a whole list. */
  onAddedPeople?: (
    people: Array<{
      linkedin_url?: string | null;
      email?: string | null;
      phone?: string | null;
      first_name?: string | null;
      last_name?: string | null;
      company?: string | null;
      title?: string | null;
    }>
  ) => void | Promise<void>;
  /** List tab this import was opened from. Pool when they are on All. */
  currentListId?: string | null;
  currentListName?: string | null;
  /** An empty list that's open: searches fill it instead of making a new list. */
  fillListId?: string | null;
  audienceLists?: CsvListChoice[];
  onListReady?: (list: { id: string; name: string }) => void;
  /** Add one person: on success the box closes and this shows the result instead. */
  onNotice?: (message: string) => void;
  onImportStarted?: (info: {
    jobId: string;
    saveListId: string;
    saveListName: string;
    targetCount: number;
    kind: PoolImportKind;
  }) => void;
};

function peopleFromImportInput(input: {
  people?: unknown;
  text?: string;
}): Array<{
  linkedin_url?: string | null;
  email?: string | null;
  phone?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  title?: string | null;
}> {
  const rows: Array<{
    linkedin_url?: string | null;
    email?: string | null;
    phone?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    company?: string | null;
    title?: string | null;
  }> = [];
  const textOf = (row: Record<string, unknown>, key: string) =>
    typeof row[key] === "string" ? (row[key] as string) : null;

  if (Array.isArray(input.people)) {
    for (const person of input.people) {
      if (!person || typeof person !== "object") continue;
      const row = person as Record<string, unknown>;
      rows.push({
        linkedin_url: textOf(row, "linkedin_url"),
        email: textOf(row, "email"),
        phone: textOf(row, "phone"),
        first_name: textOf(row, "first_name"),
        last_name: textOf(row, "last_name"),
        company: textOf(row, "company"),
        title: textOf(row, "title") ?? textOf(row, "job_title"),
      });
    }
  }
  if (input.text?.trim()) {
    for (const line of input.text.split(/\n/)) {
      const url = line.split(",")[0]?.trim();
      if (url) rows.push({ linkedin_url: url });
    }
  }
  return rows.filter((row) => row.linkedin_url || row.email || row.phone);
}

export function ImportPoolModal({
  open,
  onClose,
  onImported,
  onImportStarted,
  initialMode = "pick",
  initialMapsTerms,
  initialSalesNavSource,
  pickTitle,
  pickSubtitle,
  leadingOption,
  onAddedPeople,
  onNotice,
  currentListId = null,
  currentListName = null,
  fillListId = null,
  audienceLists = [],
  onListReady,
}: Props) {
  const pathname = usePathname();
  const onImportedRef = useRef(onImported);
  onImportedRef.current = onImported;
  const onImportStartedRef = useRef(onImportStarted);
  onImportStartedRef.current = onImportStarted;
  const onAddedPeopleRef = useRef(onAddedPeople);
  onAddedPeopleRef.current = onAddedPeople;
  const openedRef = useRef(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  useGlassPlacement(overlayRef, open);

  /** Go to a step, filling in what the preset carries. */
  function applyPreset(
    preset: Omit<PoolImportPreset, "mode"> & { mode?: Mode }
  ) {
    setMode(preset.mode ?? "pick");
    setError(null);
    setNotice(null);
    if (preset.mapsTerms?.length) {
      const terms = preset.mapsTerms;
      setMapsDraft((draft) => ({ ...draft, terms }));
    }
    const source = SALES_NAV_IMPORT_SOURCES.find(
      (s) => s.id === preset.salesNavSource
    );
    if (source) {
      setSalesNavSource(source.id);
      setExtraTeamSizes([]);
      setSearchUrl(source.url ?? "");
    }
  }

  useEffect(() => {
    if (open && !openedRef.current) {
      applyPreset({
        mode: initialMode,
        mapsTerms: initialMapsTerms,
        salesNavSource: initialSalesNavSource,
      });
    }
    openedRef.current = open;
  }, [open, initialMode, initialMapsTerms, initialSalesNavSource]);
  const [mode, setMode] = useState<Mode>("pick");
  const [csvStage, setCsvStage] = useState<"where" | "file" | "match">("where");
  const [csvDest, setCsvDest] = useState<"current" | "new" | "existing">(
    "current"
  );
  const [csvNewName, setCsvNewName] = useState("");
  const [csvExistingId, setCsvExistingId] = useState("");
  const [csvText, setCsvText] = useState<string | null>(null);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvSamples, setCsvSamples] = useState<string[][]>([]);
  const [csvMap, setCsvMap] = useState<CsvColumnMapping>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchUrl, setSearchUrl] = useState("");
  /** Their LinkedIn can open a lead list's own page. */
  const [leadLists, setLeadLists] = useState(false);
  /** Another Sales Navigator import is going: ask whether to wait for it or cancel it. */
  const [busyImport, setBusyImport] = useState<{ id: string; name: string | null; progressCount: number } | null>(null);
  const [salesNavSource, setSalesNavSource] = useState<SalesNavSource | null>(
    null
  );
  const [poolSize, setPoolSize] = useState<SalesNavPoolSizeValue>("all");
  const [extraTeamSizes, setExtraTeamSizes] = useState<string[]>([]);
  const [mapsDraft, setMapsDraft] = useState<PlaceDraft>(emptyPlaceDraft);
  const [searchDraft, setSearchDraft] = useState<PlaceDraft>(emptyPlaceDraft);
  const [mapsRun, setMapsRun] = useState<BusinessRun | null>(null);
  const [searchRun, setSearchRun] = useState<BusinessRun | null>(null);

  useEffect(() => {
    const country = loadStoredMapsCountry();
    const usState = loadStoredMapsUsState();
    setMapsDraft((draft) => ({ ...draft, country, usState }));
    setSearchDraft((draft) => ({ ...draft, country, usState }));
  }, []);

  const [pasteText, setPasteText] = useState("");
  const [showPasteLinks, setShowPasteLinks] = useState(false);
  const [oneUrl, setOneUrl] = useState("");
  const [oneName, setOneName] = useState("");
  const [oneTitle, setOneTitle] = useState("");
  const [oneCompany, setOneCompany] = useState("");
  const [oneEmail, setOneEmail] = useState("");
  const [onePhone, setOnePhone] = useState("");

  useEffect(() => {
    const jobs = [mapsRun, searchRun].filter(
      (run): run is BusinessRun => run != null
    );
    if (jobs.length === 0) return;
    let cancelled = false;

    async function pollJob(job: BusinessRun) {
      const headers = await getCoachAuthHeaders();
      if (!headers || cancelled) return;
      const path = poolImportStatusPath(job.kind, job.id);
      let res = await fetch(path, { headers });
      if (res.status === 401) {
        const retryHeaders = await getCoachAuthHeaders();
        if (!retryHeaders || cancelled) return;
        res = await fetch(path, { headers: retryHeaders });
      }
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        status?: string;
        progressCount?: number;
        targetCount?: number;
        scrapedCount?: number;
        added?: number;
        peopleFound?: number;
        phase?: "scraping" | "finalizing" | null;
      };
      if (cancelled) return;
      const setRun = job.kind === "google_maps" ? setMapsRun : setSearchRun;
      if (!res.ok) {
        // Stale JWT or a sync blip — keep polling; do not kill a running job.
        if (res.status === 401 || res.status === 502) return;
        setError(body.error || "Import failed.");
        setBusy(false);
        unwatchSalesNavImport(job.id);
        setRun(null);
        return;
      }

      const progressCount = Math.max(
        0,
        body.progressCount ?? body.scrapedCount ?? 0
      );
      const progress: ImportProgress = {
        progressCount,
        targetCount: Math.max(0, body.targetCount ?? job.progress.targetCount),
        phase: body.phase === "finalizing" ? "finalizing" : "scraping",
        segmentLabel: null,
        segmentIndex: 0,
        segmentTotal: 1,
        peopleFound: Math.max(0, body.peopleFound ?? 0),
      };

      if (body.status === "succeeded") {
        unwatchSalesNavImport(job.id);
        setRun(null);
        setBusy(false);
        const added = Math.max(0, body.added ?? progressCount);
        const peopleFound = Math.max(0, body.peopleFound ?? 0);
        const savedAs = job.saveListName
          ? ` Also saved as “${job.saveListName}”.`
          : "";
        setNotice(
          `Added ${added.toLocaleString()} ${
            added === 1 ? "business" : "businesses"
          } to the pool${
            peopleFound
              ? ` · ${peopleFound.toLocaleString()} ${
                  peopleFound === 1 ? "person" : "people"
                } found`
              : ""
          }.${savedAs}`
        );
        await onImportedRef.current(
          job.saveListId ? { listId: job.saveListId } : undefined
        );
        return;
      }
      if (body.status === "failed") {
        unwatchSalesNavImport(job.id);
        setRun(null);
        setBusy(false);
        setError(body.error || "Import failed.");
        return;
      }

      setRun((prev) =>
        prev && prev.id === job.id ? { ...prev, progress } : prev
      );
    }

    void Promise.all(jobs.map((job) => pollJob(job)));
    const handle = window.setInterval(() => {
      void Promise.all(jobs.map((job) => pollJob(job)));
    }, UNIPILE_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [mapsRun?.id, searchRun?.id]);

  const visibleRun = mode === "google" ? searchRun : mapsRun;
  const visibleDraft =
    visibleRun?.draft ?? (mode === "google" ? searchDraft : mapsDraft);
  const mapsParsedTerms = parseGoogleMapsSearchTerms(visibleDraft.terms);
  const mapsSplitHint = formatGoogleMapsSplitHint(
    visibleDraft.maxPlaces,
    mapsParsedTerms.length
  );
  const searchSplitHint = formatGoogleSearchSplitHint(
    visibleDraft.maxPlaces,
    mapsParsedTerms.length
  );
  const mapsResolvedLocation = resolveGoogleMapsLocation({
    city: visibleDraft.location,
    countryCode: visibleDraft.country,
    countryName: visibleDraft.countryOther,
    stateCode: visibleDraft.usState || null,
  });
  const mapsLocationReady = !("error" in mapsResolvedLocation);
  const salesNavPaste = classifySalesNavUrl(searchUrl.trim(), { leadLists });
  const salesNavUrlReady = salesNavPaste.kind !== "rejected";
  const salesNavSingleNote = salesNavSingleSearchNote(salesNavPaste);
  const importTeamBase = salesNavPaste.kind === "query"
    ? implicitImportTeamSizes(searchUrl.trim())
    : [];
  // Extra sizes belong on 1st degree only. A custom URL already carries
  // company-size filters from Sales Navigator.
  const importTeamExtras =
    salesNavSource === "first" && salesNavUrlReady
      ? extraImportTeamSizeOptions(searchUrl.trim())
      : [];
  const importTeamExtraSelected = extraTeamSizes.filter((label) =>
    importTeamExtras.some((band) => band.label === label)
  );
  const importTeamSummary = formatImportTeamSizeList([
    ...importTeamBase,
    ...importTeamExtraSelected,
  ]);

  if (!open) return null;

  function reset() {
    setMode("pick");
    setBusy(false);
    setError(null);
    setNotice(null);
    setSearchUrl("");
    setBusyImport(null);
    setSalesNavSource(null);
    setPoolSize("all");
    setExtraTeamSizes([]);
    setMapsRun(null);
    setSearchRun(null);
    setMapsDraft((draft) => ({
      ...emptyPlaceDraft(),
      country: draft.country,
      usState: draft.usState,
    }));
    setSearchDraft((draft) => ({
      ...emptyPlaceDraft(),
      country: draft.country,
      usState: draft.usState,
    }));
    setPasteText("");
    setShowPasteLinks(false);
    setOneUrl("");
    setOneName("");
    setOneTitle("");
    setOneCompany("");
    setOneEmail("");
    setOnePhone("");
    setCsvStage("where");
    setCsvDest("current");
    setCsvNewName("");
    setCsvExistingId("");
    setCsvText(null);
    setCsvHeaders([]);
    setCsvSamples([]);
    setCsvMap([]);
  }

  function close() {
    reset();
    onClose();
  }

  async function startSalesNavImport(ifRunning?: "queue" | "stop") {
    const url = searchUrl.trim();
    const paste = classifySalesNavUrl(url, { leadLists });
    if (paste.kind === "rejected") {
      setError(paste.message);
      return;
    }
    let importUrl = url;
    if (salesNavSource === "first") {
      try {
        importUrl = salesNavUrlWithImportTeamSizes(url, extraTeamSizes);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not apply company-size filters to that URL."
        );
        return;
      }
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await getCoachAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const cap = poolSize === "all" ? 0 : poolSize;
      const res = await fetch("/api/coach/sales-nav-import", {
        method: "POST",
        headers,
        body: JSON.stringify({
          salesNavUrl: importUrl,
          ...(cap ? { poolLimit: cap } : {}),
          ...(fillListId ? { saveListId: fillListId } : {}),
          ...(ifRunning ? { ifRunning } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        busy?: { id: string; name: string | null; progressCount: number };
        status?: string;
        jobId?: string;
        targetCount?: number;
        segmented?: boolean;
        segmentTotal?: number;
        segmentLabels?: string[];
        saveListId?: string | null;
        saveListName?: string | null;
      };
      if (res.status === 409 && body.busy) {
        setBusyImport(body.busy);
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(body.error || "Import failed.");
      if (!body.jobId) throw new Error("Import started but no job id was returned.");
      if (!body.saveListId) {
        throw new Error("Import started but no list was created.");
      }
      // They chose to cancel it, so don't tell them it failed.
      if (ifRunning === "stop" && busyImport) unwatchSalesNavImport(busyImport.id);
      setBusyImport(null);
      const prefix = pathname.startsWith("/admin") ? "/admin" : "/coach";
      const saveListName = body.saveListName?.trim() || "Sales Nav import";
      watchSalesNavImport({
        id: body.jobId,
        name: saveListName,
        targetCount: body.targetCount,
        resumeHref: `${prefix}/contacts`,
        saveListId: body.saveListId,
        kind: "sales_nav",
        waiting: body.status === "pending",
      });
      onImportStartedRef.current?.({
        jobId: body.jobId,
        saveListId: body.saveListId,
        saveListName,
        targetCount: body.targetCount ?? cap,
        kind: "sales_nav",
      });
      setBusy(false);
      setMode("pick");
      setSalesNavSource(null);
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Import failed.");
    }
  }

  async function startMapsImport() {
    if (mapsRun) return;
    const draft = mapsDraft;
    const searchTerms = parseGoogleMapsSearchTerms(draft.terms);
    const location = resolveGoogleMapsLocation({
      city: draft.location,
      countryCode: draft.country,
      countryName: draft.countryOther,
      stateCode: draft.usState || null,
    });
    if (!searchTerms.length) {
      setError("Enter a search like plumbers or dental practices.");
      return;
    }
    if ("error" in location) {
      setError(location.error);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await getCoachAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/google-maps-import", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...(fillListId ? { saveListId: fillListId } : {}),
          searchTerms,
          city: draft.location.trim(),
          countryCode: draft.country,
          countryName: draft.countryOther.trim(),
          stateCode: draft.usState || undefined,
          maxPlaces: draft.maxPlaces,
          findPeople: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        jobId?: string;
        targetCount?: number;
        saveListId?: string | null;
        saveListName?: string | null;
      };
      if (!res.ok) throw new Error(body.error || "Import failed.");
      if (!body.jobId) throw new Error("Import started but no job id was returned.");
      if (!body.saveListId) {
        throw new Error("Import started but no list was created.");
      }
      const prefix = pathname.startsWith("/admin") ? "/admin" : "/coach";
      const saveListName = body.saveListName?.trim() || "Google Maps import";
      const targetCount = body.targetCount ?? draft.maxPlaces;
      watchSalesNavImport({
        id: body.jobId,
        name: saveListName,
        targetCount,
        resumeHref: `${prefix}/contacts`,
        saveListId: body.saveListId,
        kind: "google_maps",
      });
      onImportStartedRef.current?.({
        jobId: body.jobId,
        saveListId: body.saveListId,
        saveListName,
        targetCount,
        kind: "google_maps",
      });
      setMapsRun({
        id: body.jobId,
        kind: "google_maps",
        startedAt: new Date().toISOString(),
        saveListId: body.saveListId,
        saveListName,
        draft,
        progress: {
          progressCount: 0,
          targetCount,
          phase: "scraping",
          segmentLabel: null,
          segmentIndex: 0,
          segmentTotal: 1,
          peopleFound: 0,
        },
      });
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Import failed.");
    }
  }

  async function startGoogleSearchImport() {
    if (searchRun) return;
    const draft = searchDraft;
    const searchTerms = parseGoogleMapsSearchTerms(draft.terms);
    const location = resolveGoogleMapsLocation({
      city: draft.location,
      countryCode: draft.country,
      countryName: draft.countryOther,
      stateCode: draft.usState || null,
    });
    if (!searchTerms.length) {
      setError("Enter a search like plumbers or dental practices.");
      return;
    }
    if ("error" in location) {
      setError(location.error);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await getCoachAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/google-search-import", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...(fillListId ? { saveListId: fillListId } : {}),
          searchTerms,
          city: draft.location.trim(),
          countryCode: draft.country,
          countryName: draft.countryOther.trim(),
          stateCode: draft.usState || undefined,
          maxResults: draft.maxPlaces,
          findPeople: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        jobId?: string;
        targetCount?: number;
        saveListId?: string | null;
        saveListName?: string | null;
      };
      if (!res.ok) throw new Error(body.error || "Import failed.");
      if (!body.jobId) throw new Error("Import started but no job id was returned.");
      if (!body.saveListId) {
        throw new Error("Import started but no list was created.");
      }
      const prefix = pathname.startsWith("/admin") ? "/admin" : "/coach";
      const saveListName = body.saveListName?.trim() || "Google Search import";
      const targetCount = body.targetCount ?? draft.maxPlaces;
      watchSalesNavImport({
        id: body.jobId,
        name: saveListName,
        targetCount,
        resumeHref: `${prefix}/contacts`,
        saveListId: body.saveListId,
        kind: "google_search",
      });
      onImportStartedRef.current?.({
        jobId: body.jobId,
        saveListId: body.saveListId,
        saveListName,
        targetCount,
        kind: "google_search",
      });
      setSearchRun({
        id: body.jobId,
        kind: "google_search",
        startedAt: new Date().toISOString(),
        saveListId: body.saveListId,
        saveListName,
        draft,
        progress: {
          progressCount: 0,
          targetCount,
          phase: "scraping",
          segmentLabel: null,
          segmentIndex: 0,
          segmentTotal: 1,
          peopleFound: 0,
        },
      });
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Import failed.");
    }
  }

  function patchPlaceDraft(patch: Partial<PlaceDraft>) {
    if (mode === "google") {
      if (searchRun) return;
      setSearchDraft((draft) => ({ ...draft, ...patch }));
      return;
    }
    if (mapsRun) return;
    setMapsDraft((draft) => ({ ...draft, ...patch }));
  }

  async function importPeople(input: {
    people?: unknown;
    text?: string;
    source?: string;
    list_id?: string;
    list_name?: string;
  }): Promise<{ added: number; skipped: number } | null> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await getCoachAuthHeaders();
      if (!headers) throw new Error("Sign in required.");
      const res = await fetch("/api/coach/pool", {
        method: "POST",
        headers,
        body: JSON.stringify(input),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        added?: number;
        skipped?: number;
        blacklisted?: number;
        invalid?: number;
        targetListId?: string | null;
        targetListName?: string | null;
      };
      if (!res.ok) throw new Error(body.error || "Could not import.");
      const added = Number(body.added ?? 0);
      const skipped = Number(body.skipped ?? 0);
      const blocked = Number(body.blacklisted ?? 0);
      const invalid = Number(body.invalid ?? 0);
      const parts = [
        added ? `${added} new` : null,
        skipped ? `${skipped} already in the pool` : null,
        blocked ? `${blocked} blacklisted` : null,
        invalid
          ? `${invalid} skipped (need email, phone, LinkedIn, or website)`
          : null,
      ].filter(Boolean);
      const landed = body.targetListName
        ? ` · on ${body.targetListName}`
        : "";
      setNotice((parts.join(" · ") || "Nothing new to add.") + landed);
      const direct = peopleFromImportInput(input);
      if (direct.length) await onAddedPeopleRef.current?.(direct);
      if (added > 0 || body.targetListId) await onImported();
      if (body.targetListId && body.targetListName) {
        onListReady?.({ id: body.targetListId, name: body.targetListName });
      }
      if (input.text) setPasteText("");
      return { added, skipped };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function csvDestination():
    | { list_id?: string; list_name?: string }
    | { error: string } {
    if (csvDest === "new") {
      const name = csvNewName.trim();
      if (!name) return { error: "Name the new list first." };
      return { list_name: name };
    }
    if (csvDest === "existing") {
      if (!csvExistingId) return { error: "Choose a list." };
      return { list_id: csvExistingId };
    }
    if (currentListId) return { list_id: currentListId };
    return {};
  }

  function onCsvFile(text: string) {
    setError(null);
    setNotice(null);
    try {
      const preview = readCsvForMatching(text, {
        maxRows: MAX_POOL_ITEMS_PER_REQUEST,
      });
      setCsvText(text);
      setCsvHeaders(preview.headers);
      setCsvSamples(preview.samples);
      setCsvMap(guessCsvColumnMap(preview.headers));
      setCsvStage("match");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that CSV.");
    }
  }

  function importMappedCsv() {
    if (!csvText) return;
    const destination = csvDestination();
    if ("error" in destination) {
      setError(destination.error);
      return;
    }
    let rows: ParsedProspectCsvRow[];
    try {
      rows = applyCsvColumnMap(csvText, csvMap, {
        maxRows: MAX_POOL_ITEMS_PER_REQUEST,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that CSV.");
      return;
    }
    const people = rows.map((row) => {
      const { first_name, last_name } = splitPersonName(row.fullName);
      return {
        linkedin_url: row.linkedinUrl,
        first_name,
        last_name,
        company: row.businessName,
        title: row.jobTitle,
        email: row.email,
        phone: row.phone,
        website: row.website,
        location: row.location,
        city: row.city,
        postcode: row.postcode,
        address: row.address,
      };
    });
    void importPeople({ people, source: "manual", ...destination });
  }

  const oneReady =
    Boolean(oneName.trim()) &&
    Boolean(
      poolIdentityKey({
        linkedin_url: oneUrl,
        email: oneEmail,
        phone: onePhone,
      })
    );

  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-pool-title"
      className="glass-modal fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto p-4 pt-16 sm:pt-20"
    >
      <div className="glass-modal-scrim" aria-hidden />
      <div
        className={`glass-modal-panel w-full rounded-[28px] ${
          mode === "pick" || (mode === "csv" && csvStage === "match")
            ? "max-w-4xl"
            : "max-w-2xl"
        }`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-7 pb-2 sm:px-10 sm:pt-9">
          <div className="min-w-0">
            {mode !== "pick" ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  if (mode === "csv" && csvStage === "match") {
                    setCsvStage("file");
                    return;
                  }
                  if (mode === "csv" && csvStage === "file") {
                    setCsvStage("where");
                    return;
                  }
                  setMode("pick");
                  setSalesNavSource(null);
                  setExtraTeamSizes([]);
                }}
                className="mb-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                ← All ways to add people
              </button>
            ) : null}
            <h2
              id="import-pool-title"
              className="text-[22px] font-semibold tracking-tight text-slate-900"
            >
              {mode === "pick" && pickTitle ? pickTitle : MODE_TITLES[mode]}
            </h2>
            {mode === "pick" ? (
              <p className="mt-1.5 text-base text-slate-600">
                {pickSubtitle ??
                  "Someone already in your pool stays one row, however many times you add them."}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={close}
            className="-mt-1 -mr-2 rounded-lg p-1.5 text-slate-500 hover:bg-white/60 hover:text-slate-900"
            aria-label="Close"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="space-y-4 px-6 pt-4 pb-8 sm:px-10">
          {error ? (
            <p className="text-sm text-rose-700">
              {supportTicketLink(
                error,
                pathname.startsWith("/admin") ? "/admin/support" : "/coach/support"
              )}
            </p>
          ) : null}
          {notice ? <p className="text-sm text-slate-700">{notice}</p> : null}

          {mode === "pick" ? (
            <PoolImportPicker
              onPick={applyPreset}
              leadingOption={leadingOption}
            />
          ) : null}

          {mode === "search" ? (
            <div className="space-y-3">
              <SalesNavBlueprintSuggest
                selectedUrl={salesNavSource === "custom" ? searchUrl : ""}
                onUse={(url) => {
                  setError(null);
                  setSalesNavSource("custom");
                  setExtraTeamSizes([]);
                  setSearchUrl(url);
                }}
              />
              <SalesNavLeadListPicker
                selectedUrl={salesNavSource === "custom" ? searchUrl : ""}
                onUse={(url) => {
                  setError(null);
                  setSalesNavSource("custom");
                  setExtraTeamSizes([]);
                  setSearchUrl(url);
                }}
                onReady={() => setLeadLists(true)}
              />
              <div className="flex flex-col gap-2">
                <a
                  href={SALES_NAV_BASE_SEARCH_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setError(null);
                    setSalesNavSource("custom");
                    setSearchUrl("");
                  }}
                  className={cardClass("raised", "flex items-start gap-3 px-3.5 py-3 text-left transition-colors hover:border-sky-300 hover:bg-sky-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">
                      Base search
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-slate-600">
                      Opens Sales Navigator so you can set geography and refine
                      filters. Then paste the URL under Custom.
                    </span>
                  </span>
                  <span
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0c5290]"
                    aria-hidden
                  >
                    <ExternalLink className="h-4 w-4" />
                  </span>
                </a>

                {SALES_NAV_IMPORT_SOURCES.map((source) => {
                  const selected = salesNavSource === source.id;
                  return (
                    <div
                      key={source.id}
                      className={`flex items-start gap-1 rounded-xl border transition-colors ${
                        selected
                          ? "border-[#0c5290] bg-sky-50/70"
                          : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSalesNavSource(source.id);
                          setExtraTeamSizes([]);
                          if (source.url) setSearchUrl(source.url);
                          else if (!searchUrl.trim()) setSearchUrl("");
                        }}
                        className="flex min-w-0 flex-1 items-start gap-3 px-3.5 py-3 text-left disabled:opacity-50"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? "border-[#0c5290] bg-[#0c5290]"
                              : "border-slate-300 bg-white"
                          }`}
                          aria-hidden
                        >
                          {selected ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-900">
                            {source.title}
                          </span>
                          <span className="mt-0.5 block text-sm leading-snug text-slate-600">
                            {source.body}
                          </span>
                        </span>
                      </button>
                      {source.url ? (
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Preview in Sales Navigator"
                          aria-label="Preview in Sales Navigator"
                          className="mt-2 mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0c5290] hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c5290]/40"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden />
                        </a>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {salesNavSource === "custom" ? (
                <div className="space-y-2">
                  <textarea
                    value={searchUrl}
                    onChange={(e) => {
                      setSearchUrl(e.target.value);
                      setBusyImport(null);
                    }}
                    rows={3}
                    placeholder="https://www.linkedin.com/sales/search/people?…"
                    className={fieldClass("textarea", "normal", "resize-y font-mono")}
                    spellCheck={false}
                  />
                  {searchUrl.trim() && salesNavPaste.kind === "rejected" ? (
                    <p className="text-xs text-rose-600">
                      {supportTicketLink(
                        salesNavPaste.message,
                        pathname.startsWith("/admin")
                          ? "/admin/support"
                          : "/coach/support"
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {salesNavSource && salesNavSingleNote ? (
                <p className="text-sm leading-snug text-slate-700">
                  {salesNavSingleNote}
                </p>
              ) : null}

              {salesNavSource && salesNavPaste.kind === "query" ? (
                <div className="space-y-2">
                  <p className="text-sm leading-snug text-slate-900">
                    We&apos;ll import company sizes{" "}
                    <span className="font-medium">{importTeamSummary}</span>.
                  </p>
                  {importTeamExtras.length > 0 ? (
                    <fieldset className="min-w-0">
                      <legend className="text-xs font-medium text-slate-900">
                        Add other sizes if you want them too
                      </legend>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {importTeamExtras.map((band) => {
                          const on = importTeamExtraSelected.includes(
                            band.label
                          );
                          return (
                            <label
                              key={band.id}
                              className={`inline-flex cursor-pointer items-center rounded-lg border px-2 py-1 text-xs transition-colors focus-within:ring-2 focus-within:ring-[#0c5290]/40 ${
                                on
                                  ? "border-[#0c5290] bg-[#0c5290] text-white"
                                  : "border-slate-200 bg-white text-slate-900 hover:border-sky-300"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={on}
                                onChange={() => {
                                  setExtraTeamSizes((prev) =>
                                    prev.includes(band.label)
                                      ? prev.filter((x) => x !== band.label)
                                      : [...prev, band.label]
                                  );
                                }}
                              />
                              {band.label}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ) : null}
                </div>
              ) : null}

              {salesNavSource && busyImport ? (
                <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {busyImport.name ? `${busyImport.name} is still importing` : "Another import is still running"}
                    {busyImport.progressCount ? ` (${busyImport.progressCount.toLocaleString("en-GB")} people so far)` : ""}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    Start this one when it finishes, or cancel it and start this one now? If you cancel it, we keep the people it has found so far.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => void startSalesNavImport("queue")} className={buttonClass("main", "small")}>
                      Start this one after it
                    </button>
                    <button type="button" disabled={busy} onClick={() => void startSalesNavImport("stop")} className={buttonClass("second", "small")}>
                      Cancel it and start this one
                    </button>
                  </div>
                </div>
              ) : salesNavSource ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <span className="whitespace-nowrap text-slate-900">
                      Import size
                    </span>
                    <select
                      value={poolSize === "all" ? "all" : String(poolSize)}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === "all") setPoolSize("all");
                        else
                          setPoolSize(
                            Number(v) as (typeof SALES_NAV_POOL_LIMIT_OPTIONS)[number]
                          );
                      }}
                      className={fieldClass("select", "small", "w-auto!")}
                    >
                      <option value="all">All available</option>
                      {SALES_NAV_POOL_LIMIT_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n.toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={busy || !salesNavUrlReady}
                    onClick={() => void startSalesNavImport()}
                    className={buttonClass("main", "small", "ml-auto")}
                  >
                    Import to pool
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {mode === "maps" || mode === "google" ? (
            <div className="space-y-3">
              {mode === "google" ? (
                <p className="text-sm leading-snug text-slate-600">
                  Google results, not Maps. We keep the business sites that
                  rank and look up a person to contact.
                </p>
              ) : null}
              <div>
                <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                  {visibleDraft.terms.length > 1 ? "Searches" : "Search"}
                </span>
                <div className="space-y-2">
                  {visibleDraft.terms.map((term, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input
                        value={term}
                        onChange={(e) => {
                          const next = [...visibleDraft.terms];
                          next[index] = e.target.value;
                          patchPlaceDraft({ terms: next });
                        }}
                        placeholder={
                          MAPS_TERM_PLACEHOLDERS[index] ?? "another trade"
                        }
                        disabled={Boolean(visibleRun)}
                        className={fieldClass("input", "normal")}
                      />
                      {visibleDraft.terms.length > 1 ? (
                        <button
                          type="button"
                          aria-label="Remove search"
                          disabled={Boolean(visibleRun)}
                          onClick={() =>
                            patchPlaceDraft({
                              terms: visibleDraft.terms.filter(
                                (_, i) => i !== index
                              ),
                            })
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
                        >
                          <X className="h-4 w-4" strokeWidth={2} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {visibleDraft.terms.length < GOOGLE_MAPS_MAX_SEARCH_TERMS &&
                mapsParsedTerms.length > 0 &&
                !visibleRun ? (
                  <button
                    type="button"
                    onClick={() =>
                      patchPlaceDraft({ terms: [...visibleDraft.terms, ""] })
                    }
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#0c5290] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    Add another search
                  </button>
                ) : null}
              </div>
              <label className="block">
                <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                  Country
                </span>
                <select
                  value={visibleDraft.country}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (!isGoogleMapsCountryCode(next)) return;
                    patchPlaceDraft({ country: next });
                    storeMapsCountry(next);
                  }}
                  disabled={Boolean(visibleRun)}
                  className={MAPS_SELECT_CLASS}
                >
                  {GOOGLE_MAPS_COUNTRIES.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.flag} {country.label}
                    </option>
                  ))}
                  <option value={GOOGLE_MAPS_COUNTRY_OTHER}>🌍 Other</option>
                </select>
              </label>
              {googleMapsNeedsUsState(visibleDraft.country) ? (
                <label className="block">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    State
                  </span>
                  <select
                    value={visibleDraft.usState}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (!next) {
                        patchPlaceDraft({ usState: "" });
                        return;
                      }
                      if (!isGoogleMapsUsStateCode(next)) return;
                      patchPlaceDraft({ usState: next });
                      storeMapsUsState(next);
                    }}
                    disabled={Boolean(visibleRun)}
                    className={MAPS_SELECT_CLASS}
                  >
                    <option value="">Select a state</option>
                    {GOOGLE_MAPS_US_STATES.map((state) => (
                      <option key={state.code} value={state.code}>
                        {state.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {visibleDraft.country === GOOGLE_MAPS_COUNTRY_OTHER ? (
                <label className="block">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    Country name
                  </span>
                  <input
                    value={visibleDraft.countryOther}
                    onChange={(e) =>
                      patchPlaceDraft({ countryOther: e.target.value })
                    }
                    placeholder="United Kingdom"
                    disabled={Boolean(visibleRun)}
                    className={fieldClass("input", "normal")}
                  />
                </label>
              ) : null}
              <label className="block">
                <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                  City or area
                  <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-500">
                    optional
                  </span>
                </span>
                <input
                  value={visibleDraft.location}
                  onChange={(e) => patchPlaceDraft({ location: e.target.value })}
                  placeholder={
                    googleMapsNeedsUsState(visibleDraft.country)
                      ? "Austin"
                      : "Manchester"
                  }
                  disabled={Boolean(visibleRun)}
                  className={fieldClass("input", "normal")}
                />
                {"error" in mapsResolvedLocation ? (
                  <p className="mt-1.5 text-xs leading-snug text-slate-500">
                    {visibleDraft.country === GOOGLE_MAPS_COUNTRY_OTHER
                      ? "Enter the country name in full, for example United Kingdom."
                      : googleMapsNeedsUsState(visibleDraft.country)
                        ? "Pick a state so we don’t search the whole United States."
                        : "Leave blank to search the whole country."}
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs leading-snug text-slate-500">
                    {formatGoogleMapsLocationHint(
                      mapsResolvedLocation.locationQuery
                    )}
                  </p>
                )}
              </label>
              <label className="block">
                <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                  Amount to import
                </span>
                <select
                  value={visibleDraft.maxPlaces}
                  onChange={(e) =>
                    patchPlaceDraft({ maxPlaces: Number(e.target.value) })
                  }
                  disabled={Boolean(visibleRun)}
                  className={MAPS_SELECT_CLASS}
                >
                  {(mode === "google"
                    ? GOOGLE_SEARCH_SIZE_OPTIONS
                    : GOOGLE_MAPS_SIZE_OPTIONS
                  ).map((size) => (
                    <option key={size} value={size}>
                      {mode === "google"
                        ? formatGoogleSearchSizeOption(size)
                        : formatGoogleMapsSizeOption(size)}
                    </option>
                  ))}
                </select>
                {(mode === "google" ? searchSplitHint : mapsSplitHint) ? (
                  <p className="mt-1.5 text-xs leading-snug text-slate-500">
                    {mode === "google" ? searchSplitHint : mapsSplitHint}
                  </p>
                ) : null}
              </label>
              {visibleRun ? (
                <GoogleMapsImportWaitPanel
                  compact
                  source={visibleRun.kind === "google_search" ? "search" : "maps"}
                  progressCount={visibleRun.progress.progressCount}
                  targetCount={visibleRun.progress.targetCount}
                  startedAt={visibleRun.startedAt}
                  phase={visibleRun.progress.phase}
                  peopleFound={visibleRun.progress.peopleFound ?? 0}
                />
              ) : (
                <button
                  type="button"
                  disabled={
                    busy || mapsParsedTerms.length < 1 || !mapsLocationReady
                  }
                  onClick={() =>
                    void (mode === "google"
                      ? startGoogleSearchImport()
                      : startMapsImport())
                  }
                  className={buttonClass("main", "small")}
                >
                  Import to pool
                </button>
              )}
            </div>
          ) : null}

          {mode === "csv" ? (
            csvStage === "where" ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  People always land in the pool. Choose the list they should
                  also appear on.
                </p>
                <label className="flex items-start gap-2 text-sm text-slate-800">
                  <input
                    type="radio"
                    name="csv-dest"
                    checked={csvDest === "current"}
                    onChange={() => setCsvDest("current")}
                    className="mt-1"
                  />
                  <span>
                    <span className="font-medium">
                      {currentListId ? currentListName || "This list" : "Pool only"}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {currentListId
                        ? "The list you have open."
                        : "No extra list. You can move them later."}
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-800">
                  <input
                    type="radio"
                    name="csv-dest"
                    checked={csvDest === "new"}
                    onChange={() => setCsvDest("new")}
                    className="mt-1"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">New list</span>
                    {csvDest === "new" ? (
                      <input
                        value={csvNewName}
                        onChange={(event) => setCsvNewName(event.target.value)}
                        placeholder="List name"
                        className={fieldClass("input", "normal", "mt-1.5")}
                      />
                    ) : null}
                  </span>
                </label>
                {audienceLists.length > 0 ? (
                  <label className="flex items-start gap-2 text-sm text-slate-800">
                    <input
                      type="radio"
                      name="csv-dest"
                      checked={csvDest === "existing"}
                      onChange={() => setCsvDest("existing")}
                      className="mt-1"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">Existing list</span>
                      {csvDest === "existing" ? (
                        <select
                          value={csvExistingId}
                          onChange={(event) => setCsvExistingId(event.target.value)}
                          className={fieldClass("select", "normal", "mt-1.5")}
                        >
                          <option value="">Choose a list</option>
                          {audienceLists.map((list) => (
                            <option key={list.id} value={list.id}>
                              {list.name}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </span>
                  </label>
                ) : null}
                <button
                  type="button"
                  disabled={busy || (csvDest === "new" && !csvNewName.trim())}
                  onClick={() => {
                    const destination = csvDestination();
                    if ("error" in destination) {
                      setError(destination.error);
                      return;
                    }
                    setError(null);
                    setCsvStage("file");
                  }}
                  className={buttonClass("main", "small")}
                >
                  Continue
                </button>
              </div>
            ) : csvStage === "file" ? (
              <CsvUploadDropzone
                disabled={busy}
                maxRows={MAX_POOL_ITEMS_PER_REQUEST}
                onText={onCsvFile}
              />
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  We matched what we could. Change anything that looks wrong,
                  or skip a column.
                </p>
                <CsvColumnMatch
                  headers={csvHeaders}
                  samples={csvSamples}
                  mapping={csvMap}
                  onChange={setCsvMap}
                />
                <button
                  type="button"
                  disabled={busy || !csvText}
                  onClick={importMappedCsv}
                  className={buttonClass("main", "small")}
                >
                  {busy ? "Importing…" : "Import"}
                </button>
              </div>
            )
          ) : null}

          {mode === "one" ? (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    Name
                  </span>
                  <input
                    value={oneName}
                    onChange={(e) => setOneName(e.target.value)}
                    placeholder="Jane Example"
                    className={fieldClass("input", "normal")}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    Company
                  </span>
                  <input
                    value={oneCompany}
                    onChange={(e) => setOneCompany(e.target.value)}
                    placeholder="Example Ltd"
                    className={fieldClass("input", "normal")}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    Title
                  </span>
                  <input
                    value={oneTitle}
                    onChange={(e) => setOneTitle(e.target.value)}
                    placeholder="Founder"
                    className={fieldClass("input", "normal")}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    Email
                  </span>
                  <input
                    type="email"
                    value={oneEmail}
                    onChange={(e) => setOneEmail(e.target.value)}
                    placeholder="jane@example.com"
                    className={fieldClass("input", "normal")}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    Phone
                  </span>
                  <input
                    type="tel"
                    value={onePhone}
                    onChange={(e) => setOnePhone(e.target.value)}
                    placeholder="+44 7700 900000"
                    className={fieldClass("input", "normal")}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-kicker font-medium uppercase text-slate-600">
                    LinkedIn
                  </span>
                  <input
                    value={oneUrl}
                    onChange={(e) => setOneUrl(e.target.value)}
                    placeholder="https://www.linkedin.com/in/…"
                    className={fieldClass("input", "normal")}
                  />
                </label>
                <p className="text-xs leading-snug text-slate-600 sm:col-span-2">
                  Need an email, phone, or personal LinkedIn URL so this person
                  stays one row.
                </p>
                <button
                  type="button"
                  disabled={busy || !oneReady}
                  onClick={async () => {
                    const name = oneName.trim();
                    const { first_name, last_name } = splitPersonName(oneName);
                    const result = await importPeople({
                      people: [
                        {
                          linkedin_url: oneUrl || null,
                          first_name,
                          last_name,
                          company: oneCompany || null,
                          title: oneTitle || null,
                          email: oneEmail || null,
                          phone: onePhone || null,
                        },
                      ],
                    });
                    if (!result || (!result.added && !result.skipped)) return;
                    const message = result.added
                      ? `Added ${name} to All`
                      : `${name} is already in All`;
                    if (onNotice) {
                      onNotice(message);
                      close();
                      return;
                    }
                    setOneUrl("");
                    setOneName("");
                    setOneTitle("");
                    setOneCompany("");
                    setOneEmail("");
                    setOnePhone("");
                    setNotice(message);
                  }}
                  className={buttonClass("main", "small", "sm:col-span-2")}
                >
                  Add person
                </button>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowPasteLinks((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden />
                  {showPasteLinks
                    ? "Hide LinkedIn link paste"
                    : "Paste several LinkedIn links"}
                </button>
                {showPasteLinks ? (
                  <div className="mt-3 space-y-3">
                    <textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      rows={5}
                      placeholder="One LinkedIn URL per line. Optional: url, first, last, company, title"
                      className={fieldClass("textarea", "normal")}
                    />
                    <button
                      type="button"
                      disabled={busy || !pasteText.trim()}
                      onClick={() => void importPeople({ text: pasteText })}
                      className={buttonClass("main", "small")}
                    >
                      Add links
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
