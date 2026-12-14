import assert from "node:assert/strict";
import { test } from "node:test";

import { draftedAnswer } from "@/lib/launch/draftOverlay";

import { addedToList, linesStillThere, withAvaLines } from "./addedLines";
import { sectionByKey } from "./blueprint";
import { sanitizePayloadPatch } from "./sanitize";
import { keepSignedLines } from "./sectionWorkflow";
import { emptyPracticePayload, sourced } from "./sourced";

const own = ["- owner of a 20-person firm — family run", "Tired of firefighting"];

test("the coach's lines are always kept, first, word for word", () => {
  assert.deepEqual(withAvaLines(own, ["Early 50s", "Founder and MD"]), [...own, "Early 50s", "Founder and MD"]);
  // Ava repeats one with other punctuation, leaves the other out: still theirs, once each.
  assert.deepEqual(withAvaLines(own, ["Owner of a 20-person firm, family run", "Early 50s"]), [...own, "Early 50s"]);
  assert.deepEqual(withAvaLines(own, []), own);
  // Up to 7 lines, and never at the coach's expense.
  assert.equal(withAvaLines(own, Array.from({ length: 20 }, (_, i) => `Line ${i}`)).length, 7);
});

test("what's released: their lines untouched, hers marked", () => {
  const draft = withAvaLines(own, ["Early 50s"]);
  assert.deepEqual(addedToList(draft, own, own), { lines: [...own, "Early 50s"], added: ["Early 50s"] });
  // The boxes strip bullets and give each line a capital; the coach's own words still go back as they were.
  assert.deepEqual(addedToList(["Owner of a 20-person firm — family run", "Tired of firefighting", "Early 50s"], own, own).lines, [...own, "Early 50s"]);
});

test("a coach who changed their list after the draft keeps what they have now", () => {
  const now = ["Owner of a 30-person firm", "Wants Fridays off"];
  assert.deepEqual(addedToList(withAvaLines(own, ["Early 50s"]), own, now), { lines: [...now, "Early 50s"], added: ["Early 50s"] });
});

test("marks survive a save, and go when the line is reworded or removed", () => {
  const save = (value: string[], added: string[]) =>
    sanitizePayloadPatch({ client: { pains_now: { value, added, source: "coach_edit", updated_at: "2026-12-14T10:00:00.000Z" } } }, "coach_edit")?.client?.pains_now;
  assert.deepEqual(save(["Mine", "Hers"], ["Hers"])?.added, ["Hers"]);
  assert.equal(save(["Mine", "Hers, in my words"], ["Hers"])?.added, undefined);
  assert.equal(save(["Mine"], ["Hers"])?.added, undefined);
  assert.deepEqual(linesStillThere(undefined, ["Mine"]), []);
});

test("Looks good on the section keeps the lines Ava added", () => {
  const field = sectionByKey("market:grid")!.section.fields!.find((f) => f.path === "client.pains_now")!;
  const prev = emptyPracticePayload();
  prev.client.pains_now = sourced(["Mine"], "coach_edit", "2026-12-14T09:00:00.000Z");
  const released = { ...prev, client: { ...prev.client, pains_now: draftedAnswer(prev, field, { value: "Mine\nHers", own: ["Mine"] }, "admin") as typeof prev.client.pains_now } };
  assert.deepEqual(released.client.pains_now?.added, ["Hers"]);
  const at = (stamp: string) => ({ ...released, review: { ...released.review, approved_sections: sourced({ "market:grid": stamp }, "coach_edit") } });
  // A sign-off from before the release doesn't count.
  assert.deepEqual(keepSignedLines(released, at("2026-12-14T09:30:00.000Z")).client.pains_now?.added, ["Hers"]);
  const signed = keepSignedLines(released, at("2999-01-01T00:00:00.000Z")).client.pains_now;
  assert.equal(signed?.added, undefined);
  assert.deepEqual(signed?.value, ["Mine", "Hers"]);
});
