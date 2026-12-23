"use client";


import { Suspense } from "react";

import { AvaHalo } from "@/components/ava/AvaHalo";
import { useDashboardChrome } from "@/contexts/DashboardChromeContext";
import { DashboardTopActions } from "./DashboardTopActions";
import { SearchTopBarTrigger } from "@/components/search/SearchTopBarTrigger";
import { BlueprintVersionSwitch } from "@/components/practice/BlueprintVersionSwitch";
import { AvaChatsVersionSwitch } from "@/components/admin/ava/AvaChatsVersionSwitch";
import { TodayVersionSwitch } from "@/components/today/TodayVersionSwitch";
import { ClientsVersionSwitch } from "@/components/clients/ClientsVersionSwitch";
import { JourneyTimelineVersionSwitch } from "@/components/admin/coachJourney/JourneyTimelineVersionSwitch";
import { PlannerVersionSwitch } from "@/components/admin/roadmap/PlannerVersionSwitch";
import { LeadMagnetsVersionSwitch } from "@/components/leadMagnets/LeadMagnetsVersionSwitch";
import { BcaChatTopBarButton } from "@/components/support/BcaChatTopBarButton";
import { useDashboardProfile } from "./useDashboardProfile";
import { profileInitialsFromName } from "@/lib/communityProfile";

type DashboardChromeActionsProps = {
  className?: string;
};

/**
 * Search + notifications (+ AI when available). Owned by the sticky page header
 * so dashboard chrome is one bar; titles/tabs are the only per-page change.
 * On phones the photo at the end opens the account sheet (Settings, Log out).
 */
export function DashboardChromeActions({
  className = "",
}: DashboardChromeActionsProps) {
  const chrome = useDashboardChrome();
  const { profile, profileLoading, avatarLabel, avatarImageUrl } = useDashboardProfile(
    chrome?.avatarOverride
  );
  if (!chrome?.chromeEnabled) return null;

  return (
    <div
      className={`flex max-w-full items-center justify-end gap-1 ${className}`}
    >
      {/* Admins only, also while viewing as a coach, so a real coach's timeline can be checked. */}
      {profile?.role === "admin" ? (
        <Suspense fallback={null}>
          <BlueprintVersionSwitch />
          <AvaChatsVersionSwitch />
          <TodayVersionSwitch />
          <ClientsVersionSwitch />
          <JourneyTimelineVersionSwitch />
          <PlannerVersionSwitch />
          <LeadMagnetsVersionSwitch />
        </Suspense>
      ) : null}
      {/* Phones open search from the photo sheet, which leaves room for the page tabs. */}
      <SearchTopBarTrigger className="shrink-0 max-md:hidden" />
      <DashboardTopActions
        variant={chrome.variant}
        signingOut={chrome.signingOut}
        onSignOut={chrome.onSignOut}
        avatarOverride={chrome.avatarOverride}
        notificationsOnly
        embedded
        className="shrink-0"
      />
      {/* Chat with BCA, beside Ava (18 Nov): coaches, and admins viewing as one. */}
      {chrome.variant === "coach" ? <BcaChatTopBarButton /> : null}
      {chrome.showAi ? (
        <button
          type="button"
          aria-label={chrome.aiPanelOpen ? "Close Ava" : "Open Ava"}
          title="Ava"
          disabled={chrome.profileLoading}
          onClick={chrome.onToggleAi}
          className={`grid place-items-center rounded-full p-2 transition disabled:cursor-wait disabled:opacity-60 ${
            chrome.avaInMobileNav ? "max-md:hidden" : ""
          } ${
            chrome.aiPanelOpen
              ? "bg-sky-100 text-sky-700 hover:bg-sky-200"
              : "bg-transparent text-slate-700 hover:bg-slate-50"
          }`}
        >
          {/* Her Halo for everyone (4 Nov: Ava opens from here for coaches too). */}
          <AvaHalo size={24} state={chrome.aiPanelOpen ? "listening" : "idle"} />
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Account and settings"
        aria-expanded={chrome.accountSheetOpen}
        onClick={() => chrome.setAccountSheetOpen(true)}
        className="ml-0.5 shrink-0 rounded-full md:hidden"
      >
        {avatarImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarImageUrl}
            alt=""
            className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0c5290] text-[11px] font-semibold text-white">
            {profileLoading ? "" : profileInitialsFromName(avatarLabel)}
          </span>
        )}
      </button>
    </div>
  );
}
