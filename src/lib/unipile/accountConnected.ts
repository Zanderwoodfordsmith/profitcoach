import { after } from "next/server";
import { isAlertsNotifyName, upsertAlertsWhatsAppFromNotify } from "@/lib/ava/alertsWhatsApp";
import {
  connectedByFromNotifyName,
  isSupportMailboxNotifyName,
  upsertSupportMailboxFromNotify,
} from "@/lib/support/mailbox";
import {
  adminIdFromSupportWhatsAppNotifyName,
  isSupportWhatsAppNotifyName,
  upsertSupportWhatsAppLine,
} from "@/lib/support/whatsapp";
import { syncCoachLinkedInUrlFromConnection } from "@/lib/unipile/coachOwnLinkedInUrl";
import { loadCoachOwnLinkedInSsi } from "@/lib/unipile/linkedinSsi";
import { upsertOutreachAccountFromNotify } from "@/lib/unipile/outreachAccounts";
import { ensureUnipileWebhooksRegistered } from "@/lib/unipile/webhooks";

const COACH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Someone finished connecting an account. `name` says whose it is: a coach's
 * id, or one of BCA's own platform names, which never touch coach accounts.
 */
export async function recordConnectedAccount(input: {
  name: string;
  unipileAccountId: string;
  request: Request;
}): Promise<{ purpose?: string; ignored?: boolean }> {
  const { name, unipileAccountId } = input;
  const registerWebhooks = () =>
    void ensureUnipileWebhooksRegistered(input.request).catch((err) => {
      console.warn("unipile webhook register:", err);
    });

  // BCA's alerts WhatsApp (Ava)
  if (isAlertsNotifyName(name)) {
    await upsertAlertsWhatsAppFromNotify({ unipileAccountId, name });
    return { purpose: "alerts" };
  }

  // An admin's own WhatsApp for Support
  if (isSupportWhatsAppNotifyName(name)) {
    const adminId = adminIdFromSupportWhatsAppNotifyName(name);
    if (!adminId) return { ignored: true };
    await upsertSupportWhatsAppLine({ unipileAccountId, adminId });
    registerWebhooks();
    return { purpose: "support_whatsapp" };
  }

  // Dedicated Support mailbox
  if (isSupportMailboxNotifyName(name)) {
    await upsertSupportMailboxFromNotify({
      unipileAccountId,
      connectedBy: connectedByFromNotifyName(name),
    });
    registerWebhooks();
    return { purpose: "support" };
  }

  if (!COACH_ID.test(name)) return { ignored: true };

  await upsertOutreachAccountFromNotify({ coachId: name, unipileAccountId });
  registerWebhooks();
  // Load their SSI as soon as LinkedIn connects, not only when they open it (23 Nov).
  after(() =>
    loadCoachOwnLinkedInSsi(name, { refresh: true }).catch((err) => {
      console.warn("ssi on connect:", err instanceof Error ? err.message : "failed");
    })
  );
  // Their profile link comes from the connection, not a box they type in (4 Dec).
  after(() =>
    syncCoachLinkedInUrlFromConnection(name).catch((err) => {
      console.warn("linkedin url on connect:", err instanceof Error ? err.message : "failed");
    })
  );
  return {};
}
