import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inviteFunnelCounts,
  inviteFunnelSliceForLead,
  leadJobsToShow,
  leadStatusLabelFor,
  stepHistoryLabel,
  leadIsHeldBeforeAction,
  leadIsHeldByWait,
  leadStartedAt,
  patchesAfterDeletedWait,
  nextActionStep,
  nextStepLabel,
  groupLeadsForDrawer,
  drawerTimingSummary,
  leadStepLabel,
  type CampaignActivityJob,
  type CampaignActivityLead,
  type CampaignActivityStep,
} from "./campaignLeadActivity";

function lead(
  patch: Partial<CampaignActivityLead> & Pick<CampaignActivityLead, "id" | "status">
): CampaignActivityLead {
  return {
    linkedin_url: null,
    first_name: "Pat",
    last_name: "Lee",
    company: null,
    last_error: null,
    current_step_position: 0,
    ...patch,
  };
}

function step(
  position: number,
  step_type: string,
  config?: unknown
): CampaignActivityStep {
  return { position, step_type, config };
}

describe("nextStepLabel", () => {
  it("does not call a queued lead finished when the campaign has no steps", () => {
    const queued = lead({ id: "1", status: "queued" });
    assert.equal(nextStepLabel(queued, []), "—");
    assert.equal(nextActionStep(queued, []), null);
  });

  it("names the first action for a queued lead", () => {
    const queued = lead({ id: "1", status: "queued" });
    const steps = [step(0, "invite"), step(1, "wait"), step(2, "message")];
    assert.equal(nextStepLabel(queued, steps), "Connection request");
  });

  it("skips waits and still finds the first real action", () => {
    const queued = lead({ id: "1", status: "queued" });
    const steps = [step(0, "wait"), step(1, "message")];
    assert.equal(nextStepLabel(queued, steps), "LinkedIn message");
  });

  it("finds a later action when positions do not start at zero", () => {
    const queued = lead({ id: "1", status: "queued", current_step_position: 0 });
    const steps = [step(1, "invite"), step(2, "message")];
    assert.equal(nextStepLabel(queued, steps), "Connection request");
  });

  it("keeps Finished for leads that actually finished", () => {
    const done = lead({ id: "1", status: "completed", current_step_position: 2 });
    assert.equal(nextStepLabel(done, [step(0, "invite")]), "Finished");
    const replied = lead({ id: "2", status: "replied" });
    assert.equal(nextStepLabel(replied, [step(0, "invite")]), "Finished");
  });
});

describe("inviteFunnelSliceForLead", () => {
  it("counts invited as waiting and later statuses as connected", () => {
    assert.equal(
      inviteFunnelSliceForLead(lead({ id: "1", status: "queued" }), 0),
      "remaining"
    );
    assert.equal(
      inviteFunnelSliceForLead(lead({ id: "2", status: "invited" }), 0),
      "waiting"
    );
    assert.equal(
      inviteFunnelSliceForLead(lead({ id: "3", status: "connected" }), 0),
      "connected"
    );
    assert.equal(
      inviteFunnelSliceForLead(lead({ id: "4", status: "in_sequence" }), 0),
      "connected"
    );
  });

  it("treats a pause after the invite as connected", () => {
    assert.equal(
      inviteFunnelSliceForLead(
        lead({ id: "1", status: "paused", current_step_position: 2 }),
        0
      ),
      "connected"
    );
    assert.equal(
      inviteFunnelSliceForLead(
        lead({ id: "2", status: "paused", current_step_position: 0 }),
        0
      ),
      "remaining"
    );
  });

  it("splits a mix of leads into connected, waiting, and remaining", () => {
    const counts = inviteFunnelCounts(
      [
        lead({ id: "1", status: "connected" }),
        lead({ id: "2", status: "connected" }),
        lead({ id: "3", status: "invited" }),
        lead({ id: "4", status: "queued" }),
        lead({ id: "5", status: "queued" }),
      ],
      0
    );
    assert.deepEqual(counts, {
      connected: 2,
      waiting: 1,
      remaining: 2,
      total: 5,
    });
  });
});

