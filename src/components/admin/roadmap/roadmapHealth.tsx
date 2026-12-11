"use client";

import { PROJECT_HEALTH_META, type ProjectHealthShown } from "@/lib/roadmap/projectTypes";

/** A project's health from its latest update (grey when it's had none for a week), on board cards. */
export function HealthChip({ health }: { health: ProjectHealthShown }) {
  const meta = PROJECT_HEALTH_META[health];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${meta.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden />
      {meta.label}
    </span>
  );
}
