import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  comparePoolPeople,
  groupPoolRowsNested,
  poolDisplayName,
  poolLeadCompany,
  poolRowFitsCampaignChannel,
  poolPlaceFields,
  poolRowMatchesCityFilter,
  poolRowMatchesContactFilter,
  poolRowMatchesDateAddedFilter,
  poolRowMatchesHeadcountFilter,
  poolRowMatchesIndustryFilter,
  poolRowMatchesLinkedInFilter,
  poolRowMatchesPostcodeFilter,
  poolRowMatchesTagFilter,
  sortPoolPeople,
  ukPostcodeMatches,
  type PoolPerson,
} from "./poolPeople";

function person(partial: Partial<PoolPerson>): PoolPerson {
  return {
    id: "1",
    full_name: "Jane Smith",
    first_name: "Jane",
    last_name: "Smith",
    job_title: "Owner",
    company: "Acme Plumbing Ltd",
    linkedin_url: "https://www.linkedin.com/in/jane",
    email: "jane@acme.test",
    phone: "447700900000",
    website: "https://acme.test",
    address: null,
    location: null,
    city: null,
    postcode: null,
    team_size: null,
    open_profile: null,
    linkedin_premium: null,
    industry: null,
    place_id: null,
    source: "manual",
    created_at: null,
    tags: [],
    in_campaign: false,
    campaign_ids: [],
    blacklisted: false,
    campaignable: true,
    linkedinCampaignable: true,
    emailCampaignable: true,
    whatsappCampaignable: true,
    canFindPerson: false,
    contact_id: null,
    ...partial,
  };
}

describe("pool lead display", () => {
  it("strips Ltd from a Maps business name and hides duplicate company", () => {
    const row = person({
      full_name: "121 Plumbing Solutions LTD",
      company: "121 Plumbing Solutions LTD",
      linkedin_url: null,
      place_id: "ChIJM5Q-I-2_eEgReajl80S6RPc",
      canFindPerson: true,
      campaignable: false,
      linkedinCampaignable: false,
      emailCampaignable: false,
    });
    assert.equal(poolDisplayName(row), "121 Plumbing Solutions");
    assert.equal(poolLeadCompany(row), null);
  });

  it("keeps a person name and a distinct company without Ltd", () => {
    const row = person({});
    assert.equal(poolDisplayName(row), "Jane Smith");
    assert.equal(poolLeadCompany(row), "Acme Plumbing");
  });
});

describe("poolRowFitsCampaignChannel", () => {
  it("routes LinkedIn vs email eligibility", () => {
    const withBoth = person({});
    const emailOnly = person({
      linkedin_url: null,
      linkedinCampaignable: false,
      emailCampaignable: true,
      campaignable: true,
    });
    const liOnly = person({
      email: null,
      emailCampaignable: false,
      linkedinCampaignable: true,
      campaignable: true,
    });
    assert.equal(poolRowFitsCampaignChannel(withBoth, "linkedin"), true);
    assert.equal(poolRowFitsCampaignChannel(withBoth, "email"), true);
    assert.equal(poolRowFitsCampaignChannel(emailOnly, "linkedin"), false);
    assert.equal(poolRowFitsCampaignChannel(emailOnly, "email"), true);
    assert.equal(poolRowFitsCampaignChannel(liOnly, "linkedin"), true);
    assert.equal(poolRowFitsCampaignChannel(liOnly, "email"), false);
    const phoneOnly = person({
      linkedin_url: null,
      email: null,
      linkedinCampaignable: false,
      emailCampaignable: false,
      whatsappCampaignable: true,
      campaignable: true,
    });
    assert.equal(poolRowFitsCampaignChannel(phoneOnly, "whatsapp"), true);
    assert.equal(poolRowFitsCampaignChannel(phoneOnly, "linkedin"), false);
    assert.equal(poolRowFitsCampaignChannel(emailOnly, "whatsapp"), true);
  });
});

