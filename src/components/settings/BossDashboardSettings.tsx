"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DashboardPageSection,
  PageHeaderUnderlineTabs,
  StickyPageHeader,
} from "@/components/layout";
import { AccountEmailPasswordFields } from "@/components/settings/AccountEmailPasswordFields";
import { AccountPhoneRow } from "@/components/settings/AccountPhoneRow";
import { LinkedInMark } from "@/components/icons/LinkedInMark";
import { BillingSettingsTab } from "@/components/settings/BillingSettingsTab";
import { IntegrationsSettingsTab } from "@/components/settings/IntegrationsSettingsTab";
import { AvaReplyAlertsCard } from "@/components/settings/AvaReplyAlertsCard";
import { EmailSignatureCard } from "@/components/settings/EmailSignatureCard";
import { senderName } from "@/lib/email/emailSignature";
import { AddToPhoneCard } from "@/components/settings/AddToPhoneCard";
import { ProfileAvatarPicker } from "@/components/settings/ProfileAvatarPicker";
import {
  ProfileIdentityCard,
  ProfileSectionCard,
} from "@/components/settings/ProfileFormLayout";
import { ProfileVoiceCard } from "@/components/settings/ProfileVoiceCard";
import { MapLocationPickerModal } from "@/components/settings/MapLocationPickerModal";
import { MyLadderTab } from "@/components/compass/MyLadderTab";
import { notifyAcademyTrackedActionsChanged } from "@/lib/academy/trackedActionsEvents";
import { callsCalendarsHref } from "@/lib/booking/callsCalendarsPath";
import { supabaseClient } from "@/lib/supabaseClient";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { fetchProfileRole } from "@/lib/getClients/cachedProfileRole";
import { buttonClass } from "@/components/ui/Button";

type ProfileData = {
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  coach_business_name: string | null;
  avatar_url: string | null;
  linkedin_url: string | null;
  bio: string | null;
  community_bio: string | null;
  location: string | null;
  timezone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_geocoded_source?: string | null;
  coach_slug?: string | null;
  directory_listed?: boolean;
};

export type BossDashboardSettingsTabId = "profile" | "billing" | "ladder";

const SETTINGS_TAB_IDS: BossDashboardSettingsTabId[] = [
  "profile",
  "billing",
  "ladder",
];

function parseSettingsTab(
  raw: string | null,
  variant: BossDashboardSettingsProps["variant"]
): BossDashboardSettingsTabId | null {
  if (!raw) return null;
  // Legacy deep link — Integrations now lives on Profile.
  if (raw === "integrations") return "profile";
  // Legacy deep link — the directory page is now edited on the page itself.
  if (raw === "directory") return "profile";
  if (raw === "billing" && variant !== "coach") return null;
  if (SETTINGS_TAB_IDS.includes(raw as BossDashboardSettingsTabId)) {
    return raw as BossDashboardSettingsTabId;
  }
  return null;
}

export type BossDashboardSettingsProps = {
  variant: "coach" | "admin";
  /** Parent supplies tab when embedded in admin Account (no duplicate header). */
  embed?: { activeTab: BossDashboardSettingsTabId };
};

/** The profile fields that save on their own, in the shape the API takes. */
function profileFieldPayload(f: {
  firstName: string;
  lastName: string;
  businessName: string;
  communityBio: string;
  location: string;
}): Record<string, string | null> {
  return {
    first_name: f.firstName.trim() || null,
    last_name: f.lastName.trim() || null,
    coach_business_name: f.businessName.trim() || null,
    community_bio: f.communityBio.trim() || null,
    location: f.location.trim() || null,
  };
}

