import {
  ALL_POOL_COLUMN_KEYS,
  DEFAULT_POOL_COLUMN_ORDER,
  DEFAULT_POOL_COLUMN_VISIBILITY,
  defaultPoolGrouping,
  POOL_COLUMN_LAYOUT_VERSION,
  POOL_GROUP_FIELDS,
  POOL_SORT_OPTIONS,
  type PersistedPoolGrouping,
  type PoolColumnKey,
  type PoolColumnVisibility,
  type PoolGroupField,
  type PoolGroupOrder,
  type PoolSortField,
  type PoolSortOrder,
} from "@/lib/pool/poolPeople";
import {
  createEmptyPoolFilters,
  normalizePoolFilters,
  type PoolFilters,
} from "@/lib/pool/poolFilters";
import {
  normalizeSmartRules,
  smartTemplateGrouping,
  smartTemplateSort,
  type PoolSmartRules,
} from "@/lib/pool/smartListRules";
import { completeColumnOrder } from "@/lib/table/completeColumnOrder";
import {
  DEFAULT_PROSPECT_TABLE_VIEW_NAME,
  generateProspectTableViewId,
  isDefaultProspectTableViewName,
  MAX_PROSPECT_TABLE_VIEW_NAME_LENGTH,
  MAX_PROSPECT_TABLE_VIEW_SETTINGS_BYTES,
  uniqueProspectViewCopyName,
} from "@/lib/prospects/prospectTableViews";

export const POOL_TABLE_VIEW_SURFACE = "pool" as const;
export const DEFAULT_POOL_TABLE_VIEW_NAME = DEFAULT_PROSPECT_TABLE_VIEW_NAME;
export { isDefaultProspectTableViewName, generateProspectTableViewId };
export {
  MAX_PROSPECT_TABLE_VIEW_NAME_LENGTH as MAX_POOL_TABLE_VIEW_NAME_LENGTH,
  MAX_PROSPECT_TABLE_VIEW_SETTINGS_BYTES as MAX_POOL_TABLE_VIEW_SETTINGS_BYTES,
};

/** Filters (see PoolFilters), then sort, grouping and columns. */
export type PoolTableViewSettings = PoolFilters & {
  sortField: PoolSortField;
  sortOrder: PoolSortOrder;
  /** Bumped when the default sort changes, so old defaults can move over. */
  sortVersion: number;
  grouping: PersistedPoolGrouping;
  /** Bumped when All's default grouping changes, so saved All tabs move over once. */
  groupingVersion: number;
  columnVisibility: PoolColumnVisibility;
  columnOrder: PoolColumnKey[];
  columnLayoutVersion: number;
  /** Set on a smart list (job 301): who belongs, by rules. Null on other tabs. */
  smartRules: PoolSmartRules | null;
  /** The ready-made smart list it started from (28 Nov), so an empty list can explain itself. */
  smartTemplate: string | null;
};

export type PoolTableView = {
  id: string;
  name: string;
  settings: PoolTableViewSettings;
  createdBy: string;
  canEdit: boolean;
};

export type PoolTableViewsPayload = {
  currentUserId: string;
  views: PoolTableView[];
  activeViewId: string;
  autosave: boolean;
  viewOrder: string[];
  /** Tabs the coach hid (saved views and import lists): only in the More menu (job 455). */
  hiddenTabIds?: string[];
  /** Saved views and import lists in one order, set in All Lists (job 455). */
  tabOrder?: string[];
};

export type PoolTableViewsStorage = {
  version: 1;
  views: PoolTableView[];
  activeViewId: string;
  autosave: boolean;
  viewOrder: string[];
  hiddenTabIds?: string[];
  tabOrder?: string[];
};

/** v1: default sort moved from Name A-Z to Sales Nav order. v2: Connections lists sort newest connection first. */
export const POOL_SORT_VERSION = 2;

/**
 * 1 (30 Nov): All is grouped by fit, Good first, so a list of mostly Bad people shows.
 * 2 (4 Dec): VIP is grouped by connected, connected first.
 */
export const POOL_GROUPING_VERSION = 2;

function allViewGrouping(): PersistedPoolGrouping {
  return { field: "fit", thenBy: [], order: "asc", manualOrder: {} };
}

function isPoolSortField(value: unknown): value is PoolSortField {
  return POOL_SORT_OPTIONS.some((option) => option.key === value);
}

function isPoolColumnKey(value: unknown): value is PoolColumnKey {
  return typeof value === "string" && ALL_POOL_COLUMN_KEYS.includes(value as PoolColumnKey);
}

