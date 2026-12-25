"use client";

import { useEffect, useState } from "react";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import { fieldClass } from "@/components/ui/Field";
import { salesNavLeadListId, salesNavLeadListUrl } from "@/lib/salesNavigator/classifySalesNavUrl";
import type { SalesNavLeadList } from "@/lib/salesNavigator/leadLists";

/** Pick one of the lead lists saved in Sales Navigator. Shows nothing when there are none to pick. */
export function SalesNavLeadListPicker({
  selectedUrl,
  onUse,
  onReady,
}: {
  selectedUrl: string;
  onUse: (url: string) => void;
  /** Their LinkedIn can open lead lists, so a pasted list link works too. */
  onReady: () => void;
}) {
  const [lists, setLists] = useState<SalesNavLeadList[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const headers = await getCoachAuthHeaders();
      if (!headers) return;
      const res = await fetch("/api/coach/sales-nav-import/lead-lists", { headers }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { lists?: SalesNavLeadList[] | null } | null;
      if (cancelled || !body?.lists) return;
      setLists(body.lists);
      onReady();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per open
  }, []);

  if (!lists.length) return null;
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-slate-900">Your lead lists in Sales Navigator</span>
      <select
        value={salesNavLeadListId(selectedUrl) ?? ""}
        onChange={(e) => onUse(e.target.value ? salesNavLeadListUrl(e.target.value) : "")}
        className={fieldClass("select", "normal", "mt-1.5")}
      >
        <option value="">Pick a list</option>
        {lists.map((list) => (
          <option key={list.id} value={list.id}>
            {list.name}
            {list.count == null ? "" : ` (${list.count.toLocaleString("en-GB")})`}
          </option>
        ))}
      </select>
    </label>
  );
}
