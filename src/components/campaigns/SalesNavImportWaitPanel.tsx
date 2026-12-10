"use client";

import { ArrowUpRight, UserSearch } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import {
  salesNavImportBarPercent,
  type SalesNavImportProgressView,
} from "@/lib/salesNavigator/activeImportView";

type Props = {
  listName: string;
  view: SalesNavImportProgressView;
};

function prettyBand(label: string): string {
  return label.replace(/(\d)-(\d)/g, "$1–$2");
}

function bandPhrase(label: string | null): string | null {
  if (!label) return null;
  const pretty = prettyBand(label);
  if (pretty.includes("·")) return pretty;
  return `Company size ${pretty}`;
}

function statusLine(view: SalesNavImportProgressView): string {
  if (view.waiting) {
    return view.waitingFor ? `Waiting for ${view.waitingFor} to finish` : "Waiting for another import to finish";
  }
  const found = view.progressCount.toLocaleString();
  if (view.finalizing) {
    return `Saving ${found} ${view.progressCount === 1 ? "person" : "people"} into this list`;
  }
  const band = bandPhrase(view.segmentLabel);
  const place =
    view.segmentTotal > 1
      ? `${view.segmentIndex + 1} of ${view.segmentTotal}`
      : null;
  if (band && view.segmentTotalCount && view.segmentTotalCount > 0) {
    const count = `${view.segmentScraped.toLocaleString()} of ${view.segmentTotalCount.toLocaleString()}`;
    return place ? `${band} (${place}), ${count}` : `${band}, ${count}`;
  }
  if (band && place) return `${band} (${place}), ${found} people found`;
  if (band) return `${band}, ${found} people found`;
  return `${found} ${view.progressCount === 1 ? "person" : "people"} found`;
}

function detailLine(view: SalesNavImportProgressView): string {
  if (view.waiting) return "It starts by itself. You can leave this page.";
  if (view.finalizing) {
    return "They show up here as soon as the save finishes.";
  }
  const next = view.upcomingLabels.map(prettyBand);
  const tail =
    "People show up in this list when the import finishes. You can leave this page.";
  if (next.length === 0) return tail;
  if (next.length === 1) return `Next: ${next[0]}. ${tail}`;
  const last = next[next.length - 1];
  const rest = next.slice(0, -1).join(", ");
  return `Next: ${rest}, then ${last}. ${tail}`;
}

/** A Sales Navigator import filling a list: centred, like the list's start screen. */
export function SalesNavImportWaitPanel({ listName, view }: Props) {
  const pct = salesNavImportBarPercent(view);
  const status = statusLine(view);
  const search = view.name && view.name !== listName ? view.name : null;

  return (
    <div className="mx-auto w-full max-w-xl py-6 text-center sm:py-10">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#0c5290]">
        <UserSearch className="h-6 w-6" strokeWidth={2.25} aria-hidden />
      </span>
      <h2 className="mt-5 text-3xl font-semibold tracking-tight text-balance text-slate-950 sm:text-4xl">
        {listName}
      </h2>
      <p className="mx-auto mt-3 max-w-md text-lg leading-snug text-slate-600">
        {view.waiting ? "These people are next in line." : "We\u2019re bringing these people in from Sales Navigator."}
        {search ? <span className="block text-base text-slate-500">{search}</span> : null}
      </p>

      {view.waiting ? null : (
      <div
        className="mx-auto mt-8 h-3 max-w-md overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
        aria-label={status}
      >
        {pct == null ? (
          <div className="h-full w-1/3 animate-pulse rounded-full bg-[#0c5290]" />
        ) : (
          <div
            className="h-full rounded-full bg-[#0c5290] transition-[width] duration-700 ease-out"
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      )}
      <p className="mt-3 text-base font-semibold tabular-nums text-slate-900" aria-live="polite">
        {status}
      </p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-slate-600">
        {detailLine(view)}
      </p>

      {view.searchUrl ? (
        <div className="mt-8 flex justify-center">
          <a
            href={view.searchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("second")}
          >
            See the search in Sales Navigator
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
        </div>
      ) : null}
    </div>
  );
}
