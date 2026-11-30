"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpDown, CalendarPlus, Search, SlidersHorizontal, X } from "lucide-react";
import { FilterSlidersIcon } from "@/components/icons/FilterSlidersIcon";
import { TableToolbarButton } from "@/components/table/TableToolbarButton";
import {
  CallsViewSwitcher,
  type CallsWorkspaceView,
} from "@/components/calls/CallsViewSwitcher";
import { buttonClass } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Field";

export type CallsToolbarMenu = "filter" | "sort" | null;

type Props = {
  search: string;
  onSearchChange: (value: string) => void;
  view: CallsWorkspaceView;
  onViewChange: (view: CallsWorkspaceView) => void;
  menu: CallsToolbarMenu;
  onMenuChange: (menu: CallsToolbarMenu) => void;
  filterCount: number;
  filterMenu: ReactNode;
  sortActive?: boolean;
  sortMenu?: ReactNode;
  onSettings: () => void;
  onBook: () => void;
};

export function CallsToolbar({
  search,
  onSearchChange,
  view,
  onViewChange,
  menu,
  onMenuChange,
  filterCount,
  filterMenu,
  sortActive = false,
  sortMenu,
  onSettings,
  onBook,
}: Props) {
  const list = view === "list";

  function toggle(next: Exclude<CallsToolbarMenu, null>) {
    onMenuChange(menu === next ? null : next);
  }

  // Search is an icon until it's used (it stays open while it holds words), like Contacts.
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
        <CallsViewSwitcher view={view} onChange={onViewChange} />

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
                placeholder="Search calls…"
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

          <div data-tour="calls-filter" className="relative scroll-mt-20">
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

          {list && sortMenu ? (
            <div className="relative">
              <TableToolbarButton
                label="Sort"
                aria-haspopup="true"
                aria-expanded={menu === "sort"}
                active={menu === "sort"}
                badge={sortActive ? 1 : null}
                title={sortActive ? "Sort (active)" : "Sort"}
                onClick={() => toggle("sort")}
                icon={
                  <ArrowUpDown className="h-5 w-5 text-slate-500" aria-hidden />
                }
              />
              {menu === "sort" ? sortMenu : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="ml-auto flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
        <button
          type="button"
          onClick={() => {
            onMenuChange(null);
            onSettings();
          }}
          className={buttonClass("second", "normal", "scroll-mt-20")}
          data-tour="calls-settings"
        >
          <SlidersHorizontal
            className="h-3.5 w-3.5 text-slate-500"
            strokeWidth={2.25}
            aria-hidden
          />
          Calendar settings
        </button>
        <button
          type="button"
          onClick={() => {
            onMenuChange(null);
            onBook();
          }}
          className={buttonClass("main", "normal", "shrink-0 scroll-mt-20")}
          data-tour="calls-add"
        >
          <CalendarPlus className="h-4 w-4" strokeWidth={2.25} aria-hidden />
          Add a call
        </button>
      </div>
    </div>
  );
}
