"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useOptimisticPathname } from "@/hooks/useOptimisticPathname";
import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Lock,
  LogOut,
  CircleHelp,
  CreditCard,
  Settings,
  Search,
  Smartphone,
} from "lucide-react";
import {
  adminSectionNavItemActive,
  adminSectionNavItems,
  coachClientsTabHrefs,
  coachToolsNavItems,
  getCallsHubPaths,
  isToolsHubPath,
  isWinClientsPath,
  winClientsHubPaths,
  isAcademyPath,
  mainNavItems,
  mobileNavShortLabel,
  mobileTabNavItems,
  navLinkActive,
  type DashboardNavItem,
} from "@/components/layout/dashboardNavItems";
import type { CoachAccessTier, CoachFeature } from "@/lib/coachAccess/tiers";
import { membershipSidebarPromoEnabled } from "@/lib/membership/preview";
import { isClientRecordPath } from "@/lib/campaigns/hubView";
import { MembershipSidebarPromo } from "@/components/membership/MembershipSidebarPromo";
import { SidebarAvaItem } from "@/components/layout/SidebarAvaItem";
import { AvaHalo } from "@/components/ava/AvaHalo";
import { useDashboardChrome } from "@/contexts/DashboardChromeContext";
import { useDashboardProfile } from "@/components/layout/useDashboardProfile";
import { useNewFeedbackCount, useCoachUnreadSupportCount } from "@/components/layout/useNewFeedbackCount";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { UseAsMenu } from "@/components/layout/UseAsMenu";
import { useInstallDevice } from "@/lib/installDevice";
import { GetAppModal } from "@/components/install/GetAppModal";
import { BossProNavToggle } from "@/components/layout/BossProNavToggle";
import { NavHoverHints } from "@/components/layout/NavHoverHints";
import { loadCoachDirectory } from "@/lib/admin/coachDirectoryClient";
import { profileInitialsFromName } from "@/lib/communityProfile";
import { prefetchGetClientsHref } from "@/lib/getClients/hubFetchers";
import { openSearchOverlay } from "@/lib/search/overlay";
import {
  getClientsHubHomeHref,
  readGetClientsLastTabHref,
  readToolsHubPageHref,
  rememberGetClientsLastTab,
  rememberToolsHubPage,
  toolsHubHomeHref,
} from "@/lib/getClients/lastHubTab";

/** Selected nav pill — restrained cooler-blue gradient (between solid sky and full wash). */
const SIDEBAR_NAV_ACTIVE =
  "bg-[linear-gradient(155deg,#0a6fa8_0%,#1aa3e0_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]";

export type DashboardSidebarVariant = "coach" | "admin";

type DashboardSidebarProps = {
  variant: DashboardSidebarVariant;
  signingOut?: boolean;
  onSignOut?: () => void | Promise<void>;
  avatarOverride?: {
    name: string;
    avatarUrl: string | null;
  } | null;
  /** Coach-only: used to lock gated nav items and show upgrade badges. */
  coachHasFeature?: (feature: CoachFeature) => boolean;
  /**
   * Coach-only: from resolveCoachAccess / ENFORCE_MEMBERSHIP_TIERS.
   * Join Premium stays hidden until enforcement is on.
   */
  membershipTierEnforcementEnabled?: boolean;
  /** Coach-only: hide Join Premium for members already on Premium/VIP. */
  coachAccessTier?: CoachAccessTier | null;
  /**
   * Desktop: icon-only rail. The mobile bottom nav ignores it and is always shown.
   */
  collapsed?: boolean;
  /** Shows the collapse button on the line above Support. */
  onToggleCollapsed?: () => void;
};

const ADMIN_NAV_EXPANDED_KEY = "pc-admin-nav-expanded";

function readAdminNavExpanded(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(ADMIN_NAV_EXPANDED_KEY) !== "0";
  } catch {
    return true;
  }
}

const ADMIN_HEADER_CLASS =
  "flex items-center rounded-md text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-200/55 hover:text-sky-100";

