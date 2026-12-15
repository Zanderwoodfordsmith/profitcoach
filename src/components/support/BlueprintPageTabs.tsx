"use client";

import type { BlueprintChatPage } from "@/lib/practiceKnowledge/blueprintChat";

/**
 * The Blueprint chat's pages (15 Dec, job 430): All, then each page the coach
 * or BCA has written on, the latest first, with how many messages. A tab shows
 * just that page's messages, and a reply then goes on it (the reply box says which).
 */
export function BlueprintPageTabs({
  pages,
  total,
  active,
  onPick,
}: {
  pages: (BlueprintChatPage & { count: number })[];
  total: number;
  active: string | null;
  onPick: (slug: string | null) => void;
}) {
  const onTab = "bg-sky-600 text-white";
  const offTab = "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50";
  const tab = (on: boolean) =>
    `inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${on ? onTab : offTab}`;
  const count = (on: boolean) => `tabular-nums ${on ? "text-sky-100" : "text-slate-400"}`;
  return (
    <div className="mb-3">
      <div role="tablist" aria-label="Blueprint pages" className="flex flex-wrap gap-1.5">
        <button type="button" role="tab" aria-selected={active === null} onClick={() => onPick(null)} className={tab(active === null)}>
          All
          <span className={count(active === null)}>{total}</span>
        </button>
        {pages.map((page) => (
          <button
            key={page.slug}
            type="button"
            role="tab"
            aria-selected={active === page.slug}
            onClick={() => onPick(page.slug)}
            className={tab(active === page.slug)}
          >
            {page.label}
            <span className={count(active === page.slug)}>{page.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
