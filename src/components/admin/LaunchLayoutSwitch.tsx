"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeftRight, ArrowUpDown } from "lucide-react";

const LAYOUTS = [
  { id: "across", Icon: ArrowLeftRight, hint: "Coaches across the top, steps down the side" },
  { id: "down", Icon: ArrowUpDown, hint: "Coaches down the side, steps across the top" },
] as const;

/**
 * Which way round the Launch view is: two small icons right beside the Launch
 * button (9 Dec), not in the title bar, because it's a way of looking at the
 * same view rather than a V1 | V2 trial. Across is the default.
 */
export function LaunchLayoutSwitch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("layout") === "down" ? "down" : "across";
  const hrefFor = (layout: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("layout", layout);
    return `${pathname}?${next.toString()}`;
  };
  return (
    <div role="group" aria-label="Which way round" className="flex h-8 shrink-0 items-center gap-0.5 rounded-md border border-slate-200 bg-white p-0.5">
      {LAYOUTS.map(({ id, Icon, hint }) => (
        <Link
          key={id}
          href={hrefFor(id)}
          scroll={false}
          title={hint}
          aria-label={hint}
          aria-current={current === id ? "page" : undefined}
          className={`flex h-full w-7 items-center justify-center rounded ${current === id ? "bg-sky-600 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ))}
    </div>
  );
}
