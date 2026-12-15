import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { adminReadCursor, blueprintChatPage, replySide } from "./blueprintChat";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 9, 10, minute)).toISOString();
const COACH = "coach-1";

describe("Blueprint chat", () => {
  it("names who wrote a message the way the page chat does", () => {
    assert.equal(replySide({ as_ava: true, created_by: "zander" }, COACH), "ava");
    assert.equal(replySide({ as_ava: false, created_by: COACH }, COACH), "coach");
    assert.equal(replySide({ as_ava: null, created_by: "pam" }, COACH), "bca");
  });

  it("gives each message its page, from the page chat or an old section", () => {
    assert.deepEqual(blueprintChatPage("market:chat", COACH), {
      slug: "market",
      label: "Your Ideal Client",
      href: "/admin/blueprint/coach/market?coach=coach-1",
    });
    assert.equal(blueprintChatPage("story:results", COACH)?.slug, "about");
    assert.equal(blueprintChatPage(null, COACH), null);
    assert.equal(blueprintChatPage("nowhere:chat", COACH), null);
  });

  it("puts BCA's read mark just before the oldest coach message not opened on its page", () => {
    const comments = [
      { section_key: "market:chat", author_side: "bca" as const, created_at: at(1) },
      { section_key: "market:chat", author_side: "coach" as const, created_at: at(2) },
      { section_key: "about:chat", author_side: "coach" as const, created_at: at(5) },
      { section_key: "about:chat", author_side: "ava" as const, created_at: at(6) },
    ];
    // Ideal Client opened after Jack wrote; About You never opened.
    const cursor = adminReadCursor(comments, { "market:chat": at(3) }, at(30));
    assert.equal(cursor, new Date(Date.parse(at(5)) - 1).toISOString());
    // Every page opened: read up to now.
    assert.equal(adminReadCursor(comments, { "market:chat": at(3), "about:chat": at(7) }, at(30)), at(30));
    // Only Ava and BCA wrote: nothing waits.
    assert.equal(adminReadCursor(comments.filter((c) => c.author_side !== "coach"), {}, at(30)), at(30));
  });
});
