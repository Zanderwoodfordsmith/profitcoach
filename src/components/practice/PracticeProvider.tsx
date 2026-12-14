"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import type { LinkedInProfileState } from "@/lib/linkedinProfileOptimizer/profileState";

import { linesStillThere } from "@/lib/practiceKnowledge/addedLines";
import { BLUEPRINT_SECTIONS, buildOrder, fieldValue, sectionByKey, type FieldSpec } from "@/lib/practiceKnowledge/blueprint";
import { isNewsletterLibraryKey } from "@/lib/practiceKnowledge/newsletters";
import {
  pageChoice,
  pageChoiceKey,
  sectionWorkflow,
  todoOwner,
  type ManualStatus,
  type WorkflowStatus,
} from "@/lib/practiceKnowledge/sectionWorkflow";
import type { BuildJob } from "@/lib/practiceKnowledge/buildJobs";
import { readyForRecommendation } from "@/lib/practiceKnowledge/brief";
import { emptyPracticePayload, mergePracticePayload, sourced } from "@/lib/practiceKnowledge/sourced";
import {
  buildPracticeSection,
  cancelPracticeBuild,
  loadPracticeBuild,
  saveBuiltBlocks,
  sendBlueprintCampaign,
  generatePracticeReport,
  loadInterview,
  loadPractice,
  PRACTICE_SAVED_EVENT,
  practiceHeaders,
  savePractice,
  seedPracticeLinkedIn,
  sendInterviewTurn,
  speakInterviewText,
  startPracticeBuild,
  ttsAvailable,
  uploadPracticeAsset,
} from "@/lib/practiceKnowledge/practiceApi";
import type {
  BlueprintBlock,
  DecisionRecordPayload,
  DecisionRecordRow,
  IntakeAssetRow,
  IntakeSessionRow,
  PracticeKnowledgePayload,
  PracticeKnowledgeRow,
} from "@/lib/practiceKnowledge/types";

import { requestAvaOpen } from "@/components/ava/avaPageLink";

import { SectionCommentsProvider } from "./comments/SectionCommentsContext";
import { playSpeech, primeCallAudio } from "./ava/callAudio";
import { randomUuid } from "@/lib/randomUuid";
import { transcribeBlob } from "@/lib/speech/microphone";

