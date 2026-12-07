import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getPublicAppBaseUrl } from "@/lib/appBaseUrl";
import { cleanEmailTopics, emailTopicForCampaign, type EmailTopic } from "@/lib/email/emailTopics";

export type EmailPreference = { token: string; coachId: string; email: string; optedOut: EmailTopic[] };

const COLUMNS = "token, coach_id, email, opted_out";
const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toPreference(row: Record<string, unknown>): EmailPreference {
  return {
    token: String(row.token),
    coachId: String(row.coach_id),
    email: String(row.email),
    optedOut: cleanEmailTopics(row.opted_out),
  };
}

/** They said no to this kind of email: skip it, and carry on with anything that isn't email. */
export class EmailOptedOutError extends Error {
  constructor() {
    super("They unsubscribed from these emails.");
    this.name = "EmailOptedOutError";
  }
}

/**
 * Call before every automatic email. Throws EmailOptedOutError when they said
 * no, and a plain error when we can't tell: no answer means no email.
 * Returns the unsubscribe line to put at the bottom.
 */
export async function emailFooterOrThrow(coachId: string, address: string, topic: EmailTopic): Promise<string> {
  const email = address.trim().toLowerCase();
  const { error: insertError } = await supabaseAdmin
    .from("email_preferences")
    .upsert({ coach_id: coachId, email }, { onConflict: "coach_id,email", ignoreDuplicates: true });
  if (insertError) throw new Error(`Could not check email choices: ${insertError.message}`);
  const { data, error } = await supabaseAdmin
    .from("email_preferences")
    .select(COLUMNS)
    .eq("coach_id", coachId)
    .eq("email", email)
    .single();
  if (error) throw new Error(`Could not check email choices: ${error.message}`);
  const preference = toPreference(data);
  if (preference.optedOut.includes(topic)) throw new EmailOptedOutError();
  const url = `${getPublicAppBaseUrl()}/unsubscribe/${preference.token}`;
  return `<p style="margin:32px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#64748b;">Don't want these emails? <a href="${url}" style="color:#64748b;text-decoration:underline;">Unsubscribe</a></p>`;
}

export async function loadEmailPreference(token: string): Promise<EmailPreference | null> {
  if (!TOKEN_RE.test(token)) return null;
  const { data, error } = await supabaseAdmin.from("email_preferences").select(COLUMNS).eq("token", token).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toPreference(data) : null;
}

/** Save what they chose, then stop the email sequences they're in now. */
export async function saveEmailPreference(token: string, optedOut: EmailTopic[]): Promise<EmailPreference | null> {
  if (!TOKEN_RE.test(token)) return null;
  const { data, error } = await supabaseAdmin
    .from("email_preferences")
    .update({ opted_out: optedOut, updated_at: new Date().toISOString() })
    .eq("token", token)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const preference = toPreference(data);
  // The check before each send is what blocks the emails. This makes the coach's campaign show it.
  if (optedOut.length) {
    await pauseEmailSequences(preference).catch((err) => console.error("unsubscribe pause:", err, { coachId: preference.coachId }));
  }
  return preference;
}

async function pauseEmailSequences({ coachId, email, optedOut }: EmailPreference): Promise<void> {
  const { data: contacts, error } = await supabaseAdmin
    .from("contacts")
    .select("id")
    .eq("coach_id", coachId)
    // ilike so capitals match; _ and % are wildcards, so escape them.
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"));
  if (error) throw new Error(error.message);
  if (!contacts?.length) return;

  // Email-only campaigns stop. A LinkedIn campaign carries on without its email steps.
  const { data: leads, error: leadError } = await supabaseAdmin
    .from("linkedin_campaign_leads")
    .select("id, campaign_id, linkedin_campaigns!inner(channel, source_playbook_id)")
    .eq("coach_id", coachId)
    .in("contact_id", contacts.map((c) => c.id as string))
    .in("status", ["queued", "in_sequence"])
    .eq("linkedin_campaigns.channel", "email");
  if (leadError) throw new Error(leadError.message);

  const { pauseCampaignLeads } = await import("@/lib/unipile/campaigns");
  for (const lead of leads ?? []) {
    const campaign = lead.linkedin_campaigns as unknown as { source_playbook_id: string | null };
    if (!optedOut.includes(emailTopicForCampaign(campaign.source_playbook_id))) continue;
    await pauseCampaignLeads(coachId, lead.campaign_id as string, [lead.id]);
    await supabaseAdmin
      .from("linkedin_campaign_leads")
      .update({ last_error: new EmailOptedOutError().message })
      .eq("id", lead.id);
  }
}
