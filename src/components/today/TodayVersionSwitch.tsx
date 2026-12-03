"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

export type TodayVersion = "new" | "old";

/** New Today list unless ?v=old (job 329, 3 Dec 2026, until Zander picks). */
export function todayVersion(v: string | null): TodayVersion {
  return v === "old" ? "old" : "new";
}

const VERSIONS = [
  ["new", "New"],
  ["old", "Old"],
] as const;

/**
 * New | Old in the top bar, left of search, on Admin → Today only. Admins only.
 * Remove it, and the version that loses, once he picks.
 */
export function TodayVersionSwitch() {
  const pathname = usePathname();
  const params = useSearchParams();
  if (pathname !== "/admin/today") return null;
  const current = todayVersion(params.get("v"));
  return (
    <div role="group" aria-label="Today version (admin)" className="mr-1 flex shrink-0 items-center rounded-md border border-slate-200 p-0.5 text-[13px]">
      {VERSIONS.map(([v, label]) => (
        <Link
          key={v}
          href={`${pathname}?v=${v}`}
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
