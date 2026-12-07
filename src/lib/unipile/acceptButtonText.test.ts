import assert from "node:assert/strict";
import { test } from "node:test";
import { isAcceptButtonText } from "./acceptButtonText";

test("LinkedIn's Accept button wording is not a reply", () => {
  for (const text of [
    "Hi Bruce, Thanks for reaching out. I'd like to learn more.",
    "Hi Bruce,\n\nThanks for reaching out. I’d like to learn more.",
    "I'm happy to connect, Amit",
    "I’m happy to connect.",
  ]) {
    assert.equal(isAcceptButtonText(text), true, text);
  }
});

test("anything the person typed is a reply", () => {
  for (const text of [
    "",
    null,
    "Hi Bruce, Thanks for reaching out, but I'm not interested.",
    "Hi Bruce, Thanks for reaching out. I'd like to learn more. Are you free Tuesday?",
    "I'm happy to connect, what do you do?",
    "I'm happy to connect, Amit. How can I help?",
    "Happy to connect",
  ]) {
    assert.equal(isAcceptButtonText(text), false, String(text));
  }
});
