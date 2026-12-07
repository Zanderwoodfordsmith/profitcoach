"use client";

import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { BossWorkshopChromeContext } from "@/contexts/BossWorkshopChromeContext";
import { DashboardChromeProvider } from "@/contexts/DashboardChromeContext";
import { supabaseClient } from "@/lib/supabaseClient";
import { AvaDock } from "@/components/ava/AvaDock";
import { AdminSupportDockProvider } from "@/components/support/AdminSupportDock";
import { rememberAvaReturn, useAvaOpenRequests } from "@/components/ava/avaPageLink";
import { UsageTracker } from "@/components/analytics/UsageTracker";
import { AppPresenceHeartbeat } from "@/components/presence/AppPresenceHeartbeat";
import { SearchOverlay } from "@/components/search/SearchOverlay";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { SectionTour } from "@/components/layout/SectionTour";
import { DashboardChromeFallback } from "@/components/layout/DashboardChromeFallback";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { SalesNavImportToast } from "@/components/leadFinder/SalesNavImportToast";
import { isBossWorkshopPath } from "@/lib/isBossWorkshopPath";
import { isPlaybooksReaderPath } from "@/lib/isPlaybooksReaderPath";
import { useRequireSupabaseSession } from "@/hooks/useRequireSupabaseSession";
import { GetClientsHubWarmup } from "@/components/layout/GetClientsHubWarmup";
import { landingPathForRole } from "@/lib/auth/loginReturnPath";
import { campaignsHubViewForPath } from "@/lib/campaigns/hubView";

