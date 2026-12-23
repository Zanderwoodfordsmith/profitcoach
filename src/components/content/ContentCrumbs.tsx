"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type Crumb = { label: string; href?: string };

/**
 * "Content › Posts › …": the way back to the three Content cards from Posts,
 * Newsletter and Lead magnets, styled like "Clients › name" on a client page.
 */
export function ContentCrumbs({ items }: { items: Crumb[] }) {
  const prefix = usePathname()?.startsWith("/admin") ? "/admin" : "/coach";
  const all: Crumb[] = [{ label: "Content", href: `${prefix}/content-hub` }, ...items];
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 py-2 text-ui">
      {all.map((crumb, i) => {
        const last = i === all.length - 1;
        return (
          <span key={`${crumb.label}-${i}`} className={`flex items-center gap-1.5 ${last ? "min-w-0" : "shrink-0"}`}>
            {i > 0 ? <ChevronRight className="size-3.5 shrink-0 text-slate-300" aria-hidden /> : null}
            {last || !crumb.href ? (
              <span className={last ? "truncate font-semibold text-slate-900" : "font-medium text-slate-500"} aria-current={last ? "page" : undefined}>
                {crumb.label}
              </span>
            ) : (
              <Link href={crumb.href} className="font-medium text-slate-500 hover:text-slate-900">
                {crumb.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** The white strip under the top menu, edge to edge, as on a client page. */
export function ContentCrumbBar({ items, children }: { items: Crumb[]; children?: ReactNode }) {
  return (
    <div className="-mx-4 flex flex-wrap items-center justify-between gap-x-6 border-b border-slate-200 bg-white px-4 md:-mx-8 md:px-8">
      <ContentCrumbs items={items} />
      {children}
    </div>
  );
}
