import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanShareLink } from "./publishing";

test("drops LinkedIn's trackingId (SUP-0901)", () => {
  assert.equal(
    cleanShareLink(
      "https://www.linkedin.com/pulse/january-too-late-start-planning-mark-cadbury-l0nfe/?trackingId=yh%2BCEYWYSTW7E5MDjArjsQ%3D%3D"
    ),
    "https://www.linkedin.com/pulse/january-too-late-start-planning-mark-cadbury-l0nfe/"
  );
});

test("keeps real query values and drops utm tags", () => {
  assert.equal(
    cleanShareLink(" https://example.com/a?id=7&utm_source=li#top "),
    "https://example.com/a?id=7"
  );
});

test("leaves empty and odd values alone", () => {
  assert.equal(cleanShareLink(""), null);
  assert.equal(cleanShareLink(null), null);
  assert.equal(cleanShareLink("not a url"), "not a url");
});