describe("pool filters", () => {
  it("matches contact availability", () => {
    const both = person({});
    const emailOnly = person({ phone: null });
    const phoneOnly = person({ email: null });
    const none = person({ email: null, phone: null });
    assert.equal(poolRowMatchesContactFilter(both, "both"), true);
    assert.equal(poolRowMatchesContactFilter(emailOnly, "email"), true);
    assert.equal(poolRowMatchesContactFilter(emailOnly, "phone"), false);
    assert.equal(poolRowMatchesContactFilter(phoneOnly, "phone"), true);
    assert.equal(poolRowMatchesContactFilter(none, "none"), true);
    assert.equal(poolRowMatchesContactFilter(both, "none"), false);
  });

  it("matches date-added buckets", () => {
    const now = Date.parse("2026-09-14T12:00:00.000Z");
    const today = person({ created_at: "2026-09-14T08:00:00.000Z" });
    const week = person({ created_at: "2026-09-10T12:00:00.000Z" });
    const month = person({ created_at: "2026-08-20T12:00:00.000Z" });
    const older = person({ created_at: "2026-07-01T12:00:00.000Z" });
    assert.equal(poolRowMatchesDateAddedFilter(today, "today", now), true);
    assert.equal(poolRowMatchesDateAddedFilter(week, "7d", now), true);
    assert.equal(poolRowMatchesDateAddedFilter(month, "30d", now), true);
    assert.equal(poolRowMatchesDateAddedFilter(older, "older_than_30d", now), true);
    assert.equal(poolRowMatchesDateAddedFilter(week, "today", now), false);
  });

  it("matches tags", () => {
    const tagged = person({ tags: ["Hot", "Local"] });
    const empty = person({ tags: [] });
    assert.equal(poolRowMatchesTagFilter(tagged, "all"), true);
    assert.equal(poolRowMatchesTagFilter(tagged, "hot"), true);
    assert.equal(poolRowMatchesTagFilter(tagged, "missing"), false);
    assert.equal(poolRowMatchesTagFilter(empty, "none"), true);
    assert.equal(poolRowMatchesTagFilter(tagged, "none"), false);
  });

  it("parses city and postcode from a Maps address and a Sales Nav location", () => {
    assert.deepEqual(
      poolPlaceFields({
        address: "12 High Street, Manchester M1 1AA, United Kingdom",
      }),
      { city: "Manchester", postcode: "M1 1AA" }
    );
    assert.deepEqual(
      poolPlaceFields({
        address: "1-3 High St, York YO1 7HH, United Kingdom",
      }),
      { city: "York", postcode: "YO1 7HH" }
    );
    assert.deepEqual(
      poolPlaceFields({
        location: "Greater London, England, United Kingdom",
      }),
      { city: "Greater London", postcode: null }
    );
  });

  it("matches a postcode district without swallowing the next district", () => {
    assert.equal(ukPostcodeMatches("M1 1AA", "M1"), true);
    assert.equal(ukPostcodeMatches("M1A 1AA", "m1"), true);
    assert.equal(ukPostcodeMatches("M14 5AB", "M1"), false);
    assert.equal(ukPostcodeMatches("SW1A 1AA", "SW1"), true);
    assert.equal(ukPostcodeMatches("SW2 1AA", "SW1"), false);
    assert.equal(ukPostcodeMatches("M1 1AA", "M1 1"), true);
  });

  it("matches headcount, city, postcode, and industry", () => {
    const row = person({
      team_size: "11-50",
      location: "Greater London, England, United Kingdom",
      city: "Greater London",
      address: "1 High St, York YO1 7HH, United Kingdom",
      postcode: "YO1 7HH",
      industry: "Plumber",
    });
    assert.equal(poolRowMatchesHeadcountFilter(row, []), true);
    assert.equal(poolRowMatchesHeadcountFilter(row, ["11-50"]), true);
    assert.equal(poolRowMatchesHeadcountFilter(row, ["1-10"]), false);
    assert.equal(poolRowMatchesHeadcountFilter(person({}), ["unknown"]), true);
    assert.equal(poolRowMatchesHeadcountFilter(row, ["unknown"]), false);
    assert.equal(poolRowMatchesCityFilter(row, "london"), true);
    assert.equal(poolRowMatchesCityFilter(row, "york"), true);
    assert.equal(poolRowMatchesCityFilter(row, "leeds"), false);
    assert.equal(poolRowMatchesPostcodeFilter(row, "YO1"), true);
    assert.equal(poolRowMatchesPostcodeFilter(row, "M1"), false);
    assert.equal(poolRowMatchesPostcodeFilter(person({}), "YO1"), false);
    assert.equal(poolRowMatchesIndustryFilter(row, "plumb"), true);
    assert.equal(poolRowMatchesIndustryFilter(row, "electric"), false);
  });

  it("matches LinkedIn profile presence", () => {
    const hasUrl = person({});
    const missing = person({ linkedin_url: null });
    const blank = person({ linkedin_url: "   " });
    assert.equal(poolRowMatchesLinkedInFilter(hasUrl, "all"), true);
    assert.equal(poolRowMatchesLinkedInFilter(missing, "all"), true);
    assert.equal(poolRowMatchesLinkedInFilter(hasUrl, "has"), true);
    assert.equal(poolRowMatchesLinkedInFilter(missing, "has"), false);
    assert.equal(poolRowMatchesLinkedInFilter(blank, "has"), false);
    assert.equal(poolRowMatchesLinkedInFilter(missing, "none"), true);
    assert.equal(poolRowMatchesLinkedInFilter(blank, "none"), true);
    assert.equal(poolRowMatchesLinkedInFilter(hasUrl, "none"), false);
  });
});

