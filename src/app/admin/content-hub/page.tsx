"use client";

import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { ContentOverview } from "@/components/content/ContentOverview";

/** Get Calls → Content: Posts, Newsletter and Lead magnets (job 475). */
export default function AdminContentHubPage() {
  return (
    <div className="flex flex-col">
      <StickyPageHeader
        title="Get Calls"
        description="Posts and a newsletter keep owners hearing from you. Your lead magnets give them something free to sign up for."
        tabs={<CoachToolsHubTabs hub="get-clients" />}
      />
      <ContentOverview />
    </div>
  );
}
