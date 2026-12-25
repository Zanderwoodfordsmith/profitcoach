/** One v2 webhook event, from "who is this for" to the app's usual handlers. */

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { recordBouncedEmail } from "@/lib/email/emailPreferences";
import { recordFollower } from "@/lib/intentSignals";
import { recordConnectedAccount } from "@/lib/unipile/accountConnected";
import { v2EmailRoles, v2GetAccount, v2GetChat } from "@/lib/unipile/v2/api";
import { readConnectState } from "@/lib/unipile/v2/connect";
import { deadAddresses, v1WebhookBody, type V2Event, type V2EventLookups } from "@/lib/unipile/v2/events";
import { onlyNewSinceSwitch, takeFrom, v2SwitchedAt } from "@/lib/unipile/v2/switchover";
import { dispatchUnipileWebhookPayload } from "@/lib/unipile/webhooks";

type Rec = Record<string, unknown>;

/** Copied accounts send events before we use them: v1 is still handling those. */
async function ownerOf(accountId: string): Promise<{ coachId: string | null } | null> {
  const { data: coach, error } = await supabaseAdmin
    .from("linkedin_outreach_accounts")
    .select("coach_id")
    .eq("unipile_account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (coach) return { coachId: coach.coach_id as string };
  for (const table of ["platform_unipile_accounts", "support_whatsapp_lines"] as const) {
    const { data } = await supabaseAdmin
      .from(table)
      .select("id")
      .eq("unipile_account_id", accountId)
      .maybeSingle();
    if (data) return { coachId: null };
  }
  return null;
}

const lookups: V2EventLookups = {
  chat: async (accountId, chatId) => {
    const res = await v2GetChat(accountId, chatId);
    if (!res.ok && res.status !== 404) throw new Error(`chat lookup failed (${res.status})`);
    return (res.raw as Rec | undefined) ?? null;
  },
  account: async (accountId) => {
    const res = await v2GetAccount(accountId);
    return res.ok ? ((res.raw as Rec | undefined) ?? null) : null;
  },
  folderRole: v2EmailRoles,
};

/** True when v1 already brought this message or email in, around the switch. */
async function heldFromV1(body: Rec, accountId: string, coachId: string): Promise<boolean> {
  const switchedAt = await v2SwitchedAt(accountId);
  if (!switchedAt) return false;
  if (body.event === "message_received") {
    const at = Date.parse(String(body.timestamp ?? ""));
    if (at < takeFrom(switchedAt)) return true;
    const { data: conv } = await supabaseAdmin
      .from("messaging_conversations")
      .select("id")
      .eq("coach_id", coachId)
      .eq("unipile_chat_id", String(body.chat_id))
      .maybeSingle();
    const fresh = await onlyNewSinceSwitch({
      items: [body],
      key: (b) => ({
        direction: b.is_sender ? "outbound" : "inbound",
        text: String(b.message ?? ""),
        at,
      }),
      switchedAt,
      conversationId: (conv?.id as string | undefined) ?? null,
    });
    return fresh.length === 0;
  }
  if (body.event === "mail_received" || body.event === "mail_sent") {
    if (Date.parse(String(body.date ?? "")) < takeFrom(switchedAt)) return true;
    const { data } = await supabaseAdmin
      .from("messaging_messages")
      .select("id")
      .eq("coach_id", coachId)
      .eq("channel", "email")
      .eq("metadata->>provider_id", String(body.email_id))
      .limit(1);
    return Boolean(data?.length);
  }
  return false;
}

export async function receiveV2Event(event: V2Event, request: Request): Promise<string> {
  // Someone finished connecting. Their browser usually tells us first; this
  // covers the ones who close the page before it comes back.
  if (event.type === "account.add" || event.type === "account.reconnect") {
    const state = readConnectState(event.payload?.state as string | undefined);
    if (state) {
      await recordConnectedAccount({
        name: state.name,
        unipileAccountId: event.account_id,
        request,
      });
      return "connected";
    }
  }

  const owner = await ownerOf(event.account_id);
  if (!owner) return "account_not_in_use";

  if (event.type === "email.new.bounce") {
    const dead = owner.coachId ? deadAddresses(event.payload ?? {}) : [];
    for (const address of dead) {
      await recordBouncedEmail(owner.coachId!, address, String(event.payload?.type ?? "bounced"));
    }
    return `bounced: ${dead.length} stopped`;
  }
  if (event.type === "follower.new") {
    if (!owner.coachId || event.account_provider !== "linkedin") return "nothing_to_do";
    await recordFollower(owner.coachId, event.payload ?? {}, event.created_at);
    return "follower";
  }

  const body = await v1WebhookBody(event, lookups);
  if (!body) return "nothing_to_do";
  if (owner.coachId && (await heldFromV1(body, event.account_id, owner.coachId))) {
    return "held_from_v1";
  }
  const result = await dispatchUnipileWebhookPayload(body);
  return [result.handled, result.detail].filter(Boolean).join(": ");
}

/** Notes the event so a repeat is dropped. False when it was already taken in. */
export async function claimV2Event(event: V2Event): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from("unipile_webhook_events")
    .insert({ id: event.id, type: event.type, account_id: event.account_id });
  if (!error) return true;
  if (error.code !== "23505") throw new Error(error.message);
  // One that failed, or never finished, may be sent again (scripts/unipile-replay.ts).
  const stuckBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data } = await supabaseAdmin
    .from("unipile_webhook_events")
    .update({ status: "received", detail: null, finished_at: null })
    .eq("id", event.id)
    .or(`status.eq.failed,and(status.eq.received,created_at.lt."${stuckBefore}")`)
    .select("id");
  return Boolean(data?.length);
}

export async function finishV2Event(id: string, status: "done" | "failed", detail: string) {
  await supabaseAdmin
    .from("unipile_webhook_events")
    .update({ status, detail: detail.slice(0, 300), finished_at: new Date().toISOString() })
    .eq("id", id);
}