/** Admin pages that open one coach's record and need that coach's id. */
function adminPageUsesCoachRecord(pathname: string): boolean {
  return (
    pathname.startsWith("/admin/pipeline/") ||
    pathname === "/admin/boss-pro" ||
    pathname.startsWith("/admin/boss-pro/")
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const authReady = useRequireSupabaseSession();
  const { clearImpersonation, clearContactImpersonation } = useImpersonation();
  const [signingOut, setSigningOut] = useState(false);
  const bossWorkshopPage = isBossWorkshopPath(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  /**
   * Admin pages are you as Admin. Drop a coach left over from "Use as" (the
   * back button, a link) so the bell, Ava and coach-scoped panels stop
   * following that coach. A prospect's page and BOSS Pro open a coach's own
   * record from an admin list, so they keep it.
   */
  useEffect(() => {
    if (adminPageUsesCoachRecord(pathname)) return;
    clearImpersonation();
  }, [pathname, clearImpersonation]);

  useEffect(() => {
    if (isBossWorkshopPath(pathname)) {
      setSidebarOpen(false);
    }
  }, [pathname]);

  const playbooksReader = isPlaybooksReaderPath(pathname);
  /** Long table: a flat canvas keeps its row lines readable all the way down. */
  const curriculumBoardPage = pathname.startsWith("/admin/lesson-import/curriculum");
  /** Roadmap (Jobs, Projects): flat off-white, no gradient. */
  const roadmapPage = pathname.startsWith("/admin/roadmap");
  const blueprintPage = pathname.startsWith("/admin/blueprint");
  const coachesBlueprintPage =
    pathname === "/admin/client-success/blueprint" || pathname.startsWith("/admin/client-success/blueprint/");
  const avaPage = pathname.startsWith("/admin/ava");
  /** Ava's own page (her chat), not the Ava settings tabs. */
  const avaChatPage = pathname === "/admin/ava/chat";
  const fullBleedPage = blueprintPage || avaPage || coachesBlueprintPage;
  /** Admin → Coaches → All coaches: a wide table, so the same 24px gutter as Launches (21 Nov). */
  const coachesListPage = pathname === "/admin";
  const conversationsPage = pathname === "/admin/conversations";
  const supportInboxPage = pathname === "/admin/support";
  const prospectsListPage = pathname === "/admin/pipeline";
  // Contacts, Campaigns and Lead Magnets: one screen, so the same frame (or switching remounts it).
  const campaignsListPage = campaignsHubViewForPath(pathname) !== null;
  const prospectWorkspacePage = pathname.startsWith("/admin/pipeline/");
  const fullHeightInboxPage = conversationsPage || supportInboxPage;
  /** Inbox-style workspaces: panes run to the header and the shell edges. */
  const edgeToEdgeInbox =
    fullHeightInboxPage || prospectWorkspacePage;
  const fullHeightPage =
    fullHeightInboxPage ||
    prospectsListPage ||
    prospectWorkspacePage ||
    campaignsListPage ||
    coachesListPage ||
    fullBleedPage;
  const sidebarExpanded = sidebarOpen && !playbooksReader;
  const sidebarMounted = !playbooksReader;
  const sidebarCollapsed = sidebarMounted && !sidebarOpen;

  /**
   * Ava, from the top bar: she floats over the right of the page.
   * The admin chrome (sidebar included) stays hidden until this viewer is
   * confirmed as an admin. Coaches and clients are sent to their own area.
   */
  const { profile: viewerProfile, profileLoading } = useDashboardProfile();
  const adminConfirmed = viewerProfile?.role === "admin";
  const aiPanelAvailable = adminConfirmed;

  useEffect(() => {
    if (!authReady || profileLoading || adminConfirmed) return;
    const dest = landingPathForRole(viewerProfile?.role, pathname || "/admin");
    if (dest === pathname) return;
    router.replace(dest);
  }, [
    adminConfirmed,
    authReady,
    pathname,
    profileLoading,
    router,
    viewerProfile?.role,
  ]);
  /** Sparkles shows while role loads so the header doesn't feel empty on first paint. */
  const showAiSparkles = profileLoading || aiPanelAvailable;
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiPanelFullscreen, setAiPanelFullscreen] = useState(false);
  useEffect(() => {
    setAiPanelOpen(window.localStorage.getItem("coach-ai-panel-open") === "1");
  }, []);
  const setAiOpen = (open: boolean) => {
    setAiPanelOpen(open);
    if (!open) setAiPanelFullscreen(false);
    try {
      window.localStorage.setItem("coach-ai-panel-open", open ? "1" : "0");
    } catch {
      /* noop */
    }
  };
  /** A page's own "Ask Ava" (the Blueprint) opens this one Ava (4 Nov: no second Ava in the page). */
  // Ava's page sends her back into the side panel on the page you were on.
  useEffect(() => {
    if (!avaChatPage) rememberAvaReturn(pathname);
  }, [avaChatPage, pathname]);
  const avaAsked = useAvaOpenRequests();
  // Only a new ask: going between the admin and coach sections must not open her again after she's been closed.
  const avaAskSeen = useRef(avaAsked);
  useEffect(() => {
    if (avaAskSeen.current === avaAsked) return;
    avaAskSeen.current = avaAsked;
    setAiOpen(true);
  }, [avaAsked]);

  const shellPadClass = `${
    playbooksReader ? "pl-0" : sidebarExpanded ? "md:pl-56" : "md:pl-14"
  } transition-[padding] duration-200`;
  const isMinimalWorkshopChrome = bossWorkshopPage && sidebarCollapsed;
  const [workshopTopRightSlot, setWorkshopTopRightSlot] = useState<React.ReactNode>(null);
  const chromeEnabled = !playbooksReader && !isMinimalWorkshopChrome;

  const bossWorkshopChromeValue = useMemo(
    () => ({
      isMinimalWorkshopChrome,
      setWorkshopTopRight: setWorkshopTopRightSlot,
    }),
    [isMinimalWorkshopChrome]
  );

  if (!authReady || profileLoading || !adminConfirmed) {
    return (
      <div className="app-canvas-bg flex min-h-screen items-center justify-center px-4">
        <p className="text-sm text-slate-600">Loading…</p>
      </div>
    );
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      clearImpersonation();
      clearContactImpersonation();
      await supabaseClient.auth.signOut({ scope: "local" });
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div
      data-ava-open={aiPanelAvailable && aiPanelOpen && !avaChatPage ? "" : undefined}
      className={`group/appshell ${
        fullHeightPage ? "h-dvh overflow-hidden" : "min-h-screen"
      } ${shellPadClass} text-slate-900 ${
        playbooksReader
          ? "bg-[#fbfbfa]"
          : curriculumBoardPage
            ? "bg-[#f7f9fb]"
            : roadmapPage
              ? // The sticky table headers read --app-canvas-base, so it changes with the page.
                "bg-[#f7f9fb] [--app-canvas-base:#f7f9fb]"
              : "app-canvas-bg"
      }`}
    >
      <UsageTracker />
      <AppPresenceHeartbeat />
      <GetClientsHubWarmup />
      <DashboardChromeProvider
        variant="admin"
        signingOut={signingOut}
        onSignOut={handleSignOut}
        showAi={showAiSparkles}
        aiPanelOpen={aiPanelOpen}
        profileLoading={profileLoading}
        onToggleAi={() => setAiOpen(!aiPanelOpen)}
        onOpenAiFull={() => {
          setAiOpen(true);
          setAiPanelFullscreen(true);
        }}
        avaInMobileNav={showAiSparkles}
        chromeEnabled={chromeEnabled}
      >
      <AdminSupportDockProvider>
        <SearchOverlay />
        <SectionTour />
        <BossWorkshopChromeContext.Provider value={bossWorkshopChromeValue}>
          {playbooksReader ? null : isMinimalWorkshopChrome && workshopTopRightSlot ? (
            <div className="fixed right-3 top-3 z-[100] flex max-w-[min(22rem,calc(100vw-3rem))] flex-col items-end gap-2 sm:right-6">
              <div className="w-full min-w-0 text-right">{workshopTopRightSlot}</div>
            </div>
          ) : null}
          {sidebarMounted ? (
            <DashboardSidebar
              variant="admin"
              collapsed={sidebarCollapsed}
              onToggleCollapsed={() => setSidebarOpen((o) => !o)}
              signingOut={signingOut}
              onSignOut={handleSignOut}
            />
          ) : null}
          <main
            className={`min-w-0 w-full pt-0 ${
              edgeToEdgeInbox
                ? "h-dvh overflow-hidden px-0 pb-0 max-md:pb-[calc(3.5rem+env(safe-area-inset-bottom))]"
                : campaignsListPage
                ? "h-dvh overflow-hidden px-4 md:px-8 md:pb-0 max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
                : prospectsListPage
                ? "h-dvh overflow-hidden px-4 md:px-8 pb-3 max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
                : playbooksReader
                ? "min-h-screen px-0 pb-10"
                : fullBleedPage
                ? "h-dvh overflow-hidden px-0 pb-0 max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
                : coachesListPage
                ? "h-dvh overflow-hidden px-4 md:px-6 md:pb-0 max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
                : "min-h-screen px-4 md:px-8 pb-6 max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
            }`}
          >
            <div
              className={`flex w-full min-w-0 flex-col ${
                fullHeightPage
                  ? "h-full min-h-0 gap-0"
                  : playbooksReader
                    ? "gap-0"
                    : "gap-4"
              }`}
            >
              {chromeEnabled ? (
                <DashboardChromeFallback
                  bleedInset={
                    fullBleedPage || edgeToEdgeInbox
                      ? "px-4 md:px-6"
                      : coachesListPage
                        ? "-mx-4 px-4 md:-mx-6 md:px-6"
                        : undefined
                  }
                />
              ) : null}
              {/*
                Full-height routes need a flex-1 / min-h-0 chain so the body
                scrolls inside the viewport. Do not put overflow-hidden here —
                StickyPageHeader bleeds with negative horizontal margins into
                main's padding, and overflow on this wrapper clips that bar.
              */}
              {fullHeightPage ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  {children}
                </div>
              ) : (
                children
              )}
            </div>
          </main>
        </BossWorkshopChromeContext.Provider>
      </AdminSupportDockProvider>
      {aiPanelAvailable && aiPanelOpen && !avaChatPage ? (
        <AvaDock
          onClose={() => setAiOpen(false)}
          fullscreen={aiPanelFullscreen}
          onToggleFullscreen={() => setAiPanelFullscreen((f) => !f)}
        />
      ) : null}
      </DashboardChromeProvider>
      <SalesNavImportToast />
    </div>
  );
}
