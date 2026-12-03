"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DashboardPageSection, StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { TodayList } from "@/components/today/TodayList";

/**
 * Today is the first Get Calls tab, hidden from coaches until "release Today": they go to Conversations.
 * Admins, also while using the app as a coach, see the new Today list (job 329),
 * so a real coach's day can be checked.
 */
export default function CoachTodayPage() {
  const router = useRouter();
  const { profile, profileLoading } = useDashboardProfile();
  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (!profileLoading && profile && !isAdmin) router.replace("/coach/conversations");
  }, [profileLoading, profile, isAdmin, router]);

  if (!isAdmin) return null;
  return (
    <DashboardPageSection
      contentMaxWidthClass="max-w-6xl"
      header={
        <StickyPageHeader
          title="Get Calls"
          description="Admin only for now. What to do today, fitted to the time you have."
          tabs={<CoachToolsHubTabs hub="get-clients" />}
        />
      }
    >
      <TodayList prefix="/coach" />
    </DashboardPageSection>
  );
}
