import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ownWords, sharingVerdict, thanksVerdict, type ThanksReply } from "./thankYouCloseRules";

const ticket = { created_by: "coach", source: "direct" };
const bca = (body = "Hi Bruce, nothing for you to do."): ThanksReply => ({ id: "b", created_by: "zander", body });
const coach = (body: string, extra: Partial<ThanksReply> = {}): ThanksReply => ({ id: "c", created_by: "coach", body, ...extra });

describe("thanksVerdict", () => {
  it("asks about a thank-you straight after BCA answered (SUP-0845)", () => {
    const v = thanksVerdict(ticket, [
      bca(),
      coach("Thanks for the explanation.\n\nOn Wed, Dec 9, 2026 at 4:48 AM Profit Coach Support <\nsupport@businesscoachacademy.com> wrote:"),
    ]);
    assert.equal(v.kind, "ask");
    assert.equal(v.kind === "ask" && v.candidate.text, "Thanks for the explanation.");
  });

  it("never on the coach's first message", () => {
    assert.equal(thanksVerdict(ticket, []).kind, "none");
    assert.equal(thanksVerdict(ticket, [coach("Thanks for your help")]).kind, "none");
  });

  it("asks when BCA opened the chat and the coach thanks", () => {
    assert.equal(thanksVerdict({ ...ticket, source: "admin_created" }, [coach("Thank you!")]).kind, "ask");
  });

  it("not when the coach's thanks follows their own message", () => {
    assert.equal(thanksVerdict(ticket, [bca(), coach("One more thing"), coach("Thanks")]).kind, "none");
  });

  it("not when BCA spoke last, or there's no thanks", () => {
    assert.equal(thanksVerdict(ticket, [coach("Hi"), bca()]).kind, "none");
    assert.equal(thanksVerdict(ticket, [bca(), coach("Absolutely.")]).kind, "none");
  });

  it("keeps a thanks with a question, a picture or many words", () => {
    assert.equal(thanksVerdict(ticket, [bca(), coach("Thanks, and when does it start?")]).kind, "keep");
    assert.equal(thanksVerdict(ticket, [bca(), coach("Thanks", { media: [{ url: "x" }] })]).kind, "keep");
    assert.equal(thanksVerdict(ticket, [bca(), coach(`Thanks. ${"More words here. ".repeat(20)}`)]).kind, "keep");
  });

  it("reads each message once, and leaves one BCA already reacted to", () => {
    assert.equal(thanksVerdict(ticket, [bca(), coach("Thanks", { ava_thanks_check: "kept" })]).kind, "none");
    assert.equal(thanksVerdict(ticket, [bca(), coach("Thanks", { seen_reaction: "👍" })]).kind, "none");
  });

  it("Ava's own reply counts as BCA's", () => {
    assert.equal(thanksVerdict(ticket, [{ ...bca(), created_by: "coach", as_ava: true }, coach("Cheers")]).kind, "ask");
  });
});

describe("ownWords", () => {
  it("drops the quoted email", () => {
    assert.equal(ownWords("Many thanks\n\nOn 6 Nov 2026, at 13:53, Support wrote:\n> Hi"), "Many thanks");
  });
});

describe("sharingVerdict", () => {
  const wa = { created_by: "coach", source: "whatsapp" };
  const msg = (id: string, body: string, extra: Partial<ThanksReply> = {}): ThanksReply => ({
    id,
    created_by: "coach",
    body,
    ...extra,
  });

  it("WhatsApp only", () => {
    assert.equal(sharingVerdict(ticket, [bca(), msg("1", "https://youtu.be/x")]).kind, "none");
  });

  it("asks about every coach message since BCA last wrote, with what came before", () => {
    const v = sharingVerdict(wa, [msg("0", "Hi"), bca("Hi John"), msg("1", "Sent a video"), msg("2", "https://youtu.be/x")]);
    assert.equal(v.kind, "ask");
    assert.deepEqual(v.kind === "ask" && v.run.map((r) => r.id), ["1", "2"]);
    assert.deepEqual(v.kind === "ask" && v.earlier.map((r) => r.body), ["Hi", "Hi John"]);
  });

  it("starts after a message BCA reacted to or Ava closed on", () => {
    const v = sharingVerdict(wa, [bca(), msg("1", "Sent an image", { seen_reaction: "😂" }), msg("2", "https://youtu.be/x")]);
    assert.deepEqual(v.kind === "ask" && v.run.map((r) => r.id), ["2"]);
    const w = sharingVerdict(wa, [msg("1", "joke", { ava_thanks_check: "shared" }), msg("2", "another")]);
    assert.deepEqual(w.kind === "ask" && w.run.map((r) => r.id), ["2"]);
    assert.deepEqual(w.kind === "ask" && w.earlier.map((r) => r.id), ["1"]);
  });

  it("reads each message once", () => {
    assert.equal(sharingVerdict(wa, [bca(), msg("1", "joke", { ava_thanks_check: "shared" })]).kind, "none");
    assert.equal(sharingVerdict(wa, [msg("1", "Hi"), bca()]).kind, "none");
  });

  it("stays open without asking when an earlier message is waiting on BCA, or there are too many", () => {
    const v = sharingVerdict(wa, [bca(), msg("1", "Can you check my list?", { ava_thanks_check: "kept" }), msg("2", "Sent a video")]);
    assert.equal(v.kind, "keep");
    assert.deepEqual(v.kind === "keep" && v.replies.map((r) => r.id), ["2"]);
    const many = Array.from({ length: 11 }, (_, i) => msg(String(i), "Sent a video"));
    assert.equal(sharingVerdict(wa, [bca(), ...many]).kind, "keep");
  });
});