export type PracticeContextValue = {
  loading: boolean;
  busy: boolean;
  error: string | null;
  ttsOn: boolean;
  knowledge: PracticeKnowledgeRow | null;
  /** Where the new LinkedIn profile is. Apart from knowledge, whose changes reload the LinkedIn editor. */
  linkedinProfile: LinkedInProfileState | null;
  setLinkedinProfile: Dispatch<SetStateAction<LinkedInProfileState | null>>;
  payload: PracticeKnowledgePayload | null;
  assets: Array<IntakeAssetRow & { signed_url?: string | null }>;
  session: IntakeSessionRow | null;
  patch: (patch: Partial<PracticeKnowledgePayload>) => void;
  setComments: (value: string) => void;
  commit: () => void;
  start: () => void;
  reply: (text: string) => void;
  speak: (text: string) => void;
  /** True while Ava's voice is playing. */
  avaSpeaking: boolean;
  playAva: (text: string) => Promise<boolean>;
  transcribe: (blob: Blob) => Promise<string | null>;
  pullLinkedIn: () => void;
  upload: (file: File) => void;
  approvePage: (slug: string) => void;
  approveSection: (key: string) => void;
  /** Sign off the current version. Coach sign-off, or BCA sign-off when this view is the academy. */
  markSectionDone: (key: string) => void;
  /** Set the section's To do / Review / Done switch. */
  setSectionStatus: (key: string, status: WorkflowStatus) => void;
  /** BCA sets a whole page to To do, Review or Done (4 Nov: one status per page). */
  /** In progress ("progress") and Needs coach ("coach") are both To do, with BCA on it or waiting on the coach. */
  setPageStatus: (slug: string, status: ManualStatus) => void;
  /** The coach signs off every part of the page waiting on their review. */
  signOffPage: (slug: string) => void;
  /** BCA's check before a signed-off LinkedIn profile or campaign is sent. */
  approvePageToSend: (slug: string) => void;
  /** Admin blueprint preview. The tab counts are BCA's queue. */
  viewer: "coach" | "bca";
  coachAvatarUrl: string | null;
  /** When the coach joined: long-standing members have the Blueprint Call counted as done. */
  coachJoinedAt: string | null;
  addNote: (body: string, page: string, section?: string) => void;
  /** Maps a /coach/blueprint href onto wherever these pages are mounted. */
  href: (path: string) => string;
  /** Keep the window where it is when moving between blueprint pages. */
  stayOnPage: boolean;
  coachName: string;
  /** Sections being written right now, and progress for "write everything". */
  building: BuildState;
  build: (key: string) => void;
  buildAll: (opts?: { onlyMissing?: boolean }) => void;
  stopBuild: () => void;
  /** `added`: the lines still marked "Added by Ava". Left out, the marks on lines that haven't changed carry on. */
  saveField: (field: FieldSpec, value: unknown, added?: string[]) => void;
  sendCampaign: (section: string) => Promise<{ campaignId?: string; error?: string }>;
  /** Replace the body of one message block in a written section. */
  editMessage: (key: string, index: number, body: string) => Promise<boolean>;
  /** Replace every block of a written section with an edited copy. */
  saveBlocks: (key: string, blocks: BlueprintBlock[]) => Promise<boolean>;
  /** Create or replace a coach-stored newsletter. These are not written by Ava. */
  putLibrarySection: (key: string, blocks: BlueprintBlock[]) => Promise<boolean>;
  /** Remove one coach-stored newsletter section. */
  clearLibrarySection: (key: string) => Promise<boolean>;
  /** The Decision Record from the Decision Call, once one is saved. */
  decision: DecisionRecordRow | null;
  /** Admins can fill in and lock the Decision Record on the page. */
  canEditDecision: boolean;
  saveDecision: (payload: DecisionRecordPayload, lock: boolean) => Promise<boolean>;
  /** An empty blueprint to look at. Nothing is saved or written. */
  sample: boolean;
  /** The coach being shown, when an admin is previewing someone. Null means the signed-in coach. */
  coachId: string | null;
  /** Auth for coach APIs. Admin blueprint preview acts as that coach. */
  authHeaders: () => Promise<Record<string, string> | null>;
  /** Fetch the blueprint again, after Ava (or anyone) changed it on the server. */
  reload: () => void;
  /** Open Ava (the top-bar Ava, the same everywhere since 4 Nov). False does nothing: she has her own close. */
  setAssistantOpen: (open: boolean) => void;
  /** Bumps when the overview asks for the voice call with Ava (it opens in the right-hand column). */
  callNonce: number;
  /** The call has opened, so opening something else never restarts it. */
  takeCall: () => void;
  openAvaCall: () => void;
};


/** The parts of one Blueprint page that carry a status. */
function pageSections(slug: string) {
  return BLUEPRINT_SECTIONS.filter((ref) => ref.page.slug === slug && ref.section.face !== "stored");
}

export type BuildState = {
  active: string[];
  queue: string[];
  done: number;
  total: number;
  failed: string[];
};

const IDLE_BUILD: BuildState = { active: [], queue: [], done: 0, total: 0, failed: [] };
/** How often the page checks on a blueprint being written on the server. */
const BUILD_POLL_MS = 4000;

function jobOpen(job: BuildJob | null): boolean {
  return Boolean(job && (job.status === "queued" || job.status === "running"));
}

/** The server job as the page shows it. */
function buildStateFromJob(job: BuildJob): BuildState {
  const failed = job.failed.map((f) => f.key);
  const finished = new Set([...job.done, ...failed]);
  const left = job.keys.filter((key) => !finished.has(key));
  const open = jobOpen(job);
  const active = open ? [job.current_key ?? left[0]].filter((k): k is string => Boolean(k)) : [];
  return {
    active,
    queue: open ? left.filter((key) => !active.includes(key)) : [],
    done: job.done.length + failed.length,
    total: job.keys.length,
    failed,
  };
}