describe("leadIsHeldByWait", () => {
  const steps = [step(0, "invite"), step(1, "wait"), step(2, "message")];

  it("counts a lead parked on the next send, even if the wait timer has elapsed", () => {
    const held = lead({
      id: "1",
      status: "in_sequence",
      current_step_position: 2,
      next_action_at: "2026-09-18T12:00:00.000Z",
    });
    assert.equal(
      leadIsHeldByWait({ lead: held, waitPosition: 1, steps }),
      true
    );
    assert.equal(
      leadIsHeldBeforeAction({
        lead: held,
        actionPosition: 2,
        steps,
      }),
      true
    );
  });

  it("leaves the wait once they have moved past the next send", () => {
    const sent = lead({
      id: "1",
      status: "in_sequence",
      current_step_position: 3,
    });
    assert.equal(
      leadIsHeldByWait({ lead: sent, waitPosition: 1, steps }),
      false
    );
  });

  it("puts stacked waits on the last wait only", () => {
    const stacked = [step(0, "wait"), step(1, "wait"), step(2, "message")];
    const held = lead({
      id: "1",
      status: "in_sequence",
      current_step_position: 2,
      next_action_at: "2026-09-20T12:00:00.000Z",
    });
    assert.equal(
      leadIsHeldByWait({ lead: held, waitPosition: 0, steps: stacked }),
      false
    );
    assert.equal(
      leadIsHeldByWait({ lead: held, waitPosition: 1, steps: stacked }),
      true
    );
  });
});

describe("patchesAfterDeletedWait", () => {
  const steps = [
    step(0, "invite"),
    step(1, "wait"),
    step(2, "message"),
    step(3, "wait"),
    step(4, "message"),
  ];
  const nowIso = "2026-09-19T12:00:00.000Z";

  it("makes people in the wait due now and shifts later leads back", () => {
    const patches = patchesAfterDeletedWait({
      waitPosition: 1,
      steps,
      nowIso,
      leads: [
        lead({
          id: "held",
          status: "in_sequence",
          current_step_position: 2,
          next_action_at: "2026-09-21T12:00:00.000Z",
        }),
        lead({
          id: "later",
          status: "in_sequence",
          current_step_position: 4,
          next_action_at: "2026-09-22T12:00:00.000Z",
        }),
        lead({
          id: "earlier",
          status: "invited",
          current_step_position: 0,
        }),
      ],
    });
    assert.deepEqual(patches, [
      {
        id: "held",
        current_step_position: 1,
        next_action_at: nowIso,
      },
      {
        id: "later",
        current_step_position: 3,
      },
    ]);
  });
});

describe("leadStartedAt", () => {
  function job(patch: Partial<CampaignActivityJob> & Pick<CampaignActivityJob, "id">): CampaignActivityJob {
    return {
      lead_id: "1",
      step_id: "s1",
      status: "pending",
      scheduled_for: "2026-09-20T12:00:00.000Z",
      last_error: null,
      ...patch,
    };
  }

  it("is empty until a send actually goes out", () => {
    assert.equal(leadStartedAt([]), null);
    assert.equal(
      leadStartedAt([job({ id: "j1", status: "pending" })]),
      null
    );
    assert.equal(
      leadStartedAt([job({ id: "j1", status: "cancelled" })]),
      null
    );
  });

  it("uses the first real send, not a later one", () => {
    assert.equal(
      leadStartedAt([
        job({
          id: "later",
          status: "succeeded",
          updated_at: "2026-09-22T12:00:00.000Z",
          scheduled_for: "2026-09-22T10:00:00.000Z",
        }),
        job({
          id: "first",
          status: "succeeded",
          updated_at: "2026-09-21T09:00:00.000Z",
          scheduled_for: "2026-09-21T08:00:00.000Z",
        }),
      ]),
      "2026-09-21T09:00:00.000Z"
    );
  });
});

