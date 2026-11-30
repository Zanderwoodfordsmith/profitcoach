"use client";

import {
  PoolImportPicker,
  useBlueprintStart,
  type PoolImportPreset,
} from "@/components/campaigns/PoolImportPicker";

/**
 * The start screen for an empty pool, or a new list the coach just named:
 * the greeting, then the ways to add people.
 */
export function PoolEmptyState({
  onPick,
  listName,
  onOpenAll,
}: {
  onPick: (preset: PoolImportPreset) => void;
  /** Set for a new, empty list. Searches started here fill it. */
  listName?: string;
  /** Back to All, to tick people already in the pool. */
  onOpenAll?: () => void;
}) {
  const start = useBlueprintStart();
  // Blank until loaded, so the greeting doesn't flash "Hi" first.
  const greeting =
    start === undefined ? " " : start.firstName ? `Hi, ${start.firstName}` : "Hi";

  return (
    <div className="mx-auto w-full max-w-4xl px-3 py-8 text-left sm:py-12">
      <div className="mb-10 text-center">
        <h2 className="text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
          {greeting}
        </h2>
        {listName ? (
          <p className="mx-auto mt-4 max-w-xl text-lg leading-snug text-slate-600">
            Your list{" "}
            <span className="font-semibold text-slate-900">{listName}</span> is
            ready. How do you want to fill it?
          </p>
        ) : (
          <p className="mx-auto mt-4 max-w-xl text-lg leading-snug text-slate-600">
            Let&apos;s fill your pool. It holds everyone you might reach out to.
            Pick a way to add your first people.
          </p>
        )}
      </div>

      <PoolImportPicker onPick={onPick} />

      {listName && onOpenAll ? (
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have the people?{" "}
          <button
            type="button"
            onClick={onOpenAll}
            className="font-semibold text-sky-700 hover:text-sky-800"
          >
            Open All
          </button>
          , tick them, then Add to list.
        </p>
      ) : (
        <p className="mt-6 text-center text-sm text-slate-500">
          Someone already in your pool stays one row, however many times you add
          them.
        </p>
      )}
    </div>
  );
}
