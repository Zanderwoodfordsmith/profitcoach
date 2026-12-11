"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RoadmapPlanner } from "@/components/admin/roadmap/RoadmapPlanner";
import { RoadmapPlannerV2 } from "@/components/admin/roadmap/RoadmapPlannerV2";
import { plannerVersion } from "@/components/admin/roadmap/PlannerVersionSwitch";

function Planner() {
  const params = useSearchParams();
  return plannerVersion(params.get("v")) === "1" ? <RoadmapPlanner /> : <RoadmapPlannerV2 />;
}

export default function AdminRoadmapPlannerPage() {
  return (
    <Suspense fallback={null}>
      <Planner />
    </Suspense>
  );
}
