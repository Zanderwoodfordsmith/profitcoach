import { defaultPoolGrouping } from "@/lib/pool/poolPeople";
import { createDefaultPoolTableViewSettings, type PoolTableViewSettings } from "@/lib/pool/poolTableViews";
import { SMART_LIST_TEMPLATES } from "@/lib/pool/smartListRules";

/** A ready-made smart list (Connections, Connected owners, VIP, Introducers) as a new tab: its name and settings. */
export function templateListSettings(key: string): { name: string; settings: PoolTableViewSettings } {
  const template = SMART_LIST_TEMPLATES.find((t) => t.key === key);
  if (!template) throw new Error(`No ready-made list called ${key}.`);
  return {
    name: template.name,
    settings: {
      ...createDefaultPoolTableViewSettings(),
      ...template.sort,
      grouping: template.grouping?.() ?? defaultPoolGrouping(),
      smartRules: template.rules(),
      smartTemplate: template.key,
    },
  };
}
