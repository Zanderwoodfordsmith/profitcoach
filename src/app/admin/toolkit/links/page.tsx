"use client";

import { DashboardPageSection, StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { ShareLinksHub } from "@/components/shareLinks/ShareLinksHub";
import { ToolkitTabs } from "@/components/toolkit/ToolkitTabs";
import { useRequireAdminRole } from "@/hooks/useRequireAdminRole";

export default function AdminShareLinksPage() {
  useRequireAdminRole("/coach/toolkit/links");

  return (
    <DashboardPageSection
      contentMaxWidthClass="max-w-7xl"
      header={
        <StickyPageHeader
          title="Get Calls"
          description="Your links, ready to copy or send in a conversation, so an owner can start with you in one click."
          tabs={<CoachToolsHubTabs hub="get-clients" />}
        />
      }
    >
      <ToolkitTabs active="links" />
      <ShareLinksHub />
    </DashboardPageSection>
  );
}
