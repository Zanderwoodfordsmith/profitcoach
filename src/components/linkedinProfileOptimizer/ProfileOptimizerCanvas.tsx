"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  LinkedInEducation,
  LinkedInExperience,
  LinkedInFeaturedItem,
  LinkedInProfileSnapshot,
} from "@/lib/apify/linkedinProfileTypes";
import {
  experienceDraftAt,
  sectionStatus,
  type SectionStatus,
} from "@/lib/linkedinProfileOptimizer/draft";
import {
  FIELD_LIMITS,
  PROFILE_SECTIONS,
  type FeaturedPlanItem,
  type ProfileOptimizerDraft,
  type ProfileSectionId,
} from "@/lib/linkedinProfileOptimizer/types";
import { badgeClass, type BadgeTone } from "@/components/ui/Badge";

const COVER_ASPECT = "aspect-[1584/396]";
const FEATURED_SLOTS = ["Your story", "How it works", "BOSS Score"] as const;

export const SECTION_META: { id: ProfileSectionId; label: string }[] = [
  { id: "headline", label: "Headline" },
  { id: "about", label: "About" },
  { id: "featured", label: "Featured" },
  { id: "experience", label: "Experience" },
  { id: "banner", label: "Banner" },
];

function statusLabel(status: SectionStatus): string {
  if (status === "draft") return "Draft";
  if (status === "needs-work") return "Needs work";
  return "Live";
}

function StatusChip({ status }: { status: SectionStatus }) {
  const tone: BadgeTone =
    status === "draft" ? "blue" : status === "needs-work" ? "amber" : "grey";
  return (
    <span className={badgeClass(tone)}>
      {statusLabel(status)}
    </span>
  );
}

function formatConnections(count: number | null): string | null {
  if (count == null) return null;
  if (count >= 500) return "500+ connections";
  return `${count.toLocaleString()} connections`;
}

function dateRange(
  start: string | null,
  end: string | null,
  duration: string | null
): string | null {
  const range =
    start || end ? [start, end ?? "Present"].filter(Boolean).join(" – ") : null;
  if (range && duration) return `${range} · ${duration}`;
  return range ?? duration;
}

