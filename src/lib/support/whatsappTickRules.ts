import { phoneMatchKey } from "@/lib/messaging/knownContacts";
import { phoneDigitsFromWhatsAppJid } from "@/lib/unipile/whatsappIdentity";

/**
 * Pam's ✅ on WhatsApp (9 Dec): BCA's ✅ on a coach chat's last message, the
 * coach's or BCA's own, marks the chat Done. Any other reaction is only "seen".
 */
export const DONE_REACTION = "✅";

/** Only the ✅ counts, whatever form WhatsApp sends it in. */
export function isDoneReaction(emoji: string | null | undefined): boolean {
  return String(emoji || "").replace(/️/g, "").trim() === DONE_REACTION;
}

/**
 * Who reacted, from a WhatsApp reaction webhook: true = this BCA phone,
 * false = the coach, null = can't tell (e.g. WhatsApp sent an opaque @lid id).
 */
export function reactionFromBca(
  body: Record<string, unknown>,
  linePhone: string | null | undefined
): boolean | null {
  const raw = body.reaction_sender;
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const senderId = String((rec ? rec.attendee_provider_id || rec.provider_id || rec.attendee_id : raw) || "").trim();
  const accountInfo = body.account_info as Record<string, unknown> | undefined;
  const ownId = String(accountInfo?.user_id || "").trim();
  if (senderId && ownId && senderId === ownId) return true;
  const senderPhone = phoneDigitsFromWhatsAppJid(senderId);
  const ownPhone = phoneDigitsFromWhatsAppJid(ownId) || phoneMatchKey(linePhone ?? null);
  if (senderPhone && ownPhone) return senderPhone === ownPhone;
  // A reaction sent as a message event: is_sender is about the reaction itself.
  if (!rec && !raw && typeof body.is_sender === "boolean") return body.is_sender;
  return null;
}

/**
 * When the webhook's id is opaque (@lid, 18 Dec): who reacted, read from the
 * message as Unipile holds it, where each reaction and the message itself are
 * marked as this phone's or not. Null = still can't tell.
 */
export function reactionFromBcaOnMessage(
  body: Record<string, unknown>,
  emoji: string,
  message: Record<string, unknown>
): boolean | null {
  const raw = body.reaction_sender;
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const ids = (rec ? [rec.attendee_provider_id, rec.provider_id, rec.attendee_id] : [raw])
    .map((id) => String(id || "").trim())
    .filter(Boolean);
  const known = (...values: unknown[]) => values.some((v) => ids.includes(String(v || "").trim()));
  const plain = (value: unknown) => String(value || "").replace(/\uFE0F/g, "").trim();
  const reactions = Array.isArray(message.reactions) ? (message.reactions as Record<string, unknown>[]) : [];

  // The same person's reaction on the message.
  const theirs = reactions.find((r) => known(r.sender_id, r.sender_attendee_id));
  if (theirs) return Boolean(theirs.is_sender);
  // The same emoji, on one side only.
  const sides = new Set(
    reactions.filter((r) => emoji && plain(r.value) === plain(emoji)).map((r) => Boolean(r.is_sender))
  );
  if (sides.size === 1) return [...sides][0];
  // They wrote the message too (covers taking their own reaction off).
  if (known(message.sender_id, message.sender_attendee_id)) return Boolean(message.is_sender);
  return null;
}
