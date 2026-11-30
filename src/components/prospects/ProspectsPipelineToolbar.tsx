"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpDown, Columns3, Layers, LayoutGrid, Search, Upload, X } from "lucide-react";
import { FilterSlidersIcon } from "@/components/icons/FilterSlidersIcon";
import { TableCsvExportButton, type CsvExportScope } from "@/components/table/TableCsvExportButton";
import { TableToolbarButton } from "@/components/table/TableToolbarButton";
import { fieldClass } from "@/components/ui/Field";

export type ProspectsToolbarMenu = "filter" | "sort" | "group" | "fields" | "export" | null;

type Props = {
  search: string;
  onSearchChange: (value: string) => void;
  menu: ProspectsToolbarMenu;
  onMenuChange: (menu: ProspectsToolbarMenu) => void;
  filterCount: number;
  filterMenu: ReactNode;
  sortActive: boolean;
  sortMenu: ReactNode;
  groupActive?: boolean;
  groupMenu?: ReactNode;
  fieldsLabel: "Cards" | "Columns";
  fieldsMenu: ReactNode;
  exportDisabled?: boolean;
  exportSelectedCount?: number;
  exportMatchingCount: number;
  onExportShown: (scope: CsvExportScope) => void;
  onExportAll: (scope: CsvExportScope) => void;
  onImport?: () => void;
  searchPlaceholder?: string;
  /** What the export asks about, e.g. "coaches". */
  exportEntityLabel?: string;
  /** Extra icon buttons after Export, e.g. Certificate on Coaches. */
  actions?: ReactNode;
  end?: ReactNode;
  /** Hide Columns/Cards and Export, e.g. on a view that isn't the table. */
  hideFields?: boolean;
  hideExport?: boolean;
};

export function ProspectsPipelineToolbar({
  search,
  onSearchChange,
  menu,
  onMenuChange,
  filterCount,
  filterMenu,
  sortActive,
  sortMenu,
  groupActive = false,
  groupMenu,
  fieldsLabel,
  fieldsMenu,
  exportDisabled = false,
  exportSelectedCount = 0,
  exportMatchingCount,
  onExportShown,
  onExportAll,
  onImport,
  searchPlaceholder = "Search prospects…",
  exportEntityLabel,
  actions,
  end,
  hideFields = false,
  hideExport = false,
}: Props) {
  function toggle(next: Exclude<ProspectsToolbarMenu, null>) {
    onMenuChange(menu === next ? null : next);
  }

  // Search is an icon until it's used (it stays open while it holds words), so the toolbar fits one row.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const showSearch = searchOpen || search.trim().length > 0;
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  function closeSearch() {
    onSearchChange("");
    setSearchOpen(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex shrink-0 items-center gap-1">
          {showSearch ? (
            <label className="relative w-44 shrink-0 sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden
              />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                onBlur={() => {
                  if (!search.trim()) setSearchOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") closeSearch();
                }}
                placeholder={searchPlaceholder}
                aria-label="Search"
                className={fieldClass("input", "normal", "pl-9 pr-8")}
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={closeSearch}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close search"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </label>
          ) : (
            <TableToolbarButton
              label="Search"
              onClick={() => {
                onMenuChange(null);
                setSearchOpen(true);
              }}
              icon={<Search className="h-5 w-5 text-slate-500" strokeWidth={2} aria-hidden />}
            />
          )}

          <div data-tour="pipeline-filter" className="relative">
            <TableToolbarButton
              label="Filter"
              aria-haspopup="true"
              aria-expanded={menu === "filter"}
              active={menu === "filter"}
              badge={filterCount > 0 ? filterCount : null}
              onClick={() => toggle("filter")}
              icon={<FilterSlidersIcon className="h-5 w-5 text-slate-500" />}
            />
            {menu === "filter" ? filterMenu : null}
          </div>

          <div className="relative">
            <TableToolbarButton
              label="Sort"
              aria-haspopup="true"
              aria-expanded={menu === "sort"}
              active={menu === "sort"}
              badge={sortActive ? 1 : null}
              onClick={() => toggle("sort")}
              icon={<ArrowUpDown className="h-5 w-5 text-slate-500" aria-hidden />}
            />
            {menu === "sort" ? sortMenu : null}
          </div>

          {groupMenu ? (
            <div className="relative">
              <TableToolbarButton
                label="Group"
                aria-haspopup="true"
                aria-expanded={menu === "group"}
                active={menu === "group" || groupActive}
                badge={groupActive ? 1 : null}
                onClick={() => toggle("group")}
                icon={<Layers className="h-5 w-5 text-slate-500" aria-hidden />}
              />
              {menu === "group" ? groupMenu : null}
            </div>
          ) : null}

          {hideFields ? null : (
          <div className="relative">
            <TableToolbarButton
              label={fieldsLabel}
              aria-haspopup="true"
              aria-expanded={menu === "fields"}
              active={menu === "fields"}
              onClick={() => toggle("fields")}
              icon={
                fieldsLabel === "Cards" ? (
                  <LayoutGrid className="h-5 w-5 text-slate-500" aria-hidden />
                ) : (
                  <Columns3 className="h-5 w-5 text-slate-500" aria-hidden />
                )
              }
            />
            {menu === "fields" ? fieldsMenu : null}
          </div>
          )}

          {onImport ? (
            <span data-tour="pipeline-import" className="inline-flex">
            <TableToolbarButton
              label="Import"
              onClick={() => {
                onMenuChange(null);
                onImport();
              }}
              icon={<Upload className="h-5 w-5 text-slate-500" aria-hidden />}
            />
            </span>
          ) : null}

          {hideExport ? null : (
            <TableCsvExportButton
              disabled={exportDisabled}
              entityLabel={exportEntityLabel}
              selectedCount={exportSelectedCount}
              totalMatchingCount={exportMatchingCount}
              onExportShown={onExportShown}
              onExportAll={onExportAll}
            />
          )}
          {actions}
        </div>
      </div>

      {end ? (
        <div className="ml-auto flex shrink-0 items-center gap-2">{end}</div>
      ) : null}
    </div>
  );
}
