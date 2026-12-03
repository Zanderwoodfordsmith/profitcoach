/**
 * "Other BCA coaches" icon after a person's name (Prospects, Pool).
 * A person counts when they are a LinkedIn connection of another BCA coach.
 * The synced LinkedIn chats add when that coach last messaged them and
 * whether they replied.
 */

export type OtherCoachContact = {
  /** Other BCA coaches this person is connected to on LinkedIn. */
  coaches: number;
  /** Latest message in any of those coaches' chats with them. */
  lastMessageAt: string | null;
  /** They have written back to one of those coaches. */
  replied: boolean;
  /** Admins only: the other coaches' names. */
  names?: string[];
};

export type OtherCoachLevel = "connected" | "messaged" | "talking";

const RECENT_MS = 90 * 24 * 60 * 60 * 1000;

export function otherCoachLevel(c: OtherCoachContact): OtherCoachLevel {
  if (c.replied) return "talking";
  if (
    c.lastMessageAt &&
    Date.now() - new Date(c.lastMessageAt).getTime() < RECENT_MS
  ) {
    return "messaged";
  }
  return "connected";
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function otherCoachLabel(c: OtherCoachContact): string {
  const who =
    c.coaches === 1
      ? "1 other BCA coach"
      : `${c.coaches} other BCA coaches`;
  const parts = [`Connected to ${who} on LinkedIn.`];
  if (c.lastMessageAt) {
    parts.push(
      c.replied
        ? `They have replied. Last message ${shortDate(c.lastMessageAt)}.`
        : `Last messaged ${shortDate(c.lastMessageAt)}, no reply.`
    );
  } else {
    parts.push("No messages yet.");
  }
  if (c.names?.length) parts.push(`(${c.names.join(", ")})`);
  return parts.join(" ");
}
