import assert from "node:assert/strict";
import test from "node:test";

import { isOpenMedia, lessonMediaPath, memberMediaUrl } from "./memberMedia";

const BASE = "https://x.supabase.co/storage/v1/object/public";

test("lesson files go through the sign-in check", () => {
  assert.equal(memberMediaUrl(`${BASE}/academy-lessons/c/l/a%20b.mp4?v=1`), "/api/academy/media/c/l/a%20b.mp4");
});

test("other links are left alone", () => {
  for (const url of ["https://youtu.be/abc", `${BASE}/community-posts/u/a.mp4`, "/tutorials/a.jpg", ""]) {
    assert.equal(memberMediaUrl(url), url);
    assert.equal(lessonMediaPath(url), null);
  }
});

test("only how-to videos and the intro are open", () => {
  assert.equal(isOpenMedia("tutorials/a.mp4"), true);
  assert.equal(isOpenMedia("new-academy/intro.mp4"), true);
  assert.equal(isOpenMedia("win-clients/tutorials/a.mp4"), false);
});
