"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import type React from "react";
import { ProfileTimezoneSelect } from "@/components/settings/ProfileTimezoneSelect";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { fieldClass } from "@/components/ui/Field";

const inputClass = fieldClass("input", "small");

const textareaClass = fieldClass("textarea", "small", "resize-y");

export function ProfileSectionCard({
  title,
  description,
  action,
  children,
}: {
  title?: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={cardClass("plain", "overflow-hidden")}>
      {title ? (
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            {description ? (
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className="px-5 py-3">{children}</div>
    </section>
  );
}

export function ProfileFieldRow({
  label,
  htmlFor,
  hint,
  children,
  alignTop = false,
  last = false,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  alignTop?: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={`grid grid-cols-1 gap-1 py-2 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-x-4 sm:gap-y-0 ${
        last ? "" : "border-b border-slate-50"
      }`}
    >
      <label
        htmlFor={htmlFor}
        className={`text-xs font-medium text-slate-500 ${alignTop ? "sm:pt-1.5" : "sm:pt-2"}`}
      >
        {label}
      </label>
      <div className="min-w-0">
        {children}
        {hint ? (
          <p className="mt-1 text-caption leading-relaxed text-slate-500">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

export function ProfileMinimalInput({
  id,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
}) {
  return (
    <input
      id={id}
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      autoComplete={autoComplete}
      disabled={disabled}
      className={inputClass}
    />
  );
}

export function ProfileMinimalTextarea({
  id,
  value,
  onChange,
  rows = 3,
  placeholder,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  rows?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <textarea
      id={id}
      rows={rows}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      className={textareaClass}
    />
  );
}

export function ProfileMinimalSelect({
  id,
  value,
  onChange,
  disabled,
  children,
}: {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={onChange}
      className={fieldClass("select", "small", "cursor-pointer disabled:cursor-not-allowed")}
    >
      {children}
    </select>
  );
}

/** @deprecated Use ProfileSectionCard */
export function ProfileDirectoryCard({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProfileSectionCard
      title="Profit Coach Directory"
      description="How you appear on the public coach directory listing and profile page."
    >
      {children}
    </ProfileSectionCard>
  );
}

export function ProfileIdentityCard({
  avatar,
  firstName,
  lastName,
  businessName,
  location,
  onFirstNameChange,
  onLastNameChange,
  onBusinessNameChange,
  onLocationChange,
  timezoneIana,
  onTimezoneSaved,
  impersonatingCoachId,
  hasMapPin,
  onChangeMapPin,
  onClearMapPin,
  locationGeocodedManual,
  bio,
  onBioChange,
  footer,
  account,
}: {
  avatar: React.ReactNode;
  firstName: string;
  lastName: string;
  businessName: string;
  location: string;
  onFirstNameChange: (value: string) => void;
  onLastNameChange: (value: string) => void;
  onBusinessNameChange: (value: string) => void;
  onLocationChange: (value: string) => void;
  timezoneIana: string | null;
  onTimezoneSaved: () => void;
  impersonatingCoachId?: string | null;
  hasMapPin?: boolean;
  onChangeMapPin?: () => void;
  onClearMapPin?: () => void;
  locationGeocodedManual?: boolean;
  /** Community bio, shown under the name. */
  bio: string;
  onBioChange: (value: string) => void;
  /** Shown under the name block, e.g. LinkedIn. */
  footer?: React.ReactNode;
  /** Its own section at the bottom of the box: email, mobile, password. */
  account?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);

  const displayName =
    [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") ||
    "Your name";
  const business = businessName.trim();
  const loc = location.trim();

  return (
    <ProfileSectionCard>
      <div className="flex items-start gap-5 py-1">
        {avatar}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            {editing ? (
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <ProfileMinimalInput
                  id="first_name"
                  value={firstName}
                  onChange={(e) => onFirstNameChange(e.target.value)}
                  placeholder="First name"
                  autoComplete="given-name"
                />
                <ProfileMinimalInput
                  id="last_name"
                  value={lastName}
                  onChange={(e) => onLastNameChange(e.target.value)}
                  placeholder="Last name"
                  autoComplete="family-name"
                />
              </div>
            ) : (
              <div className="min-w-0">
                <h2 className="truncate text-xl font-semibold text-slate-900">
                  {displayName}
                </h2>
                {business ? (
                  <p className="truncate text-sm text-slate-600">{business}</p>
                ) : null}
                {loc ? (
                  <p className="truncate text-sm text-slate-500">
                    <span aria-hidden>📍 </span>
                    {loc}
                  </p>
                ) : null}
                <ProfileTimezoneSelect
                  timezoneIana={timezoneIana}
                  onTimezoneSaved={onTimezoneSaved}
                  impersonatingCoachId={impersonatingCoachId}
                  editing={false}
                />
                {bio.trim() ? (
                  <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                    {bio.trim()}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">No bio yet.</p>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setEditing((open) => !open)}
              className={buttonClass("second", "small", "shrink-0")}
            >
              <Pencil className="h-3 w-3" aria-hidden />
              {editing ? "Done" : "Edit"}
            </button>
          </div>

          {editing ? (
            <div className="mt-2 space-y-2">
              <ProfileMinimalInput
                id="business_name"
                value={businessName}
                onChange={(e) => onBusinessNameChange(e.target.value)}
                placeholder="Business name"
                autoComplete="organization"
              />
              <ProfileMinimalInput
                id="location"
                value={location}
                onChange={(e) => onLocationChange(e.target.value)}
                placeholder="City, region, country"
                autoComplete="address-level2"
              />
              <ProfileMinimalTextarea
                id="community_bio"
                rows={4}
                value={bio}
                onChange={(e) => onBioChange(e.target.value)}
                placeholder="A short bio. Shown in the community and on the members map."
              />
              {onChangeMapPin ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption">
                  <button
                    type="button"
                    onClick={onChangeMapPin}
                    className="font-medium text-sky-700 hover:text-sky-900 hover:underline"
                  >
                    Change map pin
                  </button>
                  {hasMapPin && onClearMapPin ? (
                    <button
                      type="button"
                      onClick={onClearMapPin}
                      className="text-slate-500 hover:text-rose-600 hover:underline"
                    >
                      Remove map pin
                    </button>
                  ) : null}
                </div>
              ) : null}
              {locationGeocodedManual ? (
                <p className="text-caption text-slate-500">
                  Pin placed manually — editing the text won&apos;t move it until
                  you remove it or pick a new spot.
                </p>
              ) : null}
              <div>
                <p className="mb-1 text-caption font-medium text-slate-400">
                  Timezone
                </p>
                <ProfileTimezoneSelect
                  timezoneIana={timezoneIana}
                  onTimezoneSaved={onTimezoneSaved}
                  impersonatingCoachId={impersonatingCoachId}
                  editing
                />
              </div>
            </div>
          ) : null}
          {footer ? <div className="mt-3">{footer}</div> : null}
        </div>
      </div>
      {account ? (
        <div className="-mx-5 mt-4 border-t border-slate-100 px-5 pt-3">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Account</h3>
          {account}
        </div>
      ) : null}
    </ProfileSectionCard>
  );
}
