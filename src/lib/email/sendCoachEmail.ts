import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { sendUnipileEmail } from "@/lib/unipile/client";
import { normalizeUnipileProvider } from "@/lib/unipile/providers";
import { readSignature, renderSignature, senderName } from "@/lib/email/emailSignature";

const SENDER_COLUMNS = "first_name, last_name, full_name, avatar_url, email_signature";

async function loadSender(coachId: string): Promise<{ name: string; signatureHtml: string }> {
  const { data, error } = await supabaseAdmin.from("profiles").select(SENDER_COLUMNS).eq("id", coachId).maybeSingle();
  // A failed lookup must not stop the email: it goes without the extras.
  if (error) console.error("coach email sender:", error.message, { coachId });
  if (!data) return { name: "", signatureHtml: "" };
  const signature = readSignature(data.email_signature);
  return {
    name: signature.from_name || senderName(data),
    signatureHtml: signature.on ? renderSignature(signature, data.avatar_url as string | null) : "",
  };
}

/** The coach's signature as HTML, or "" when it is off. */
export async function coachSignatureHtml(coachId: string): Promise<string> {
  return (await loadSender(coachId)).signatureHtml;
}

/**
 * Every email to a prospect from a coach's own mailbox goes through here, so it
 * shows their name and carries their signature. `body` must be HTML.
 *
 * Gmail shows the bare address unless we pass a name (SUP-0754). Outlook puts
 * the account's own name on and ignores ours, so it is left alone.
 */
export async function sendCoachEmail(
  coachId: string,
  { footerHtml = "", ...input }: Omit<Parameters<typeof sendUnipileEmail>[0], "from"> & {
    /** Goes under the signature: the unsubscribe line on automatic emails. */
    footerHtml?: string;
  }
): ReturnType<typeof sendUnipileEmail> {
  const [sender, { data: account }] = await Promise.all([
    loadSender(coachId),
    supabaseAdmin
      .from("linkedin_outreach_accounts")
      .select("provider, display_name")
      .eq("coach_id", coachId)
      .eq("unipile_account_id", input.account_id)
      .maybeSingle(),
  ]);
  const email = { ...input, body: `${input.body}${sender.signatureHtml}${footerHtml}` };

  // For mailboxes, display_name holds the connected address.
  const address = (account?.display_name as string | null)?.trim() ?? "";
  const isGoogle = normalizeUnipileProvider((account?.provider as string | null) ?? "") === "GOOGLE";
  if (!isGoogle || !sender.name || !/^[^\s@]+@[^\s@]+$/.test(address)) return sendUnipileEmail(email);

  const sent = await sendUnipileEmail({ ...email, from: { identifier: address, display_name: sender.name } });
  // Only when the request itself was refused: a timeout may already have sent it.
  if (!sent.ok && (sent.status === 400 || sent.status === 422)) return sendUnipileEmail(email);
  return sent;
}
