import {
  inviteStep,
  messageStep,
  spaced,
  waitStep,
} from "@/lib/unipile/playbookSteps";
import type { CampaignLibrarySeed } from "@/lib/campaignLibrary/seeds/types";
import type { CampaignStepInput } from "@/lib/unipile/campaigns";

const MSG2_B = `Hi {{first_name}}, thanks for connecting. I work with business owners, so I hear the same thing a lot.

Most owners tell me revenue is fine, but they still can't take a week off.

Ring any bells, or is it different your end?`;

const MSG2_A = `Hi {{first_name}}, great to have you in my network.

Are you focused on growing your business at the moment, or more on keeping what you've already built?`;

const MSG3 = `Hi {{first_name}}, one thing I see in nearly every business, growing or steady: there's a weakest link, and most owners are guessing which one it is.

Growth tends to break it. Steady tends to hide it.

If you had to guess, where's yours?`;

const MSG4 = `{{first_name}}, I've got a simple sheet that sorts your week into £10, £100 and £1,000 jobs, so you can see what to hand over first.

It takes about 5 minutes. Want a copy?`;

const MSG5 = `No rush on any of this, {{first_name}}. If the business ever needs you more than you'd like, just message me here.

I'll send you anything useful I come across in the meantime.`;

export const CONNECTOR_LIBRARY_SEED: CampaignLibrarySeed = {
  sourceKey: "connector",
  itemType: "template",
  kind: "connector",
  name: "Connection",
  previousNames: ["Connector"],
  description:
    "Blank invite, then short messages with one question each: observation (control) vs growth/keep, the weakest link, a simple sheet to sort their week, then a close that leaves the door open. No links. Move quiet people into Ongoing nurture.",
  status: "published",
  settings: { stop_on_reply: true },
  steps: spaced([
    inviteStep(""),
    waitStep(24),
    messageStep(MSG2_B, [
      { key: "B", label: "Observation (control)", body: MSG2_B },
      { key: "A", label: "Growth vs keep", body: MSG2_A },
    ]),
    waitStep(72),
    messageStep(MSG3),
    waitStep(96),
    messageStep(MSG4),
    waitStep(96),
    messageStep(MSG5),
  ]),
};

export function connectorLibrarySteps(): CampaignStepInput[] {
  return CONNECTOR_LIBRARY_SEED.steps.map((step, position) => ({
    ...step,
    position,
  }));
}
