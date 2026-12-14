import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { POOL_COLUMN_LAYOUT_VERSION } from "./poolPeople";
import {
  createAllPoolTableViewSettings,
  createDefaultPoolTableViewSettings,
  createPoolTableView,
  normalizePoolTableViewSettings,
  orderPoolTableViews,
  poolTableViewSettingsEqual,
  uniquePoolViewCopyName,
} from "./poolTableViews";
import { templateListSettings } from "./templateListSettings";
import { POOL_CAMPAIGN_ANY, POOL_CAMPAIGN_NONE, POOL_NO_TAGS } from "./poolFilters";

describe("pool table views", () => {
  it("reads old one-choice filters as lists", () => {
    const settings = normalizePoolTableViewSettings({
      sourceFilter: "sales_nav",
      campaignFilter: "not_in_campaign",
      sortField: "company",
      sortOrder: "desc",
    });
    assert.deepEqual(settings.sourceFilter, ["sales_nav"]);
    assert.deepEqual(settings.campaignFilter, [POOL_CAMPAIGN_NONE]);
    assert.equal(settings.contactFilter, "all");
    assert.equal(settings.linkedinFilter, "all");
    assert.equal(settings.dateAddedFilter, "all");
    assert.deepEqual(settings.tagFilter, []);
    assert.deepEqual(settings.fitFilter, []);
    assert.deepEqual(settings.statusFilter, []);
    assert.deepEqual(settings.headcountFilter, []);
    assert.equal(settings.cityFilter, "");
    assert.equal(settings.postcodeFilter, "");
    assert.equal(settings.industryFilter, "");
    assert.equal(settings.sortField, "company");
    assert.equal(settings.sortOrder, "desc");
    assert.equal(settings.grouping.field, null);
  });

  it("maps old campaign, tag, fit and status picks", () => {
    const one = normalizePoolTableViewSettings({
      campaignFilter: "all",
      campaignIdFilter: "c-123",
      tagFilter: "none",
      fitFilter: "good",
      statusFilter: "connected",
    });
    assert.deepEqual(one.campaignFilter, ["c-123"]);
    assert.deepEqual(one.tagFilter, [POOL_NO_TAGS]);
    assert.deepEqual(one.fitFilter, ["good"]);
    assert.deepEqual(one.statusFilter, ["connected"]);
    assert.equal("campaignIdFilter" in one, false);
    const any = normalizePoolTableViewSettings({ campaignFilter: "in_campaign" });
    assert.deepEqual(any.campaignFilter, [POOL_CAMPAIGN_ANY]);
  });

  it("keeps lists and drops junk", () => {
    const settings = normalizePoolTableViewSettings({
      statusFilter: ["connected", "replied", "nope", 4],
      fitFilter: ["good", "ok", "great"],
      tagFilter: ["VIP", "vip", " Hot "],
      sourceFilter: ["sales_nav", "google_maps"],
    });
    assert.deepEqual(settings.statusFilter, ["connected", "replied"]);
    assert.deepEqual(settings.fitFilter, ["good", "ok"]);
    assert.deepEqual(settings.tagFilter, ["VIP", "Hot"]);
    assert.deepEqual(settings.sourceFilter, ["sales_nav", "google_maps"]);
  });

  it("keeps contact, LinkedIn, date, and tag filters", () => {
    const settings = normalizePoolTableViewSettings({
      contactFilter: "both",
      linkedinFilter: "has",
      dateAddedFilter: "7d",
      tagFilter: "Hot",
      grouping: { field: "tags", order: "asc", manualOrder: {} },
    });
    assert.equal(settings.contactFilter, "both");
    assert.equal(settings.linkedinFilter, "has");
    assert.equal(settings.dateAddedFilter, "7d");
    assert.deepEqual(settings.tagFilter, ["Hot"]);
    assert.equal(settings.grouping.field, "tags");
    assert.equal(settings.columnVisibility.tags, true);
  });

  it("normalizes excluded tags and defaults old views to none", () => {
    assert.deepEqual(normalizePoolTableViewSettings({}).excludeTags, []);
    const settings = normalizePoolTableViewSettings({
      excludeTags: [" Personal ", "personal", 3, "", "Cold"],
    });
    assert.deepEqual(settings.excludeTags, ["Personal", "Cold"]);
  });

  it("keeps headcount, city, postcode, and industry filters", () => {
    const settings = normalizePoolTableViewSettings({
      headcountFilter: ["11-50", "unknown", "11-50", ""],
      cityFilter: "  Manchester ",
      postcodeFilter: "M1",
      industryFilter: "Plumber",
    });
    assert.deepEqual(settings.headcountFilter, ["11-50", "unknown"]);
    assert.equal(settings.cityFilter, "Manchester");
    assert.equal(settings.postcodeFilter, "M1");
    assert.equal(settings.industryFilter, "Plumber");
  });

  it("resets views saved before the 30 Nov layout to the new default columns", () => {
    const settings = normalizePoolTableViewSettings({
      columnVisibility: {
        title: true,
        company: true,
        website: true,
        source: true,
        campaign: true,
        created_at: true,
        linkedin: true,
        address: false,
      },
      columnOrder: [
        "title",
        "company",
        "website",
        "source",
        "campaign",
        "created_at",
        "linkedin",
      ],
    });
    assert.equal(settings.columnVisibility.title, false);
    assert.equal(settings.columnVisibility.company, false);
    assert.equal(settings.columnVisibility.website, false);
    assert.equal(settings.columnVisibility.contact_info, false);
    assert.equal(settings.columnVisibility.source, false);
    assert.equal(settings.columnVisibility.linkedin, false);
    assert.equal(settings.columnVisibility.headcount, true);
    assert.equal(settings.columnVisibility.address, false);
    assert.equal(settings.columnLayoutVersion, POOL_COLUMN_LAYOUT_VERSION);
    assert.deepEqual(settings.columnOrder.slice(0, 6), [
      "fit",
      "headcount",
      "tags",
      "status",
      "campaign",
      "created_at",
    ]);
  });

  it("drops legacy email and phone columns", () => {
    const settings = normalizePoolTableViewSettings({
      columnLayoutVersion: 2,
      columnVisibility: {
        title: false,
        company: false,
        email: true,
        phone: true,
        website: false,
        source: true,
        campaign: true,
        created_at: true,
        linkedin: true,
        address: false,
      },
      columnOrder: ["email", "phone", "source"],
    } as never);
    assert.equal(settings.columnVisibility.contact_info, false);
    assert.equal(
      settings.columnOrder.includes("email" as never),
      false
    );
    assert.equal(
      settings.columnOrder.includes("phone" as never),
      false
    );
  });

  it("keeps Contact Info hidden after the current layout version", () => {
    const settings = normalizePoolTableViewSettings({
      columnLayoutVersion: POOL_COLUMN_LAYOUT_VERSION,
      columnVisibility: {
        contact_info: false,
        title: false,
        company: false,
        website: false,
        source: true,
        campaign: true,
        created_at: true,
        linkedin: true,
        address: false,
        tags: true,
      },
    });
    assert.equal(settings.columnVisibility.contact_info, false);
  });

  it("treats matching settings as equal", () => {
    const a = createDefaultPoolTableViewSettings();
    const b = normalizePoolTableViewSettings({
      ...a,
      sourceFilter: "all",
    });
    assert.equal(poolTableViewSettingsEqual(a, b), true);
  });

  it("names duplicated views with copy, then a number", () => {
    assert.equal(uniquePoolViewCopyName("All", ["All"]), "All copy");
    assert.equal(
      uniquePoolViewCopyName("All", ["All", "All copy"]),
      "All copy 2"
    );
    assert.equal(
      uniquePoolViewCopyName("Warm leads", ["All", "Warm leads"]),
      "Warm leads copy"
    );
  });

  it("moves the old Name A-Z default over to Sales Nav order", () => {
    const settings = normalizePoolTableViewSettings({
      sortField: "name",
      sortOrder: "asc",
    });
    assert.equal(settings.sortField, "import_order");
    assert.equal(settings.sortOrder, "asc");
  });

  it("keeps Name A-Z when someone picked it after the change", () => {
    const settings = normalizePoolTableViewSettings({
      sortField: "name",
      sortOrder: "asc",
      sortVersion: 1,
    });
    assert.equal(settings.sortField, "name");
  });

  it("moves Connections lists on the old default to newest connection first", () => {
    const settings = normalizePoolTableViewSettings({
      sortField: "import_order",
      sortOrder: "asc",
      sortVersion: 1,
      smartTemplate: "connections",
    });
    assert.equal(settings.sortField, "connected");
    assert.equal(settings.sortOrder, "desc");
  });

  it("keeps a sort someone picked on a Connections list", () => {
    const settings = normalizePoolTableViewSettings({
      sortField: "name",
      sortOrder: "asc",
      sortVersion: 1,
      smartTemplate: "connections",
    });
    assert.equal(settings.sortField, "name");
  });

  it("defaults new views to Sales Nav order", () => {
    assert.equal(createDefaultPoolTableViewSettings().sortField, "import_order");
  });

  it("groups All by fit (30 Nov); other tabs start ungrouped", () => {
    assert.equal(createAllPoolTableViewSettings().grouping.field, "fit");
    assert.equal(createDefaultPoolTableViewSettings().grouping.field, null);
    // A saved All tab from before moves to fit once...
    const old = { grouping: { field: null, thenBy: [], order: "asc", manualOrder: {} } };
    assert.equal(normalizePoolTableViewSettings(old, { allView: true }).grouping.field, "fit");
    assert.equal(normalizePoolTableViewSettings(old).grouping.field, null);
    // ...keeps a grouping the coach chose...
    const byCompany = { grouping: { field: "company", thenBy: [], order: "asc", manualOrder: {} } };
    assert.equal(normalizePoolTableViewSettings(byCompany, { allView: true }).grouping.field, "company");
    // ...and stays ungrouped once the coach turns grouping off.
    const turnedOff = normalizePoolTableViewSettings({ ...createAllPoolTableViewSettings(), grouping: old.grouping });
    assert.equal(normalizePoolTableViewSettings(turnedOff, { allView: true }).grouping.field, null);
  });

  it("groups VIP by connected (4 Dec), once, keeping a grouping the coach chose", () => {
    const ungrouped = { grouping: { field: null, thenBy: [], order: "asc", manualOrder: {} }, groupingVersion: 1 };
    assert.equal(normalizePoolTableViewSettings({ ...ungrouped, smartTemplate: "vip" }).grouping.field, "connected");
    assert.equal(normalizePoolTableViewSettings({ ...ungrouped, smartTemplate: "referral" }).grouping.field, null);
    const byFit = { ...ungrouped, smartTemplate: "vip", grouping: { ...ungrouped.grouping, field: "fit" } };
    assert.equal(normalizePoolTableViewSettings(byFit).grouping.field, "fit");
    const turnedOff = normalizePoolTableViewSettings({ ...ungrouped, smartTemplate: "vip", groupingVersion: 2 });
    assert.equal(turnedOff.grouping.field, null);
  });

  it("puts Connected owners ahead of All while it leads the order (14 Dec)", () => {
    const tab = (id: string, name: string, template?: string) =>
      createPoolTableView(name, template ? templateListSettings(template).settings : createDefaultPoolTableViewSettings(), { id });
    const tabs = [
      tab("all", "All"),
      tab("c", "Connections", "connections"),
      tab("o", "Connected owners", "connected-owners"),
      tab("v", "VIP", "vip"),
    ];
    const ids = (order: string[]) => orderPoolTableViews(tabs, order).map((view) => view.id);
    assert.deepEqual(ids(["o", "c", "v"]), ["o", "all", "c", "v"]);
    // Dragged further along: All is first again.
    assert.deepEqual(ids(["c", "o", "v"]), ["all", "c", "o", "v"]);
    assert.deepEqual(ids(["v", "o", "c"]), ["all", "v", "o", "c"]);
  });
});
