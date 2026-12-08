import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  coachClientsTabItems,
  getClientsTabItems,
} from "../../components/layout/dashboardNavItems";
import {
  GET_CLIENTS_LAST_TAB_KEYS,
  getClientsHubHomeHref,
  getClientsLastTabKeyForPathname,
  hrefForGetClientsLastTab,
  readGetClientsLastTabHref,
  readToolsHubPageHref,
  rememberGetClientsLastTab,
  rememberToolsHubPage,
  toolsHubPageForPathname,
  type StorageLike,
} from "./lastHubTab";

function memoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("getClientsLastTabKeyForPathname", () => {
  it("maps tab roots and nested routes to tab keys", () => {
    assert.equal(
      getClientsLastTabKeyForPathname("/coach/campaigns"),
      "campaigns"
    );
    assert.equal(
      getClientsLastTabKeyForPathname("/coach/campaigns/abc/edit"),
      "campaigns"
    );
    assert.equal(
      getClientsLastTabKeyForPathname("/admin/conversations"),
      "conversations"
    );
    assert.equal(getClientsLastTabKeyForPathname("/coach/calls"), "calls");
    assert.equal(
      getClientsLastTabKeyForPathname(
        "/coach/pipeline/11111111-1111-1111-1111-111111111111"
      ),
      "prospects"
    );
    assert.equal(
      getClientsLastTabKeyForPathname("/admin/content"),
      "content"
    );
    assert.equal(getClientsLastTabKeyForPathname("/coach/toolkit/links"), "links");
  });

  it("ignores hub satellites and other apps", () => {
    assert.equal(
      getClientsLastTabKeyForPathname("/coach/first-campaign"),
      null
    );
    assert.equal(
      getClientsLastTabKeyForPathname("/coach/community"),
      null
    );
    assert.equal(getClientsLastTabKeyForPathname("/login"), null);
  });
});

describe("session last tab", () => {
  it("falls back to Conversations when nothing is stored", () => {
    const storage = memoryStorage();
    assert.equal(
      readGetClientsLastTabHref("/coach", storage),
      "/coach/conversations"
    );
    assert.equal(getClientsHubHomeHref("/admin"), "/admin/conversations");
  });

  it("remembers the last Get Clients tab for this prefix only", () => {
    const storage = memoryStorage();
    rememberGetClientsLastTab("/coach/campaigns", storage);
    rememberGetClientsLastTab("/admin/calls", storage);
    assert.equal(
      readGetClientsLastTabHref("/coach", storage),
      "/coach/campaigns"
    );
    assert.equal(readGetClientsLastTabHref("/admin", storage), "/admin/calls");
  });

  it("does not overwrite when leaving the hub", () => {
    const storage = memoryStorage();
    rememberGetClientsLastTab("/coach/calls", storage);
    rememberGetClientsLastTab("/coach/community", storage);
    assert.equal(readGetClientsLastTabHref("/coach", storage), "/coach/calls");
  });

  it("comes back to the exact script, but stops at the tab for one record", () => {
    const storage = memoryStorage();
    rememberGetClientsLastTab("/coach/scripts/review", storage);
    assert.equal(readGetClientsLastTabHref("/coach", storage), "/coach/scripts/review");
    rememberGetClientsLastTab("/coach/scripts", storage);
    assert.equal(readGetClientsLastTabHref("/coach", storage), "/coach/scripts");
    rememberGetClientsLastTab("/coach/campaigns/abc-123", storage);
    assert.equal(readGetClientsLastTabHref("/coach", storage), "/coach/campaigns");
  });

  it("ignores garbage stored values", () => {
    const storage = memoryStorage({
      "pc-get-clients-last-tab:/coach": "/https://evil.example/phish",
    });
    assert.equal(
      readGetClientsLastTabHref("/coach", storage),
      "/coach/conversations"
    );
  });
});

