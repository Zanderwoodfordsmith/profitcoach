"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, CornerDownRight, Play, Plus, Trash2, X } from "lucide-react";

import { defaultNewPlan, newPlanId, type NewPlanDoc } from "@/lib/academy/newCurriculumPlan";
import { supabaseClient } from "@/lib/supabaseClient";

type SaveState = "saved" | "saving" | "error";

const COLUMNS = 4;
const SECTION_PAD = 24;
const LESSON_PAD = 52;
const CHILD_PAD = 80;

/** Text that reads as plain text and edits in place. */
function EditText({
  value,
  onChange,
  placeholder,
  className = "",
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  label: string;
}) {
  return (
    <textarea
      rows={1}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      className={`field-sizing-content -mx-1 block w-full resize-none rounded-md bg-transparent px-1 py-0.5 outline-none placeholder:text-slate-300 hover:bg-white focus:bg-white focus:ring-1 focus:ring-sky-300 ${className}`}
    />
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
  danger,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`rounded p-1 text-slate-400 disabled:opacity-30 ${danger ? "hover:bg-rose-50 hover:text-rose-600" : "hover:bg-slate-100 hover:text-slate-700"}`}
    >
      {children}
    </button>
  );
}

/** A "Move to…" menu. */
function MoveMenu({
  label,
  choices,
  onPick,
}: {
  label: string;
  choices: { value: string; label: string }[];
  onPick: (value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      title={label}
      value=""
      onChange={(e) => onPick(e.target.value)}
      className="w-[4.75rem] rounded bg-transparent px-1 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
    >
      <option value="" disabled>
        Move to…
      </option>
      {choices.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </select>
  );
}

/** The app tabs a lesson teaches, as chips. "+ tab" shows on row hover. */
function TabChips({
  tabs,
  onRemove,
  onAdd,
}: {
  tabs: string[];
  onRemove: (index: number) => void;
  onAdd: (tab: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {tabs.map((tab, ti) => (
        <span
          key={`${tab}-${ti}`}
          className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 py-0.5 pl-2 pr-1 text-xs font-medium text-sky-700"
        >
          {tab}
          <button
            type="button"
            aria-label={`Remove ${tab}`}
            onClick={() => onRemove(ti)}
            className="rounded-full p-0.5 text-sky-400 hover:bg-sky-100 hover:text-sky-800"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        aria-label="Add an app tab"
        placeholder="+ tab"
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          const v = e.currentTarget.value.trim();
          if (!v) return;
          onAdd(v);
          e.currentTarget.value = "";
        }}
        className="w-12 rounded-full bg-transparent px-1.5 py-0.5 text-xs text-slate-500 outline-none placeholder:text-transparent group-hover:placeholder:text-slate-300 focus:w-28 focus:bg-white focus:ring-1 focus:ring-sky-300 focus:placeholder:text-slate-300"
      />
    </div>
  );
}

function Caret({ open, size = "sm" }: { open: boolean; size?: "sm" | "md" }) {
  return (
    <Play
      aria-hidden
      fill="currentColor"
      strokeWidth={0}
      className={`shrink-0 text-slate-500 transition-transform ${size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} ${open ? "rotate-90" : ""}`}
    />
  );
}

function move<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}

/** Row buttons show on hover, in their own column, so nothing shifts. */
const actionsClass =
  "flex items-center justify-end opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100";

/** The proposed curriculum as a table, like the Classroom tab. Edits save as you go. */
export function NewCurriculumPlan({ initialPlan }: { initialPlan: NewPlanDoc }) {
  const [doc, setDoc] = useState(initialPlan);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(doc);

  const persist = useCallback(async () => {
    setSaveState("saving");
    try {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in again to save.");
      const res = await fetch("/api/admin/academy/curriculum-new-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ plan: latest.current }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "Could not save.");
      }
      setSaveState("saved");
      setSaveError(null);
    } catch (e) {
      setSaveState("error");
      setSaveError(e instanceof Error ? e.message : "Could not save.");
    }
  }, []);

  const edit = useCallback(
    (fn: (d: NewPlanDoc) => void) => {
      setDoc((prev) => {
        const next = structuredClone(prev);
        fn(next);
        latest.current = next;
        return next;
      });
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void persist(), 700);
    },
    [persist],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const sectionChoices = doc.stages.flatMap((stage, si) =>
    stage.sections.map((section, ci) => ({ si, ci, label: `${stage.title} › ${section.title || "Untitled"}` })),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-[28rem]">
          <EditText
            label="The promise"
            value={doc.spine}
            placeholder="What the curriculum promises"
            onChange={(v) => edit((d) => void (d.spine = v))}
            className="text-sm font-semibold text-slate-900"
          />
          <EditText
            label="The rule"
            value={doc.rule}
            placeholder="The rule every lesson follows"
            onChange={(v) => edit((d) => void (d.rule = v))}
            className="text-sm text-slate-600"
          />
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className={saveState === "error" ? "font-medium text-rose-700" : "text-slate-500"}>
            {saveState === "saving" ? "Saving…" : saveState === "error" ? saveError : "All changes saved"}
          </span>
          {saveState === "error" ? (
            <button type="button" onClick={() => void persist()} className="font-medium text-sky-700 hover:underline">
              Try again
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("Throw away your changes and go back to the first version?")) return;
              edit((d) => Object.assign(d, defaultNewPlan()));
            }}
            className="font-medium text-slate-500 hover:text-slate-800"
          >
            Start again
          </button>
        </div>
      </div>

      <div className="overflow-x-auto xl:overflow-visible">
        <table className="w-full min-w-[56rem] table-fixed text-left text-sm xl:min-w-0">
          <colgroup>
            <col />
            <col className="w-[19rem]" />
            <col className="w-[20rem]" />
            <col className="w-[11rem]" />
          </colgroup>
          <thead className="text-xs font-medium text-slate-500">
            <tr>
              {["Lesson", "App tabs", "Notes", ""].map((label, i) => (
                <th
                  key={i}
                  className={`py-2.5 pr-4 shadow-[inset_0_-1px_0_rgb(226_232_240)] ${i === 0 ? "pl-[3.25rem]" : "pl-4"}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          {doc.stages.map((stage, si) => {
            const stageKey = `stage:${stage.id}`;
            const stageOpen = !collapsed.has(stageKey);
            const lessonCount = stage.sections.reduce((n, s) => n + s.lessons.length, 0);
            return (
              <tbody key={stage.id}>
                <tr>
                  <td colSpan={COLUMNS} className={`pb-0.5 ${si === 0 ? "pt-2" : "pt-5"}`}>
                    <div className="flex items-center gap-2.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => toggle(stageKey)}
                        aria-expanded={stageOpen}
                        aria-label={stageOpen ? "Fold stage" : "Open stage"}
                        className="p-0.5"
                      >
                        <Caret open={stageOpen} size="md" />
                      </button>
                      <div className="shrink-0">
                        <EditText
                          label="Stage name"
                          value={stage.title}
                          onChange={(v) => edit((d) => void (d.stages[si].title = v))}
                          className="w-auto! min-w-[4ch] whitespace-nowrap text-lg font-medium tracking-[-0.01em] text-slate-950"
                        />
                      </div>
                      <span className="text-sm tabular-nums text-slate-400">{lessonCount}</span>
                      <div className="min-w-0 flex-1">
                        <EditText
                          label="Stage headline"
                          value={stage.headline}
                          placeholder="What this stage gets the coach"
                          onChange={(v) => edit((d) => void (d.stages[si].headline = v))}
                          className="text-sm text-slate-500"
                        />
                      </div>
                    </div>
                  </td>
                </tr>

                {stageOpen
                  ? stage.sections.map((section, ci) => {
                      const sectionKey = `section:${section.id}`;
                      const sectionOpen = !collapsed.has(sectionKey);
                      return (
                        <Fragment key={section.id}>
                          <tr className="group border-t border-slate-200 align-top">
                            <td className="py-2.5 pr-4" style={{ paddingLeft: SECTION_PAD }}>
                              <div className="flex items-start gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => toggle(sectionKey)}
                                  aria-expanded={sectionOpen}
                                  aria-label={sectionOpen ? "Fold section" : "Open section"}
                                  className="mt-1 p-0.5"
                                >
                                  <Caret open={sectionOpen} />
                                </button>
                                <div className="min-w-0 flex-1">
                                  <EditText
                                    label="Section name"
                                    value={section.title}
                                    placeholder="Section name"
                                    onChange={(v) => edit((d) => void (d.stages[si].sections[ci].title = v))}
                                    className="font-semibold text-slate-800"
                                  />
                                </div>
                                <span className="mt-1 text-xs font-medium tabular-nums text-slate-400">
                                  {section.lessons.length}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5" />
                            <td className="px-4 py-2.5">
                              <EditText
                                label="Section outcome"
                                value={section.outcome}
                                placeholder="Outcome: what the coach can do after this section"
                                onChange={(v) => edit((d) => void (d.stages[si].sections[ci].outcome = v))}
                                className="text-slate-600"
                              />
                            </td>
                            <td className="py-2 pl-2 pr-1">
                              <div className={actionsClass}>
                                <IconButton
                                  label="Move section up"
                                  disabled={ci === 0}
                                  onClick={() => edit((d) => move(d.stages[si].sections, ci, ci - 1))}
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </IconButton>
                                <IconButton
                                  label="Move section down"
                                  disabled={ci === stage.sections.length - 1}
                                  onClick={() => edit((d) => move(d.stages[si].sections, ci, ci + 1))}
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </IconButton>
                                <MoveMenu
                                  label="Move section to another stage"
                                  choices={doc.stages.flatMap((s, i) => (i === si ? [] : [{ value: String(i), label: s.title }]))}
                                  onPick={(v) =>
                                    edit((d) => {
                                      const [moved] = d.stages[si].sections.splice(ci, 1);
                                      d.stages[Number(v)].sections.push(moved);
                                    })
                                  }
                                />
                                <IconButton
                                  label="Delete section"
                                  danger
                                  onClick={() => {
                                    if (!window.confirm(`Delete "${section.title}" and its ${section.lessons.length} lessons?`)) return;
                                    edit((d) => void d.stages[si].sections.splice(ci, 1));
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </IconButton>
                              </div>
                            </td>
                          </tr>

                          {sectionOpen
                            ? section.lessons.map((lesson, li) => (
                                <Fragment key={lesson.id}>
                                  <tr className="group border-t border-slate-200 align-top hover:bg-white/70">
                                    <td className="py-2.5 pr-4" style={{ paddingLeft: LESSON_PAD }}>
                                      <EditText
                                        label="Lesson name"
                                        value={lesson.title}
                                        placeholder="Lesson name"
                                        onChange={(v) => edit((d) => void (d.stages[si].sections[ci].lessons[li].title = v))}
                                        className="font-medium text-slate-950"
                                      />
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <TabChips
                                        tabs={lesson.tabs ?? []}
                                        onRemove={(ti) =>
                                          edit((d) => {
                                            const l = d.stages[si].sections[ci].lessons[li];
                                            l.tabs?.splice(ti, 1);
                                            if (!l.tabs?.length) delete l.tabs;
                                          })
                                        }
                                        onAdd={(v) =>
                                          edit((d) => {
                                            const l = d.stages[si].sections[ci].lessons[li];
                                            l.tabs = [...(l.tabs ?? []), v];
                                          })
                                        }
                                      />
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <EditText
                                        label="Lesson note"
                                        value={lesson.note ?? ""}
                                        placeholder="Add a note"
                                        onChange={(v) =>
                                          edit((d) => {
                                            const l = d.stages[si].sections[ci].lessons[li];
                                            if (v) l.note = v;
                                            else delete l.note;
                                          })
                                        }
                                        className="text-slate-600 placeholder:text-transparent group-hover:placeholder:text-slate-300 focus:placeholder:text-slate-300"
                                      />
                                    </td>
                                    <td className="py-2 pl-2 pr-1">
                                      <div className={actionsClass}>
                                        <IconButton
                                          label="Move up"
                                          disabled={li === 0}
                                          onClick={() => edit((d) => move(d.stages[si].sections[ci].lessons, li, li - 1))}
                                        >
                                          <ChevronUp className="h-3.5 w-3.5" />
                                        </IconButton>
                                        <IconButton
                                          label="Move down"
                                          disabled={li === section.lessons.length - 1}
                                          onClick={() => edit((d) => move(d.stages[si].sections[ci].lessons, li, li + 1))}
                                        >
                                          <ChevronDown className="h-3.5 w-3.5" />
                                        </IconButton>
                                        <MoveMenu
                                          label="Move lesson to another section"
                                          choices={sectionChoices.flatMap((c) =>
                                            c.si === si && c.ci === ci ? [] : [{ value: `${c.si}:${c.ci}`, label: c.label }],
                                          )}
                                          onPick={(v) => {
                                            const [toSi, toCi] = v.split(":").map(Number);
                                            edit((d) => {
                                              const [moved] = d.stages[si].sections[ci].lessons.splice(li, 1);
                                              d.stages[toSi].sections[toCi].lessons.push(moved);
                                            });
                                          }}
                                        />
                                        <IconButton
                                          label="Add a sub-lesson"
                                          onClick={() =>
                                            edit((d) => {
                                              const l = d.stages[si].sections[ci].lessons[li];
                                              l.children = [...(l.children ?? []), ""];
                                            })
                                          }
                                        >
                                          <CornerDownRight className="h-3.5 w-3.5" />
                                        </IconButton>
                                        <IconButton
                                          label="Delete lesson"
                                          danger
                                          onClick={() => edit((d) => void d.stages[si].sections[ci].lessons.splice(li, 1))}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </IconButton>
                                      </div>
                                    </td>
                                  </tr>
                                  {(lesson.children ?? []).map((child, ki) => (
                                    <tr key={ki} className="group border-t border-slate-100 align-top hover:bg-white/70">
                                      <td className="py-2 pr-4" style={{ paddingLeft: CHILD_PAD }}>
                                        <EditText
                                          label="Sub-lesson name"
                                          value={child}
                                          placeholder="Sub-lesson name"
                                          onChange={(v) => edit((d) => void (d.stages[si].sections[ci].lessons[li].children![ki] = v))}
                                          className="text-slate-700"
                                        />
                                      </td>
                                      <td />
                                      <td />
                                      <td className="py-1.5 pl-2 pr-1">
                                        <div className={actionsClass}>
                                          <IconButton
                                            label="Move up"
                                            disabled={ki === 0}
                                            onClick={() => edit((d) => move(d.stages[si].sections[ci].lessons[li].children!, ki, ki - 1))}
                                          >
                                            <ChevronUp className="h-3.5 w-3.5" />
                                          </IconButton>
                                          <IconButton
                                            label="Move down"
                                            disabled={ki === lesson.children!.length - 1}
                                            onClick={() => edit((d) => move(d.stages[si].sections[ci].lessons[li].children!, ki, ki + 1))}
                                          >
                                            <ChevronDown className="h-3.5 w-3.5" />
                                          </IconButton>
                                          <IconButton
                                            label="Delete sub-lesson"
                                            danger
                                            onClick={() =>
                                              edit((d) => {
                                                const l = d.stages[si].sections[ci].lessons[li];
                                                l.children!.splice(ki, 1);
                                                if (!l.children!.length) delete l.children;
                                              })
                                            }
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </IconButton>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </Fragment>
                              ))
                            : null}
                          {sectionOpen ? (
                            <tr>
                              <td colSpan={COLUMNS} className="pb-2 pt-1" style={{ paddingLeft: LESSON_PAD }}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    edit((d) => void d.stages[si].sections[ci].lessons.push({ id: newPlanId(), title: "" }))
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-sky-700"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Lesson
                                </button>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })
                  : null}
                {stageOpen ? (
                  <tr className="border-t border-slate-200">
                    <td colSpan={COLUMNS} className="pb-2 pt-2" style={{ paddingLeft: SECTION_PAD }}>
                      <button
                        type="button"
                        onClick={() =>
                          edit((d) =>
                            void d.stages[si].sections.push({ id: newPlanId(), title: "", outcome: "", lessons: [] }),
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-sky-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Section
                      </button>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            );
          })}
        </table>
      </div>

      <div className="mt-4 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold text-slate-900">Still to decide</h3>
        <ul className="mt-2 flex flex-col gap-1 text-sm text-slate-600">
          {doc.openQuestions.map((q, qi) => (
            <li key={qi} className="group flex items-start gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
              <div className="min-w-0 flex-1">
                <EditText label="Question" value={q} onChange={(v) => edit((d) => void (d.openQuestions[qi] = v))} />
              </div>
              <div className={actionsClass}>
                <IconButton label="Delete question" danger onClick={() => edit((d) => void d.openQuestions.splice(qi, 1))}>
                  <X className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => edit((d) => void d.openQuestions.push(""))}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-sky-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Question
        </button>
      </div>
    </div>
  );
}
