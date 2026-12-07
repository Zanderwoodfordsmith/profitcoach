import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  capabilitiesForActor,
  capabilitiesForMode,
  capabilityContract,
  loadCapabilities,
  loadIdentity,
  loadRouter,
  parseFrontmatter,
  resolveReference,
} from "./context";
import { AGENT_TOOLS, anthropicToolsForMode, getAgentTool, toolAllowedForActor, toolAllowedInMode } from "./tools";
import { launchTools } from "./tools/launches";

describe("agent context (ICM wiring)", () => {
  it("parses frontmatter scalars and lists", () => {
    const { meta, body } = parseFrontmatter("---\nid: lists\ntools: [a, b ,c]\n---\n# Body\n");
    assert.equal(meta.id, "lists");
    assert.deepEqual(meta.tools, ["a", "b", "c"]);
    assert.equal(body, "# Body");
  });

  it("loads identity and router, and keeps them short", () => {
    const identity = loadIdentity();
    const router = loadRouter();
    assert.ok(identity.includes("# Ava"));
    assert.ok(router.includes("# Router"));
    // ICM: the always-loaded layers stay small.
    assert.ok(identity.split("\n").length < 80, "AGENT.md is getting long");
    assert.ok(router.split("\n").length < 60, "ROUTER.md is getting long");
  });

  it("every capability lists real tools that work in its modes", () => {
    for (const cap of loadCapabilities()) {
      assert.ok(cap.title && cap.summary, `${cap.id} needs a title and summary`);
      for (const name of cap.tools) {
        const tool = getAgentTool(name);
        assert.ok(tool, `${cap.id} lists unknown tool ${name}`);
        for (const mode of cap.modes) {
          assert.ok(toolAllowedInMode(tool!, mode), `${name} is not allowed in ${mode} (${cap.id})`);
        }
      }
    }
  });

  it("every capability's references resolve", () => {
    for (const cap of loadCapabilities()) {
      for (const ref of cap.references) {
        assert.ok(resolveReference(ref), `${cap.id}: reference ${ref} not found`);
      }
      assert.ok(capabilityContract(cap).startsWith(`# Capability: ${cap.title}`));
    }
  });

  it("the router names every capability, and only real ones", () => {
    const router = loadRouter();
    const ids = loadCapabilities().map((cap) => cap.id);
    for (const id of ids) assert.ok(router.includes(`\`${id}\``), `router misses ${id}`);
    const named = [...router.matchAll(/`([a-z]+(?:-[a-z]+)+|lists|campaigns|guide)`/g)].map((m) => m[1]);
    for (const id of named) {
      if (id.includes("_")) continue;
      assert.ok(ids.includes(id), `router names unknown capability ${id}`);
    }
  });

  it("every deferred tool is reachable from a capability in each of its modes", () => {
    for (const mode of ["admin", "coach"] as const) {
      const reachable = new Set(capabilitiesForMode(mode).flatMap((cap) => cap.tools));
      for (const tool of AGENT_TOOLS) {
        if (tool.core || !toolAllowedInMode(tool, mode)) continue;
        assert.ok(reachable.has(tool.name), `${tool.name} cannot be opened in ${mode} mode`);
      }
    }
  });

  it("a coach without the agent gets the Blueprint skills and nothing else", () => {
    const ids = capabilitiesForActor("coach", true).map((cap) => cap.id).sort();
    assert.deepEqual(ids, ["check-blueprint", "escalate-to-bca", "fill-the-gaps", "improve-section", "linkedin-marketing", "practice-ready"]);
    const names = anthropicToolsForMode("coach", true).map((tool) => tool.name);
    for (const name of ["save_answer", "propose_copy", "blueprint_questions", "read_section", "hand_to_bca", "show_section", "sign_off_section"]) {
      assert.ok(names.includes(name), `${name} should be available`);
    }
    for (const name of ["create_campaign", "add_list_to_campaign", "write_blueprint_section", "find_coach"]) {
      const tool = getAgentTool(name);
      if (tool) assert.ok(!toolAllowedForActor(tool, "coach", true), `${name} should be off`);
    }
  });

  it("coach mode cannot see admin-only capabilities or tools", () => {
    const coachCaps = capabilitiesForMode("coach").map((cap) => cap.id);
    assert.ok(!coachCaps.includes("coach-access"));
    const names = anthropicToolsForMode("coach").map((tool) => tool.name);
    for (const adminOnly of ["find_coach", "switch_coach", "set_agent_access"]) {
      assert.ok(!names.includes(adminOnly), `${adminOnly} leaked into coach mode`);
    }
  });

  it("a coach's Ava never gets BCA's launch tools, or hears of them", () => {
    const launches = loadCapabilities().find((cap) => cap.id === "launches")!;
    assert.deepEqual(launches.modes, ["admin"]);
    for (const name of launchTools.map((tool) => tool.name)) {
      assert.ok(launches.tools.includes(name), `${name} is not in the launches skill`);
      for (const limited of [true, false]) {
        assert.ok(!toolAllowedForActor(getAgentTool(name)!, "coach", limited), `${name} leaked to coaches`);
        assert.ok(!anthropicToolsForMode("coach", limited).some((tool) => tool.name === name), `${name} leaked into a coach's tool list`);
      }
    }
    for (const limited of [true, false]) assert.ok(!capabilitiesForActor("coach", limited).some((cap) => cap.id === "launches"));
    const router = loadRouter("coach");
    for (const cap of loadCapabilities().filter((c) => !c.modes.includes("coach") && c.id !== "blueprint-writing")) {
      assert.ok(!router.includes(`\`${cap.id}\``), `a coach's router names ${cap.id}`);
    }
    assert.ok(router.includes("`fill-the-gaps`") && router.includes("`escalate-to-bca`"));
  });

  it("only core tools load up front; the list is stable", () => {
    const first = anthropicToolsForMode("admin");
    const second = anthropicToolsForMode("admin");
    assert.deepEqual(first, second);
    for (const tool of first) {
      const def = getAgentTool(tool.name)!;
      assert.equal(Boolean((tool as { defer_loading?: boolean }).defer_loading), !def.core, tool.name);
    }
  });
});
