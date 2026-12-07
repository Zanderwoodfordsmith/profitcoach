"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Its own chunk, so the public pages don't load Ava.
const AvaSessionProvider = dynamic(() => import("./useAvaSession").then((m) => m.AvaSessionProvider));

/**
 * One Ava above the admin and coach sections (job 342, 7 Dec): BCA goes from
 * Launch Jobs into a coach's real campaign and back, and her chat, a reply
 * still coming and the microphone carry on.
 */
export function AvaSessionHost({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  return /^\/(admin|coach)(\/|$)/.test(pathname) ? <AvaSessionProvider>{children}</AvaSessionProvider> : <>{children}</>;
}
