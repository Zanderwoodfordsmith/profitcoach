"use client";

import { CreditCard, Phone, type LucideIcon } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { JobIcon } from "@/components/admin/roadmap/roadmapIcons";

type Tab = "jobs" | "calls" | "payments";

const TABS: { key: Tab; label: string; icon: LucideIcon }[] = [
  { key: "jobs", label: "Jobs", icon: JobIcon },
  { key: "calls", label: "Calls", icon: Phone },
  { key: "payments", label: "Payments", icon: CreditCard },
];

/**
 * The coach's Jobs, Calls and Payments as tabs across Support's right-hand
 * column (16 Dec), Jobs first. Key it by chat so each chat opens on Jobs.
 */
export function SupportCoachTabs(panels: Record<Tab, ReactNode>) {
  const [tab, setTab] = useState<Tab>("jobs");
  return (
    <div>
      <div role="tablist" aria-label="This coach" className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
        {TABS.map(({ key, label, icon: Icon }, i) => (
          <Fragment key={key}>
            {i ? <span className="w-px shrink-0 self-stretch bg-slate-200" aria-hidden /> : null}
            <button
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-semibold transition ${
                tab === key ? "bg-sky-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{label}</span>
            </button>
          </Fragment>
        ))}
      </div>
      <div role="tabpanel" className="pt-3">
        {panels[tab]}
      </div>
    </div>
  );
}
