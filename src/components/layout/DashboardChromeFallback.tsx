"use client";

import { useDashboardChrome } from "@/contexts/DashboardChromeContext";
import { DashboardChromeActions } from "./DashboardChromeActions";

const DEFAULT_BLEED =
  "-mx-4 px-4 md:-mx-8 md:px-8";

/**
 * Sticky chrome-only strip for routes that do not mount a StickyPageHeader.
 * Hidden once a header claims the chrome host (same paint frame via useLayoutEffect).
 */
export function DashboardChromeFallback({
  bleedInset = DEFAULT_BLEED,
}: {
  bleedInset?: string | false;
} = {}) {
  const chrome = useDashboardChrome();
  if (!chrome?.chromeEnabled || chrome.chromeHosted) return null;

  const bleed = typeof bleedInset === "string" ? bleedInset : "";

  return (
    <div
      className={`sticky top-0 z-30 border-b border-slate-200/90 bg-white shadow-sm ${bleed}`}
    >
      <div className="flex min-h-13 items-center justify-end">
        <DashboardChromeActions />
      </div>
    </div>
  );
}
