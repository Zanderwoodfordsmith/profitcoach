"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, Info, Lightbulb, Pencil } from "lucide-react";

import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { fieldClass } from "@/components/ui/Field";
import { parseInline } from "@/lib/practiceKnowledge/inline";
import type { BlueprintBlock } from "@/lib/practiceKnowledge/types";
import { wordDiff } from "@/lib/wordDiff";

/** A block's text with its bold, italic, struck and linked words shown as such. */
function Inline({ text }: { text: string }) {
  const spans = parseInline(text);
  if (spans.length === 1 && !spans[0]!.bold && !spans[0]!.italic && !spans[0]!.strike && !spans[0]!.href) return <>{text}</>;
  return (
    <>
      {spans.map((span, i) => {
        let node: React.ReactNode = span.text;
        if (span.strike) node = <s>{node}</s>;
        if (span.italic) node = <em>{node}</em>;
        if (span.bold) node = <strong className="font-semibold">{node}</strong>;
        if (span.href) node = <a href={span.href} target="_blank" rel="noreferrer">{node}</a>;
        return <span key={i}>{node}</span>;
      })}
    </>
  );
}

/** A question-and-answer table (Objection, Answer) reads as a list of questions, each with its answer under it. */
export function isFaqTable(block: Extract<BlueprintBlock, { type: "table" }>): boolean {
  return block.columns.length === 2 && /objection|question|they say/i.test(block.columns[0] ?? "");
}

/**
 * Tables whose rows are things in their own right (each pain, each objection):
 * edited as a list of rows that open, can be added to and reordered.
 */
export function isRowListTable(block: Extract<BlueprintBlock, { type: "table" }>): boolean {
  return isFaqTable(block) || /^pains?$/i.test((block.columns[0] ?? "").trim());
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }}
      className={buttonClass("quiet", "small", "bp-no-print")}
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {copied ? "Copied" : label}
    </button>
  );
}

