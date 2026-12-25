import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanCampaignStepsForSave, reuseStepIds, stepIdsNowAuto } from "./campaignStepReplace";

describe("cleanCampaignStepsForSave", () => {
  it("keeps invite A/B variants and reindexes positions", () => {
    const cleaned = cleanCampaignStepsForSave([
      {
        id: "11111111-1111-4111-8111-111111111111",
        position: 4,
        step_type: "invite",
        body: "Hi {{first_name}}",
        variants: [
          { key: "A", label: "A", body: "Note A" },
          { key: "B", label: "B", body: "Note B" },
        ],
      },
      {
        position: 9,
        step_type: "wait",
        wait_hours: 24,
      },
    ]);
    assert.equal(cleaned.length, 2);
    assert.equal(cleaned[0]?.id, "11111111-1111-4111-8111-111111111111");
    assert.equal(cleaned[0]?.position, 0);
    assert.equal(cleaned[0]?.step_type, "invite");
    assert.deepEqual(
      cleaned[0]?.variants.map((v) => v.key),
      ["A", "B"]
    );
    assert.equal(cleaned[1]?.id, undefined);
    assert.equal(cleaned[1]?.position, 1);
  });

  it("drops duplicate ids so two rows never share a primary key", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const cleaned = cleanCampaignStepsForSave([
      { id, position: 0, step_type: "invite", body: "A" },
      { id, position: 1, step_type: "invite", body: "B" },
    ]);
    assert.equal(cleaned[0]?.id, id);
    assert.equal(cleaned[1]?.id, undefined);
  });

  it("keeps a manual message with fallback turned off", () => {
    const cleaned = cleanCampaignStepsForSave([
      {
        position: 0,
        step_type: "message",
        body: "Hi",
        send_mode: "remind",
        fallback_hours: null,
      },
    ]);
    assert.equal(cleaned[0]?.send_mode, "remind");
    assert.equal(cleaned[0]?.fallback_hours, null);
  });

  it("keeps BOSS level variants on the completed follow-up email", () => {
    const cleaned = cleanCampaignStepsForSave([
      {
        position: 0,
        step_type: "email",
        body: "Level 1",
        variants: [
          { key: "1", label: "Level 1 · Overwhelmed", body: "Level 1" },
          { key: "3", label: "Level 3 · Organised", body: "Level 3" },
          { key: "5", label: "Level 5 · Owner", body: "Level 5" },
        ],
      },
    ]);
    assert.deepEqual(
      cleaned[0]?.variants.map((variant) => variant.key),
      ["1", "3", "5"]
    );
  });

  it("keeps a connection request the coach sends by hand, with no auto-send after a wait", () => {
    const [invite, email] = cleanCampaignStepsForSave([
      { position: 0, step_type: "invite", body: "Hi", send_mode: "remind", fallback_hours: 24 },
      { position: 1, step_type: "email", body: "Hi", send_mode: "remind" },
    ]);
    assert.equal(invite?.send_mode, "remind");
    assert.equal(invite?.fallback_hours, null);
    assert.equal(email?.send_mode, "auto");
  });

  it("drops unknown step types", () => {
    const cleaned = cleanCampaignStepsForSave([
      {
        position: 0,
        step_type: "not-a-step",
        body: "x",
      },
      { position: 1, step_type: "invite", body: "Hi" },
    ]);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0]?.position, 0);
    assert.equal(cleaned[0]?.body, "Hi");
  });
});

describe("reuseStepIds", () => {
  const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
  const old = [
    { id: id(1), step_type: "invite", body: "as COO" },
    { id: id(2), step_type: "wait", body: null, wait_hours: "2.0" },
    { id: id(3), step_type: "message", body: "First" },
    { id: id(4), step_type: "wait", body: null, wait_hours: 24 },
    { id: id(5), step_type: "message", body: "Second" },
  ];
  const ids = (steps: Parameters<typeof cleanCampaignStepsForSave>[0]) =>
    reuseStepIds(cleanCampaignStepsForSave(steps), old).map((s) => s.id);

  it("keeps every id when Ava changes one word", () => {
    assert.deepEqual(
      ids([
        { step_type: "invite", body: "as Ops Director" },
        { step_type: "wait", wait_hours: 2 },
        { step_type: "message", body: "First" },
        { step_type: "wait", wait_hours: 24 },
        { step_type: "message", body: "Second" },
      ]),
      [id(1), id(2), id(3), id(4), id(5)]
    );
  });

  it("matches unchanged messages first when one is added or dropped", () => {
    assert.deepEqual(
      ids([
        { step_type: "invite", body: "as COO" },
        { step_type: "message", body: "New" },
        { step_type: "message", body: "First" },
        { step_type: "message", body: "Second" },
      ]),
      [id(1), undefined, id(3), id(5)]
    );
    assert.deepEqual(ids([{ step_type: "message", body: "Second" }]), [id(5)]);
  });

  it("never uses an id twice, and never across step types", () => {
    const got = ids([
      { step_type: "message", body: "a" },
      { step_type: "message", body: "b" },
      { step_type: "message", body: "c" },
      { step_type: "email", body: "d" },
    ]);
    assert.deepEqual(got, [id(3), id(5), undefined, undefined]);
  });

  it("leaves the editor's steps alone", () => {
    assert.deepEqual(
      ids([
        { id: id(1), step_type: "invite", body: "as COO" },
        { step_type: "message", body: "Added in the editor" },
      ]),
      [id(1), undefined]
    );
  });
});

describe("stepIdsNowAuto", () => {
  it("picks only the steps switched from manual to automatic, never calls", () => {
    const old = [
      { id: "invite", send_mode: "remind" },
      { id: "message", send_mode: "remind" },
      { id: "still-manual", send_mode: "remind" },
      { id: "always-auto", send_mode: "auto" },
      { id: "call", send_mode: "remind" },
    ];
    assert.deepEqual(
      stepIdsNowAuto(
        [
          { id: "invite", step_type: "invite", send_mode: "auto" },
          { id: "message", step_type: "message", send_mode: "auto" },
          { id: "still-manual", step_type: "message", send_mode: "remind" },
          { id: "always-auto", step_type: "message", send_mode: "auto" },
          { id: "call", step_type: "call", send_mode: "auto" },
          { step_type: "message", send_mode: "auto" },
        ],
        old
      ),
      ["invite", "message"]
    );
  });
});
