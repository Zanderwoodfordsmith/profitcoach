/**
 * Where each coach we're launching is overall (7 Dec), in the Blueprint's own
 * statuses. BCA sets Needs coach, Coach review or Later with a date; on that
 * day the coach comes back to BCA to do by itself. Anyone with nothing set
 * sorts itself: Sending once their Connect campaign is on with people in it,
 * otherwise BCA to do. There's no In progress: every launch is under way, so
 * it would split BCA's one list in two. Browser-safe.
 */

export type LaunchMove = "ours" | "coach" | "review" | "later";
export type LaunchGroupId = "ours" | "coach" | "review" | "later" | "sending" | "none";

export const LAUNCH_GROUPS: { id: LaunchGroupId; label: string; hint: string }[] = [
  { id: "ours", label: "BCA to do", hint: "Work through these from the top" },
  { id: "coach", label: "Needs coach", hint: "They have something to do or tell us first" },
  { id: "review", label: "Coach review", hint: "We've done our part, they're checking it" },
  { id: "later", label: "Later", hint: "Back to BCA to do on their date" },
  { id: "sending", label: "Sending", hint: "Their Connect campaign is on with people in it" },
  { id: "none", label: "Not on the launch list", hint: "Coaches we aren't launching" },
];

export type LaunchGroupInput = {
  launching: boolean;
  connect_live?: boolean;
  launch_move?: LaunchMove | null;
  launch_check_on?: string | null;
};

/** A day as YYYY-MM-DD, where the person is. */
export function dayString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Set to wait until a date. */
export function launchWaits(move: string | null | undefined): boolean {
  return move === "coach" || move === "review" || move === "later";
}

/** Their chase or back date has come. */
export function launchDue(c: LaunchGroupInput, today: string): boolean {
  return launchWaits(c.launch_move) && Boolean(c.launch_check_on) && c.launch_check_on! <= today;
}

export function launchGroup(c: LaunchGroupInput, today: string): LaunchGroupId {
  if (!c.launching) return "none";
  if (launchDue(c, today)) return "ours";
  if (c.launch_move) return c.launch_move;
  return c.connect_live ? "sending" : "ours";
}

/** Groups in order, keeping the order given inside each; in BCA to do, anyone whose date has come goes first. */
export function groupCoaches<T extends LaunchGroupInput>(list: T[], today: string): T[] {
  const rank = (c: T) => LAUNCH_GROUPS.findIndex((g) => g.id === launchGroup(c, today)) * 2 + (launchDue(c, today) ? 0 : 1);
  return list.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}

/**
 * The live line over BCA's note in Next step (7 Dec): what the app can see for
 * itself, worked out each time, so nobody types it and it can't go stale.
 * `sales_navigator` is null when we can't tell (LinkedIn isn't connected).
 * `toCheck` names the pages with Ava's work waiting; the To check column has the count.
 */
export function launchFacts(
  c: { launching: boolean; linkedin_connected: boolean; sales_navigator?: boolean | null; about_you_done_at?: string | null; connect_live?: boolean },
  toCheck: string[]
): string[] {
  if (!c.launching) return [];
  const facts: string[] = [];
  // Until there's work of Ava's to check or they're sending: they've done their part and are waiting on us.
  if (c.about_you_done_at && !c.connect_live && !toCheck.length) {
    facts.push(`About You done ${new Date(c.about_you_done_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}`);
  }
  if (!c.linkedin_connected) facts.push("LinkedIn not connected");
  else if (c.sales_navigator === false) facts.push("No Sales Navigator yet");
  if (toCheck.length) facts.push(`Check: ${toCheck.join(", ")}`);
  return facts;
}
