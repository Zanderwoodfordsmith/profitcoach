"use client";

import { Suspense } from "react";
import { LinkedInCampaignsOverview } from "@/components/campaigns/LinkedInCampaignsOverview";
import { ProspectsAvaPlan } from "@/components/campaigns/ProspectsAvaPlan";
import { DashboardPageSection, StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { useRequireAdminRole } from "@/hooks/useRequireAdminRole";

/**
 * Contacts, Campaigns and Lead Magnets (job 324). Drawn by the (get-calls)
 * layout, not the pages, so moving between the three never reloads it.
 */
export function CampaignsHubPage() {
  return (
    <DashboardPageSection
      contentMaxWidthClass="max-w-none"
      gapClass="gap-3"
      outerClassName="h-full min-h-0 flex-1"
      contentClassName="min-h-0 flex-1 overflow-hidden"
      header={
        <>
          <StickyPageHeader
            className="shrink-0"
            title="Get Calls"
            description="Build lists of the owners you want, then run LinkedIn campaigns that message them for you. Replies land in Conversations."
            tabs={<CoachToolsHubTabs hub="get-clients" />}
          />
          {/* BCA only: Ava's lists waiting on Prospects, right under the top bar (job 322). */}
          <Suspense fallback={null}>
            <ProspectsAvaPlan />
          </Suspense>
        </>
      }
    >
      <Suspense fallback={<p className="text-sm text-slate-600">Loading…</p>}>
        <LinkedInCampaignsOverview />
      </Suspense>
    </DashboardPageSection>
  );
}

export function AdminCampaignsHubPage() {
  useRequireAdminRole("/coach/campaigns");
  return <CampaignsHubPage />;
}
