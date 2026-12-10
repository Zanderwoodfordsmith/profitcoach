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
