"use client";

import { useLayoutEffect, type ReactNode, type Ref } from "react";
import { useDashboardChrome } from "@/contexts/DashboardChromeContext";
import { DashboardChromeActions } from "./DashboardChromeActions";
import { PageHeaderDescriptionInfo } from "./PageHeaderDescriptionInfo";
import { sectionGuide } from "./sectionGuides";

export type PageHeaderDescriptionPlacement = "info" | "below";

export type StickyPageHeaderProps = {
  /** Omit when the page body supplies the main title (e.g. article hero). */
  title?: ReactNode;
  /**
   * Inline after the title (same row, left-aligned tab group with a gap from
   * the title). Prefer `PageHeaderUnderlineTabs` for underline tabs.
   */
  tabs?: ReactNode;
  description?: ReactNode;
  /**
   * Where to show `description`. `info` (default): compact (i) popover next to the title.
   * `below`: previous layout—visible under the title (subtitles, contact metadata, etc.).
   */
  descriptionPlacement?: PageHeaderDescriptionPlacement;
  /** Small label above title (e.g. “Profit Coach”) */
  eyebrow?: ReactNode;
  /** Block above eyebrow (e.g. back links) */
  leading?: ReactNode;
  /** Block below description (filters, controls) */
  below?: ReactNode;
  /** Right-aligned page actions (shown before global search / notifications / AI). */
  actions?: ReactNode;
  className?: string;
  /**
   * Negative horizontal margin + padding so the bar spans the main column.
   * Set `false` to disable (e.g. nested layouts). Default matches coach/admin `main`
   * horizontal padding.
   */
  bleedInset?: string | false;
  /** Ref on the outer sticky shell — for measuring height without breaking stickiness. */
  rootRef?: Ref<HTMLDivElement>;
  /**
   * Title, tabs, and chrome stay on one row. Defaults to true — the bar
   * never stacks; tabs overflow into More / a menu instead.
   */
  nowrap?: boolean;
  /**
   * Include layout search / notifications / AI. Default true when chrome context
   * is enabled. Set false for nested headers (e.g. AI panel fullscreen).
   */
  showChrome?: boolean;
};

export function StickyPageHeader({
  title,
  tabs,
  description,
  descriptionPlacement = "info",
  eyebrow,
  leading,
  below,
  actions,
  className,
  // 32px (md:px-8) = main px.
  bleedInset = "-mx-4 px-4 md:-mx-8 md:px-8",
  rootRef,
  nowrap = true,
  showChrome,
}: StickyPageHeaderProps) {
  const chrome = useDashboardChrome();
  const includeChrome =
    showChrome !== false && Boolean(chrome?.chromeEnabled);
  const claimChromeHost = chrome?.claimChromeHost;

  useLayoutEffect(() => {
    if (!includeChrome || !claimChromeHost) return;
    return claimChromeHost();
  }, [includeChrome, claimChromeHost]);

  // One row only: 52px plus the line under it, everything centred, the tabs' blue line on the bottom edge.
  // Pages that sit under the bar use this height (53px).
  const oneRow = !leading && !eyebrow && !below && !(description && descriptionPlacement === "below");
  const rowHeight = oneRow ? "min-h-13" : "";
  const rowAlign = tabs && !oneRow ? "items-end" : "items-center";

  const shell = [
    "sticky top-0 z-30 border-b border-slate-200/90 bg-white shadow-sm transition-[margin,padding] duration-200",
    oneRow ? "" : "pb-1 pt-2",
    typeof bleedInset === "string" ? bleedInset : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const rightCluster =
    actions || includeChrome ? (
      <div
        className={`relative z-40 flex shrink-0 flex-nowrap items-center justify-end gap-2 overflow-visible ${rowHeight} ${
          tabs ? "" : "self-start"
        }`}
      >
        {actions ? (
          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            {actions}
          </div>
        ) : null}
        {includeChrome ? (
          <DashboardChromeActions />
        ) : null}
      </div>
    ) : null;

  const pitch = sectionGuide(title);

  return (
    <div ref={rootRef} className={shell} data-page-header>
      <div
        className={`flex ${nowrap ? "flex-nowrap" : "flex-wrap"} justify-between gap-3 ${tabs ? "items-end" : "items-start"}`}
      >
        <header className="min-w-0 flex-1 text-left">
          {leading ? <div className="mb-2">{leading}</div> : null}
          {eyebrow ? (
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-700">
              {eyebrow}
            </p>
          ) : null}
          <div
            className={
              eyebrow
                ? `mt-1 flex min-w-0 flex-nowrap gap-x-6 ${rowAlign}`
                : `flex min-w-0 flex-nowrap gap-x-6 ${rowHeight} ${rowAlign}`
            }
          >
            {/* Phones: the bottom nav already names the section, so tabs get the whole row. */}
            <div
              className={`flex min-w-0 items-center gap-2 sm:shrink-0 ${
                tabs ? "max-md:sr-only" : ""
              }`}
            >
              {title != null && title !== "" ? (
                typeof title === "string" ? (
                  <h1 className="truncate py-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                    {title}
                  </h1>
                ) : (
                  <div className="min-w-0 py-1">{title}</div>
                )
              ) : null}
              {(description && descriptionPlacement === "info") || pitch ? (
                // Hidden on phones: the title needs the room next to the tabs and icons.
                <span className="flex max-sm:hidden">
                  <PageHeaderDescriptionInfo pitch={pitch} title={typeof title === "string" ? title : undefined}>
                    {descriptionPlacement === "info" ? description : null}
                  </PageHeaderDescriptionInfo>
                </span>
              ) : null}
            </div>
            {tabs ? (
              <div className={`flex min-w-[2.75rem] flex-1 overflow-hidden ${oneRow ? "self-end" : "pb-px"}`}>
                {tabs}
              </div>
            ) : null}
          </div>
          {description && descriptionPlacement === "below" ? (
            <div className="mt-1 max-w-2xl text-base leading-snug text-slate-600 sm:mt-1.5">
              {description}
            </div>
          ) : null}
          {below ? <div className="mt-3">{below}</div> : null}
        </header>
        {rightCluster}
      </div>
    </div>
  );
}
