import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ownWords, thanksVerdict, type ThanksReply } from "./thankYouCloseRules";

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
