import * as fs from "node:fs";
import * as path from "node:path";

import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * General writing rules BCA gives while checking launches (7 Dec). One short
 * list every Blueprint writer reads, kept apart from the skill files so a
 * saved rule never hides a later edit to a skill. No coach names or details:
 * every coach's writing is made from these.
 */

export const BCA_RULES_FILE = "practice-skills/_bca-rules.md";

export const RULE_PARTS = ["Everything", "Ideal Client", "Voice guide", "Offer", "Connect campaign", "Existing connections", "Content", "Pitch"] as const;
export type RulePart = (typeof RULE_PARTS)[number];

/** The part a section's writer reads, as well as Everything. */
export function rulePartFor(sectionKey: string): RulePart | null {
  if (sectionKey === "campaigns:messaging") return "Connect campaign";
  if (sectionKey === "campaigns:conversation") return "Existing connections";
  const group = sectionKey.split(":")[0];
  const parts: Record<string, RulePart> = { market: "Ideal Client", voice: "Voice guide", offer: "Offer", content: "Content", sales: "Pitch" };
  return parts[group] ?? null;
}

/** The rules under one heading, one per line. */
export function rulesUnder(text: string, part: RulePart): string[] {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => l.trim() === `## ${part}`);
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && l.startsWith("## "));
  return lines
    .slice(at + 1, end < 0 ? undefined : end)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("- "))
    .map((l) => l.slice(2).trim());
}

/** The file with the rule added under its heading. Unchanged when it's there already. */
export function withRule(text: string, part: RulePart, rule: string): string {
  const said = rule.replace(/\s+/g, " ").replace(/^-\s*/, "").trim();
  const rules = rulesUnder(text, part);
  if (!said || rules.some((r) => r.toLowerCase() === said.toLowerCase())) return text;
  const lines = text.trimEnd().split(/\r?\n/);
  const at = lines.findIndex((l) => l.trim() === `## ${part}`);
  if (at < 0) return `${lines.join("\n")}\n\n## ${part}\n\n- ${said}\n`;
  const next = lines.findIndex((l, i) => i > at && l.startsWith("## "));
  const end = next < 0 ? lines.length : next;
  const body = lines.slice(at + 1, end).filter((l) => l.trim());
  return [...lines.slice(0, at + 1), "", ...body, `- ${said}`, ...(next < 0 ? [] : ["", ...lines.slice(next)])].join("\n") + "\n";
}

/** What a section's writer is told, or "" when there are no rules for it. */
export function rulesPrompt(text: string, sectionKey: string): string {
  const own = rulePartFor(sectionKey);
  const rules = [...rulesUnder(text, "Everything"), ...(own ? rulesUnder(text, own) : [])];
  return rules.length ? `# Rules from BCA's checks\n\nThese win when they disagree with the method above. When you're asked to change something already written, they only apply to the words you're changing: leave the rest alone.\n\n${rules.map((r) => `- ${r}`).join("\n")}` : "";
}

/** As saved in the app, or the repo file. Read fresh: a rule counts from the next thing written. */
export async function loadBcaRules(): Promise<string> {
  const { data, error } = await supabaseAdmin.from("agent_context_files").select("content").eq("file", BCA_RULES_FILE).maybeSingle();
  if (error) throw new Error(error.message);
  if (typeof data?.content === "string") return data.content;
  return fs.readFileSync(path.join(process.cwd(), "content", BCA_RULES_FILE), "utf8");
}
