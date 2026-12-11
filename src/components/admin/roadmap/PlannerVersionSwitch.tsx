"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** V2 (Stryv's planner) unless ?v=1 (11 Dec, until Zander picks). */
export function plannerVersion(v: string | null): "1" | "2" {
  return v === "1" ? "1" : "2";
}

/**
 * V1 | V2 in the top bar, left of search, on Projects & Jobs → Planner. Admins
 * only. Remove it, and the version that loses, once he picks.
 */
export function PlannerVersionSwitch() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  if (!/^\/admin\/roadmap\/planner\/?$/.test(pathname)) return null;
  const current = plannerVersion(params.get("v"));
  const hrefFor = (v: "1" | "2") => {
    const next = new URLSearchParams(params.toString());
    if (v === "1") next.set("v", "1");
    else next.delete("v");
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  return (
    <div role="group" aria-label="Planner version (admin)" className="mr-1 flex shrink-0 items-center rounded-md border border-slate-200 p-0.5 text-caption">
      {(["1", "2"] as const).map((v) => (
        <Link
          key={v}
          href={hrefFor(v)}
          scroll={false}
          aria-current={current === v ? "page" : undefined}
          className={current === v ? "rounded bg-sky-600 px-2 py-0.5 font-medium text-white" : "rounded px-2 py-0.5 text-slate-500 hover:text-slate-900"}
        >
          V{v}
        </Link>
      ))}
    </div>
  );
}
