"use client";

import dynamic from "next/dynamic";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { LinkedInCampaignEditor } from "@/components/campaigns/LinkedInCampaignEditor";
import { DashboardPageSection, StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { useImpersonation } from "@/contexts/ImpersonationContext";

// BCA's bar for a coach being launched, only when opened from Launch Jobs (?check=1). Coaches never load it.
const LaunchCampaignFrame = dynamic(() => import("@/components/admin/LaunchCampaignFrame").then((m) => m.LaunchCampaignFrame));
const OldCardLink = dynamic(() => import("@/components/admin/LaunchCampaignFrame").then((m) => m.OldCardLink));

export default function CoachCampaignDetailPage() {
  const campaignId = String(useParams().id || "");
  const params = useSearchParams();
  const asked = params.get("impersonate");
  const checking = params.get("check") === "1";
  const { profile, profileLoading } = useDashboardProfile();
  const { impersonatingCoachId, setImpersonatingCoachId } = useImpersonation();
  const admin = profile?.role === "admin";

  // BCA goes from one coach's campaign to the next (and Back): the coach in the address is the one the page acts on,
  // and nothing loads until it is. Only when the address changes, so "Use as" can still move on from here.
  const address = asked ? `${asked}:${campaignId}` : null;
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    if (!address || !asked || !admin || settled === address) return;
    setImpersonatingCoachId(asked);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the account and the page change together
    setSettled(address);
  }, [address, admin, asked, setImpersonatingCoachId, settled]);
  const switching = Boolean(address) && (profileLoading || (admin && settled !== address));

  const bcaCoach = admin && checking && impersonatingCoachId ? impersonatingCoachId : null;
  const key = `${impersonatingCoachId ?? "self"}:${campaignId}`;
  return (
    <DashboardPageSection
      contentMaxWidthClass="max-w-none"
      gapClass="gap-3"
      header={
        <StickyPageHeader
          title="Get Calls"
          tabs={<CoachToolsHubTabs hub="get-clients" />}
          actions={bcaCoach && !switching ? <OldCardLink coachId={bcaCoach} /> : undefined}
        />
      }
    >
      {switching ? (
        <div className="py-20 text-center text-sm text-slate-500">Loading campaign…</div>
      ) : bcaCoach ? (
        <LaunchCampaignFrame key={key} coachId={bcaCoach} campaignId={campaignId}>
          {(version) => <LinkedInCampaignEditor version={version} />}
        </LaunchCampaignFrame>
      ) : (
        <LinkedInCampaignEditor />
      )}
    </DashboardPageSection>
  );
}