export const PRACTICE_BASE = "/coach/blueprint";

/** Exported so the admin draft layer (job 248) can hand pages a copy with Ava's drafts laid over. */
export const PracticeContext = createContext<PracticeContextValue | null>(null);

/** A blank practice record for the empty preview. */
function emptyRow(): PracticeKnowledgeRow {
  const now = new Date().toISOString();
  return {
    coach_id: "sample",
    status: "capturing",
    payload: emptyPracticePayload(),
    linkedin_seeded_at: null,
    form_completed_at: null,
    interview_completed_at: null,
    coach_reviewed_at: null,
    admin_reviewed_at: null,
    completeness_score: 0,
    missing_fields: [],
    report_payload: null,
    report_generated_at: null,
    built_sections: {},
    created_at: now,
    updated_at: now,
  };
}

function isPracticePath(path: string) {
  return (
    path === PRACTICE_BASE ||
    path.startsWith(`${PRACTICE_BASE}/`) ||
    path.startsWith(`${PRACTICE_BASE}#`)
  );
}

export function PracticeProvider({
  children,
  coachId = null,
  basePath = PRACTICE_BASE,
  toHref,
  stayOnPage = false,
  sample = false,
}: {
  children: ReactNode;
  /** Admin preview: act as this coach instead of the signed-in one. */
  coachId?: string | null;
  basePath?: string;
  /** Replace the default basePath rewrite for practice links. */
  toHref?: (practicePath: string) => string;
  /** Profile embed: blueprint links stay on this page. */
  stayOnPage?: boolean;
  /** Show an empty blueprint. Edits stay on screen and nothing is saved or written. */
  sample?: boolean;
}) {
  const [knowledge, setKnowledge] = useState<PracticeKnowledgeRow | null>(null);
  // Kept apart from knowledge, which every save replaces.
  const [linkedinProfile, setLinkedinProfile] = useState<LinkedInProfileState | null>(null);
  const [draft, setDraft] = useState<PracticeKnowledgePayload | null>(null);
  const [assets, setAssets] = useState<Array<IntakeAssetRow & { signed_url?: string | null }>>([]);
  const [session, setSession] = useState<IntakeSessionRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ttsOn, setTtsOn] = useState(false);
  const [avaSpeaking, setAvaSpeaking] = useState(false);
  const speakingGen = useRef(0);
  const [loading, setLoading] = useState(true);
  const [coachName, setCoachName] = useState("");
  const [coachAvatarUrl, setCoachAvatarUrl] = useState<string | null>(null);
  const [coachJoinedAt, setCoachJoinedAt] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState("");
  const [viewerName, setViewerName] = useState("");
  const [decision, setDecision] = useState<DecisionRecordRow | null>(null);
  const [building, setBuilding] = useState<BuildState>(IDLE_BUILD);
  /** The server job this page is following, while it is open. */
  const [jobId, setJobId] = useState<string | null>(null);
  const seenDone = useRef(0);
  const [callNonce, setCallNonce] = useState(0);
  const reportAttempted = useRef(false);
  const draftRef = useRef<PracticeKnowledgePayload | null>(null);
  // One save at a time (job 125): side-by-side saves could land out of order and keep older words.
  const saving = useRef(false);
  const queued = useRef<PracticeKnowledgePayload | null>(null);

  const payload = draft ?? knowledge?.payload ?? null;
  draftRef.current = payload;

  const load = useCallback(async () => {
    setError(null);
    if (sample) {
      const row = emptyRow();
      setKnowledge(row);
      setDraft(row.payload);
      setCoachName("New coach");
      setCoachAvatarUrl(null);
      setLoading(false);
      return;
    }
    const res = await loadPractice(coachId);
    if (!res.ok || !res.data) {
      setError(res.error || "Could not load your practice blueprint.");
      setLoading(false);
      return;
    }
    setKnowledge(res.data.knowledge);
    setLinkedinProfile(res.data.linkedin_profile ?? null);
    setDraft(res.data.knowledge.payload);
    setAssets(res.data.assets);
    setCoachName(res.data.coach_name ?? "");
    setCoachAvatarUrl(res.data.coach_avatar_url ?? null);
    setCoachJoinedAt(res.data.coach_joined_at ?? null);
    setViewerId(res.data.viewer_id ?? "");
    setViewerName(res.data.viewer_name ?? "");
    setDecision(res.data.decision ?? null);
    const interview = await loadInterview(coachId);
    if (interview.ok && interview.data?.session) setSession(interview.data.session);
    setLoading(false);
  }, [coachId, sample]);

  useEffect(() => {
    void load();
    if (!sample) void ttsAvailable(coachId).then(setTtsOn);
  }, [load, coachId, sample]);

  useEffect(() => {
    if (knowledge && !sample) window.dispatchEvent(new Event(PRACTICE_SAVED_EVENT));
  }, [knowledge, sample]);

  function setAssistantOpen(open: boolean) {
    if (open) requestAvaOpen();
  }

  function openAvaCall() {
    if (sample) return;
    primeCallAudio();
    setCallNonce((n) => n + 1);
  }

  async function playAva(text: string): Promise<boolean> {
    const said = text.trim();
    if (!said) return false;
    const gen = ++speakingGen.current;
    setAvaSpeaking(true);
    try {
      const blob = await speakInterviewText(said, coachId);
      if (!blob || gen !== speakingGen.current) return false;
      await playSpeech(blob);
      return true;
    } finally {
      if (gen === speakingGen.current) setAvaSpeaking(false);
    }
  }

  async function runBuilds(keys: string[]) {
    if (!keys.length) return;
    if (sample) {
      setError("This is an empty preview. Choose a coach to write sections.");
      return;
    }
    // Written on the server: the page can close and the writing carries on.
    const res = await startPracticeBuild(keys, coachId);
    if (!res.ok || !res.data?.job) {
      setError(res.error || "Could not start writing. Try again.");
      return;
    }
    seenDone.current = 0;
    setBuilding(buildStateFromJob(res.data.job));
    setJobId(res.data.job.id);
  }

  const refreshKnowledge = useCallback(async () => {
    const res = await loadPractice(coachId);
    if (res.ok && res.data) setKnowledge(res.data.knowledge);
  }, [coachId]);

  // Ava saved answers or copy on the server: show them, as the old conversation did.
  const reload = useCallback(() => {
    if (sample) return;
    void loadPractice(coachId).then((res) => {
      if (!res.ok || !res.data) return;
      setKnowledge(res.data.knowledge);
      setLinkedinProfile(res.data.linkedin_profile ?? null);
      setDraft(res.data.knowledge.payload);
    });
  }, [coachId, sample]);

  // Follow a job started here, or one already running when the page opened.
  useEffect(() => {
    if (sample || !jobId) return;
    let cancelled = false;
    const tick = async () => {
      const res = await loadPracticeBuild(coachId);
      if (cancelled || !res.ok) return;
      const job = res.data?.job ?? null;
      if (!job || job.id !== jobId) {
        setJobId(null);
        setBuilding(IDLE_BUILD);
        return;
      }
      setBuilding(buildStateFromJob(job));
      if (job.done.length !== seenDone.current) {
        seenDone.current = job.done.length;
        await refreshKnowledge();
      }
      if (!jobOpen(job)) {
        setJobId(null);
        if (job.failed.length) setError("Some sections could not be written. Try them again.");
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), BUILD_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [jobId, coachId, sample, refreshKnowledge]);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    void loadPracticeBuild(coachId).then((res) => {
      const job = res.ok ? (res.data?.job ?? null) : null;
      if (cancelled || !job || !jobOpen(job)) return;
      seenDone.current = job.done.length;
      setBuilding(buildStateFromJob(job));
      setJobId(job.id);
    });
    return () => {
      cancelled = true;
    };
  }, [coachId, sample]);

  const persist = useCallback(async (next: PracticeKnowledgePayload) => {
    // The empty preview keeps edits on screen only.
    if (sample) return;
    // Each save holds the whole payload, so only the newest waiting one needs sending.
    queued.current = next;
    if (saving.current) return;
    saving.current = true;
    try {
      while (queued.current) {
        const body = queued.current;
        queued.current = null;
        const res = await savePractice({ payload: body }, coachId);
        if (!res.ok || !res.data) {
          setError(res.error || "Could not save.");
          continue;
        }
        // Newer edits are waiting: keep them on screen and send them next.
        if (queued.current) continue;
        setKnowledge(res.data.knowledge);
        setDraft(res.data.knowledge.payload);
        draftRef.current = res.data.knowledge.payload;
      }
    } finally {
      saving.current = false;
    }
  }, [coachId, sample]);

  useEffect(() => {
    if (sample || !payload || !knowledge || knowledge.report_payload || reportAttempted.current) return;
    if (!readyForRecommendation(payload)) return;
    reportAttempted.current = true;
    void (async () => {
      setBusy(true);
      const res = await generatePracticeReport(coachId);
      setBusy(false);
      if (res.ok && res.data) {
        setKnowledge(res.data.knowledge);
        setDraft(res.data.knowledge.payload);
      }
    })();
  }, [payload, knowledge, coachId, sample]);

  async function handleInterview(start: boolean, message?: string) {
    if (sample) {
      setError("This is an empty preview. Choose a coach to try the conversation.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await sendInterviewTurn(start ? { start: true } : { message }, coachId);
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error || "The conversation could not continue.");
      return;
    }
    setKnowledge(res.data.knowledge);
    setDraft(res.data.knowledge.payload);
    setSession(res.data.session);
    if (res.data.assistant_message) void playAva(res.data.assistant_message);
  }

  async function transcribe(blob: Blob): Promise<string | null> {
    const headers = await practiceHeaders(coachId);
    if (!headers) throw new Error("Please sign in again.");
    return transcribeBlob(blob, headers);
  }

  async function saveBlocks(key: string, blocks: BlueprintBlock[]): Promise<boolean> {
    const built = knowledge?.built_sections[key];
    if (!built || !knowledge) return false;
    if (sample) {
      const at = new Date().toISOString();
      setKnowledge({ ...knowledge, built_sections: { ...knowledge.built_sections, [key]: { ...built, blocks, edited_at: at } } });
      return true;
    }
    const res = await saveBuiltBlocks(key, blocks, coachId);
    if (!res.ok || !res.data) {
      setError(res.error || "Could not save your edit.");
      return false;
    }
    setKnowledge(res.data.knowledge);
    return true;
  }

  async function putLibrarySection(key: string, blocks: BlueprintBlock[]): Promise<boolean> {
    if (!isNewsletterLibraryKey(key) || !knowledge) return false;
    const at = new Date().toISOString();
    if (sample) {
      const current = knowledge.built_sections[key];
      setKnowledge({
        ...knowledge,
        built_sections: {
          ...knowledge.built_sections,
          [key]: current
            ? { ...current, blocks, edited_at: at }
            : { blocks, generated_at: at, model: "coach", edited_at: at },
        },
      });
      return true;
    }
    const res = await saveBuiltBlocks(key, blocks, coachId);
    if (!res.ok || !res.data) {
      setError(res.error || "Could not save the newsletter.");
      return false;
    }
    setKnowledge(res.data.knowledge);
    return true;
  }

  async function clearLibrarySection(key: string): Promise<boolean> {
    if (!isNewsletterLibraryKey(key) || !knowledge) return false;
    if (sample) {
      const next = { ...knowledge.built_sections };
      delete next[key];
      setKnowledge({ ...knowledge, built_sections: next });
      return true;
    }
    const res = await buildPracticeSection(key, coachId, true);
    if (!res.ok || !res.data) {
      setError(res.error || "Could not remove the newsletter.");
      return false;
    }
    setKnowledge(res.data.knowledge);
    return true;
  }

  const value: PracticeContextValue = {
    loading,
    busy,
    error,
    ttsOn,
    knowledge,
    linkedinProfile,
    setLinkedinProfile,
    payload,
    assets,
    session,
    patch: (patch) => {
      if (!payload) return;
      const next = mergePracticePayload(draftRef.current ?? payload, patch);
      draftRef.current = next;
      setDraft(next);
    },
    setComments: (comments) => {
      const base = draftRef.current;
      if (!base) return;
      const next = mergePracticePayload(base, {
        review: { ...base.review, report_comments: sourced(comments, "coach_edit") },
      });
      draftRef.current = next;
      setDraft(next);
    },
    approvePage: (slug) => {
      const base = draftRef.current;
      if (!base || !slug) return;
      const current = { ...(base.review.approved_pages?.value ?? {}) };
      if (current[slug]) delete current[slug];
      else current[slug] = new Date().toISOString();
      const next = mergePracticePayload(base, {
        review: { ...base.review, approved_pages: sourced(current, "coach_edit") },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    approveSection: (key) => {
      const base = draftRef.current;
      if (!base || !key) return;
      const current = { ...(base.review.approved_sections?.value ?? {}) };
      if (current[key]) delete current[key];
      else current[key] = new Date().toISOString();
      const next = mergePracticePayload(base, {
        review: { ...base.review, approved_sections: sourced(current, "coach_edit") },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    setSectionStatus: (key, status) => {
      const base = draftRef.current;
      const ref = sectionByKey(key);
      if (!base || !key || !knowledge || !ref) return;
      const from = sectionWorkflow(ref, { ...knowledge, payload: base }).status;
      if (from === status) return;
      const at = new Date().toISOString();
      const current = { ...(base.review.section_status?.value ?? {}) };
      current[key] = `${status}|${at}`;
      const log = [...(base.review.status_log?.value ?? [])];
      log.push({
        id: randomUuid(),
        section: key,
        from,
        to: status,
        at,
        actor_id: viewerId,
        actor_name: viewerName || (coachId ? "BCA" : coachName || "Coach"),
        actor_side: coachId && !sample ? "bca" : "coach",
      });
      const review = {
        ...base.review,
        section_status: sourced(current, coachId ? "admin" : "coach_edit"),
        status_log: sourced(log, coachId ? "admin" : "coach_edit"),
      };
      if (status === "done") {
        const stamps = { ...(base.review.approved_sections?.value ?? {}) };
        stamps[key] = at;
        review.approved_sections = sourced(stamps, "coach_edit");
      }
      const next = mergePracticePayload(base, { review });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    setPageStatus: (slug, status) => {
      const base = draftRef.current;
      if (!base || !knowledge) return;
      const row = { ...knowledge, payload: base };
      const at = new Date().toISOString();
      const current = { ...(base.review.section_status?.value ?? {}) };
      const log = [...(base.review.status_log?.value ?? [])];
      const stamps = { ...(base.review.approved_sections?.value ?? {}) };
      const target: WorkflowStatus = status === "progress" || status === "coach" ? "todo" : status;
      let anyTracked = false;
      for (const ref of pageSections(slug)) {
        const work = sectionWorkflow(ref, row);
        if (work.tracked) anyTracked = true;
        // Already there: same status, and for To do the same person on it.
        const already =
          work.status === target &&
          Boolean(work.started) === (status === "progress") &&
          (status !== "coach" || work.owner === "coach") &&
          (status !== "todo" || work.owner === todoOwner(ref));
        if (!work.tracked || already) continue;
        current[ref.key] = `${status}|${at}`;
        // The log keeps To do / Review / Done; In progress and Needs coach log as To do.
        if (work.status !== target) log.push({
          id: randomUuid(),
          section: ref.key,
          from: work.status,
          to: target,
          at,
          actor_id: viewerId,
          actor_name: viewerName || (coachId ? "BCA" : coachName || "Coach"),
          actor_side: coachId && !sample ? "bca" : "coach",
        });
        if (status === "done") stamps[ref.key] = at;
      }
      // Nothing on the page to carry it (Lead lists): the page keeps the status itself.
      if (!anyTracked || slug === "linkedin") current[pageChoiceKey(slug)] = `${status}|${at}`;
      const side = coachId ? "admin" : "coach_edit";
      const next = mergePracticePayload(base, {
        review: {
          ...base.review,
          section_status: sourced(current, side),
          status_log: sourced(log, side),
          approved_sections: sourced(stamps, "coach_edit"),
        },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    signOffPage: (slug) => {
      const base = draftRef.current;
      if (!base || !knowledge) return;
      const row = { ...knowledge, payload: base };
      const now = new Date().toISOString();
      const stamps = { ...(base.review.approved_sections?.value ?? {}) };
      let changed = false;
      let anyTracked = false;
      for (const ref of pageSections(slug)) {
        const work = sectionWorkflow(ref, row);
        if (work.tracked) anyTracked = true;
        if (work.status !== "review" || work.owner !== "coach") continue;
        stamps[ref.key] = work.revision && work.revision > now ? work.revision : now;
        changed = true;
      }
      // A page BCA set to Coach review by hand (Lead lists): signing off makes it Done.
      const pageDone = (!anyTracked || slug === "linkedin") && pageChoice(base, slug) === "review";
      if (!changed && !pageDone) return;
      const next = mergePracticePayload(base, {
        review: {
          ...base.review,
          approved_sections: sourced(stamps, "coach_edit"),
          ...(pageDone
            ? {
                section_status: sourced(
                  { ...(base.review.section_status?.value ?? {}), [pageChoiceKey(slug)]: `done|${now}` },
                  "coach_edit"
                ),
              }
            : {}),
        },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    approvePageToSend: (slug) => {
      const base = draftRef.current;
      if (!base || !knowledge || !coachId) return;
      const row = { ...knowledge, payload: base };
      const now = new Date().toISOString();
      const stamps = { ...(base.review.bca_approved_sections?.value ?? {}) };
      let changed = false;
      for (const ref of pageSections(slug)) {
        const work = sectionWorkflow(ref, row);
        if (work.status !== "review" || work.owner !== "bca") continue;
        stamps[ref.key] = work.revision && work.revision > now ? work.revision : now;
        changed = true;
      }
      if (!changed) return;
      const next = mergePracticePayload(base, {
        review: { ...base.review, bca_approved_sections: sourced(stamps, "admin") },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    markSectionDone: (key) => {
      const base = draftRef.current;
      const ref = sectionByKey(key);
      if (!base || !knowledge || !ref) return;
      const work = sectionWorkflow(ref, { ...knowledge, payload: base });
      if (work.status !== "review" || !work.owner) return;
      const forBca = work.owner === "bca";
      if (forBca && !coachId) return;
      const at = new Date().toISOString();
      const stamp = work.revision && work.revision > at ? work.revision : at;
      if (forBca) {
        const current = { ...(base.review.bca_approved_sections?.value ?? {}) };
        current[key] = stamp;
        const next = mergePracticePayload(base, {
          review: { ...base.review, bca_approved_sections: sourced(current, "admin") },
        });
        draftRef.current = next;
        setDraft(next);
        void persist(next);
        return;
      }
      const current = { ...(base.review.approved_sections?.value ?? {}) };
      current[key] = stamp;
      const next = mergePracticePayload(base, {
        review: { ...base.review, approved_sections: sourced(current, "coach_edit") },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    addNote: (body, page, section) => {
      const base = draftRef.current;
      const text = body.trim();
      if (!base || !text || !page) return;
      const notes = [...(base.review.notes?.value ?? [])];
      notes.push({
        id: randomUuid(),
        body: text,
        at: new Date().toISOString(),
        page,
        ...(section ? { section } : {}),
      });
      const next = mergePracticePayload(base, {
        review: { ...base.review, notes: sourced(notes, "coach_edit") },
      });
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    commit: () => {
      if (draftRef.current) void persist(draftRef.current);
    },
    start: () => void handleInterview(true),
    reply: (text) => void handleInterview(false, text),
    speak: (text) => {
      primeCallAudio();
      void playAva(text);
    },
    avaSpeaking,
    playAva: (text) => {
      primeCallAudio();
      return playAva(text);
    },
    transcribe,
    coachName,
    coachAvatarUrl,
    coachJoinedAt,
    viewer: coachId && !sample ? "bca" : "coach",
    coachId: coachId ?? null,
    building,
    build: (key) => {
      if (building.active.length) return;
      void runBuilds([key]);
    },
    buildAll: (opts) => {
      if (building.active.length) return;
      const built = knowledge?.built_sections ?? {};
      // "Rewrite everything" never overwrites a section the coach edited by hand.
      const keys = buildOrder().filter((k) => (opts?.onlyMissing ? !built[k] : !built[k]?.edited_at));
      void runBuilds(keys);
    },
    stopBuild: () => {
      void cancelPracticeBuild(coachId).then(() => {
        setJobId(null);
        setBuilding(IDLE_BUILD);
      });
    },
    saveField: (field, value, added) => {
      const base = draftRef.current;
      if (!base) return;
      const [group, key] = field.path.split(".") as [keyof PracticeKnowledgePayload, string];
      const marks = field.kind === "list" && Array.isArray(value) ? linesStillThere(added ?? fieldValue(base, field.path)?.added, value as string[]) : [];
      const next = mergePracticePayload(base, {
        [group]: { [key]: { ...sourced(value, "coach_edit"), ...(marks.length ? { added: marks } : {}) } },
      } as Partial<PracticeKnowledgePayload>);
      draftRef.current = next;
      setDraft(next);
      void persist(next);
    },
    editMessage: async (key, index, body) => {
      const built = knowledge?.built_sections[key];
      const block = built?.blocks[index];
      if (!built || !block || block.type !== "message") return false;
      return saveBlocks(
        key,
        built.blocks.map((b, i) => (i === index && b.type === "message" ? { ...b, body } : b))
      );
    },
    saveBlocks: (key, blocks) => saveBlocks(key, blocks),
    putLibrarySection,
    clearLibrarySection,
    decision,
    canEditDecision: Boolean(coachId) && !sample,
    saveDecision: async (next, lock) => {
      const headers = await practiceHeaders(coachId);
      if (!headers || !coachId) return false;
      const res = await fetch(`/api/admin/practice/${coachId}/decision`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ payload: next, lock }),
      });
      const body = (await res.json().catch(() => null)) as { decision?: DecisionRecordRow; error?: string } | null;
      if (!res.ok || !body?.decision) {
        setError(body?.error || "Could not save the Decision Record.");
        return false;
      }
      setDecision(body.decision);
      return true;
    },
    sample,
    reload,
    authHeaders: () => practiceHeaders(coachId),
    sendCampaign: async (section) => {
      if (sample) return { error: "This is an empty preview." };
      const res = await sendBlueprintCampaign(section, coachId);
      return res.ok && res.data ? { campaignId: res.data.campaign_id } : { error: res.error || "Could not create the campaign." };
    },
    setAssistantOpen,
    callNonce,
    takeCall: () => setCallNonce(0),
    openAvaCall,
    stayOnPage,
    href: (path) => {
      if (!isPracticePath(path)) return path;
      if (toHref) return toHref(path);
      return `${basePath}${path.slice(PRACTICE_BASE.length)}`;
    },
    pullLinkedIn: () => {
      if (sample) return;
      setBusy(true);
      setError(null);
      void seedPracticeLinkedIn(coachId).then((res) => {
        setBusy(false);
        if (!res.ok || !res.data) {
          setError(res.error || "Could not pull LinkedIn.");
          return;
        }
        setKnowledge(res.data.knowledge);
        setDraft(res.data.knowledge.payload);
      });
    },
    upload: (file) => {
      if (sample) return;
      void uploadPracticeAsset(file, "other", coachId).then((res) => {
        if (!res.ok || !res.data) {
          setError(res.error || "Upload failed.");
          return;
        }
        setAssets((prev) => [res.data!.asset, ...prev]);
      });
    },
  };

  return (
    <PracticeContext.Provider value={value}>
      <SectionCommentsProvider coachId={coachId} enabled={!sample}>
        {children}
      </SectionCommentsProvider>
    </PracticeContext.Provider>
  );
}

export function usePractice(): PracticeContextValue {
  const value = useContext(PracticeContext);
  if (!value) throw new Error("usePractice must be used inside PracticeProvider");
  return value;
}
