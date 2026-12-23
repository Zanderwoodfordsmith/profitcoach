"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Building2, ChevronDown, Crosshair, Plus, RotateCcw, UserRound, X } from "lucide-react";
import { fieldClass } from "@/components/ui/Field";
import {
  ALEADS_INDUSTRIES,
  COMPANY_TYPES,
  INTENT_SCORES,
  INTENT_TOPICS,
  KEYWORD_SCOPES,
  REVENUE_STEPS,
  SENIORITY_LEVELS,
  TEAM_SIZES,
  TITLE_MATCHES,
  YEARS_IN_ROLE_STEPS,
  defaultFindLeadsFilters,
  formatPounds,
  type FindLeadsFilters,
} from "@/lib/aleads/filters";
import type { FindLeadsMode } from "@/lib/aleads/types";
import { focusRing } from "@/components/findLeads/findLeadsApi";

// ---------------------------------------------------------------------------
// Small controls

const chipClass =
  "inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-white py-0.5 pr-1 pl-2.5 text-xs font-medium text-slate-700";

function Chips({
  values,
  onRemove,
  label,
  keepCase = false,
}: {
  values: string[];
  onRemove: (v: string) => void;
  label: string;
  keepCase?: boolean;
}) {
  if (!values.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-1.5" aria-label={label}>
      {values.map((value) => (
        <li key={value} className={chipClass}>
          <span className={`truncate ${keepCase ? "" : "first-letter:uppercase"}`}>{value}</span>
          <button
            type="button"
            onClick={() => onRemove(value)}
            className={`rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 ${focusRing}`}
            aria-label={`Remove ${value}`}
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function ChipInput({
  values,
  onChange,
  placeholder,
  label,
  keepCase = false,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  label: string;
  keepCase?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const parts = raw
      .split(/[,\n]/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const lower = new Set(values.map((v) => v.toLowerCase()));
    const fresh: string[] = [];
    for (const part of parts) {
      if (lower.has(part.toLowerCase())) continue;
      lower.add(part.toLowerCase());
      fresh.push(part);
    }
    onChange([...values, ...fresh]);
    setDraft("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  };
  // A pasted list (one per line, or commas) becomes one chip each.
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (/[,\n]/.test(text)) {
      e.preventDefault();
      add(text);
    }
  };
  return (
    <div>
      <Chips values={values} onRemove={(v) => onChange(values.filter((x) => x !== v))} label={label} keepCase={keepCase} />
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={() => add(draft)}
        placeholder={placeholder}
        aria-label={label}
        className={fieldClass("input", "small", "w-full")}
      />
    </div>
  );
}

/** Pick from a fixed list; the selected ones are bright blue. */
function Toggles({
  options,
  values,
  onChange,
  label,
  columns = 2,
}: {
  options: Array<{ value: string; label: string }>;
  values: string[];
  onChange: (next: string[]) => void;
  label: string;
  columns?: 2 | 3;
}) {
  return (
    <div className={`grid gap-1.5 ${columns === 3 ? "grid-cols-3" : "grid-cols-2"}`} role="group" aria-label={label}>
      {options.map((option) => {
        const on = values.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? values.filter((v) => v !== option.value) : [...values, option.value])}
            className={`h-8 truncate rounded-md border px-2 text-xs font-medium transition-colors ${focusRing} ${
              on
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function SizeToggles({ sizes, onChange }: { sizes: number[]; onChange: (next: number[]) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Team size">
      {TEAM_SIZES.map((size) => {
        const on = size.codes.every((code) => sizes.includes(code));
        return (
          <button
            key={size.label}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on
                  ? sizes.filter((code) => !size.codes.includes(code))
                  : [...new Set([...sizes, ...size.codes])]
              )
            }
            className={`h-8 rounded-md border px-1 text-xs font-medium tabular-nums transition-colors ${focusRing} ${
              on
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {size.label}
          </button>
        );
      })}
    </div>
  );
}

function IndustryPicker({
  values,
  onChange,
  label,
  placeholder,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  label: string;
  placeholder: string;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return ALEADS_INDUSTRIES.filter(
      (industry) => industry.toLowerCase().includes(q) && !values.includes(industry)
    ).slice(0, 8);
  }, [query, values]);
  return (
    <div>
      <Chips values={values} onRemove={(v) => onChange(values.filter((x) => x !== v))} label={label} />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) {
            e.preventDefault();
            onChange([...values, matches[0]]);
            setQuery("");
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        className={fieldClass("input", "small", "w-full")}
      />
      {matches.length ? (
        <ul className="mt-1 overflow-hidden rounded-md border border-slate-200 bg-white py-1">
          {matches.map((industry) => (
            <li key={industry}>
              <button
                type="button"
                onClick={() => {
                  onChange([...values, industry]);
                  setQuery("");
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
              >
                <Plus className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {industry}
              </button>
            </li>
          ))}
        </ul>
      ) : query.trim() ? (
        <p className="mt-1.5 text-caption text-slate-500">
          No industry by that name. Try it under Company keywords instead.
        </p>
      ) : null}
    </div>
  );
}

/** "Leaving out 3" link that opens a second box for what to leave out. */
function LeaveOut({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 rounded text-caption font-medium text-slate-500 hover:text-slate-800 ${focusRing}`}
      >
        {count ? `Leaving out ${count}` : "Leave some out"}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Groups and rows
//
// Three groups, each with its own colour, so you can tell at a glance which
// part of the search you are in. Every row that opens has a chevron; the
// on/off options are switches and never open.

type Tone = "person" | "company" | "extra";

const TONES: Record<Tone, { head: string; icon: string; dot: string }> = {
  person: { head: "bg-sky-50 text-sky-950", icon: "bg-sky-600 text-white", dot: "bg-sky-600" },
  company: { head: "bg-violet-50 text-violet-950", icon: "bg-violet-600 text-white", dot: "bg-violet-600" },
  extra: { head: "bg-slate-100 text-slate-900", icon: "bg-slate-600 text-white", dot: "bg-slate-600" },
};

const ToneContext = createContext<Tone>("person");

function Group({ tone, icon, title, children }: { tone: Tone; icon: ReactNode; title: string; children: ReactNode }) {
  const t = TONES[tone];
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white" aria-label={title}>
      <h3 className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold ${t.head}`}>
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${t.icon}`}>{icon}</span>
        {title}
      </h3>
      <ToneContext.Provider value={tone}>
        <div className="divide-y divide-slate-100 border-t border-slate-200">{children}</div>
      </ToneContext.Provider>
    </section>
  );
}

function Section({
  id,
  label,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  summary?: string | null;
  open: boolean;
  onToggle: (id: string) => void;
  children: ReactNode;
}) {
  const tone = TONES[useContext(ToneContext)];
  const set = Boolean(summary);
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  // When a row opens low down, bring what it opened into view.
  useEffect(() => {
    if (open && opened.current) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    opened.current = true;
  }, [open]);
  return (
    <div ref={ref} className="scroll-mt-2 scroll-mb-2">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        aria-controls={`fl-${id}`}
        className={`flex h-11 w-full items-center gap-2.5 px-3.5 text-left transition-colors hover:bg-slate-50 ${focusRing}`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${set ? tone.dot : "bg-transparent"}`}
          aria-hidden
        />
        <span className="shrink-0 text-sm font-medium text-slate-800">{label}</span>
        <span className="min-w-0 flex-1 truncate text-right text-caption text-slate-500">
          {!open && summary ? summary : ""}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div id={`fl-${id}`} className="px-3.5 pt-0.5 pb-4 pl-8">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** An on/off option. It never opens, so it looks nothing like a row. */
function Switch({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex h-11 w-full items-center justify-between gap-3 px-3.5 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 ${focusRing}`}
    >
      <span className="pl-4">{children}</span>
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-sky-600" : "bg-slate-300"}`}
        aria-hidden
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-4" : ""
          }`}
        />
      </span>
    </button>
  );
}

function listSummary(values: string[], leftOut = 0, max = 2): string | null {
  const parts: string[] = [];
  if (values.length) {
    const shown = values.slice(0, max).join(", ");
    parts.push(values.length > max ? `${shown} +${values.length - max}` : shown);
  }
  if (leftOut) parts.push(`leaving out ${leftOut}`);
  if (!parts.length) return null;
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function revenueSummary(min: number | null, max: number | null): string | null {
  if (min && max) return `${formatPounds(min)} to ${formatPounds(max)}`;
  if (min) return `${formatPounds(min)}+`;
  if (max) return `Up to ${formatPounds(max)}`;
  return null;
}

// ---------------------------------------------------------------------------
// Panel

export function FilterPanel({
  mode,
  onMode,
  filters,
  update,
  isAdmin,
}: {
  mode: FindLeadsMode;
  onMode: (mode: FindLeadsMode) => void;
  filters: FindLeadsFilters;
  update: (patch: Partial<FindLeadsFilters>) => void;
  isAdmin: boolean;
}) {
  // Company keywords starts open: it's the main way to say what kind of firm.
  const [open, setOpen] = useState<Set<string>>(() => new Set(["keywords"]));
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const people = mode === "people";
  const isDefault = JSON.stringify(filters) === JSON.stringify(defaultFindLeadsFilters());
  const section = (id: string) => ({ id, open: open.has(id), onToggle: toggle });

  const revenueSelect = (key: "revenueMin" | "revenueMax", label: string) => (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-caption text-slate-500">{label}</span>
      <select
        value={filters[key] ?? ""}
        onChange={(e) => update({ [key]: e.target.value ? Number(e.target.value) : null })}
        className={fieldClass("select", "small", "w-full")}
      >
        <option value="">Any</option>
        {REVENUE_STEPS.map((step) => (
          <option key={step} value={step}>
            {formatPounds(step)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="flex h-9 items-center gap-2">
        <div className="flex h-9 flex-1 overflow-hidden rounded-md border border-slate-200 bg-white" role="group" aria-label="Search for">
          {(["people", "companies"] as const).map((value, i) => {
            const on = mode === value;
            const Icon = value === "people" ? UserRound : Building2;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => onMode(value)}
                className={`flex flex-1 items-center justify-center gap-1.5 text-sm font-medium transition-colors ${focusRing} ${
                  i ? "border-l border-slate-200" : ""
                } ${on ? "bg-sky-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {value === "people" ? "People" : "Companies"}
              </button>
            );
          })}
        </div>
        {!isDefault ? (
          <button
            type="button"
            onClick={() => update(defaultFindLeadsFilters())}
            title="Back to BCA's search"
            aria-label="Back to BCA's search"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:text-[#0c5290] ${focusRing}`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {people ? (
        <Group tone="person" icon={<UserRound className="h-3.5 w-3.5" aria-hidden />} title="The person">
          <Section {...section("titles")} label="Job titles" summary={listSummary(filters.titles, filters.excludeTitles.length)}>
            <ChipInput
              label="Job titles"
              values={filters.titles}
              onChange={(titles) => update({ titles })}
              placeholder="Add a title, then Enter"
            />
            <div className="mt-3 flex h-8 overflow-hidden rounded-md border border-slate-200 bg-white" role="group" aria-label="How titles match">
              {TITLE_MATCHES.map((match, i) => (
                <button
                  key={match.value}
                  type="button"
                  title={match.hint}
                  aria-pressed={filters.titleMatch === match.value}
                  onClick={() => update({ titleMatch: match.value })}
                  className={`flex-1 text-xs font-medium transition-colors ${focusRing} ${i ? "border-l border-slate-200" : ""} ${
                    filters.titleMatch === match.value
                      ? "bg-sky-600 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {match.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-caption text-slate-500">
              {TITLE_MATCHES.find((m) => m.value === filters.titleMatch)?.hint}
            </p>
            <LeaveOut count={filters.excludeTitles.length}>
              <ChipInput
                label="Titles to leave out"
                values={filters.excludeTitles}
                onChange={(excludeTitles) => update({ excludeTitles })}
                placeholder="e.g. consultant"
              />
            </LeaveOut>
          </Section>
          <Section {...section("seniority")} label="Seniority" summary={listSummary(filters.seniority)}>
            <Toggles
              label="Seniority"
              options={SENIORITY_LEVELS}
              values={filters.seniority}
              onChange={(seniority) => update({ seniority })}
            />
          </Section>
          <Section {...section("where")} label="Where they live" summary={listSummary(filters.locations)}>
            <ChipInput
              label="Where they live"
              values={filters.locations}
              onChange={(locations) => update({ locations })}
              placeholder="e.g. United Kingdom"
            />
          </Section>
          <Section
            {...section("profile")}
            label="Words in their profile"
            summary={listSummary(filters.profileWords, filters.excludeProfileWords.length)}
          >
            <ChipInput
              label="Words in their profile"
              values={filters.profileWords}
              onChange={(profileWords) => update({ profileWords })}
              placeholder="e.g. family business"
            />
            <LeaveOut count={filters.excludeProfileWords.length}>
              <ChipInput
                label="Profile words to leave out"
                values={filters.excludeProfileWords}
                onChange={(excludeProfileWords) => update({ excludeProfileWords })}
                placeholder="e.g. retired"
              />
            </LeaveOut>
          </Section>
          <Section
            {...section("tenure")}
            label="Time in their job"
            summary={filters.minYearsInRole ? `${filters.minYearsInRole}+ years` : null}
          >
            <select
              value={filters.minYearsInRole ?? ""}
              onChange={(e) => update({ minYearsInRole: e.target.value ? Number(e.target.value) : null })}
              aria-label="Time in their job"
              className={fieldClass("select", "small", "w-full")}
            >
              <option value="">Any</option>
              {YEARS_IN_ROLE_STEPS.map((years) => (
                <option key={years} value={years}>
                  {years}+ {years === 1 ? "year" : "years"}
                </option>
              ))}
            </select>
          </Section>
          <Section {...section("name")} label="Name" summary={filters.name || null}>
            <input
              value={filters.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Look someone up by name"
              aria-label="Name"
              className={fieldClass("input", "small", "w-full")}
            />
          </Section>
          <Switch checked={filters.currentOnly} onChange={(currentOnly) => update({ currentOnly })}>
            Only people in a job now
          </Switch>
        </Group>
      ) : null}

      <Group
        tone="company"
        icon={<Building2 className="h-3.5 w-3.5" aria-hidden />}
        title={people ? "Their company" : "The company"}
      >
        <Section
          {...section("keywords")}
          label="Company keywords"
          summary={listSummary(filters.keywords, filters.excludeKeywords.length)}
        >
          <ChipInput
            label="Company keywords"
            values={filters.keywords}
            onChange={(keywords) => update({ keywords })}
            placeholder="e.g. plumbing, joinery"
          />
          <p className="mt-3 mb-1.5 text-caption text-slate-500">Look for them in the company&apos;s</p>
          <div className="flex gap-1.5" role="group" aria-label="Look for them in">
            <span
              title="A-Leads' own tags for what each company does. Always searched."
              className="flex h-8 min-w-0 flex-1 items-center justify-center rounded-md border border-sky-600 bg-sky-600 px-1 text-xs font-medium text-white"
            >
              Tags
            </span>
            {KEYWORD_SCOPES.map((scope) => {
              const on = filters.keywordScope.includes(scope.value);
              return (
                <button
                  key={scope.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    update({
                      keywordScope: on
                        ? filters.keywordScope.filter((v) => v !== scope.value)
                        : [...filters.keywordScope, scope.value],
                    })
                  }
                  className={`h-8 min-w-0 truncate rounded-md border px-1 text-xs font-medium transition-colors ${focusRing} ${
                    scope.value === "description" ? "flex-[1.6]" : "flex-1"
                  } ${
                    on ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {scope.value === "name" ? "Name" : "Description"}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-caption text-slate-500">
            Tags are always searched. Name finds &ldquo;Smith Plumbing Ltd&rdquo;; description finds firms that say
            they do plumbing.
          </p>
          <LeaveOut count={filters.excludeKeywords.length}>
            <ChipInput
              label="Company keywords to leave out"
              values={filters.excludeKeywords}
              onChange={(excludeKeywords) => update({ excludeKeywords })}
              placeholder="e.g. franchise"
            />
          </LeaveOut>
        </Section>
        {people ? (
          <Section {...section("hq")} label="Where it's based" summary={listSummary(filters.hqLocations)}>
            <ChipInput
              label="Where the company is based"
              values={filters.hqLocations}
              onChange={(hqLocations) => update({ hqLocations })}
              placeholder="e.g. United Kingdom"
            />
          </Section>
        ) : (
          <Section {...section("where")} label="Where it's based" summary={listSummary(filters.locations)}>
            <ChipInput
              label="Where the company is based"
              values={filters.locations}
              onChange={(locations) => update({ locations })}
              placeholder="e.g. United Kingdom"
            />
          </Section>
        )}
        <Section
          {...section("size")}
          label="Team size"
          summary={TEAM_SIZES.filter((s) => s.codes.every((c) => filters.sizes.includes(c)))
            .map((s) => s.label)
            .join(", ") || null}
        >
          <SizeToggles sizes={filters.sizes} onChange={(sizes) => update({ sizes })} />
        </Section>
        <Section {...section("revenue")} label="Revenue" summary={revenueSummary(filters.revenueMin, filters.revenueMax)}>
          <div className="flex gap-2">
            {revenueSelect("revenueMin", "From")}
            {revenueSelect("revenueMax", "To")}
          </div>
          <p className="mt-2 text-caption text-slate-500">
            Many small firms have no revenue on file, so this can cut the list a lot.
          </p>
        </Section>
        <Section
          {...section("industry")}
          label="Industry"
          summary={listSummary(filters.industries, filters.excludeIndustries.length)}
        >
          <IndustryPicker
            label="Industry"
            values={filters.industries}
            onChange={(industries) => update({ industries })}
            placeholder="Type to find one, e.g. construction"
          />
          <LeaveOut count={filters.excludeIndustries.length}>
            <IndustryPicker
              label="Industries to leave out"
              values={filters.excludeIndustries}
              onChange={(excludeIndustries) => update({ excludeIndustries })}
              placeholder="e.g. staffing"
            />
          </LeaveOut>
        </Section>
        <Section
          {...section("type")}
          label="Company type"
          summary={listSummary(
            filters.companyTypes.map((v) => COMPANY_TYPES.find((t) => t.value === v)?.label ?? v)
          )}
        >
          <Toggles
            label="Company type"
            options={COMPANY_TYPES}
            values={filters.companyTypes}
            onChange={(companyTypes) => update({ companyTypes })}
          />
        </Section>
      </Group>

      <Group tone="extra" icon={<Crosshair className="h-3.5 w-3.5" aria-hidden />} title="Narrow it down">
        <Section {...section("hiring")} label="Hiring for" summary={listSummary(filters.hiringFor)}>
          <ChipInput
            label="Hiring for"
            values={filters.hiringFor}
            onChange={(hiringFor) => update({ hiringFor })}
            placeholder="e.g. operations manager"
          />
          <p className="mt-2 text-caption text-slate-500">
            Firms with these jobs advertised now. A firm hiring is often a busy owner.
          </p>
        </Section>
        {INTENT_TOPICS.length || isAdmin ? (
          <Section {...section("intent")} label="Buying intent" summary={listSummary(filters.intentTopics)}>
            {INTENT_TOPICS.length ? (
              <>
                <p className="mb-2 text-caption text-slate-500">Firms reading about these topics right now.</p>
                <Toggles
                  label="Intent topics"
                  options={INTENT_TOPICS.map((t) => ({ value: t, label: t }))}
                  values={filters.intentTopics}
                  onChange={(intentTopics) => update({ intentTopics })}
                  columns={2}
                />
                <p className="mt-3 mb-1.5 text-caption text-slate-500">How strong</p>
                <Toggles
                  label="Intent strength"
                  options={INTENT_SCORES}
                  values={filters.intentScores}
                  onChange={(intentScores) => update({ intentScores })}
                />
              </>
            ) : (
              <p className="text-sm leading-relaxed text-slate-600">
                Finds firms reading about a topic right now, like growing a business or selling one.{" "}
                Pick BCA&apos;s topics in A-Leads (Advanced Search → Buying Intent → Edit) and send Claude the list to
                switch this on. Coaches don&apos;t see this until then.
              </p>
            )}
          </Section>
        ) : null}
        <Section
          {...section("companies")}
          label="Specific companies"
          summary={
            [
              filters.companies.length ? `${filters.companies.length} named` : "",
              filters.websites.length ? `${filters.websites.length} websites` : "",
              filters.excludeCompanies.length ? `${filters.excludeCompanies.length} left out` : "",
            ]
              .filter(Boolean)
              .join(", ") || null
          }
        >
          <p className="mb-1.5 text-caption text-slate-500">Company names</p>
          <ChipInput
            label="Company names"
            values={filters.companies}
            onChange={(companies) => update({ companies })}
            placeholder="e.g. Acme Engineering"
          />
          <p className="mt-3 mb-1.5 text-caption text-slate-500">Websites (paste a list)</p>
          <ChipInput
            label="Company websites"
            keepCase
            values={filters.websites}
            onChange={(websites) => update({ websites })}
            placeholder="e.g. acme.co.uk"
          />
          <LeaveOut count={filters.excludeCompanies.length}>
            <ChipInput
              label="Companies to leave out"
              values={filters.excludeCompanies}
              onChange={(excludeCompanies) => update({ excludeCompanies })}
              placeholder="e.g. a client you already have"
            />
          </LeaveOut>
        </Section>
      </Group>
    </div>
  );
}
