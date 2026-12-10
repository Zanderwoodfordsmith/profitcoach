"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

export type TimelineVersion = "new" | "old";

/** The checklist timeline unless ?v=old (9 Dec, until Zander picks). */
export function timelineVersion(v: string | null): TimelineVersion {
  return v === "old" ? "old" : "new";
}

const VERSIONS = [
  ["new", "New"],
  ["old", "Old"],
] as const;

/**
 * New | Old in the top bar, left of search, on Coaches → Journey → Timeline
 * only. Admins only. New is the checklist timeline, Old the two pictures.
 * Remove it, and the version that loses, once he picks.
 */
export function JourneyTimelineVersionSwitch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const view = params.get("view");
  if (pathname !== "/admin/coaches/journey" || (view && view !== "timeline")) return null;
  const current = timelineVersion(params.get("v"));
  return (
    <div role="group" aria-label="Timeline version (admin)" className="mr-1 flex shrink-0 items-center rounded-md border border-slate-200 p-0.5 text-[13px]">
      {VERSIONS.map(([v, label]) => (
        <Link
          key={v}
          href={`${pathname}?view=timeline&v=${v}`}
          scroll={false}
          aria-current={current === v ? "page" : undefined}
          className={current === v ? "rounded bg-sky-600 px-2 py-0.5 font-medium text-white" : "rounded px-2 py-0.5 text-slate-500 hover:text-slate-900"}
        >
          {label}
        </Link>
      ))}
    </div>
  );
}
