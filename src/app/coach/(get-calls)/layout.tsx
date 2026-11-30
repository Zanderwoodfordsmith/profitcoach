"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CampaignsHubPage } from "@/components/campaigns/CampaignsHubPage";
import { campaignsHubViewForPath } from "@/lib/campaigns/hubView";

/** Contacts, Campaigns and Lead Magnets share one screen; everything else under here renders as its own page. */
export default function GetCallsListsLayout({ children }: { children: ReactNode }) {
  if (!campaignsHubViewForPath(usePathname())) return <>{children}</>;
  return (
    <>
      <CampaignsHubPage />
      {children}
    </>
  );
}
