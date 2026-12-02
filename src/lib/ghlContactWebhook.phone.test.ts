import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fixGhlUsPrefixedPhone } from "./ghlContactWebhook";

describe("fixGhlUsPrefixedPhone", () => {
  it("turns a +1-prefixed UK number back into +44", () => {
    assert.equal(fixGhlUsPrefixedPhone("+107483135425"), "+447483135425");
  });
  it("turns +100 back into an international number", () => {
    assert.equal(fixGhlUsPrefixedPhone("+100393478699843"), "+393478699843");
  });
  it("leaves real US and UK numbers alone", () => {
    assert.equal(fixGhlUsPrefixedPhone("+17706325437"), "+17706325437");
    assert.equal(fixGhlUsPrefixedPhone("+441616604293"), "+441616604293");
    assert.equal(fixGhlUsPrefixedPhone(null), null);
  });
});
