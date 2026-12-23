"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** Lead magnets as cards unless ?v=old (21 Dec 2026, admins only until Zander picks). */
export function leadMagnetsVersion(v: string | null): "cards" | "rows" {
  return v === "old" ? "rows" : "cards";
}

/**
 * Cards | Rows in the top bar, left of search, on Admin → Lead Magnets. Admins
 * only. Remove it, and the version that loses, once he picks.
 */
export function LeadMagnetsVersionSwitch() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  if (!/^\/admin\/lead-magnets\/?$/i.test(pathname)) return null;
  const current = leadMagnetsVersion(params.get("v"));
  const hrefFor = (v: "cards" | "rows") => {
    const next = new URLSearchParams(params.toString());
    if (v === "rows") next.set("v", "old");
    else next.delete("v");
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  return (
    <div role="group" aria-label="Lead magnets layout (admin)" className="mr-1 flex shrink-0 items-center rounded-md border border-slate-200 p-0.5 text-caption">
      {(["cards", "rows"] as const).map((v) => (
        <Link
          key={v}
          href={hrefFor(v)}
          scroll={false}
          aria-current={current === v ? "page" : undefined}
          className={current === v ? "rounded bg-sky-600 px-2 py-0.5 font-medium text-white" : "rounded px-2 py-0.5 text-slate-500 hover:text-slate-900"}
        >
          {v === "cards" ? "Cards" : "Rows"}
        </Link>
      ))}
    </div>
  );
}
