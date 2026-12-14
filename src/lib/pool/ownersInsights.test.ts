import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locatePlace } from "@/lib/geo/locatePlace";
import { businessType, ownersInsights, sizeLabel, type InsightRow } from "./ownersInsights";

const uk = (county: string | null) => ({ kind: "uk", county });
const abroad = (country: string | null) => ({ kind: "abroad", country });
const us = (state: string | null) => ({ kind: "abroad", country: "United States", state });

describe("locatePlace", () => {
  const cases: [string | null, unknown][] = [
    ["Hessle, England, United Kingdom", uk("East Riding of Yorkshire")],
    ["Kingston upon Hull, England Metropolitan Area", uk("East Riding of Yorkshire")],
    ["East Riding Of Yorkshire, England, United Kingdom", uk("East Riding of Yorkshire")],
    ["Greater Leeds Area", uk("West Yorkshire")],
    ["Manchester Area, United Kingdom", uk("Greater Manchester")],
    ["London Area, United Kingdom", uk("Greater London")],
    ["Greater Nottingham", uk("Nottinghamshire")],
    ["Greater Brighton and Hove Area", uk("East Sussex")],
    ["Newport, Wales, United Kingdom", uk("Gwent")],
    ["Glasgow, Scotland, United Kingdom", uk("Strathclyde")],
    ["Belfast Metropolitan Area", uk("Antrim")],
    ["United Kingdom", uk(null)],
    ["England, United Kingdom", uk(null)],
    ["York, England, United Kingdom", uk("North Yorkshire")],
    ["New York, New York, United States", us("New York")],
    ["Kelso, New South Wales, Australia", abroad("Australia")],
    ["Greater Melbourne Area", abroad("Australia")],
    ["Greater Boston", us("Massachusetts")],
    ["Atlanta Metropolitan Area", us("Georgia")],
    ["Spain", abroad("Spain")],
    ["United States", us(null)],
    ["Las Vegas, Nevada, United States", us("Nevada")],
    ["Miami-Fort Lauderdale Area", us("Florida")],
    ["Dallas-Fort Worth Metroplex", us("Texas")],
    ["New York City Metropolitan Area", us("New York")],
    ["Greater Phoenix Area", us("Arizona")],
    ["Istanbul, Türkiye", abroad("Türkiye")],
    ["Izmir, Turkey", abroad("Türkiye")],
    ["Dubai, United Arab Emirates", abroad("United Arab Emirates")],
    ["", { kind: "unknown" }],
    [null, { kind: "unknown" }],
  ];
  for (const [text, want] of cases) it(String(text), () => assert.deepEqual(locatePlace(text), want));
});

describe("ownersInsights", () => {
  it("sorts sizes and industries into groups", () => {
    assert.equal(sizeLabel("11-50"), "11 to 50");
    assert.equal(sizeLabel("1,001-5,000"), "Over 200");
    assert.equal(sizeLabel("Self-employed"), "Self-employed");
    assert.equal(sizeLabel(null), null);
    assert.equal(businessType("IT Services and IT Consulting"), "Software and IT");
    assert.equal(businessType("Business Consulting and Services"), "Coaching and consulting");
    assert.equal(businessType("Furniture and Home Furnishings Manufacturing"), "Engineering and manufacturing");
    assert.equal(businessType("Construction"), "Construction and trades");
    assert.equal(businessType("Motor Vehicle Manufacturing"), "Engineering and manufacturing");
    assert.equal(businessType(null), null);
  });

  it("every person is counted once in each chart, known or not", () => {
    const row = (over: Partial<InsightRow>): InsightRow => ({
      index: 0,
      person: { id: "1", name: "A", detail: null, url: null, note: null },
      place: { kind: "unknown" }, teamSize: null, industry: null, connectedAt: null, posts: 0, postsCheckedAt: null,
      engaged: null, engagedAt: null, waitingSince: null, ...over,
    });
    const now = Date.parse("2026-12-14T12:00:00Z");
    const r = ownersInsights(
      [
        row({ place: { kind: "uk", county: "Kent" }, teamSize: "1-10", industry: "Construction", connectedAt: "2012-01-01T00:00:00Z", posts: 2 }),
        row({ place: { kind: "uk", county: null }, connectedAt: "2026-12-01T00:00:00Z" }),
        row({ place: { kind: "abroad", country: "Spain" } }),
        row({}),
        row({ place: { kind: "abroad", country: "United States", state: "Ohio" } }),
      ].map((r, index) => ({ ...r, index })),
      now
    );
    const sum = (l: { count: number }[]) => l.reduce((s, x) => s + x.count, 0);
    assert.equal(sum([...r.uk.counties, r.uk.noCounty, ...r.abroad.countries, r.placeUnknown]), 5);
    assert.equal(sum([...r.us.states, r.us.noState]), r.us.total);
    assert.equal(sum([...r.sizes, r.sizeUnknown]), 5);
    assert.equal(sum([...r.types, r.typeUnknown]), 5);
    assert.equal(sum([...r.ages, r.ageUnknown]), 5);
    // Each group knows who is in it.
    assert.deepEqual(r.uk.counties, [{ label: "Kent", count: 1, at: [0] }]);
    assert.deepEqual(r.us.states, [{ label: "Ohio", count: 1, at: [4] }]);
    assert.deepEqual(r.sizeUnknown.at, [1, 2, 3, 4]);
    assert.equal(r.fiveYears, 1);
    assert.equal(r.posted.count, 1);
  });
});
