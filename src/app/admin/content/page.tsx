"use client";

import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { ContentCrumbBar } from "@/components/content/ContentCrumbs";
import { LinkedInSchedulerPanel } from "@/components/admin/LinkedInSchedulerPanel";
import { useRequireAdminRole } from "@/hooks/useRequireAdminRole";

export default function AdminLinkedInPage() {
  useRequireAdminRole("/coach/content");

  return (
    <div className="flex flex-col gap-4">
      <StickyPageHeader
        title="Get Calls"
        description="Plan and write LinkedIn posts that keep you in front of owners, so they think of you when they are ready to talk."
        tabs={<CoachToolsHubTabs hub="get-clients" />}
      />
      <ContentCrumbBar items={[{ label: "Posts" }]} />
      <LinkedInSchedulerPanel />
    </div>
  );
}
