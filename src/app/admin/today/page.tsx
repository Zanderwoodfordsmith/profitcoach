"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { DashboardPageSection, StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { TodayHub } from "@/components/today/TodayHub";
import { TodayList } from "@/components/today/TodayList";
import { todayVersion } from "@/components/today/TodayVersionSwitch";

/** The first Get Calls tab, admins only until "release Today" (job 329). New | Old switch in the top bar. */
export default function AdminTodayPage() {
  return (
    <Suspense fallback={null}>
      <AdminToday />
    </Suspense>
  );
}

function AdminToday() {
  const isOld = todayVersion(useSearchParams().get("v")) === "old";
  return (
    <DashboardPageSection
      contentMaxWidthClass="max-w-6xl"
      header={
        <StickyPageHeader
          title="Get Calls"
          description={
            isOld
              ? "Admin only while we redesign it. The daily 1-10-10 and the people already showing interest, for the coach you're viewing."
              : "Admin only for now. This is your own account: to see a coach's list, Use as that coach and open Today."
          }
          tabs={<CoachToolsHubTabs hub="get-clients" />}
        />
      }
    >
      {isOld ? <TodayHub /> : <TodayList prefix="/admin" />}
    </DashboardPageSection>
  );
}
