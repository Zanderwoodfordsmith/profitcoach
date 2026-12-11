"use client";

import { usePathname } from "next/navigation";
import { CalendarCheck, Shapes } from "lucide-react";

import { JobIcon, ProjectIcon } from "@/components/admin/roadmap/roadmapIcons";
import { PageHeaderUnderlineTabs } from "@/components/layout";

export function LessonImportTabs() {
  const pathname = usePathname();
  // Planner (your days), Areas (11 Dec: the parts of the business), projects (work with an end), then jobs.
  // Jobs is the roadmap board itself. Initiatives were retired on 11 Dec.
  const onPlanner = Boolean(pathname?.startsWith("/admin/roadmap/planner"));
  const onAreas = Boolean(pathname?.startsWith("/admin/roadmap/areas"));
  const onProjects = Boolean(pathname?.startsWith("/admin/roadmap/projects"));
  const onJobs =
    (pathname === "/admin/roadmap" || Boolean(pathname?.startsWith("/admin/roadmap/"))) &&
    !onPlanner &&
    !onAreas &&
    !onProjects;
  // Archived lesson pages open from the Curriculum board's "Not in Classroom" group.
  const onCurriculum =
    Boolean(pathname?.startsWith("/admin/lesson-import/curriculum")) ||
    Boolean(pathname?.startsWith("/admin/academy/archive/"));

  return (
    <PageHeaderUnderlineTabs
      ariaLabel="Projects & Jobs"
      items={[
        {
          kind: "link" as const,
          href: "/admin/roadmap/planner",
          label: (
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck className="h-4 w-4" aria-hidden />
              Planner
            </span>
          ),
          active: onPlanner,
        },
        {
          kind: "link" as const,
          href: "/admin/roadmap/areas",
          label: (
            <span className="inline-flex items-center gap-1.5">
              <Shapes className="h-4 w-4" aria-hidden />
              Areas
            </span>
          ),
          active: onAreas,
        },
        {
          kind: "link" as const,
          href: "/admin/roadmap/projects",
          label: (
            <span className="inline-flex items-center gap-1.5">
              <ProjectIcon className="h-4 w-4" aria-hidden />
              Projects
            </span>
          ),
          active: onProjects,
        },
        {
          kind: "link" as const,
          href: "/admin/roadmap",
          label: (
            <span className="inline-flex items-center gap-1.5">
              <JobIcon className="h-4 w-4" aria-hidden />
              Jobs
            </span>
          ),
          active: onJobs,
        },
        {
          kind: "link" as const,
          href: "/admin/lesson-import/curriculum",
          label: "Curriculum",
          active: onCurriculum,
        },
      ]}
    />
  );
}