function normalizeGrouping(raw: unknown): PersistedPoolGrouping {
  const defaults = defaultPoolGrouping();
  if (!raw || typeof raw !== "object") return defaults;
  const source = raw as Partial<PersistedPoolGrouping>;
  const asField = (value: unknown): PoolGroupField | null =>
    POOL_GROUP_FIELDS.find((option) => option.key === value)?.key ?? null;
  const field = asField(source.field);
  const thenBy = field && Array.isArray(source.thenBy)
    ? source.thenBy
        .map(asField)
        .filter((value): value is PoolGroupField => value !== null && value !== field)
        .slice(0, 2)
    : [];
  const order: PoolGroupOrder =
    source.order === "desc" || source.order === "manual" ? source.order : "asc";
  const manualOrder: Record<string, string[]> = {};
  if (source.manualOrder && typeof source.manualOrder === "object") {
    for (const [key, value] of Object.entries(source.manualOrder)) {
      if (Array.isArray(value)) {
        manualOrder[key] = value.filter((id): id is string => typeof id === "string");
      }
    }
  }
  return { field, thenBy, order, manualOrder };
}

function normalizeColumns(source: Partial<PoolTableViewSettings>): {
  columnVisibility: PoolColumnVisibility;
  columnOrder: PoolColumnKey[];
  columnLayoutVersion: number;
} {
  const savedVersion =
    typeof source.columnLayoutVersion === "number" &&
    Number.isFinite(source.columnLayoutVersion)
      ? source.columnLayoutVersion
      : 0;
  const columnVisibility = { ...DEFAULT_POOL_COLUMN_VISIBILITY };
  if (source.columnVisibility && typeof source.columnVisibility === "object") {
    for (const key of ALL_POOL_COLUMN_KEYS) {
      const value = source.columnVisibility[key];
      if (typeof value === "boolean") columnVisibility[key] = value;
    }
  }
  // Saved before the 30 Nov layout: start again from the new default columns and order.
  if (savedVersion < POOL_COLUMN_LAYOUT_VERSION) {
    return {
      columnVisibility: { ...DEFAULT_POOL_COLUMN_VISIBILITY },
      columnOrder: [...DEFAULT_POOL_COLUMN_ORDER],
      columnLayoutVersion: POOL_COLUMN_LAYOUT_VERSION,
    };
  }
  const saved = Array.isArray(source.columnOrder)
    ? source.columnOrder.filter(isPoolColumnKey)
    : [];
  // Views saved before the Fit column (job 278) get it first, not at the end.
  const fromSource = saved.length && !saved.includes("fit") ? ["fit" as const, ...saved] : saved;
  return {
    columnVisibility,
    columnOrder: completeColumnOrder(fromSource, DEFAULT_POOL_COLUMN_ORDER),
    columnLayoutVersion: POOL_COLUMN_LAYOUT_VERSION,
  };
}

/**
 * Views saved before Sales Nav order existed still hold the old Name A-Z
 * default. Move those over; keep any sort someone picked on purpose.
 */
/**
 * A saved tab not grouped by anything moves once to its default: All to fit,
 * a ready-made list with its own grouping (VIP) to that.
 */
function normalizeAllGrouping(source: Partial<PoolTableViewSettings>, allView: boolean): PersistedPoolGrouping {
  const grouping = normalizeGrouping(source.grouping);
  const savedVersion =
    typeof source.groupingVersion === "number" && Number.isFinite(source.groupingVersion) ? source.groupingVersion : 0;
  if (allView && savedVersion < 1 && !grouping.field) return allViewGrouping();
  const templateGrouping = smartTemplateGrouping(source.smartTemplate);
  if (templateGrouping && savedVersion < 2 && !grouping.field) return templateGrouping;
  return grouping;
}

function normalizeSort(
  source: Partial<PoolTableViewSettings>,
  defaults: PoolTableViewSettings
): Pick<PoolTableViewSettings, "sortField" | "sortOrder" | "sortVersion"> {
  const sortField = isPoolSortField(source.sortField)
    ? source.sortField
    : defaults.sortField;
  const sortOrder: PoolSortOrder = source.sortOrder === "desc" ? "desc" : "asc";
  const savedVersion =
    typeof source.sortVersion === "number" && Number.isFinite(source.sortVersion)
      ? source.sortVersion
      : 0;
  // A ready-made list with its own sort (Connections) still on the old default moves to it.
  const templateSort = smartTemplateSort(source.smartTemplate);
  const onOldDefault =
    (savedVersion < 1 && sortField === "name" && sortOrder === "asc") ||
    (savedVersion < 2 && sortField === "import_order" && sortOrder === "asc");
  if (templateSort && onOldDefault) {
    return { ...templateSort, sortVersion: POOL_SORT_VERSION };
  }
  if (savedVersion < 1 && sortField === "name" && sortOrder === "asc") {
    return {
      sortField: defaults.sortField,
      sortOrder: defaults.sortOrder,
      sortVersion: POOL_SORT_VERSION,
    };
  }
  return { sortField, sortOrder, sortVersion: POOL_SORT_VERSION };
}

