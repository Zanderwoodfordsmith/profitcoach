import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { v2LeadLists, v2LinkedInSearch } from "@/lib/unipile/v2/api";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers every call with `answer` and keeps what was asked. */
function standIn(answer: (url: URL) => unknown) {
  process.env.UNIPILE_V2_API_KEY = "test";
  const asked: { method: string; path: string; body: unknown }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    asked.push({
      method: init?.method ?? "GET",
      path: url.pathname + url.search,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(JSON.stringify(answer(url)), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return asked;
}

it("a lead list is read page by page until everyone on it is in", async () => {
  const people = Array.from({ length: 5 }, (_, i) => ({ id: `ACw${i}`, display_name: `Person ${i}` }));
  const asked = standIn((url) => {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    return { data: people.slice(offset, offset + 2), total_count: 5 };
  });
  const url = "https://www.linkedin.com/sales/lists/people/12345";
  let cursor: string | null = null;
  let found = 0;
  do {
    const page = await v2LinkedInSearch({ account_id: "acc_1", limit: 2, ...(cursor ? { cursor } : { url }) });
    assert.ok(page.ok);
    found += page.data!.items.length;
    cursor = page.data!.cursor;
  } while (cursor);
  assert.equal(found, 5);
  assert.deepEqual(
    asked.map((a) => a.path),
    [
      "/v2/acc_1/linkedin/sales-navigator/lead-lists/12345?limit=2",
      "/v2/acc_1/linkedin/sales-navigator/lead-lists/12345?offset=2&limit=2",
      "/v2/acc_1/linkedin/sales-navigator/lead-lists/12345?offset=4&limit=2",
    ]
  );
  assert.deepEqual(asked[0], { method: "POST", path: asked[0].path, body: {} });
});

it("lead lists come back with their name and how many are on them", async () => {
  standIn(() => ({ data: [{ id: "LEAD_7", name: "Kent owners", items_count: 212 }, { id: "8", name: "" }] }));
  const res = await v2LeadLists("acc_1");
  assert.deepEqual(res.data, [
    { id: "7", name: "Kent owners", count: 212 },
    { id: "8", name: "Lead list", count: null },
  ]);
});
