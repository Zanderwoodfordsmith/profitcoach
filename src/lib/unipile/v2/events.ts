/**
 * v2 webhook events in the shape v1 sent, so one set of handlers serves both.
 * Null means there is nothing for us to do with this event.
 */

import {
  adaptAccount,
  adaptEmail,
  adaptEventType,
  adaptMessage,
  chatAttendees,
} from "@/lib/unipile/v2/adapt";
import { v2OurId } from "@/lib/unipile/v2/http";

type Rec = Record<string, unknown>;

/** Every kind of update we ask Unipile to send. */
export const V2_EVENTS = [
  "account.add",
  "account.reconnect",
  "account.remove",
  "account.status.running",
  "account.status.disconnected",
  "account.status.errored",
  "account.status.degraded",
  "account.status.partial",
  "message.new",
  "message.receipt.read",
  "message.reaction.new",
  "email.new",
  "email.new.bounce",
  "relation.new",
  "follower.new",
] as const;

export type V2Event = {
  id: string;
  type: string;
  account_id: string;
  account_provider?: string;
  created_at?: string;
  payload?: Rec;
};

/** What an event leaves out and we have to ask Unipile for. */
export type V2EventLookups = {
  chat: (accountId: string, chatId: string) => Promise<Rec | null>;
  account: (accountId: string) => Promise<Rec | null>;
  folderRole: (accountId: string) => Promise<(folderId: string) => string | undefined>;
};

const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

/** v1 said "the sender"; v2 only gives an id, and the name sits on the chat. */
function people(message: Rec, chat: Rec | null): Rec {
  const attendees = chat ? chatAttendees(chat).filter((a) => a.is_self !== 1) : [];
  if (message.is_sender === true) return { attendees };
  const sender =
    attendees.find((a) => a.id === message.sender_id || a.provider_id === message.sender_id) ??
    (attendees.length === 1 ? attendees[0] : undefined);
  return {
    attendees,
    sender: {
      attendee_provider_id: sender?.provider_id ?? str(message.sender_id),
      attendee_name: sender?.name,
      attendee_picture_url: sender?.picture_url,
      attendee_profile_url: sender?.profile_url,
      attendee_public_identifier: sender?.public_identifier,
    },
  };
}

/** Codes that mean nobody is there. The rest (full, busy, seen as spam) can work another day. */
const NO_SUCH_ADDRESS = new Set(["550", "551", "553"]);

/** The addresses a bounce says don't exist. Empty for one that may get through later. */
export function deadAddresses(payload: Rec): string[] {
  const type = str(payload.type) ?? "";
  const dead =
    type === "no_such_recipient" ||
    (NO_SUCH_ADDRESS.has(String(payload.code ?? "")) && !/spam|auth|quota/.test(type));
  if (!dead) return [];
  return [
    ...new Set((str(payload.addresses) ?? "").toLowerCase().match(/[^\s,;<>"]+@[^\s,;<>"]+\.[^\s,;<>"]+/g) ?? []),
  ];
}

export async function v1WebhookBody(event: V2Event, look: V2EventLookups): Promise<Rec | null> {
  const p = rec(event.payload);
  const base = {
    account_id: event.account_id,
    account_type: event.account_provider === "facebook" ? "MESSENGER" : event.account_provider?.toUpperCase(),
  };

  const ids = {
    chat_id: v2OurId(event.account_id, p.chat_id),
    message_id: v2OurId(event.account_id, p.message_id),
  };

  switch (event.type) {
    case "message.new": {
      const chatId = str(p.chat_id);
      if (!chatId || !str(p.id)) return null;
      // Only a reaction is of use among the "X renamed the group" kind of events.
      if (p.is_event === true && adaptEventType(p.event_type) !== 1) return null;
      if (p.is_hidden === true) return null;
      const chat = await look.chat(event.account_id, chatId);
      return {
        ...adaptMessage(p, event.account_id),
        ...base,
        ...people(p, chat),
        event: "message_received",
        message: str(p.text) ?? "",
      };
    }

    case "message.receipt.read":
      return { ...base, ...ids, event: "message_read" };

    case "message.reaction.new": {
      const reaction = rec(p.reaction);
      const sender = rec(reaction.sender);
      return {
        ...base,
        ...ids,
        event: "message_reaction",
        reaction: reaction.value,
        is_sender: reaction.is_sender === true,
        sender_id: sender.id,
        ...people({ is_sender: reaction.is_sender, sender_id: sender.id }, {
          user: reaction.is_sender === true ? undefined : sender,
          provider: event.account_provider,
        }),
      };
    }

    case "email.new": {
      // Also sent whenever an email changes folder: only arriving or being sent counts.
      const roleOf = await look.folderRole(event.account_id);
      const role = roleOf(String(p.folder_id ?? ""));
      if (role !== "INBOX" && role !== "SENT") return null;
      const email = adaptEmail(p.email, roleOf);
      return {
        ...email,
        ...base,
        event: role === "SENT" ? "mail_sent" : "mail_received",
        role: role === "SENT" ? "sent" : "inbox",
        email_id: email.id,
      };
    }

    case "relation.new": {
      const user = Object.keys(rec(p.user)).length ? rec(p.user) : p;
      return {
        ...base,
        event: "new_relation",
        user_provider_id: user.id,
        user_public_identifier: user.public_identifier,
        user_profile_url: user.profile_url,
        user_full_name: user.display_name,
      };
    }

    case "account.remove":
      return { ...base, event: "deleted" };

    case "account.reconnect":
      return { ...base, event: "reconnected" };

    case "account.status.running":
    case "account.status.disconnected":
    case "account.status.errored":
    case "account.status.degraded":
    case "account.status.partial": {
      // An event can be about Sales Navigator alone: ask how the account is as a whole.
      const account = await look.account(event.account_id);
      if (!account) return null;
      const source = rec((adaptAccount(account).sources as Rec[] | undefined)?.[0]);
      return { ...base, event: String(source.status ?? "OK").toLowerCase() };
    }

    default:
      return null;
  }
}