function LogoMark({ label }: { label: string }) {
  return (
    <div
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-[#e9e5df] text-base font-semibold text-[#666]"
      aria-hidden
    >
      {(label || "?").slice(0, 1).toUpperCase()}
    </div>
  );
}

function ClampedCopy({
  text,
  limit,
  moreLabel,
  lessLabel,
  onEdit,
  className = "mt-3",
}: {
  text: string;
  limit: number;
  moreLabel: string;
  lessLabel: string;
  onEdit?: () => void;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  // By character, so a Unicode bold letter is never cut in half.
  const chars = Array.from(text);
  const long = chars.length > limit;
  const shown = long && !expanded ? `${chars.slice(0, limit).join("").trimEnd()}…` : text;
  return (
    <div className={className}>
      <button
        type="button"
        onClick={onEdit}
        className="w-full text-left whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]"
      >
        {shown}
      </button>
      {long ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className="text-ui font-semibold text-[#666666] hover:text-[#191919] hover:underline"
        >
          {expanded ? lessLabel : moreLabel}
        </button>
      ) : null}
    </div>
  );
}

function AutoTextarea({
  value,
  onChange,
  className,
  maxLength,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
  maxLength: number;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      rows={1}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full resize-none bg-transparent outline-none placeholder:text-slate-400 ${className ?? ""}`}
    />
  );
}

function SectionCard({
  sectionId,
  active,
  children,
}: {
  sectionId: ProfileSectionId;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={`optimizer-${sectionId}`}
      className={`overflow-hidden rounded-xl border bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.02)] ${
        active ? "border-sky-400 ring-2 ring-sky-200" : "border-[#e0e0e0]"
      }`}
    >
      {children}
    </div>
  );
}

export function ProfileProgressStrip({
  snapshot,
  draft,
  active,
  onSelect,
}: {
  snapshot: LinkedInProfileSnapshot;
  draft: ProfileOptimizerDraft;
  active: ProfileSectionId | null;
  onSelect: (id: ProfileSectionId) => void;
}) {
  const ready = PROFILE_SECTIONS.filter(
    (id) => sectionStatus(id, snapshot, draft) === "draft"
  ).length;

  return (
    <div className="sticky top-[4.5rem] z-10 -mx-1 rounded-xl border border-slate-200/80 bg-white/90 px-2 py-2 shadow-sm backdrop-blur sm:px-3">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <p className="text-kicker font-medium uppercase text-slate-400">
          Profile
        </p>
        <p className="text-caption text-slate-500">
          {ready} of {PROFILE_SECTIONS.length} drafted
        </p>
      </div>
      <div className="flex flex-wrap gap-1">
        {SECTION_META.map((item) => {
          const status = sectionStatus(item.id, snapshot, draft);
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                document
                  .getElementById(`optimizer-${item.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                isActive
                  ? "bg-sky-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {item.label}
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isActive
                    ? "bg-white"
                    : status === "draft"
                      ? "bg-sky-500"
                      : status === "needs-work"
                        ? "bg-amber-500"
                        : "bg-slate-300"
                }`}
                aria-hidden
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EducationRow({ edu }: { edu: LinkedInEducation }) {
  const dates = dateRange(edu.start, edu.end, null);
  const degreeLine = [edu.degree, edu.field].filter(Boolean).join(", ");
  return (
    <li className="flex gap-3">
      <LogoMark label={edu.school ?? "?"} />
      <div className="min-w-0 flex-1">
        <p className="text-ui font-semibold leading-snug text-[#191919]">
          {edu.school ?? "School"}
        </p>
        {degreeLine ? (
          <p className="text-ui leading-snug text-[#191919]">{degreeLine}</p>
        ) : null}
        {dates ? (
          <p className="mt-0.5 text-caption leading-snug text-[#666666]">{dates}</p>
        ) : null}
      </div>
    </li>
  );
}

export function ProfileOptimizerCanvas({
  snapshot,
  draft,
  activeSection,
  onSelect,
  onHeadline,
  onAbout,
  onBannerCopy,
  onFeaturedNotes,
  onExperience,
  statusFor,
  bannerImage,
  bannerNode,
  afterTop,
  bannerCopyEditable = true,
  featuredPlan,
  onFeaturedPlan,
  activeExperience = 0,
  onSelectExperience,
  roleTools,
}: {
  snapshot: LinkedInProfileSnapshot;
  draft: ProfileOptimizerDraft;
  activeSection: ProfileSectionId | null;
  onSelect: (id: ProfileSectionId) => void;
  onHeadline: (next: string) => void;
  onAbout: (next: string) => void;
  onBannerCopy: (next: string) => void;
  onFeaturedNotes: (next: string) => void;
  /** Edits a role's title or description. index 0 is the current role. */
  onExperience: (patch: { title?: string; description?: string }, index: number) => void;
  /** Which role is open when Experience is active. Without onSelectExperience only the current role can be edited. */
  activeExperience?: number;
  onSelectExperience?: (index: number) => void;
  /** Shown under the role being edited, e.g. a "Write this role" button. */
  roleTools?: (index: number) => ReactNode;
  /** Replaces the Draft / Live chip, e.g. the Blueprint's To do / Review / Done. Return null to hide it. */
  statusFor?: (id: ProfileSectionId) => ReactNode;
  /** A chosen banner (e.g. from the Toolkit) shown in place of the imported one. */
  bannerImage?: string | null;
  /** Shown straight under the banner and headline card, e.g. a banner chooser. */
  afterTop?: ReactNode;
  /** A drawn banner (inline SVG) shown in place of any image. */
  bannerNode?: ReactNode;
  /** False when the banner is a finished design, so no text sits on top of it. */
  bannerCopyEditable?: boolean;
  /** The three Featured slots the coach plans, edited in place. */
  featuredPlan?: FeaturedPlanItem[];
  onFeaturedPlan?: (next: FeaturedPlanItem[]) => void;
}) {
  const chip = (id: ProfileSectionId) =>
    statusFor ? statusFor(id) : <StatusChip status={sectionStatus(id, snapshot, draft)} />;
  // A custom status can be its own control, so it must not sit inside a button.
  const chipButton = (id: ProfileSectionId) =>
    statusFor ? (
      <span className="shrink-0">{statusFor(id)}</span>
    ) : (
      <button type="button" onClick={() => onSelect(id)}>
        {chip(id)}
      </button>
    );
  const headline = draft.headline ?? snapshot.headline ?? "";
  const about = draft.about ?? snapshot.about ?? "";
  const bannerCopy = draft.bannerCopy ?? "";
  const featuredNotes = draft.featuredNotes ?? "";
  const featuredItems = snapshot.featured ?? [];
  // Numbered Featured advice ("1. … 2. … 3. …") goes on its own card, shown on hover or click.
  const noteItems = onFeaturedPlan ? null : splitFeaturedNotes(featuredNotes);
  const [openCard, setOpenCard] = useState<number | null>(null);
  const featuredRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (openCard == null) return;
    const close = (e: MouseEvent) => {
      if (!featuredRef.current?.contains(e.target as Node)) setOpenCard(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenCard(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [openCard]);
  const connectionsLabel = formatConnections(snapshot.connectionsCount);
  const currentCompany = snapshot.experiences.find((e) => e.company)?.company;
  const school = snapshot.education[0]?.school;
  // At least the current role shows, so there is somewhere to start.
  const roles: (LinkedInExperience | undefined)[] = snapshot.experiences.length ? snapshot.experiences : [undefined];
  const pastEditable = Boolean(onSelectExperience);
  const openRole = (i: number) => {
    onSelectExperience?.(i);
    onSelect("experience");
  };

  return (
    <div className="space-y-2 bg-[#f4f2ee] sm:space-y-2.5">
      <div
        id="optimizer-banner"
        className={`overflow-hidden rounded-xl border bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.02)] ${
          activeSection === "headline" || activeSection === "banner"
            ? "border-sky-400 ring-2 ring-sky-200"
            : "border-[#e0e0e0]"
        }`}
      >
        <div className="relative">
          <div
            className={`relative w-full overflow-hidden bg-[#d9d9d9] ${COVER_ASPECT}`}
          >
            {bannerNode ? (
              <div className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full">{bannerNode}</div>
            ) : bannerImage || snapshot.bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- remote LinkedIn CDN URL
              <img
                src={bannerImage || snapshot.bannerUrl || ""}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-r from-[#a0b4c8] to-[#7a94ab]" />
            )}
            <button
              type="button"
              onClick={() => onSelect("banner")}
              className={`absolute inset-0 z-[1] ${
                activeSection === "banner" ? "pointer-events-none" : ""
              }`}
              aria-label="Edit banner copy"
            />
            {bannerCopyEditable && (bannerCopy || activeSection === "banner") ? (
              <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center bg-black/30 px-6">
                {activeSection === "banner" ? (
                  <div className="pointer-events-auto w-full max-w-xl">
                    <AutoTextarea
                      value={bannerCopy}
                      onChange={onBannerCopy}
                      maxLength={FIELD_LIMITS.bannerCopy}
                      placeholder="Who you help + the result — this sits on the banner"
                      className="text-center text-lg font-semibold leading-snug text-white placeholder:text-white/70"
                    />
                  </div>
                ) : (
                  <p className="max-w-xl text-center text-lg font-semibold leading-snug text-white">
                    {bannerCopy}
                  </p>
                )}
              </div>
            ) : null}
            <div className="pointer-events-none absolute right-3 top-3 z-[3] [&>*]:pointer-events-auto">
              {chip("banner")}
            </div>
          </div>
        </div>

        <div
          id="optimizer-headline"
          className="relative px-4 pb-5 pt-0 sm:px-6 sm:pb-6"
        >
          <div className="-mt-[11%] mb-3 w-fit sm:-mt-[9%]">
            {snapshot.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- remote LinkedIn CDN URL
              <img
                src={snapshot.photoUrl}
                alt=""
                className="h-[104px] w-[104px] rounded-full border-[3px] border-white object-cover shadow-sm sm:h-[152px] sm:w-[152px] sm:border-4"
              />
            ) : (
              <div
                className="flex h-[104px] w-[104px] items-center justify-center rounded-full border-[3px] border-white bg-[#e9e5df] text-3xl font-semibold text-[#666] shadow-sm sm:h-[152px] sm:w-[152px] sm:border-4 sm:text-4xl"
                aria-hidden
              >
                {(snapshot.fullName ?? "?").slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-title font-semibold leading-tight text-[#191919]">
                  {snapshot.fullName ?? "LinkedIn profile"}
                </h2>
                {chipButton("headline")}
              </div>
              {activeSection === "headline" ? (
                <AutoTextarea
                  value={headline}
                  onChange={onHeadline}
                  maxLength={FIELD_LIMITS.headline}
                  placeholder="Who you help + the outcome"
                  className="mt-1 max-w-[42rem] text-ui leading-[1.35] text-[#191919] sm:text-read"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => onSelect("headline")}
                  className="mt-1 max-w-[42rem] text-left text-ui leading-[1.35] text-[#191919] sm:text-read"
                >
                  {headline.trim() || (
                    <span className="text-slate-400">
                      Add a headline — who you help + the outcome
                    </span>
                  )}
                </button>
              )}
              {snapshot.location ? (
                <p className="mt-1.5 text-ui leading-snug text-[#666666]">
                  {snapshot.location}
                </p>
              ) : null}
              {connectionsLabel ? (
                <p className="mt-1 text-ui font-semibold leading-snug text-[#0a66c2]">
                  {connectionsLabel}
                </p>
              ) : snapshot.followerCount != null ? (
                <p className="mt-1 text-ui font-semibold leading-snug text-[#0a66c2]">
                  {snapshot.followerCount.toLocaleString()} followers
                </p>
              ) : null}
            </div>

            {(currentCompany || school) && (
              <div className="hidden w-56 shrink-0 space-y-2 sm:block">
                {currentCompany ? (
                  <div className="flex items-center gap-2">
                    <LogoMark label={currentCompany} />
                    <p className="text-caption font-semibold leading-snug text-[#191919]">
                      {currentCompany}
                    </p>
                  </div>
                ) : null}
                {school ? (
                  <div className="flex items-center gap-2">
                    <LogoMark label={school} />
                    <p className="text-caption font-semibold leading-snug text-[#191919]">
                      {school}
                    </p>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>

      {afterTop}

      <SectionCard
        sectionId="about"
        active={activeSection === "about"}
      >
        <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-read font-semibold leading-snug text-[#191919]">
              About
            </h3>
            {chipButton("about")}
          </div>
          {activeSection === "about" ? (
            <AutoTextarea
              value={about}
              onChange={onAbout}
              maxLength={FIELD_LIMITS.about}
              placeholder="Write to the owner — pain, mechanism, proof, next step"
              className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]"
            />
          ) : about.trim() ? (
            <ClampedCopy
              text={about}
              limit={280}
              moreLabel="more"
              lessLabel="show less"
              onEdit={() => onSelect("about")}
            />
          ) : (
            <button
              type="button"
              onClick={() => onSelect("about")}
              className="mt-3 w-full text-left text-ui leading-[1.4] text-slate-400"
            >
              Add an About written to the owner you want to attract.
            </button>
          )}
        </div>
      </SectionCard>

      <SectionCard
        sectionId="featured"
        active={activeSection === "featured"}
      >
        <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-read font-semibold leading-snug text-[#191919]">
              Featured
            </h3>
            {chipButton("featured")}
          </div>
          <ul ref={featuredRef} className="mt-4 grid grid-cols-3 gap-2">
            {FEATURED_SLOTS.map((slot, i) => {
              const planned = featuredPlan?.[i];
              const note = noteItems?.items[i];
              const item =
                onFeaturedPlan && planned && (planned.title || planned.url)
                  ? { title: planned.title || slot, subtitle: planned.url ? hostOf(planned.url) : null, url: null, imageUrl: null }
                  : note
                    ? { title: noteTitle(note) || slot, subtitle: noteWhy(note), url: null, imageUrl: null }
                    : (featuredItems[i] ?? null);
              const planOrNote = Boolean(note || (onFeaturedPlan && planned && (planned.title || planned.url)));
              return (
                <FeaturedCard
                  key={slot}
                  item={item as LinkedInFeaturedItem | null}
                  emptyLabel={slot}
                  cover={planOrNote ? i : null}
                  align={i === 0 ? "left" : i === 1 ? "center" : "right"}
                  details={note}
                  pinned={activeSection === "featured" && openCard === i}
                  onDetails={
                    noteItems && note != null
                      ? (text) =>
                          onFeaturedNotes(
                            joinFeaturedNotes(noteItems.intro, noteItems.items.map((t, j) => (j === i ? text : t)))
                          )
                      : undefined
                  }
                  onSelect={() => {
                    setOpenCard(note != null ? i : null);
                    onSelect("featured");
                  }}
                />
              );
            })}
          </ul>
          {featuredItems.length > 3 ? (
            <p className="mt-2 text-center text-ui font-semibold text-[#191919]">
              Show all {featuredItems.length} featured →
            </p>
          ) : null}
          {onFeaturedPlan ? (
            activeSection === "featured" ? (
              <FeaturedPlanEditor plan={featuredPlan ?? []} onChange={onFeaturedPlan} />
            ) : null
          ) : noteItems ? (
            noteItems.intro ? (
              <p className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]">
                {noteItems.intro}
              </p>
            ) : null
          ) : activeSection === "featured" ? (
            <AutoTextarea
              value={featuredNotes}
              onChange={onFeaturedNotes}
              maxLength={FIELD_LIMITS.featuredNotes}
              placeholder="What to pin, in order — newsletter, proof, lead magnet — and why"
              className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]"
            />
          ) : featuredNotes.trim() ? (
            <button
              type="button"
              onClick={() => onSelect("featured")}
              className="mt-3 w-full text-left whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]"
            >
              {featuredNotes}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelect("featured")}
              className="mt-3 w-full text-left text-ui leading-[1.4] text-slate-400"
            >
              {featuredItems.length > 0
                ? "Rewrite to get pin advice — keep, replace, or reorder these."
                : "Rewrite for what to pin in these three slots."}
            </button>
          )}
        </div>
      </SectionCard>

      <SectionCard
        sectionId="experience"
        active={activeSection === "experience"}
      >
        <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-read font-semibold leading-snug text-[#191919]">
              Experience
            </h3>
            {chipButton("experience")}
          </div>
          <ul className="mt-4 divide-y divide-[#e0e0e0]">
            {roles.map((exp, i) => {
              const row = experienceDraftAt(draft, i);
              const editable = i === 0 || pastEditable;
              return (
                <RoleRow
                  key={`${exp?.title ?? ""}-${exp?.start ?? ""}-${i}`}
                  exp={exp}
                  current={i === 0}
                  title={row?.title ?? exp?.title ?? ""}
                  description={row?.description ?? exp?.description ?? ""}
                  editing={editable && activeSection === "experience" && (pastEditable ? activeExperience === i : i === 0)}
                  onOpen={editable ? () => openRole(i) : undefined}
                  onChange={(patch) => onExperience(patch, i)}
                  tools={roleTools?.(i)}
                />
              );
            })}
          </ul>
        </div>
      </SectionCard>

      {snapshot.education.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-[#e0e0e0] bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.02)]">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <h3 className="text-read font-semibold leading-snug text-[#191919]">
              Education
            </h3>
            <ul className="mt-4 space-y-5">
              {snapshot.education.map((edu, i) => (
                <EducationRow key={`${edu.school ?? ""}-${i}`} edu={edu} />
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The three Featured slots, each with what to pin and its link. */
function FeaturedPlanEditor({
  plan,
  onChange,
}: {
  plan: FeaturedPlanItem[];
  onChange: (next: FeaturedPlanItem[]) => void;
}) {
  const rows = FEATURED_SLOTS.map((_, i) => plan[i] ?? { title: "", url: "" });
  const set = (i: number, patch: Partial<FeaturedPlanItem>) =>
    onChange(rows.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const input =
    "w-full min-w-0 rounded-md border border-[#d0d0d0] bg-white px-2.5 py-1.5 text-ui text-[#191919] outline-none focus:border-[#0a66c2]";
  return (
    <div className="mt-4 space-y-2.5">
      {FEATURED_SLOTS.map((slot, i) => (
        <div key={slot} className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
          <span className="text-ui font-semibold text-[#191919]">{slot}</span>
          <input
            value={rows[i].title}
            maxLength={FIELD_LIMITS.featuredTitle}
            placeholder={i === 0 ? "e.g. The Profit Letter" : i === 1 ? "e.g. How Dave added £180k profit" : "e.g. Free BOSS Scorecard"}
            aria-label={`${slot}: what to pin`}
            onChange={(e) => set(i, { title: e.target.value })}
            className={input}
          />
          <input
            value={rows[i].url}
            maxLength={FIELD_LIMITS.featuredUrl}
            placeholder="https://"
            aria-label={`${slot}: link`}
            onChange={(e) => set(i, { url: e.target.value })}
            className={input}
          />
        </div>
      ))}
    </div>
  );
}

/** Split numbered Featured advice into its items, in order. Null when it isn't numbered. */
function splitFeaturedNotes(text: string): { intro: string; items: string[] } | null {
  const marks: { at: number; end: number }[] = [];
  for (const m of text.matchAll(/(^|\n)[ \t]*([1-3])\.[ \t]+/g)) {
    if (Number(m[2]) !== marks.length + 1) continue;
    marks.push({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  if (marks.length < 2) return null;
  return {
    intro: text.slice(0, marks[0].at).trim(),
    items: marks.map((m, i) => text.slice(m.end, marks[i + 1]?.at ?? text.length).trim()),
  };
}

function joinFeaturedNotes(intro: string, items: string[]): string {
  return [intro, ...items.map((t, i) => `${i + 1}. ${t}`)].filter(Boolean).join("\n\n");
}

/** The card's name: the item's opening words, up to the first comma, colon or full stop. */
function noteTitle(note: string): string {
  const first = note.split("\n")[0] ?? "";
  return (first.split(/[,:.]\s/)[0] ?? first).trim();
}

function noteWhy(note: string): string | null {
  const line = note.split("\n").find((l) => /^why:/i.test(l.trim()));
  return line ? line.trim().replace(/^why:\s*/i, "") : null;
}

/** Stand-in pictures for the three slots until each coach has their own. */
function FeaturedCover({ slot, title }: { slot: number; title: string }) {
  if (slot === 1 || slot === 2) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static stand-in from public/
      <img
        src={slot === 1 ? "/how-it-works/nine-step-roadmap.png" : "/boss-grid-placeholder.png"}
        alt=""
        className={`h-full w-full bg-white ${slot === 1 ? "object-contain p-1" : "object-cover object-top"}`}
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center bg-[#051e36] px-3">
      <p className="line-clamp-3 text-sm font-bold leading-tight text-white sm:text-base">{title}</p>
    </div>
  );
}

function FeaturedCard({
  item,
  emptyLabel,
  onSelect,
  cover = null,
  align = "left",
  details,
  pinned = false,
  onDetails,
}: {
  item: LinkedInFeaturedItem | null;
  emptyLabel: string;
  onSelect: () => void;
  /** Which slot's stand-in picture to show when the item has none. */
  cover?: number | null;
  align?: "left" | "center" | "right";
  /** What to pin and why, shown over the card on hover or click. */
  details?: string;
  pinned?: boolean;
  onDetails?: (next: string) => void;
}) {
  const popover = details ? (
    <div
      className={`absolute top-full z-30 w-[min(24rem,80vw)] pt-2 ${pinned ? "block" : "hidden group-hover:block"} ${
        align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"
      }`}
    >
      <div className="max-h-[26rem] overflow-y-auto rounded-lg border border-[#e0e0e0] bg-white p-3 text-left shadow-[0_8px_24px_rgba(5,30,54,0.16)]">
        {pinned && onDetails ? (
          <AutoTextarea
            value={details}
            onChange={onDetails}
            maxLength={FIELD_LIMITS.featuredNotes}
            className="whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]"
          />
        ) : (
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-ui leading-[1.4] text-[#191919]">{details}</p>
        )}
      </div>
    </div>
  ) : null;

  const className =
    "flex min-w-0 flex-col overflow-hidden rounded-lg border border-[#e0e0e0] bg-white text-left";

  if (!item) {
    return (
      <li className="min-w-0">
        <button type="button" onClick={onSelect} className={`${className} w-full`}>
          <div className="aspect-[16/9] w-full bg-[#e9e5df]" />
          <div className="px-2.5 py-2 sm:px-3 sm:py-2.5">
            <p className="text-caption font-semibold leading-snug text-[#191919] sm:text-ui">
              {emptyLabel}
            </p>
            <p className="mt-0.5 text-caption leading-snug text-[#666666]">
              Pin this
            </p>
          </div>
        </button>
      </li>
    );
  }

  const label = item.title || item.subtitle || emptyLabel;
  const inner = (
    <>
      <div className="aspect-[16/9] w-full overflow-hidden bg-[#e9e5df]">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote LinkedIn CDN URL
          <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : cover != null ? (
          <FeaturedCover slot={cover} title={label} />
        ) : (
          <div className="flex h-full items-center justify-center text-xl font-semibold text-[#666] sm:text-2xl">
            {label.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
      <div className="px-2.5 py-2 sm:px-3 sm:py-2.5">
        <p className="line-clamp-2 text-caption font-semibold leading-snug text-[#191919] sm:text-ui">
          {item.title || emptyLabel}
        </p>
        {item.subtitle ? (
          <p className="mt-0.5 line-clamp-2 text-caption leading-snug text-[#666666]">
            {item.subtitle}
          </p>
        ) : null}
      </div>
    </>
  );

  return (
    <li className="group relative min-w-0">
      {item.url ? (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${className} hover:border-[#cfcfcf]`}
        >
          {inner}
        </a>
      ) : (
        <button
          type="button"
          onClick={onSelect}
          className={`${className} w-full ${details ? "hover:border-[#0a66c2]" : ""} ${pinned ? "ring-2 ring-[#0a66c2]" : ""}`}
        >
          {inner}
        </button>
      )}
      {popover}
    </li>
  );
}

function RoleRow({
  exp,
  current,
  title,
  description,
  editing,
  onOpen,
  onChange,
  tools,
}: {
  exp: LinkedInExperience | undefined;
  current: boolean;
  title: string;
  description: string;
  editing: boolean;
  /** Absent when the role can't be edited here. */
  onOpen?: () => void;
  onChange: (patch: { title: string; description: string }) => void;
  tools?: ReactNode;
}) {
  const dates = exp ? dateRange(exp.start, exp.end, exp.duration) : null;
  const companyLine = exp ? [exp.company, exp.employmentType].filter(Boolean).join(" · ") : "";
  return (
    <li className="flex gap-3 py-4 first:pt-0 last:pb-0">
      <LogoMark label={exp?.company ?? (title || "?")} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <AutoTextarea
            value={title}
            onChange={(next) => onChange({ title: next, description })}
            maxLength={FIELD_LIMITS.experienceTitle}
            placeholder={current ? "Current role title" : "Role title"}
            className="text-ui font-semibold leading-snug text-[#191919]"
          />
        ) : onOpen ? (
          <button type="button" onClick={onOpen} className="text-left text-ui font-semibold leading-snug text-[#191919]">
            {title.trim() || (current ? "Current role" : "Role")}
          </button>
        ) : (
          <p className="text-ui font-semibold leading-snug text-[#191919]">{title.trim() || "Role"}</p>
        )}
        {companyLine ? <p className="text-ui leading-snug text-[#191919]">{companyLine}</p> : null}
        {dates ? <p className="mt-0.5 text-caption leading-snug text-[#666666]">{dates}</p> : null}
        {editing ? (
          <AutoTextarea
            value={description}
            onChange={(next) => onChange({ title, description: next })}
            maxLength={FIELD_LIMITS.experienceDescription}
            placeholder={current ? "Frame this role as client outcomes, not a job history" : "What you ran here, and a result with a number"}
            className="mt-1.5 whitespace-pre-wrap text-ui leading-snug text-[#191919]"
          />
        ) : description.trim() ? (
          <ClampedCopy text={description} limit={220} moreLabel="… more" lessLabel="show less" onEdit={onOpen} className="mt-1.5" />
        ) : onOpen ? (
          <button type="button" onClick={onOpen} className="mt-1.5 w-full text-left text-ui leading-snug text-slate-400">
            {current ? "Rewrite this role around the outcome you help owners get." : "Add what you ran here and a result."}
          </button>
        ) : null}
        {editing && tools ? <div className="mt-2">{tools}</div> : null}
      </div>
    </li>
  );
}