describe("getClientsTabItems stay rememberable", () => {
  it("maps every hub tab href to a last-tab key", () => {
    for (const prefix of ["/coach", "/admin"] as const) {
      for (const item of getClientsTabItems(prefix)) {
        const key = getClientsLastTabKeyForPathname(item.href);
        assert.ok(
          key,
          `unmapped Get Calls / Win Clients tab ${item.href} — add it to lastHubTab`
        );
        // Toolkit Links and the rest come back to their page.
        const path = item.href.split("?")[0] ?? item.href;
        const back = hrefForGetClientsLastTab(prefix, key);
        assert.ok(path === back || path.startsWith(`${back}/`), `${item.href} comes back as ${back}`);
        assert.ok(GET_CLIENTS_LAST_TAB_KEYS.includes(key));
      }
    }
  });
});

describe("Blueprint and Keep Clients last page", () => {
  it("remembers the last Blueprint page", () => {
    const storage = memoryStorage();
    assert.equal(readToolsHubPageHref("blueprint", "/coach", storage), "/coach/blueprint");
    rememberToolsHubPage("blueprint", "/coach/blueprint/market", storage);
    rememberToolsHubPage("blueprint", "/coach/community", storage);
    assert.equal(readToolsHubPageHref("blueprint", "/coach", storage), "/coach/blueprint/market");
    rememberToolsHubPage("blueprint", "/admin/blueprint/coach/offer", storage);
    assert.equal(
      readToolsHubPageHref("blueprint", "/admin", storage),
      "/admin/blueprint/coach/offer"
    );
    rememberToolsHubPage("blueprint", "/coach/blueprint", storage);
    assert.equal(readToolsHubPageHref("blueprint", "/coach", storage), "/coach/blueprint");
  });

  it("remembers the last Keep Clients tab, nested pages count as their tab", () => {
    const storage = memoryStorage();
    assert.equal(readToolsHubPageHref("keep-clients", "/coach", storage), "/coach/clients");
    rememberToolsHubPage("keep-clients", "/coach/playbooks/some-guide", storage);
    assert.equal(readToolsHubPageHref("keep-clients", "/coach", storage), "/coach/playbooks");
    rememberToolsHubPage("keep-clients", "/coach/clients/coaching", storage);
    assert.equal(readToolsHubPageHref("keep-clients", "/coach", storage), "/coach/clients");
  });

  it("ignores garbage stored values", () => {
    const storage = memoryStorage({
      "pc-blueprint-last-page:/coach": "//evil.example/coach/blueprint",
      "pc-keep-clients-last-tab:/coach": "/admin/clients",
    });
    assert.equal(readToolsHubPageHref("blueprint", "/coach", storage), "/coach/blueprint");
    assert.equal(readToolsHubPageHref("keep-clients", "/coach", storage), "/coach/clients");
  });

  it("maps every Keep Clients tab href to itself", () => {
    for (const prefix of ["/coach", "/admin"] as const) {
      for (const item of coachClientsTabItems(prefix)) {
        assert.equal(toolsHubPageForPathname("keep-clients", item.href), item.href);
      }
    }
  });
  it("remembers the last Academy page, down to the lesson", () => {
    const storage = memoryStorage();
    assert.equal(readToolsHubPageHref("academy", "/coach", storage), "/coach/community");
    rememberToolsHubPage("academy", "/coach/academy/course-1/lesson-2", storage);
    assert.equal(
      readToolsHubPageHref("academy", "/coach", storage),
      "/coach/academy/course-1/lesson-2"
    );
    rememberToolsHubPage("academy", "/coach/community/calendar", storage);
    assert.equal(readToolsHubPageHref("academy", "/coach", storage), "/coach/community/calendar");
    rememberToolsHubPage("academy", "/coach/blueprint", storage);
    assert.equal(readToolsHubPageHref("academy", "/coach", storage), "/coach/community/calendar");
    rememberToolsHubPage("academy", "/admin/academy/archive", storage);
    assert.equal(readToolsHubPageHref("academy", "/admin", storage), "/admin/community");
    const bad = memoryStorage({ "pc-academy-last-page:/coach": "/coach/academy/../../evil" });
    assert.equal(readToolsHubPageHref("academy", "/coach", bad), "/coach/community");
  });
});