function AdminNavHeader({
  expanded,
  collapsed,
  onToggle,
  onGoToHub,
}: {
  expanded: boolean;
  collapsed: boolean;
  onToggle: () => void;
  onGoToHub: () => void;
}) {
  const Chevron = expanded ? ChevronDown : ChevronUp;
  const toggleLabel = expanded ? "Collapse admin menu" : "Expand admin menu";
  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={toggleLabel}
        data-hint-label="Admin"
        className={`${ADMIN_HEADER_CLASS} w-full justify-center px-0 py-2 hover:bg-white/10`}
      >
        <Chevron className="h-3.5 w-3.5 shrink-0" aria-hidden />
      </button>
    );
  }
  return (
    <div className={`${ADMIN_HEADER_CLASS} w-full gap-0 ${expanded ? "mb-1" : ""}`}>
      <Link
        href="/admin"
        onClick={onGoToHub}
        className="min-w-0 flex-1 rounded-md px-4 py-1.5 text-left hover:bg-white/10"
      >
        Admin
      </Link>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={toggleLabel}
        className="rounded-md p-1.5 hover:bg-white/10"
      >
        <Chevron className="h-3.5 w-3.5 shrink-0" aria-hidden />
      </button>
    </div>
  );
}

export function DashboardSidebar({
  variant,
  signingOut = false,
  onSignOut,
  avatarOverride = null,
  coachHasFeature,
  membershipTierEnforcementEnabled = false,
  coachAccessTier = null,
  collapsed = false,
  onToggleCollapsed,
}: DashboardSidebarProps) {
  const { pathname, markPending } = useOptimisticPathname();
  const prefix = variant === "coach" ? "/coach" : "/admin";
  const supportHref = `${prefix}/support`;
  const supportActive = Boolean(pathname?.startsWith(supportHref));
  // The phone account sheet opens from the photo in the top bar.
  const chrome = useDashboardChrome();
  const mobileMoreOpen = chrome?.accountSheetOpen ?? false;
  const setMobileMoreOpen = (open: boolean) => chrome?.setAccountSheetOpen(open);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const railRef = useRef<HTMLElement>(null);
  const [adminNavExpanded, setAdminNavExpanded] = useState(true);
  const [getClientsHref, setGetClientsHref] = useState(() =>
    getClientsHubHomeHref(prefix)
  );
  const [blueprintHref, setBlueprintHref] = useState(() =>
    toolsHubHomeHref("blueprint", prefix)
  );
  const [keepClientsHref, setKeepClientsHref] = useState(() =>
    toolsHubHomeHref("keep-clients", prefix)
  );
  const [academyHref, setAcademyHref] = useState(() =>
    toolsHubHomeHref("academy", prefix)
  );
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const showAdminSection = variant === "admin";

  useEffect(() => {
    if (!showAdminSection) return;
    setAdminNavExpanded(readAdminNavExpanded());
  }, [showAdminSection]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        if (target instanceof Element && target.closest("[data-use-as-panel]")) return;
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [accountMenuOpen]);

  useEffect(() => {
    if (collapsed) setAccountMenuOpen(false);
  }, [collapsed]);

  useEffect(() => {
    rememberGetClientsLastTab(pathname ?? "");
    setGetClientsHref(readGetClientsLastTabHref(prefix));
    rememberToolsHubPage("blueprint", pathname ?? "");
    setBlueprintHref(readToolsHubPageHref("blueprint", prefix));
    rememberToolsHubPage("keep-clients", pathname ?? "");
    setKeepClientsHref(readToolsHubPageHref("keep-clients", prefix));
    rememberToolsHubPage("academy", pathname ?? "");
    setAcademyHref(readToolsHubPageHref("academy", prefix));
  }, [pathname, prefix]);

  const toggleAdminNav = () => {
    setAdminNavExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ADMIN_NAV_EXPANDED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const goToAdminHub = () => {
    markPending("/admin");
    if (!adminNavExpanded) {
      setAdminNavExpanded(true);
      try {
        window.localStorage.setItem(ADMIN_NAV_EXPANDED_KEY, "1");
      } catch {
        /* ignore */
      }
    }
  };

  const featureCheck =
    variant === "coach" && coachHasFeature
      ? coachHasFeature
      : () => true;

  const { profile, profileLoading, avatarLabel, avatarImageUrl } =
    useDashboardProfile(avatarOverride);
  const { impersonatingCoachId } = useImpersonation();

  useEffect(() => {
    if (profile?.role !== "admin") return;
    void loadCoachDirectory().catch(() => {
      /* The menu retries and shows its own error. */
    });
  }, [profile?.role]);
  const viewingMemberId =
    variant === "coach" && profile?.role === "admin"
      ? impersonatingCoachId
      : null;
  const newFeedbackCount = useNewFeedbackCount(variant === "admin");
  const coachUnreadSupportCount = useCoachUnreadSupportCount(
    variant === "coach",
    viewingMemberId
  );
  const supportAriaLabel =
    coachUnreadSupportCount > 0
      ? `Support, ${coachUnreadSupportCount} ${
          coachUnreadSupportCount === 1 ? "reply" : "replies"
        } to read`
      : newFeedbackCount > 0
        ? `Support, ${newFeedbackCount} new`
        : "Support";

  // Soft-gate model: gated items stay visible with a lock badge; clicking
  // through shows the upgrade gate on the page itself.
  const navItemLocked = (feature?: CoachFeature) =>
    feature ? !featureCheck(feature) : false;
  const lockBadge = collapsed ? (
    <Lock
      className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-[#0a4274] p-[1px] text-sky-200/80"
      aria-label="Upgrade to unlock"
    />
  ) : (
    <Lock
      className="ml-auto h-3.5 w-3.5 shrink-0 text-sky-200/60"
      aria-label="Upgrade to unlock"
    />
  );

  const navLinkClass = (active: boolean, padding = "px-4") =>
    `relative flex items-center rounded-md leading-snug ${
      collapsed
        ? "justify-center px-0 py-2.5"
        : `gap-3 ${padding} py-2.5 text-[0.9375rem]`
    } ${
      active ? SIDEBAR_NAV_ACTIVE : "text-slate-100/90 hover:bg-white/10"
    }`;

  const mainItems = mainNavItems(prefix);
  const mobileTabs = mobileTabNavItems(prefix);
  const toolsNavItems = coachToolsNavItems(prefix);
  const getClientsHrefs = getCallsHubPaths(prefix);
  const winClientsHrefs = winClientsHubPaths(prefix);
  const coachClientsHrefs = coachClientsTabHrefs(prefix);
  // One remembered tab serves Get Calls and Win Clients: each link uses it only when it's theirs.
  const lastTabIsWin = isWinClientsPath(getClientsHref);

  const resolveToolsHref = (item: DashboardNavItem) => {
    if (item.toolsHub === "get-clients") {
      return lastTabIsWin ? getClientsHubHomeHref(prefix) : getClientsHref;
    }
    if (item.toolsHub === "win-clients") {
      return lastTabIsWin ? getClientsHref : `${prefix}/pipeline`;
    }
    if (item.toolsHub === "coach-clients") return keepClientsHref;
    if (item.toolsHub === "blueprint") return blueprintHref;
    return item.href;
  };

  const isToolsNavActive = (item: DashboardNavItem) => {
    if (item.toolsHub === "get-clients") {
      return isToolsHubPath(pathname, getClientsHrefs) && !isClientRecordPath(pathname);
    }
    if (item.toolsHub === "win-clients") {
      return isToolsHubPath(pathname, winClientsHrefs);
    }
    if (item.toolsHub === "coach-clients") {
      return isToolsHubPath(pathname, coachClientsHrefs);
    }
    return navLinkActive(pathname, item.href);
  };
  /** Ava's own page; the admin one sits beside her settings at /admin/ava. */
  const avaHref = variant === "coach" ? "/coach/ava" : "/admin/ava/chat";
  const settingsHref = variant === "coach" ? "/coach/settings" : "/admin/account";
  const settingsActive =
    pathname === settingsHref || Boolean(pathname?.startsWith(`${settingsHref}/`));
  // Billing lives on the coach Settings page only; admin accounts have no billing tab.
  const billingHref = variant === "coach" ? "/coach/settings?tab=billing" : null;
  // Opened from the home screen means it's installed, so the install link has done its job.
  const installDevice = useInstallDevice();
  const showGetApp = installDevice !== null && installDevice !== "installed";
  const [getAppOpen, setGetAppOpen] = useState(false);
  const alreadyPremiumOrVip =
    coachAccessTier === "premium" || coachAccessTier === "vip";
  const inProgrammeBuild = coachAccessTier === "programme";
  const sidebarPromoSoftLaunch = membershipSidebarPromoEnabled();
  // Join Premium only after ENFORCE_MEMBERSHIP_TIERS is on, and never for
  // Premium/VIP or coaches still in the first-6-months programme.
  const showJoinPremiumPromo =
    variant === "coach" &&
    sidebarPromoSoftLaunch &&
    membershipTierEnforcementEnabled &&
    !alreadyPremiumOrVip &&
    !inProgrammeBuild;
  // Temporarily hidden from the sidebar; page remains at /coach/membership.
  const showMembershipNav = false;
  const membershipPageActive =
    pathname === "/coach/membership" || pathname === "/membership";

  const closeMobileSheets = () => {
    setMobileMoreOpen(false);
  };

  const renderSupportBadge = () => {
    const count =
      variant === "admin" ? newFeedbackCount : coachUnreadSupportCount;
    if (count <= 0) return null;
    if (collapsed) {
      return (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-0.5 text-[9px] font-bold leading-none text-white">
          {count > 9 ? "9+" : count}
        </span>
      );
    }
    return (
      <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold leading-none text-white">
        {count > 99 ? "99+" : count}
      </span>
    );
  };

  const renderMobileNavLink = (item: DashboardNavItem) => {
    const active = item.toolsHub
      ? isToolsNavActive(item)
      : isAcademyPath(pathname, prefix);
    const href = item.toolsHub ? resolveToolsHref(item) : academyHref;
    const Icon = item.icon;
    const short = mobileNavShortLabel(item.label);
    const locked = navItemLocked(item.requiredFeature);
    return (
      <Link
        key={item.toolsHub ?? item.href}
        href={href}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          markPending(href);
          closeMobileSheets();
        }}
        className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-center ${
          active ? "text-white" : "text-sky-100/70"
        }`}
      >
        {/* A soft pill behind the icon marks where you are. */}
        <span
          className={`relative shrink-0 rounded-full px-4 py-1 ${
            active ? "bg-white/20" : ""
          }`}
        >
          <Icon className="h-5 w-5 shrink-0" aria-hidden />
          {locked ? (
            <Lock
              className="absolute -right-2 -top-1 h-3 w-3 rounded-full bg-[#0a4274] p-[1px] text-sky-200/80"
              aria-label="Upgrade to unlock"
            />
          ) : null}
        </span>
        <span
          className={`max-w-full truncate px-0.5 text-[10px] leading-tight ${
            active ? "font-semibold" : "font-medium"
          }`}
        >
          {short}
        </span>
      </Link>
    );
  };

  const showMobileAva = Boolean(chrome?.showAi && chrome.avaInMobileNav);

  return (
    <>
      <aside
        ref={railRef}
        data-app-sidebar
        className={`fixed bottom-0 left-0 top-0 z-40 hidden border-r border-white/10 bg-[linear-gradient(165deg,#051e36_0%,#062649_22%,#0c5290_62%,#1a8fd4_100%)] text-white transition-[width] duration-200 md:flex md:flex-col ${
          collapsed ? "w-14" : "w-56"
        }`}
      >
        {/* Align thick logo pillars (not the thin swoosh tip) with nav icons. */}
        <div
          className={`shrink-0 pb-3 ${
            collapsed ? "flex justify-center px-1.5 pt-2.5" : "pl-[9px] pr-4"
          }`}
        >
          <Link
            href={prefix}
            title="Profit Coach"
            className="block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            {collapsed ? (
              <Image
                src="/favicon.png"
                alt="Profit Coach"
                width={32}
                height={32}
                className="h-8 w-8 rounded-md"
                priority
              />
            ) : (
              <Image
                src="/brand/profit-coach-logo-white.svg"
                alt="Profit Coach"
                width={352}
                height={99}
                className="h-[3.25rem] w-auto max-w-full"
                priority
              />
            )}
          </Link>
        </div>
        <nav
          className={`min-h-0 flex-1 overflow-y-auto pb-2 pt-3 ${
            collapsed ? "px-1.5" : "px-3"
          }`}
        >
          <ul className="space-y-0.5">
            <SidebarAvaItem
              collapsed={collapsed}
              href={avaHref}
              active={pathname === avaHref}
              linkClass={navLinkClass}
            />
            {mainItems.map((item) => {
              const active = isAcademyPath(pathname, prefix);
              const Icon = item.icon;
              const locked = navItemLocked(item.requiredFeature);
              return (
                <li key={item.href}>
                  <Link
                    href={academyHref}
                    data-hint-label={item.label}
                    data-hint-description={item.description}
                    onClick={() => markPending(academyHref)}
                    className={navLinkClass(active)}
                  >
                    <span className="relative shrink-0">
                      <Icon className="h-5 w-5 shrink-0 opacity-95" />
                      {locked && collapsed ? lockBadge : null}
                    </span>
                    {collapsed ? (
                      <span className="sr-only">{item.label}</span>
                    ) : (
                      item.label
                    )}
                    {locked && !collapsed ? lockBadge : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          {/* "Client Engine" heading over Get Calls, Win Clients, Keep Clients:
              trial name for the paid level (job 257), not settled. */}
          <div className="mt-0.5">
            <ul className="space-y-0.5">
              {toolsNavItems.map((item) => {
                const href = resolveToolsHref(item);
                const active = isToolsNavActive(item);
                const Icon = item.icon;
                const locked =
                  variant === "coach" && navItemLocked(item.requiredFeature);
                return (
                  <Fragment key={item.toolsHub ?? item.href}>
                  {item.toolsHub === "get-clients" ? (
                    <li aria-hidden={collapsed || undefined}>
                      {collapsed ? (
                        <div className="mx-2 my-2 border-t border-white/15" />
                      ) : (
                        <p className="mb-1 mt-4 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-200/55">
                          Client Engine
                        </p>
                      )}
                    </li>
                  ) : null}
                  <li>
                    <Link
                      href={href}
                      data-hint-label={item.label}
                    data-hint-description={item.description}
                      onClick={() => markPending(href)}
                      onMouseEnter={() => {
                        if (
                          item.toolsHub === "get-clients" ||
                          item.toolsHub === "win-clients"
                        ) {
                          prefetchGetClientsHref(href);
                        }
                      }}
                      className={navLinkClass(active)}
                    >
                      <span className="relative shrink-0">
                        <Icon className="h-5 w-5 shrink-0 opacity-95" />
                        {locked && collapsed ? lockBadge : null}
                      </span>
                      {collapsed ? (
                        <span className="sr-only">{item.label}</span>
                      ) : (
                        item.label
                      )}
                      {locked && !collapsed ? lockBadge : null}
                    </Link>
                  </li>
                  </Fragment>
                );
              })}
            </ul>
          </div>
        </nav>
        {showAdminSection ? (
          <div
            className={`shrink-0 pb-2 pt-1 ${collapsed ? "px-1.5" : "px-3"}`}
          >
            {adminNavExpanded ? (
              <div className="mb-1">
                <AdminNavHeader
                  expanded
                  collapsed={collapsed}
                  onToggle={toggleAdminNav}
                  onGoToHub={goToAdminHub}
                />
                <ul className={`space-y-0.5 ${collapsed ? "" : "px-1"}`}>
                  {adminSectionNavItems.map((item) => {
                    const active = adminSectionNavItemActive(pathname, item);
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          data-hint-label={item.label}
                    data-hint-description={item.description}
                          className={
                            collapsed
                              ? navLinkClass(active)
                              : `flex items-center gap-3 rounded-md px-4 py-2 text-[0.9375rem] leading-snug ${
                                  active
                                    ? SIDEBAR_NAV_ACTIVE
                                    : "text-slate-100/90 hover:bg-white/10"
                                }`
                          }
                        >
                          <Icon className="h-5 w-5 shrink-0 opacity-95" />
                          {collapsed ? (
                            <span className="sr-only">{item.label}</span>
                          ) : (
                            <span className="min-w-0 flex-1">{item.label}</span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <AdminNavHeader
                expanded={false}
                collapsed={collapsed}
                onToggle={toggleAdminNav}
                onGoToHub={goToAdminHub}
              />
            )}
          </div>
        ) : null}
        <div
          className={`relative shrink-0 border-t border-white/15 py-3 ${
            collapsed ? "px-1.5" : "px-3"
          }`}
        >
          {onToggleCollapsed ? (
            <BossProNavToggle
              expanded={!collapsed}
              onToggle={onToggleCollapsed}
              hidden={accountMenuOpen}
            />
          ) : null}
          {showJoinPremiumPromo ? (
            <MembershipSidebarPromo
              active={membershipPageActive}
              compact={collapsed}
            />
          ) : null}
          {showMembershipNav ? (
            <Link
              href="/coach/membership"
              data-hint-label={collapsed ? "Membership" : undefined}
              onClick={() => markPending("/coach/membership")}
              className={`mb-1 ${navLinkClass(membershipPageActive)}`}
            >
              <CreditCard className="h-5 w-5 shrink-0 opacity-95" />
              {collapsed ? (
                <span className="sr-only">Membership</span>
              ) : (
                "Membership"
              )}
            </Link>
          ) : null}
          <Link
            href={supportHref}
            data-hint-label="Support"
            data-hint-description="Ask the team for help"
            aria-label={supportAriaLabel}
            onClick={() => markPending(supportHref)}
            // Short right padding centres the reply badge under the account row's arrows.
            className={`mb-1 ${navLinkClass(supportActive, "pl-4 pr-1.5")}`}
          >
            <span className="relative shrink-0">
              <CircleHelp className="h-5 w-5 shrink-0 opacity-95" />
              {collapsed ? renderSupportBadge() : null}
            </span>
            {collapsed ? <span className="sr-only">Support</span> : "Support"}
            {!collapsed ? renderSupportBadge() : null}
          </Link>
          <div
            className="relative mt-1"
            ref={accountMenuRef}
          >
            <button
              type="button"
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-label="Account menu"
              data-hint-label={collapsed ? (profileLoading ? "Account" : avatarLabel) : undefined}
              onClick={() => setAccountMenuOpen((open) => !open)}
              className={`flex w-full items-center rounded-md text-left leading-snug ${
                collapsed
                  ? "justify-center px-0 py-2"
                  : "gap-2 py-2 pl-3 pr-2 text-[0.9375rem]"
              } ${
                accountMenuOpen || settingsActive || supportActive
                  ? SIDEBAR_NAV_ACTIVE
                  : collapsed
                    ? "text-slate-100/90 hover:bg-white/10"
                    : // A resting tint so coaches can tell the row opens a menu.
                      "bg-white/5 text-white hover:bg-white/10"
              }`}
            >
              <span className="relative shrink-0">
                {avatarImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarImageUrl}
                    alt=""
                    className={`${
                      collapsed ? "h-8 w-8" : "h-7 w-7"
                    } rounded-full object-cover ring-1 ring-white/35`}
                  />
                ) : (
                  <span
                    className={`flex ${
                      collapsed ? "h-8 w-8" : "h-7 w-7"
                    } items-center justify-center rounded-full bg-white/20 text-[11px] font-semibold text-white ring-1 ring-white/30`}
                  >
                    {profileInitialsFromName(avatarLabel)}
                  </span>
                )}
              </span>
              {!collapsed ? (
                <>
                  <span className="min-w-0 flex-1 text-[0.8125rem] font-medium leading-snug line-clamp-2">
                    {profileLoading ? "Loading..." : avatarLabel}
                  </span>
                  <ChevronsUpDown className="h-4 w-4 shrink-0" aria-hidden />
                </>
              ) : null}
            </button>
            {accountMenuOpen ? (
              <div
                role="menu"
                className={`absolute z-50 mb-2 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg ${
                  collapsed
                    ? "bottom-0 left-full ml-2 w-56"
                    : "bottom-full left-0 right-0"
                }`}
              >
                {/* Expanded, the name is already on the button that opened this. */}
                {collapsed ? (
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {profileLoading ? "Loading..." : avatarLabel}
                    </p>
                  </div>
                ) : null}
                <Link
                  href={settingsHref}
                  role="menuitem"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => setAccountMenuOpen(false)}
                >
                  <Settings className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                  Settings
                </Link>
                {billingHref ? (
                  <Link
                    href={billingHref}
                    role="menuitem"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    onClick={() => setAccountMenuOpen(false)}
                  >
                    <CreditCard className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                    Billing
                  </Link>
                ) : null}
                {showGetApp ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setGetAppOpen(true);
                    }}
                  >
                    <Smartphone className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                    Get the app
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    void onSignOut?.();
                  }}
                  disabled={signingOut}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                  {signingOut ? "Signing out..." : "Log out"}
                </button>
                <UseAsMenu
                  isAdmin={profile?.role === "admin"}
                  onAction={() => setAccountMenuOpen(false)}
                />
              </div>
            ) : null}
          </div>
        </div>
      </aside>
      <NavHoverHints
        container={railRef}
        mode={collapsed ? "instant" : "rest"}
        placement="right"
      />

      {/* Phone: Academy and Blueprint, Ava raised in the middle, Get Calls and Win Clients. Keep Clients is in the photo sheet. */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/15 bg-[linear-gradient(165deg,#051e36_0%,#0c5290_48%,#1a8fd4_100%)] pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-4px_24px_rgba(0,0,0,0.18)] md:hidden"
        aria-label="Main navigation"
      >
        {/* Pulled in from the edges so the outer tabs clear curved phone corners. */}
        <div className="flex min-h-[3.5rem] items-stretch pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
          {mobileTabs.left.map((item) => renderMobileNavLink(item))}
          {showMobileAva && chrome ? (
            <button
              type="button"
              onClick={chrome.onOpenAiFull ?? chrome.onToggleAi}
              disabled={chrome.profileLoading}
              aria-pressed={chrome.aiPanelOpen}
              aria-label="Ava"
              className="flex min-w-0 flex-1 items-center justify-center px-0.5 disabled:cursor-wait"
            >
              <span
                className={`-mt-6 grid h-14 w-14 place-items-center rounded-full border border-white/20 bg-[radial-gradient(circle_at_50%_35%,#0c5290_0%,#051e36_70%)] shadow-[0_6px_18px_rgba(5,30,54,0.45),0_0_0_3px_#0b4d86] transition-transform active:scale-95 ${
                  chrome.aiPanelOpen ? "border-sky-300/60" : ""
                }`}
              >
                <AvaHalo size={34} dark state={chrome.aiPanelOpen ? "listening" : "idle"} />
              </span>
            </button>
          ) : null}
          {mobileTabs.right.map((item) => renderMobileNavLink(item))}
        </div>
      </nav>

      {mobileMoreOpen ? (
        <div
          className="fixed inset-0 z-[110] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Account and settings"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close menu"
            onClick={() => setMobileMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[min(85vh,32rem)] overflow-y-auto rounded-t-2xl border border-white/15 bg-[linear-gradient(165deg,#051e36_0%,#0c5290_48%,#1a8fd4_100%)] pb-[calc(env(safe-area-inset-bottom)+3.5rem)] pt-2 text-white shadow-xl">
            <div className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-white/25" />
            <div className="flex items-center gap-3 border-b border-white/15 px-4 py-3">
              {avatarImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarImageUrl}
                  alt=""
                  className="h-11 w-11 rounded-full object-cover ring-2 ring-white/30"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-sm font-semibold text-white ring-2 ring-white/30">
                  {profileInitialsFromName(avatarLabel)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold">
                  {profileLoading ? "Loading..." : avatarLabel}
                </p>
              </div>
            </div>
            {showAdminSection ? (
              <div className="px-4 pb-3 pt-3">
                {adminNavExpanded ? (
                  <div>
                    <AdminNavHeader
                      expanded
                      collapsed={false}
                      onToggle={toggleAdminNav}
                      onGoToHub={() => {
                        goToAdminHub();
                        closeMobileSheets();
                      }}
                    />
                    <ul className="space-y-0.5">
                      {adminSectionNavItems.map((item) => {
                        const active = adminSectionNavItemActive(pathname, item);
                        const Icon = item.icon;
                        return (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              onClick={closeMobileSheets}
                              className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] ${
                                active
                                  ? SIDEBAR_NAV_ACTIVE
                                  : "text-slate-100/90 hover:bg-white/10"
                              }`}
                            >
                              <Icon className="h-5 w-5 shrink-0 opacity-95" />
                              <span className="min-w-0 flex-1">{item.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <AdminNavHeader
                    expanded={false}
                    collapsed={false}
                    onToggle={toggleAdminNav}
                    onGoToHub={() => {
                      goToAdminHub();
                      closeMobileSheets();
                    }}
                  />
                )}
              </div>
            ) : null}
            {/* Search and Keep Clients live here on phones: the bar holds two tabs each side of Ava. */}
            <ul className="space-y-0.5 border-t border-white/15 px-4 py-3">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    closeMobileSheets();
                    openSearchOverlay();
                  }}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[0.9375rem] text-slate-100/90 hover:bg-white/10"
                >
                  <Search className="h-5 w-5 shrink-0 opacity-95" />
                  <span className="min-w-0 flex-1">Search</span>
                </button>
              </li>
              {mobileTabs.sheet.map((item) => {
                const href = resolveToolsHref(item);
                const Icon = item.icon;
                const locked = navItemLocked(item.requiredFeature);
                return (
                  <li key={item.toolsHub ?? item.href}>
                    <Link
                      href={href}
                      onClick={() => {
                        markPending(href);
                        closeMobileSheets();
                      }}
                      className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] ${
                        isToolsNavActive(item)
                          ? SIDEBAR_NAV_ACTIVE
                          : "text-slate-100/90 hover:bg-white/10"
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0 opacity-95" />
                      <span className="min-w-0 flex-1">{item.label}</span>
                      {locked ? (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-sky-200/60" aria-label="Upgrade to unlock" />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-white/15 px-4 py-3">
              {showJoinPremiumPromo ? (
                <MembershipSidebarPromo
                  active={membershipPageActive}
                  onNavigate={closeMobileSheets}
                  className="mb-1"
                />
              ) : null}
              {showMembershipNav ? (
                <Link
                  href="/coach/membership"
                  onClick={closeMobileSheets}
                  className={`mb-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] ${
                    membershipPageActive
                      ? SIDEBAR_NAV_ACTIVE
                      : "text-slate-100/90 hover:bg-white/10"
                  }`}
                >
                  <CreditCard className="h-5 w-5 shrink-0 opacity-95" />
                  Membership
                </Link>
              ) : null}
              <p className="mb-1 mt-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-200/55">
                Settings
              </p>
              <Link
                href={supportHref}
                aria-label={supportAriaLabel}
                onClick={closeMobileSheets}
                className={`mb-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] ${
                  supportActive
                    ? SIDEBAR_NAV_ACTIVE
                    : "text-slate-100/90 hover:bg-white/10"
                }`}
              >
                <CircleHelp className="h-5 w-5 shrink-0 opacity-95" />
                <span className="min-w-0 flex-1">Support</span>
                {renderSupportBadge()}
              </Link>
              <Link
                href={settingsHref}
                onClick={closeMobileSheets}
                className={`mb-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] ${
                  settingsActive
                    ? SIDEBAR_NAV_ACTIVE
                    : "text-slate-100/90 hover:bg-white/10"
                }`}
              >
                <Settings className="h-5 w-5 shrink-0 opacity-95" />
                Settings
              </Link>
              {billingHref ? (
                <Link
                  href={billingHref}
                  onClick={closeMobileSheets}
                  className="mb-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] text-slate-100/90 hover:bg-white/10"
                >
                  <CreditCard className="h-5 w-5 shrink-0 opacity-95" />
                  Billing
                </Link>
              ) : null}
              {showGetApp ? (
                <button
                  type="button"
                  onClick={() => {
                    closeMobileSheets();
                    setGetAppOpen(true);
                  }}
                  className="mb-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[0.9375rem] text-slate-100/90 hover:bg-white/10"
                >
                  <Smartphone className="h-5 w-5 shrink-0 opacity-95" />
                  Get the app
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  closeMobileSheets();
                  void onSignOut?.();
                }}
                disabled={signingOut}
                className="mt-1 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[0.9375rem] text-slate-100/90 hover:bg-white/10 disabled:opacity-60"
              >
                <LogOut className="h-5 w-5 shrink-0 opacity-95" />
                {signingOut ? "Signing out..." : "Log out"}
              </button>
              <UseAsMenu
                layout="inline"
                isAdmin={profile?.role === "admin"}
                onAction={closeMobileSheets}
              />
            </div>
          </div>
        </div>
      ) : null}
      <GetAppModal open={getAppOpen} onClose={() => setGetAppOpen(false)} />
    </>
  );
}
