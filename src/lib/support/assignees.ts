import { COMMUNITY_MENTION_ALIAS_RECIPIENT_ID } from "@/lib/communityFormerStaff";

/** Default support assignee (Zander) until routing rules exist. */
export const DEFAULT_SUPPORT_ASSIGNEE_ID = COMMUNITY_MENTION_ALIAS_RECIPIENT_ID;

export type SupportAssignee = {
  id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url?: string | null;
  role?: string | null;
  phone?: string | null;
};

export function assigneeDisplayName(
  assignee: SupportAssignee | null | undefined
): string {
  if (!assignee) return "Unassigned";
  return (
    assignee.full_name?.trim() ||
    [assignee.first_name, assignee.last_name].filter(Boolean).join(" ").trim() ||
    "Team member"
  );
}

function assigneeNameHay(
  assignee: SupportAssignee | null | undefined
): string {
  if (!assignee) return "";
  return [
    assignee.full_name,
    assignee.first_name,
    assignee.last_name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Contractor admin profile — not a ticket assignee or reply author. */
export function isDeltaIqContractor(
  assignee: SupportAssignee | null | undefined
): boolean {
  const hay = assigneeNameHay(assignee);
  if (!hay) return false;
  return hay.includes("delta iq") || hay.replace(/\s/g, "").includes("deltaiq");
}

/**
 * Admins who work behind the scenes (11 Dec: Alex, fractional head of client
 * success; 16 Dec: contractors Jesse and Jay). They see everything but never
 * show to coaches: not a Support reply author, not in the member directory,
 * the Admins count or the @mention picker. Coaches only see Zander and Pam.
 */
const BEHIND_THE_SCENES_ADMIN_IDS = new Set<string>([
  "c5812f2c-8149-419d-9277-b9f65890b355", // Alex, alex@clientsuccess.solutions
  "efc0c2a3-2c89-45d2-99e9-544af18eb50e", // Jesse, contractor
  "5b781382-8406-4ec5-ab2a-c88454395a1b", // Jay, contractor
]);

/** Delta IQ contractor or a behind-the-scenes admin: never shown to coaches. */
export function isBehindTheScenesStaff(
  assignee: SupportAssignee | null | undefined
): boolean {
  if (!assignee) return false;
  return BEHIND_THE_SCENES_ADMIN_IDS.has(assignee.id) || isDeltaIqContractor(assignee);
}

/** Who tickets can be assigned to: Pam and Zander only (7 Dec), not every admin. */
export function isSupportAssignable(
  assignee: SupportAssignee | null | undefined
): boolean {
  return ["pam", "zander"].includes(assignee?.first_name?.trim().toLowerCase() ?? "");
}

/** Profiles that should appear as “send as” authors on support replies. */
export function isSupportMessageSender(
  assignee: SupportAssignee | null | undefined
): boolean {
  if (!assignee) return false;
  return !isBehindTheScenesStaff(assignee);
}

/** Admin queue: who the ticket is for (assignee or @mention). */
export type SupportAssigneeFilter = "zander" | "pam" | "anyone";

/**
 * Admin queue: everything not done ("open"), one status, or everything.
 * "bca_todo" is the stored "open" status, renamed so it can't clash.
 */
export type SupportStatusFilter =
  | "open"
  | "all"
  | "bca_todo"
  | "in_progress"
  | "waiting_reply"
  | "review"
  | "resolved";