function MessageBlock({
  block,
  was,
  onSave,
}: {
  block: Extract<BlueprintBlock, { type: "message" }>;
  was?: string;
  onSave?: (body: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(block.body);
  const [saving, setSaving] = useState(false);
  const chars = editing ? draft.length : block.body.length;
  return (
    <figure className={cardClass("plain", "bp-keep overflow-hidden")}>
      <figcaption className="flex items-center justify-between gap-3 border-b border-[var(--bp-rule)] bg-[var(--bp-tint)] px-4 py-2">
        <span className="min-w-0 truncate text-ui font-semibold text-[var(--bp-ink)]">
          {block.label || "Message"}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="bp-num text-xs text-[var(--bp-faint)]">{chars} characters</span>
          {onSave && !editing ? (
            <button
              type="button"
              onClick={() => {
                setDraft(block.body);
                setEditing(true);
              }}
              className={buttonClass("quiet", "small", "bp-no-print")}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Edit
            </button>
          ) : null}
          <CopyButton text={editing ? draft : block.body} />
        </span>
      </figcaption>
      {editing ? (
        <div className="px-4 py-3.5">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={Math.min(18, Math.max(4, draft.split("\n").length + 1))}
            className={fieldClass("textarea", "normal", "resize-y")}
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={saving || !draft.trim()}
              onClick={async () => {
                setSaving(true);
                const ok = await onSave!(draft.trim());
                setSaving(false);
                if (ok) setEditing(false);
              }}
              className={buttonClass("main", "small")}
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className={buttonClass("quiet", "small")}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap px-4 py-3.5 text-read text-[var(--bp-body)]">
          {was === undefined
            ? block.body
            : wordDiff(was, block.body).map((part, i) =>
                part.kind === "same" ? (
                  part.text
                ) : part.kind === "old" ? (
                  <del key={i} className="mr-0.5 text-slate-400 decoration-slate-400">{part.text}</del>
                ) : (
                  <ins key={i} className="rounded bg-emerald-100 text-emerald-950 no-underline">{part.text}</ins>
                )
              )}
        </p>
      )}
      {block.note ? (
        <p className="border-t border-dashed border-[var(--bp-rule)] px-4 py-2 text-xs leading-5 text-[var(--bp-muted)]">
          {block.note}
        </p>
      ) : null}
    </figure>
  );
}

const CALLOUT = {
  tip: { icon: Lightbulb, className: "bg-[#eef6fd] text-[#0b3f6b]", iconClass: "text-[var(--bp-sky)]" },
  warning: { icon: AlertTriangle, className: "bg-[#fff6e8] text-[#6b3d06]", iconClass: "text-[#c77a0e]" },
  note: { icon: Info, className: "bg-[#f3f5f8] text-[#2c3b4e]", iconClass: "text-[#5b6b80]" },
} as const;

function Timeline({ block }: { block: Extract<BlueprintBlock, { type: "timeline" }> }) {
  const n = block.items.length;
  return (
    <div className="bp-keep">
      {/* Wide screens and print: a planning chart with a bar per phase. */}
      <div className="hidden @2xl:block">
        <div
          className="grid gap-x-4"
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        >
          {block.items.map((item, i) => (
            <div key={`${item.when}-${i}`} className="min-w-0">
              <p className="bp-num text-xs font-semibold uppercase tracking-[0.06em] text-[var(--bp-blue)]">
                {item.when}
              </p>
              <div className="relative mt-2 h-2 rounded-full bg-[var(--bp-tint-strong)]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{
                    width: `${Math.round(((i + 1) / n) * 100)}%`,
                    background: "linear-gradient(90deg, #0c5290, #1a8fd4)",
                  }}
                />
              </div>
              <p className="mt-3 text-ui font-semibold leading-snug text-[var(--bp-ink)]">{item.title}</p>
              {item.detail ? <p className="mt-1 text-sm leading-6 text-[var(--bp-muted)]">{item.detail}</p> : null}
            </div>
          ))}
        </div>
      </div>
      {/* Phones: a vertical run. */}
      <ol className="space-y-4 @2xl:hidden">
        {block.items.map((item, i) => (
          <li key={`${item.when}-${i}`} className="grid grid-cols-[5.5rem_1fr] gap-3">
            <span className="bp-num pt-0.5 text-xs font-semibold uppercase tracking-[0.05em] text-[var(--bp-blue)]">
              {item.when}
            </span>
            <span>
              <span className="block text-ui font-semibold text-[var(--bp-ink)]">{item.title}</span>
              {item.detail ? <span className="mt-0.5 block text-sm leading-6 text-[var(--bp-muted)]">{item.detail}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Blocks({
  blocks,
  was,
  onSaveMessage,
}: {
  blocks: BlueprintBlock[];
  /** A message's words before the last change, to show what moved. */
  was?: (label: string) => string | undefined;
  /** When set, message blocks get an Edit button that saves through this. */
  onSaveMessage?: (index: number, body: string) => Promise<boolean>;
}) {
  return (
    <div className="space-y-5">
      {blocks.map((block, i) => {
        const key = `${block.type}-${i}`;
        switch (block.type) {
          case "lede":
            return (
              <p key={key} className="bp-display text-subhead leading-[1.5] text-[var(--bp-ink)] @2xl:text-title">
                {block.text}
              </p>
            );
          case "paragraph":
            return (
              <p key={key} className="max-w-[68ch] whitespace-pre-line text-read">
                <Inline text={block.text} />
              </p>
            );
          case "heading":
            return block.level === 3 ? (
              <h5 key={key} className="!mt-7 text-read font-semibold text-[var(--bp-ink)]">
                <Inline text={block.text} />
              </h5>
            ) : (
              <h4 key={key} className="!mt-9 text-subhead font-semibold text-[var(--bp-ink)]">
                <Inline text={block.text} />
              </h4>
            );
          case "bullets":
            return (
              <ul key={key} className="max-w-[68ch] space-y-2.5">
                {block.items.map((item, j) => (
                  <li key={j} className="grid grid-cols-[0.875rem_1fr] gap-2.5 text-read">
                    <span aria-hidden className="ml-1.5 mt-[0.62em] h-1.5 w-1.5 rounded-full bg-[var(--bp-sky)]" />
                    <span><Inline text={item} /></span>
                  </li>
                ))}
              </ul>
            );
          case "numbered":
            return (
              <ol key={key} className="max-w-[68ch] space-y-2.5">
                {block.items.map((item, j) => (
                  <li key={j} className="grid grid-cols-[1.75rem_1fr] gap-2 text-read">
                    <span className="bp-num pt-px text-sm font-semibold text-[var(--bp-blue)]">{j + 1}.</span>
                    <span><Inline text={item} /></span>
                  </li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={key} className="bp-keep relative py-2 pl-9 @2xl:pl-11">
                <svg
                  aria-hidden
                  viewBox="0 0 32 24"
                  className="absolute left-0 top-2 h-5 w-7 text-[var(--bp-sky)] @2xl:h-6 @2xl:w-8"
                  fill="currentColor"
                >
                  <path d="M0 24V14.2C0 6.4 4.3 1.6 12.2 0l1.4 3C9 4.6 7 7.4 6.8 11.2H13V24H0Zm19 0V14.2C19 6.4 23.3 1.6 31.2 0l1.4 3C28 4.6 26 7.4 25.8 11.2H32V24H19Z" />
                </svg>
                <p className="bp-display whitespace-pre-line text-subhead italic leading-[1.55] text-[var(--bp-ink)]">
                  <Inline text={block.text} />
                </p>
                {block.cite ? (
                  <footer className="mt-2 text-sm font-medium text-[var(--bp-muted)]">{block.cite}</footer>
                ) : null}
              </blockquote>
            );
          case "stats":
            return (
              <dl
                key={key}
                className="bp-keep bp-tinted grid grid-cols-2 overflow-hidden rounded-2xl bg-[var(--bp-tint)] @2xl:grid-cols-[repeat(var(--n),minmax(0,1fr))]"
                style={{ ["--n" as string]: String(block.items.length) }}
              >
                {block.items.map((item, j) => (
                  <div
                    key={j}
                    className="border-[var(--bp-rule)] px-5 py-5 @2xl:[&:not(:first-child)]:border-l"
                  >
                    <dt className="sr-only">{item.label}</dt>
                    <dd className="bp-display bp-num text-heading font-medium leading-none text-[var(--bp-navy)] @2xl:text-display">
                      {item.value}
                    </dd>
                    <dd className="mt-2 text-ui leading-5 text-[var(--bp-muted)]">{item.label}</dd>
                  </div>
                ))}
              </dl>
            );
          case "pairs":
            return (
              <dl key={key} className="bp-keep grid gap-x-8 gap-y-3 @xl:grid-cols-[minmax(8rem,12rem)_1fr]">
                {block.items.map((item, j) => (
                  <div key={j} className="contents">
                    <dt className="pt-0.5 text-ui font-medium text-[var(--bp-muted)]">{item.label}</dt>
                    <dd className="text-read text-[var(--bp-ink)]">{item.value}</dd>
                  </div>
                ))}
              </dl>
            );
          case "table":
            if (isFaqTable(block)) {
              return (
                <dl key={key} className="bp-faq max-w-[68ch]">
                  {block.rows.map((row, r) => (
                    <div key={r} className="bp-keep bp-faq-item py-3.5">
                      <dt className="text-read font-semibold text-[var(--bp-ink)]">{row[0]}</dt>
                      <dd className="mt-1 text-read text-[var(--bp-body)]">{row[1]}</dd>
                    </div>
                  ))}
                </dl>
              );
            }
            return (
              <div key={key} className="bp-keep bp-scroll -mx-1 overflow-x-auto px-1">
                <table className="bp-table w-full min-w-[34rem] border-separate border-spacing-0 overflow-hidden rounded-xl border border-[var(--bp-rule)] text-left text-ui">
                  <thead>
                    <tr>
                      {block.columns.map((col) => (
                        <th key={col} className="px-3.5 py-2.5 text-kicker font-semibold uppercase">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="align-top">
                        {row.map((cell, c) => (
                          <td
                            key={c}
                            className={`bp-num px-3.5 py-3 leading-[1.55] ${c === 0 ? "font-medium text-[var(--bp-ink)]" : "text-[var(--bp-body)]"}`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "message":
            return (
              <MessageBlock
                key={`${key}-${block.body.length}`}
                block={block}
                was={was?.(block.label ?? "")}
                onSave={onSaveMessage ? (body) => onSaveMessage(i, body) : undefined}
              />
            );
          case "callout": {
            const tone = CALLOUT[block.tone];
            const Icon = tone.icon;
            return (
              <aside key={key} className={`bp-keep bp-tinted flex gap-3 rounded-xl px-4 py-3.5 ${tone.className}`}>
                <Icon className={`mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 ${tone.iconClass}`} aria-hidden />
                <div className="text-read">
                  {block.title ? <p className="font-semibold">{block.title}</p> : null}
                  <p className="whitespace-pre-line">{block.text}</p>
                </div>
              </aside>
            );
          }
          case "steps":
            return (
              <ol key={key} className="bp-keep relative space-y-5">
                {block.items.map((item, j) => (
                  <li key={j} className="relative grid grid-cols-[2rem_1fr] gap-3.5">
                    {j < block.items.length - 1 ? (
                      <span aria-hidden className="absolute left-[0.9375rem] top-8 bottom-[-1.25rem] w-px bg-[var(--bp-rule)]" />
                    ) : null}
                    <span className="bp-num relative flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bp-navy)] text-ui font-semibold text-white">
                      {j + 1}
                    </span>
                    <span className="pt-1">
                      <span className="block font-semibold leading-snug text-[var(--bp-ink)]">{item.title}</span>
                      {item.detail ? (
                        <span className="mt-1 block max-w-[64ch] whitespace-pre-line text-read text-[var(--bp-muted)]">
                          {item.detail}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            );
          case "timeline":
            return <Timeline key={key} block={block} />;
          case "image":
            return (
              <a key={key} href={block.href} target={block.href ? "_blank" : undefined} rel={block.href ? "noreferrer" : undefined} className="block max-w-[68ch]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={block.url} alt={block.alt ?? ""} loading="lazy" className="w-full rounded-lg" />
              </a>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