describe("comparePoolPeople Sales Nav order", () => {
  it("puts the newest import first, then Sales Nav rank", () => {
    const rows = [
      person({ id: "old-1", full_name: "Aaron", source_rank: 0, source_ranked_at: "2026-10-01T00:00:00Z" }),
      person({ id: "new-2", full_name: "Abby", source_rank: 1, source_ranked_at: "2026-10-10T00:00:00Z" }),
      person({ id: "new-0", full_name: "Zoe", source_rank: 0, source_ranked_at: "2026-10-10T00:00:00Z" }),
      person({ id: "manual", full_name: "Adam", created_at: "2026-10-05T00:00:00Z" }),
    ];
    const sorted = rows
      .slice()
      .sort((a, b) => comparePoolPeople(a, b, "import_order", "asc"))
      .map((row) => row.id);
    assert.deepEqual(sorted, ["new-0", "new-2", "manual", "old-1"]);
  });

  it("puts active LinkedIn users first within an import, then Sales Nav rank", () => {
    const at = "2026-10-10T00:00:00Z";
    const rows = [
      person({ id: "rank0", source_rank: 0, source_ranked_at: at }),
      person({ id: "premium", source_rank: 5, source_ranked_at: at, linkedin_premium: true }),
      person({ id: "open", source_rank: 9, source_ranked_at: at, open_profile: true }),
      person({ id: "rank1", source_rank: 1, source_ranked_at: at }),
    ];
    const sorted = rows
      .slice()
      .sort((a, b) => comparePoolPeople(a, b, "import_order", "asc"))
      .map((row) => row.id);
    assert.deepEqual(sorted, ["open", "premium", "rank0", "rank1"]);
  });
});

describe("grouping by campaign", () => {
  it("makes one group per campaign and lists people in each one they're in", () => {
    const campaigns = new Map([
      ["c1", { name: "Connect", status: "running" }],
      ["c2", { name: "Old one", status: "archived" }],
      ["c3", { name: "Connect", status: "running" }],
    ]);
    const sections = groupPoolRowsNested(
      [
        person({ id: "a", in_campaign: true, campaign_ids: ["c2", "c1"] }),
        person({ id: "b", in_campaign: true, campaign_ids: ["c1"] }),
        person({ id: "c" }),
        person({ id: "d", in_campaign: true, campaign_ids: ["gone"] }),
        person({ id: "e", in_campaign: true, campaign_ids: ["c3"] }),
      ],
      ["campaign"],
      "asc",
      {},
      0,
      "",
      campaigns
    );
    assert.deepEqual(
      sections.map((s) => [s.label, s.people.map((p) => p.id)]),
      [
        ["Connect", ["a", "b"]],
        ["Connect", ["e"]],
        ["Old one (archived)", ["a"]],
        ["Other campaign", ["d"]],
        ["Not in a campaign", ["c"]],
      ]
    );
  });
});

