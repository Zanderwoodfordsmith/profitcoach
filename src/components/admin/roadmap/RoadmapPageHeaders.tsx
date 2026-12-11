"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { projectHref } from "./useRoadmapData";

/** Above a project's jobs on the board: the way back to the project's page. */
export function ProjectNav({ name }: { name: string }) {
  return (
    <nav aria-label="Where you are" className="mt-5 text-sm">
      <Link href={projectHref(name)} className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900">
        <ChevronLeft className="h-4 w-4" aria-hidden />
        {name}
      </Link>
    </nav>
  );
}
