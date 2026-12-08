/** The Clients list while it loads: the same rows, greyed. */
export function ClientsListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading clients" className="-mx-4 -mb-6 min-h-[calc(100dvh-53px)] bg-white md:-mx-8">
      <div className="px-4 py-5 md:px-8">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
      </div>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
        <div key={row} className="flex items-center gap-3 border-t border-slate-100 px-4 py-2.5 md:px-8">
          <div className="size-9 animate-pulse rounded-full bg-slate-100" />
          <div className="h-4 w-44 animate-pulse rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}
