/** The kinds of automatic email a person can stop, as the unsubscribe page lists them. */
export const EMAIL_TOPICS = ["scorecard", "other"] as const;
export type EmailTopic = (typeof EMAIL_TOPICS)[number];

export const EMAIL_TOPIC_COPY: Record<EmailTopic, { label: string; detail: string }> = {
  scorecard: { label: "BOSS Score emails", detail: "Your results and the follow-up emails after you take the BOSS Score." },
  other: { label: "Other emails", detail: "Ideas, invites and offers." },
};

/** Which kind a campaign's emails are. */
export function emailTopicForCampaign(sourcePlaybookId: string | null | undefined): EmailTopic {
  return /^scorecard-(pro-)?(in)?complete$/.test(sourcePlaybookId ?? "") ? "scorecard" : "other";
}

export function cleanEmailTopics(value: unknown): EmailTopic[] {
  return Array.isArray(value) ? EMAIL_TOPICS.filter((t) => value.includes(t)) : [];
}
