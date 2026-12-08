"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** The new Clients list and client page unless ?v=old (job 87, 8 Dec 2026, until Zander picks). */
export function clientsVersion(v: string | null): "new" | "old" {
  return v === "old" ? "old" : "new";
}

/**
 * New | Old in the top bar, left of search, on Admin → Keep Clients → Clients and
 * on a client's page. Admins only. Remove it, and the version that loses, once he picks.
 */
export function ClientsVersionSwitch() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  if (!/^\/admin\/clients(\/[0-9a-f-]{36})?\/?$/i.test(pathname)) return null;
  const current = clientsVersion(params.get("v"));
  const hrefFor = (v: "new" | "old") => {
    const next = new URLSearchParams(params.toString());
    if (v === "old") next.set("v", "old");
    else next.delete("v");
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  return (
    <div role="group" aria-label="Clients version (admin)" className="mr-1 flex shrink-0 items-center rounded-md border border-slate-200 p-0.5 text-caption">
      {(["new", "old"] as const).map((v) => (
        <Link
          key={v}
          href={hrefFor(v)}
          scroll={false}
          aria-current={current === v ? "page" : undefined}
          className={current === v ? "rounded bg-sky-600 px-2 py-0.5 font-medium text-white" : "rounded px-2 py-0.5 text-slate-500 hover:text-slate-900"}
        >
          {v === "new" ? "New" : "Old"}
        </Link>
      ))}
    </div>
  );
}
