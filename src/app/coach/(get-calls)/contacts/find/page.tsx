"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FindLeadsPage } from "@/components/findLeads/FindLeadsPage";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { FIND_LEADS_FOR_COACHES } from "@/lib/aleads/types";

/** Find Leads (job 474): admins only, also while using the app as a coach, until "release Find Leads". */
export default function CoachFindLeadsPage() {
  const router = useRouter();
  const { profile, profileLoading } = useDashboardProfile();
  const allowed = FIND_LEADS_FOR_COACHES || profile?.role === "admin";

  useEffect(() => {
    if (!profileLoading && profile && !allowed) router.replace("/coach/contacts");
  }, [profileLoading, profile, allowed, router]);

  if (!allowed) return null;
  return <FindLeadsPage />;
}