describe("groupLeadsForDrawer", () => {
  const steps = [step(0, "invite"), step(1, "wait"), step(2, "message")];

  it("puts status buckets before day sections and sorts days", () => {
    const today = new Date();
    today.setHours(10, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const fridayOffset = ((5 - today.getDay() + 7) % 7) || 7;
    const friday = new Date(today);
    friday.setDate(friday.getDate() + fridayOffset);

    const sections = groupLeadsForDrawer({
      leads: [
        lead({
          id: "day-fri",
          status: "queued",
          next_action_at: friday.toISOString(),
        }),
        lead({
          id: "waiting",
          status: "invited",
          next_action_at: today.toISOString(),
        }),
        lead({
          id: "day-tom",
          status: "queued",
          next_action_at: tomorrow.toISOString(),
        }),
        lead({
          id: "day-today",
          status: "queued",
          next_action_at: today.toISOString(),
        }),
      ],
      steps,
      jobs: [],
      campaignStatus: "running",
    });

    assert.equal(sections[0]?.label, "Waiting for accept");
    assert.equal(sections[0]?.isDay, false);
    assert.equal(sections[1]?.label, "Today");
    assert.equal(sections[1]?.isDay, true);
    assert.equal(sections[1]?.leads.map((l) => l.id).join(), "day-today");
    assert.equal(sections[2]?.label, "Tomorrow");
    assert.ok(sections.some((s) => s.isDay && s.label !== "Today" && s.label !== "Tomorrow"));
  });

  it("builds a compact next-sends summary", () => {
    const summary = drawerTimingSummary([
      {
        key: "day:Today:1",
        label: "Today",
        isDay: true,
        leads: [lead({ id: "1", status: "queued" }), lead({ id: "2", status: "queued" })],
      },
      {
        key: "day:Tomorrow:2",
        label: "Tomorrow",
        isDay: true,
        leads: [lead({ id: "3", status: "queued" })],
      },
      {
        key: "day:Friday:3",
        label: "Friday",
        isDay: true,
        leads: [
          lead({ id: "4", status: "queued" }),
          lead({ id: "5", status: "queued" }),
          lead({ id: "6", status: "queued" }),
        ],
      },
      {
        key: "status:Waiting",
        label: "Waiting for accept",
        isDay: false,
        leads: [lead({ id: "7", status: "invited" })],
      },
    ]);
    assert.equal(summary, "Next sends: Today 2 · Tomorrow 1 · later 3");
  });
});

describe("leadStepLabel", () => {
  const invite: CampaignActivityStep = { position: 1, step_type: "invite" };
  const message: CampaignActivityStep = { position: 2, step_type: "message" };

  it("names the first step a message for an Open Profile lead (SUP-0845)", () => {
    const op = lead({ id: "a", status: "completed", open_profile_sent: true });
    assert.equal(leadStepLabel(op, invite), "Open Profile message");
    assert.notEqual(leadStepLabel(op, message), "Open Profile message");
  });

  it("keeps Connection request for everyone else", () => {
    assert.equal(leadStepLabel(lead({ id: "b", status: "invited" }), invite), "Connection request");
  });
});

describe("waiting on an Open Profile message", () => {
  const waiting = lead({ id: "op", status: "invited", open_profile_sent: true });
  const invite: CampaignActivityStep = { position: 0, step_type: "invite" };

  it("says reply, not accept, and sits with the pending requests", () => {
    assert.equal(leadStatusLabelFor(waiting), "Waiting for reply");
    assert.equal(leadStatusLabelFor(lead({ id: "b", status: "invited" })), "Connection pending");
    assert.equal(inviteFunnelSliceForLead(waiting, 0), "waiting");
    assert.equal(stepHistoryLabel({ lead: waiting, step: invite, job: null }), "Sent · waiting for reply");
  });

  it("is not counted as connected once they reply", () => {
    const replied = lead({ id: "r", status: "replied", open_profile_sent: true });
    assert.equal(inviteFunnelSliceForLead(replied, 0), null);
    assert.equal(inviteFunnelCounts([replied, waiting], 0).total, 1);
  });

  it("hides follow-ups LinkedIn refused", () => {
    const jobs = [{ status: "succeeded" }, { status: "cancelled" }, { status: "failed" }];
    assert.deepEqual(leadJobsToShow(waiting, jobs), [{ status: "succeeded" }]);
  });
});