export function createDefaultPoolTableViewSettings(): PoolTableViewSettings {
  return {
    ...createEmptyPoolFilters(),
    sortField: "import_order",
    sortOrder: "asc",
    sortVersion: POOL_SORT_VERSION,
    grouping: defaultPoolGrouping(),
    groupingVersion: POOL_GROUPING_VERSION,
    columnVisibility: { ...DEFAULT_POOL_COLUMN_VISIBILITY },
    columnOrder: [...DEFAULT_POOL_COLUMN_ORDER],
    columnLayoutVersion: POOL_COLUMN_LAYOUT_VERSION,
    smartRules: null,
    smartTemplate: null,
  };
}

/** All's own starting settings: grouped by fit. Other tabs start ungrouped. */
export function createAllPoolTableViewSettings(): PoolTableViewSettings {
  return { ...createDefaultPoolTableViewSettings(), grouping: allViewGrouping() };
}

export function normalizePoolTableViewSettings(
  raw: unknown,
  options?: { allView?: boolean }
): PoolTableViewSettings {
  const defaults = createDefaultPoolTableViewSettings();
  const source =
    raw && typeof raw === "object"
      ? (raw as Partial<PoolTableViewSettings>)
      : {};
  const columns = normalizeColumns(source);
  return {
    ...normalizePoolFilters(source),
    ...normalizeSort(source, defaults),
    grouping: normalizeAllGrouping(source, options?.allView === true),
    groupingVersion: POOL_GROUPING_VERSION,
    columnVisibility: columns.columnVisibility,
    columnOrder: columns.columnOrder,
    columnLayoutVersion: columns.columnLayoutVersion,
    smartRules: normalizeSmartRules(source.smartRules),
    smartTemplate:
      typeof source.smartTemplate === "string" && /^[a-z-]{1,40}$/.test(source.smartTemplate) ? source.smartTemplate : null,
  };
}

export function poolTableViewSettingsEqual(
  a: PoolTableViewSettings,
  b: PoolTableViewSettings
): boolean {
  return (
    JSON.stringify(normalizePoolTableViewSettings(a)) ===
    JSON.stringify(normalizePoolTableViewSettings(b))
  );
}

export function createPoolTableView(
  name: string,
  settings: PoolTableViewSettings,
  options?: { id?: string; createdBy?: string; canEdit?: boolean }
): PoolTableView {
  return {
    id: options?.id ?? generateProspectTableViewId(),
    name,
    settings: normalizePoolTableViewSettings(settings),
    createdBy: options?.createdBy ?? "",
    canEdit: options?.canEdit ?? true,
  };
}

/** The list coaches start from: first tab after All (14 Dec). */
export const FIRST_POOL_LIST_TEMPLATE = "connected-owners";

/** All always comes first (16 Dec), then the coach's order. */
export function orderPoolTableViews(
  views: PoolTableView[],
  viewOrder: string[] = []
): PoolTableView[] {
  const allView = views.find((view) => isDefaultProspectTableViewName(view.name));
  const otherViews = views.filter(
    (view) => !isDefaultProspectTableViewName(view.name)
  );
  const byId = new Map(otherViews.map((view) => [view.id, view]));
  const ordered: PoolTableView[] = [];
  for (const id of viewOrder) {
    const view = byId.get(id);
    if (!view) continue;
    ordered.push(view);
    byId.delete(id);
  }
  for (const view of otherViews) {
    if (byId.has(view.id)) ordered.push(view);
  }
  return allView ? [allView, ...ordered] : ordered;
}

export function uniquePoolViewCopyName(
  sourceName: string,
  existingNames: string[]
): string {
  return uniqueProspectViewCopyName(sourceName, existingNames);
}

export function nonAllPoolViewOrder(views: PoolTableView[]): string[] {
  return views
    .filter((view) => !isDefaultProspectTableViewName(view.name))
    .map((view) => view.id);
}
