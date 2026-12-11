"use client";

import { Lock } from "lucide-react";
import { PERSONAL_DEPARTMENT, type Department } from "@/lib/roadmap/projectTypes";
import { PropertyPill } from "./roadmapPills";
import { MetaDropdown } from "./roadmapUi";
import { SPACE_TAG, visibleSpaces } from "./spaces";

/** A department's coloured tag (Personal with a lock: only Zander sees it). */
export function DepartmentTag({ department }: { department: Department }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-semibold ${SPACE_TAG[department]}`}>
      {department === PERSONAL_DEPARTMENT ? <Lock className="h-3 w-3" aria-hidden /> : null}
      {department}
    </span>
  );
}

/** The project's department as a property pill; Personal is offered only to Zander. */
export function DepartmentDropdown({
  value,
  canSeePersonal,
  onChange,
}: {
  value: Department | null;
  canSeePersonal: boolean;
  onChange: (next: Department) => void;
}) {
  return (
    <MetaDropdown
      bare
      display={<PropertyPill muted={!value}>{value ? <DepartmentTag department={value} /> : "Area"}</PropertyPill>}
      options={visibleSpaces(canSeePersonal).map((d) => ({
        key: d,
        selected: value === d,
        onSelect: () => onChange(d),
        node: <DepartmentTag department={d} />,
      }))}
    />
  );
}