export function BossDashboardSettings({
  variant,
  embed,
}: BossDashboardSettingsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { impersonatingCoachId } = useImpersonation();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [communityBio, setCommunityBio] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<"success" | "error" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // What the server last holds for the auto-saved fields, so we only send changes.
  const savedFieldsRef = useRef<Record<string, string | null> | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [internalTab, setInternalTab] =
    useState<BossDashboardSettingsTabId>("profile");
  const activeTab = embed?.activeTab ?? internalTab;
  // A link to #integrations (a Support chat's "Open Integrations") scrolls to that card.
  useEffect(() => {
    if (embed || activeTab !== "profile" || window.location.hash !== "#integrations") return;
    const timer = window.setTimeout(
      () => document.getElementById("integrations")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      250
    );
    return () => window.clearTimeout(timer);
  }, [embed, activeTab, searchParams]);
  const [mapModalOpen, setMapModalOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) {
      router.replace("/login");
      return;
    }

    const roleBody = (await fetchProfileRole(session.user.id)) as {
      role?: string;
      error?: string;
    };
    if (!roleBody.role) {
      setError("Unable to load your profile.");
      setLoading(false);
      return;
    }
    if (
      variant === "coach" &&
      roleBody.role === "admin" &&
      !impersonatingCoachId
    ) {
      router.replace("/admin");
      return;
    }
    if (variant === "admin" && roleBody.role !== "admin") {
      router.replace("/coach");
      return;
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.access_token}`,
    };
    if (roleBody.role === "admin" && impersonatingCoachId) {
      headers["x-impersonate-coach-id"] = impersonatingCoachId;
    }

    const res = await fetch("/api/coach/profile", { headers });
    if (!res.ok) {
      setError("Could not load profile.");
      setLoading(false);
      return;
    }
    const data = (await res.json()) as ProfileData;
    setProfile(data);
    setFirstName(data.first_name ?? "");
    setLastName(data.last_name ?? "");
    setBusinessName(data.coach_business_name ?? "");
    setCommunityBio(data.community_bio ?? data.bio ?? "");
    setLocation(data.location ?? "");
    savedFieldsRef.current = profileFieldPayload({
      firstName: data.first_name ?? "",
      lastName: data.last_name ?? "",
      businessName: data.coach_business_name ?? "",
      communityBio: data.community_bio ?? data.bio ?? "",
      location: data.location ?? "",
    });

    setLoading(false);
  }, [router, impersonatingCoachId, variant]);

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "workspace") {
      if (variant === "admin") {
        router.replace("/admin/message-generator?tab=brain");
      }
      return;
    }
    if (tab === "calendar") {
      router.replace(callsCalendarsHref(variant === "admin"));
      return;
    }
    if (tab === "funnel" || tab === "get-clients") {
      router.replace(
        variant === "admin"
          ? "/admin/lead-magnets"
          : "/coach/lead-magnets"
      );
      return;
    }
    if (tab === "integrations" && !embed) {
      const connected = searchParams.get("connected");
      const qs = new URLSearchParams({ tab: "profile" });
      if (connected) qs.set("connected", connected);
      const base =
        variant === "admin" ? "/admin/account" : "/coach/settings";
      // Lands on the Integrations card (a Support chat's "Open Integrations" comes here).
      router.replace(`${base}?${qs.toString()}#integrations`);
      return;
    }
    const parsed = parseSettingsTab(tab, variant);
    if (parsed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- keep Settings tab in sync with ?tab=
      setInternalTab(parsed);
    }
  }, [embed, router, variant, searchParams]);

  const selectTab = useCallback(
    (tab: BossDashboardSettingsTabId) => {
      setInternalTab(tab);
      if (embed) return;
      const href =
        variant === "admin"
          ? `/admin/account?tab=${tab}`
          : `/coach/settings?tab=${tab}`;
      router.replace(href);
    },
    [embed, router, variant]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data bootstrap after async profile-role + coach profile fetches
    void loadProfile();
  }, [loadProfile]);

  const saveProfileFields = useCallback(
    async (changes: Record<string, string | null>) => {
      setSaveMessage(null);
      setSaveError(null);
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session?.access_token) return;

      const headers: Record<string, string> = {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      };
      if (impersonatingCoachId) {
        headers["x-impersonate-coach-id"] = impersonatingCoachId;
      }

      setSaving(true);
      const res = await fetch("/api/coach/profile", {
        method: "PATCH",
        headers,
        body: JSON.stringify(changes),
      }).catch(() => null);
      const body = (await res?.json().catch(() => ({}))) as
        | { error?: string }
        | undefined;
      setSaving(false);
      if (res?.ok) {
        savedFieldsRef.current = { ...savedFieldsRef.current, ...changes };
        setSaveMessage("success");
        notifyAcademyTrackedActionsChanged();
      } else {
        setSaveMessage("error");
        setSaveError(body?.error ?? "Could not save. Check your connection.");
      }
    },
    [impersonatingCoachId]
  );

  // Save on its own a moment after typing stops. Only changed fields are sent.
  useEffect(() => {
    const saved = savedFieldsRef.current;
    if (!saved) return;
    const current = profileFieldPayload({
      firstName,
      lastName,
      businessName,
      communityBio,
      location,
    });
    const changes: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(current)) {
      if (saved[key] !== value) changes[key] = value;
    }
    if (Object.keys(changes).length === 0) return;
    const timer = window.setTimeout(() => {
      void saveProfileFields(changes);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    firstName,
    lastName,
    businessName,
    communityBio,
    location,
    saveProfileFields,
  ]);

  async function persistMapPin(lat: number, lng: number) {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) {
      throw new Error("Not signed in.");
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    };
    if (impersonatingCoachId) {
      headers["x-impersonate-coach-id"] = impersonatingCoachId;
    }
    const res = await fetch("/api/coach/profile", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ map_latitude: lat, map_longitude: lng }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(body.error ?? "Could not save map pin.");
    }
    notifyAcademyTrackedActionsChanged();
    await loadProfile();
  }

  async function clearMapPin() {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) return;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    };
    if (impersonatingCoachId) {
      headers["x-impersonate-coach-id"] = impersonatingCoachId;
    }
    const res = await fetch("/api/coach/profile", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ clear_map_pin: true }),
    });
    if (res.ok) {
      notifyAcademyTrackedActionsChanged();
      void loadProfile();
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarError(null);
    setUploadingAvatar(true);

    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) {
      setAvatarError("Not signed in.");
      setUploadingAvatar(false);
      return;
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.access_token}`,
    };
    if (impersonatingCoachId) {
      headers["x-impersonate-coach-id"] = impersonatingCoachId;
    }

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/coach/avatar", {
      method: "POST",
      headers,
      body: formData,
    });

    setUploadingAvatar(false);
    if (res.ok) {
      const body = (await res.json()) as { avatar_url?: string };
      setProfile((prev) =>
        prev ? { ...prev, avatar_url: body.avatar_url ?? null } : null
      );
    } else {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setAvatarError(body.error ?? "Upload failed.");
    }
    e.target.value = "";
  }

  async function handleRemoveAvatar() {
    setAvatarError(null);
    setRemovingAvatar(true);
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (!session?.access_token) {
      setAvatarError("Not signed in.");
      setRemovingAvatar(false);
      return;
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.access_token}`,
    };
    if (impersonatingCoachId) {
      headers["x-impersonate-coach-id"] = impersonatingCoachId;
    }
    const res = await fetch("/api/coach/avatar", { method: "DELETE", headers });
    setRemovingAvatar(false);
    if (res.ok) {
      setProfile((prev) =>
        prev ? { ...prev, avatar_url: null } : null
      );
    } else {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setAvatarError(body.error ?? "Could not remove avatar.");
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-600">Loading…</p>;
  }
  if (error) {
    return <p className="text-sm text-rose-600">{error}</p>;
  }
  if (!profile) {
    return null;
  }

  const hasMapPin =
    profile.latitude != null &&
    profile.longitude != null &&
    Number.isFinite(profile.latitude) &&
    Number.isFinite(profile.longitude);

  const tabDefs: { id: BossDashboardSettingsTabId; label: string }[] = [
    { id: "profile", label: "Profile" },
    ...(variant === "coach"
      ? [{ id: "billing" as const, label: "Billing" }]
      : []),
    { id: "ladder", label: "My Ladder" },
  ];

  const directorySlug = profile.coach_slug?.trim() || null;

  const saveStatus =
    activeTab !== "profile" ? null : saving ? (
      <span className="text-sm text-slate-500">Saving…</span>
    ) : saveMessage === "success" ? (
      <span className="text-sm text-green-700">Saved</span>
    ) : saveMessage === "error" && saveError ? (
      <span className="text-sm text-rose-600">{saveError}</span>
    ) : null;

  const settingsHeader = (
    <StickyPageHeader
      title="Settings"
      description="Profile, billing, and ladder."
      actions={saveStatus}
      tabs={
        <PageHeaderUnderlineTabs
          ariaLabel="Settings sections"
          items={tabDefs.map((tab) => ({
            kind: "button" as const,
            id: tab.id,
            label: tab.label,
            active: activeTab === tab.id,
            onClick: () => selectTab(tab.id),
          }))}
        />
      }
    />
  );

  const settingsBody = (
    <>
      {activeTab === "profile" ? (
        <div
          className={
            variant === "coach"
              ? "flex w-full min-w-0 flex-col gap-6 lg:flex-row lg:items-start lg:justify-start lg:gap-10"
              : "w-full max-w-2xl"
          }
        >
          <form
            onSubmit={(e) => e.preventDefault()}
            className={
              variant === "coach"
                ? "mx-auto flex w-full min-w-0 max-w-[40.8rem] flex-col gap-4 pt-3 lg:mx-0 lg:pt-3.5"
                : "flex w-full min-w-0 flex-col gap-4"
            }
          >
        <ProfileIdentityCard
          firstName={firstName}
          lastName={lastName}
          businessName={businessName}
          location={location}
          onFirstNameChange={setFirstName}
          onLastNameChange={setLastName}
          onBusinessNameChange={setBusinessName}
          onLocationChange={setLocation}
          timezoneIana={profile.timezone ?? null}
          onTimezoneSaved={() => void loadProfile()}
          impersonatingCoachId={impersonatingCoachId}
          hasMapPin={hasMapPin}
          onChangeMapPin={() => setMapModalOpen(true)}
          onClearMapPin={() => void clearMapPin()}
          locationGeocodedManual={
            profile.location_geocoded_source === "manual"
          }
          bio={communityBio}
          onBioChange={setCommunityBio}
          footer={
            <div className="space-y-1">
              <AccountPhoneRow impersonatingCoachId={impersonatingCoachId} />
              {profile.linkedin_url ? (
                <a
                  href={profile.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex min-w-0 max-w-full items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
                  title="From your connected LinkedIn"
                >
                  <LinkedInMark className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#0A66C2]" />
                  <span className="truncate">
                    {profile.linkedin_url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                  </span>
                </a>
              ) : variant === "coach" ? (
                <a
                  href="#integrations"
                  className="group flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-700"
                >
                  <LinkedInMark className="h-3.5 w-3.5 shrink-0 group-hover:text-[#0A66C2]" />
                  Connect LinkedIn
                </a>
              ) : null}
            </div>
          }
          account={
            <AccountEmailPasswordFields
              impersonatingCoachId={impersonatingCoachId}
              layout="minimal"
              className="max-w-none"
            />
          }
          avatar={
            <ProfileAvatarPicker
              avatarUrl={profile.avatar_url}
              firstName={firstName}
              lastName={lastName}
              fullName={profile.full_name}
              uploading={uploadingAvatar}
              error={avatarError}
              onFileSelected={handleAvatarChange}
              onRemoveAvatar={handleRemoveAvatar}
              removing={removingAvatar}
              compact
            />
          }
        />

        <EmailSignatureCard
          name={senderName({ first_name: firstName, last_name: lastName, full_name: profile.full_name })}
          avatarUrl={profile.avatar_url}
        />

        {/* Admin-only until coaches get voice cloning. Hidden on member Profile, including impersonation. */}
        {variant === "admin" && !impersonatingCoachId ? (
          <ProfileVoiceCard
            impersonatingCoachId={impersonatingCoachId}
            profileRevision={`${firstName}|${lastName}|${location}|${profile.full_name ?? ""}`}
          />
        ) : null}

        {directorySlug ? (
          <ProfileSectionCard
            title="Directory page"
            description="What business owners see when they find you. You change it on the page itself."
            action={
              <Link
                href={`/directory/${encodeURIComponent(directorySlug)}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClass("second", "small")}
              >
                Edit your page
              </Link>
            }
          >
            <p className="flex items-center gap-2 py-1 text-sm text-slate-600">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  profile.directory_listed ? "bg-emerald-500" : "bg-slate-300"
                }`}
                aria-hidden
              />
              {profile.directory_listed
                ? "Shown in the directory"
                : "Hidden. Only you can see it."}
            </p>
          </ProfileSectionCard>
        ) : null}

        {embed ? saveStatus : null}
          </form>
          {variant === "coach" ? (
            <aside className="w-full shrink-0 space-y-4 pt-3 lg:w-[22rem] lg:sticky lg:top-4 lg:self-start lg:pt-3.5">
              <AddToPhoneCard />
              <div id="integrations" className="scroll-mt-24">
                <IntegrationsSettingsTab />
              </div>
              <AvaReplyAlertsCard />
            </aside>
          ) : null}
        </div>
      ) : null}

      {activeTab === "billing" && variant === "coach" ? (
        <BillingSettingsTab />
      ) : null}

      {activeTab === "ladder" ? <MyLadderTab /> : null}

      <MapLocationPickerModal
        open={mapModalOpen}
        initialLatitude={profile.latitude ?? null}
        initialLongitude={profile.longitude ?? null}
        onClose={() => setMapModalOpen(false)}
        onSave={persistMapPin}
      />
    </>
  );

  if (embed) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-6">{settingsBody}</div>
    );
  }

  const wideTab =
    activeTab === "ladder" ||
    (activeTab === "profile" && variant === "coach");

  return (
    <DashboardPageSection
      gapClass="gap-6"
      header={settingsHeader}
      contentMaxWidthClass={wideTab ? "max-w-6xl" : "max-w-4xl"}
      contentClassName={
        wideTab || activeTab === "profile" ? "!mx-0 mr-auto w-full" : ""
      }
    >
      {settingsBody}
    </DashboardPageSection>
  );
}
