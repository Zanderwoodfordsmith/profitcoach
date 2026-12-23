import Anthropic from "@anthropic-ai/sdk";

import { sendPushToUser } from "@/lib/push/webPush";
import { DEFAULT_SUPPORT_ASSIGNEE_ID } from "@/lib/support/assignees";
import { raiseOutreachAlert } from "@/lib/unipile/outreachAlerts";

/** The Claude account has no credit left, so every AI feature is down until it's topped up. */
export function isOutOfCredit(err: unknown): boolean {
  return err instanceof Anthropic.APIError && /credit balance is too low/i.test(err.message);
}

/** Tell Zander once: a Support ticket and a phone notification. Resolve the ticket after topping up. Never throws. */
export async function alertIfOutOfCredit(err: unknown): Promise<void> {
  if (!isOutOfCredit(err)) return;
  const opened = await raiseOutreachAlert({
    title: "Ava is down: the Claude account is out of credit",
    details:
      "Ava and every other AI feature stopped because the Claude account has no credit left.\n\nTo fix it: open platform.claude.com/spending/billing and press Buy credits. Ava starts again within minutes. Then resolve this ticket, so the next time opens a new one.",
    from: "Ava",
    page: "/admin/support",
  });
  if (!opened) return;
  await sendPushToUser(DEFAULT_SUPPORT_ASSIGNEE_ID, {
    title: "Ava is down",
    body: "The Claude account is out of credit. Top it up to bring her back.",
    url: "/admin/support",
    tag: "ai-credit",
  }).catch((pushErr) => console.error("credit alert push:", pushErr));
}
