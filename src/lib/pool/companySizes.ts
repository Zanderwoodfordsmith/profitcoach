import type { SalesNavImportProgressView } from "@/lib/salesNavigator/activeImportView";

/** The import that reads connections again for their company size. Its name is how we find it. */
export const SIZE_IMPORT_NAME = "Company sizes for connections";

/** Days before they can look again. Sizes hardly change, and LinkedIn limits how many people we read. */
export const SIZE_LOOK_AGAIN_DAYS = 7;

export type SizeLookup = {
  running: SalesNavImportProgressView | null;
  /** The last one that ended. */
  last: { at: string; result: "done" | "stopped" | "no_sales_nav" } | null;
};

/** When they can look again, or null when they can now. One that broke can be tried again straight away. */
export function lookAgainFrom(last: SizeLookup["last"], now = Date.now()): Date | null {
  if (last?.result !== "done") return null;
  const from = Date.parse(last.at) + SIZE_LOOK_AGAIN_DAYS * 86_400_000;
  return from > now ? new Date(from) : null;
}

/** Where it's up to, in a line. */
export function sizeLookupProgress(view: SalesNavImportProgressView): string {
  if (view.waiting) return view.waitingFor ? `Starts when "${view.waitingFor}" has finished.` : "Starts when your other import has finished.";
  if (view.finalizing) return "Saving the sizes we found.";
  // "11-50 · 1–2 yrs" is one size split up: the size is enough.
  const band = view.segmentLabel?.split(" · ")[0]!.replace(/(\d)-(\d)/, "$1 to $2");
  const size = !band ? "" : band === "Self-employed" ? ": self-employed" : `: ${band} staff`;
  return `Looking up sizes${size} (${view.segmentIndex + 1} of ${view.segmentTotal}).`;
}