describe("sortPoolPeople", () => {
  const ids = (rows: PoolPerson[]) => rows.map((row) => row.id);

  it("sorts headcount by size, with no headcount last both ways round", () => {
    const rows = [
      person({ id: "none" }),
      person({ id: "big", team_size: "1001-5000" }),
      person({ id: "solo", team_size: "Self-employed" }),
      person({ id: "mid", team_size: "11-50" }),
    ];
    assert.deepEqual(ids(sortPoolPeople(rows, "headcount", "asc")), ["solo", "mid", "big", "none"]);
    assert.deepEqual(ids(sortPoolPeople(rows, "headcount", "desc")), ["big", "mid", "solo", "none"]);
  });

  it("sorts status by how far along they are, newest first within each", () => {
    const rows = [
      person({ id: "new" }),
      person({ id: "replied-old", outreach_status: "replied", outreach_status_at: "2026-10-01T00:00:00Z" }),
      person({ id: "booked", outreach_status: "booked" }),
      person({ id: "replied-new", outreach_status: "replied", outreach_status_at: "2026-12-01T00:00:00Z" }),
    ];
    assert.deepEqual(ids(sortPoolPeople(rows, "status", "desc")), ["booked", "replied-new", "replied-old", "new"]);
    assert.deepEqual(ids(sortPoolPeople(rows, "status", "asc")), ["new", "replied-new", "replied-old", "booked"]);
  });

  it("sorts campaign by name, live before archived, and turns round to who isn't in one", () => {
    const campaigns = new Map([
      ["c1", { name: "Warm", status: "running" }],
      ["c2", { name: "Connect", status: "running" }],
      ["c3", { name: "A old one", status: "archived" }],
    ]);
    const rows = [
      person({ id: "out" }),
      person({ id: "warm", in_campaign: true, campaign_ids: ["c3", "c1"] }),
      person({ id: "old", in_campaign: true, campaign_ids: ["c3"] }),
      person({ id: "connect", in_campaign: true, campaign_ids: ["c2"] }),
    ];
    assert.deepEqual(ids(sortPoolPeople(rows, "campaign", "asc", campaigns)), ["connect", "warm", "old", "out"]);
    assert.equal(sortPoolPeople(rows, "campaign", "desc", campaigns)[0]?.id, "out");
  });

  it("keeps Sales Nav order between people who are level", () => {
    const at = "2026-10-10T00:00:00Z";
    const rows = [
      person({ id: "r2", team_size: "11-50", source_rank: 2, source_ranked_at: at }),
      person({ id: "r0", team_size: "11-50", source_rank: 0, source_ranked_at: at }),
    ];
    assert.deepEqual(ids(sortPoolPeople(rows, "headcount", "desc")), ["r0", "r2"]);
  });
});

describe("grouping by date added", () => {
  it("makes one group a month, newest first, no date last", () => {
    const rows = [
      person({ id: "none" }),
      person({ id: "nov", created_at: "2026-11-20T12:00:00Z" }),
      person({ id: "dec", created_at: "2026-12-02T12:00:00Z" }),
      person({ id: "dec2", created_at: "2026-12-12T12:00:00Z" }),
    ];
    assert.deepEqual(
      groupPoolRowsNested(rows, ["created_at"], "asc").map((s) => [s.label, s.people.map((p) => p.id)]),
      [
        ["December 2026", ["dec", "dec2"]],
        ["November 2026", ["nov"]],
        ["No date", ["none"]],
      ]
    );
  });
});
