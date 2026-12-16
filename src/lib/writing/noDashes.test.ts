import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dashStreamCleaner, noDashes, noDashesDeep } from "./noDashes";

describe("noDashes", () => {
  it("never leaves an em dash", () => {
    assert.equal(noDashes("Proof is weak—no named client."), "Proof is weak, no named client.");
    assert.equal(noDashes("Win them — and keep them — for years."), "Win them, and keep them, for years.");
    assert.equal(noDashes("10—50 staff"), "10–50 staff");
    assert.equal(noDashes("Three things:\n— cash"), "Three things:\n- cash");
  });

  it("turns a dash on its own into a comma", () => {
    assert.equal(noDashes("It works – mostly."), "It works, mostly.");
    assert.equal(noDashes("Fast - and cheap."), "Fast, and cheap.");
    assert.equal(noDashes("Growth – \"turnover grew\""), "Growth, \"turnover grew\"");
    assert.equal(noDashes("In 2008 – the crash – I started."), "In 2008, the crash, I started.");
  });

  it("keeps ranges, joined words, bullets and hyphens", () => {
    const fine = [
      "£1m–£5m and 10–50 people, 1939–1945",
      "£1m – £5m, 3 - 5 years",
      "A well-run, owner-led business, Monday–Friday.",
      "Three things:\n- cash\n– margin\n  - people",
      "Score -5 and -2.",
    ];
    for (const text of fine) assert.equal(noDashes(text), text);
  });

  it("keeps the writer's own commas and drops a dash at the end of a line", () => {
    assert.equal(noDashes("Hi Sam,\n\nFair point – thanks."), "Hi Sam,\n\nFair point, thanks.");
    assert.equal(noDashes("Cheers —\nMark"), "Cheers\nMark");
    assert.equal(noDashes("Cheers -\nMark"), "Cheers\nMark");
    assert.equal(noDashes("It works — ."), "It works.");
  });

  it("cleans every string in an object", () => {
    assert.deepEqual(noDashesDeep({ a: "x — y", b: ["1–2", 3], c: null }), { a: "x, y", b: ["1–2", 3], c: null });
  });

  it("gives the same answer when the text streams in a character at a time", () => {
    const text = "Hi Sam,\n\nIt works — mostly. Fast - and cheap, 10 – 50 staff, £1m – £5m.\n- a bullet\nCheers –\nMark";
    for (const size of [1, 2, 3, 7]) {
      const c = dashStreamCleaner();
      let out = "";
      for (let i = 0; i < text.length; i += size) out += c.push(text.slice(i, i + size));
      out += c.flush();
      assert.equal(out, noDashes(text), `pieces of ${size}`);
    }
  });
});
