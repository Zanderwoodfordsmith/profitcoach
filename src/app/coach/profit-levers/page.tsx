"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

import { StickyPageHeader } from "@/components/layout";
import { CoachToolsHubTabs } from "@/components/layout/CoachToolsHubTabs";
import { ProfitPublicPage } from "@/components/profitLevers/public/ProfitPublicPage";

/** The same tool as the public /profit-levers page. Scripts opens it with ?business= during the call. */
function Levers() {
  return <ProfitPublicPage inApp business={useSearchParams().get("business")} />;
}

export default function ProfitLeversPage() {
  return (
    <div className="flex flex-col">
      <StickyPageHeader
        title="Keep Clients"
        description="Show an owner where the business is now and what it could be. Put in last year's numbers and three profit targets, then drag."
        tabs={<CoachToolsHubTabs hub="coach-clients" />}
      />
      <Suspense fallback={null}>
        <Levers />
      </Suspense>
    </div>
  );
}
