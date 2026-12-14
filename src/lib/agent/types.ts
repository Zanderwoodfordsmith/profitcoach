import type Anthropic from "@anthropic-ai/sdk";

/**
 * Shared types for the AI Agent: tool definitions, the per-call context, and
 * the NDJSON events the chat route streams to the panel.
 */

export type AgentMode = "admin" | "coach";

export type AgentCoach = { id: string; name: string };

/** People picked on Contacts (Check fit, Ask Ava) for this chat to work on. Sent with each message. */
export type AgentPeople = { listId: string; listName: string; itemIds: string[] };
/** Most people one chat can be given. */
export const AGENT_PEOPLE_MAX = 2_500;

export type AgentToolContext = {
  mode: AgentMode;
  actorUserId: string;
  chatId: string;
  /** Who the agent is acting on. Null in admin mode until a coach is chosen. */
  coach: AgentCoach | null;
  /** Admin mode only: change the active coach for the rest of the chat. */
  setCoach: (coach: AgentCoach) => void;
  /** The page the person had open when they sent the message. */
  screenPath: string | null;
  people?: AgentPeople | null;
  /** Take them to a page now, while the tool is still reading it. Return the same page as _link too. */
  go?: (link: { href: string; label: string }) => void;
};

/** A row on a confirmation card. */
export type ActionDetail = { label: string; value: string };

export type GateDecision =
  | { confirm: false }
  | {
      confirm: true;
      title: string;
      details: ActionDetail[];
      /** Shown on the card, e.g. "Adds people to a running campaign: invites start today." */
      warning?: string;
      /** Markdown shown on the card, e.g. the new version of a section to accept. */
      preview?: string;
      /** Markdown of what is there now, for a rewrite: the card shows before and after. */
      before?: string;
      /** A draft for the Blueprint: the card says "Save to Blueprint" and "Change it". */
      draft?: boolean;
      /**
       * The input to freeze on the card instead of the model's, when the gate
       * already did the work (a written draft) and confirming should only save it.
       */
      input?: AgentToolInput;
      /** Told to the model with awaiting_confirmation, e.g. what the draft used and a short preview. */
      forModel?: Record<string, unknown>;
    }
  /** The input is not valid: tell the model instead of making a card. */
  | { error: string };

export type AgentToolInput = Record<string, unknown>;

export type AgentToolDef = {
  name: string;
  /** Short label for the activity chip, e.g. "Looking at campaigns". */
  label: string;
  description: string;
  input_schema: Anthropic.Messages.Tool.InputSchema;
  /** Default: both modes. */
  modes?: AgentMode[];
  /** Always loaded. Everything else is deferred until a capability opens it. */
  core?: boolean;
  /** Most tools act on the active coach and fail without one. */
  needsCoach?: boolean;
  /**
   * Called before run. Returning confirm makes a pending action instead of
   * running; the person confirms it from a card.
   */
  gate?: (
    input: AgentToolInput,
    ctx: AgentToolContext
  ) => Promise<GateDecision> | GateDecision;
  run: (input: AgentToolInput, ctx: AgentToolContext) => Promise<unknown>;
};

export type AgentActionStatus =
  | "pending"
  | "running"
  | "done"
  | "failed"
  | "cancelled";

export type AgentActionView = {
  id: string;
  tool: string;
  title: string;
  details: ActionDetail[];
  warning?: string | null;
  preview?: string | null;
  /** What it says now, for a rewrite. */
  before?: string | null;
  /** A Blueprint draft: Save to Blueprint, or Change it. */
  draft?: boolean;
  coachName: string | null;
  status: AgentActionStatus;
  result: unknown;
  error: string | null;
};

/** go: also take the person there now (BCA going through launch cards). Never set from history. */
export type AgentLink = { href: string; label: string; go?: boolean };

/** A Blueprint page or section Ava wants on screen. href is the fallback link where there is no Blueprint beside her. */
export type AgentShow = { page: string; section: string | null; href: string; label: string };

/** One line of the NDJSON stream from POST /api/agent/chat. */
export type AgentStreamEvent =
  | { type: "chat"; chatId: string; coach: AgentCoach | null; mode: AgentMode }
  | { type: "text"; delta: string }
  | { type: "tool_start"; id: string; name: string; label: string }
  | { type: "tool_end"; id: string; name: string; ok: boolean; note?: string }
  /** The chat's title, written by Ava from what it covered. */
  | { type: "title"; title: string }
  | { type: "capability"; id: string; title: string }
  | { type: "action"; action: AgentActionView }
  | { type: "link"; link: AgentLink }
  | { type: "show"; show: AgentShow }
  | { type: "coach"; coach: AgentCoach }
  | { type: "error"; message: string }
  | { type: "done" };

/** The chat as the panel renders it (live and from history). */
export type AgentDisplayItem =
  | { type: "user"; text: string }
  | { type: "assistant"; text: string }
  | { type: "app_event"; text: string }
  /** note: what a finished tool did, e.g. "Saved to Story · Results". */
  | { type: "tool"; id: string; name: string; label: string; ok: boolean | null; note?: string }
  | { type: "capability"; id: string; title: string }
  | { type: "action"; action: AgentActionView }
  | { type: "link"; link: AgentLink };
