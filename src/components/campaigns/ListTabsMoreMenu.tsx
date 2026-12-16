"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Ban,
  ChevronDown,
  GripVertical,
  Loader2,
  Lock,
  Zap,
} from "lucide-react";
import { TabOverflowMenu } from "@/components/table/TabOverflowMenu";

/** One list in All Lists. Its three-dot menu offers what the tab's does, except rename. */
export type MoreMenuTab = {
  id: string;
  /** A saved view (smart lists too) or an import list: they open differently. */
  kind: "view" | "list";
  name: string;
  count?: number | null;
  /** All: always first, can't move or hide. */
  pinned?: boolean;
  smart?: boolean;
  importing?: boolean;
  canDelete?: boolean;
  /** Menu shows but does nothing yet (an import still running, or busy). */
  menuDisabled?: boolean;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onEditRules?: () => void;
  link?: { href: string; label: string } | null;
};

const MENU_WIDTH = 340;

/**
 * Contacts list tabs (job 455): every list in one menu, opened by the All Lists
 * button at the right end of the tab row. Open one, drag to change the order
 * (the grip shows on hover), or use its three-dot menu (hide or show, delete…).
 * Saved views, smart lists and import lists share one order, so any list can go
 * anywhere. All is always first; the Blacklist is always last and only opens.
 */
export function ListTabsMoreMenu({
  tabs,
  blacklist,
  activeId,
  hiddenIds,
  onOpen,
  onToggleHidden,
  onReorder,
}: {
  /** In tab order, All first. */
  tabs: MoreMenuTab[];
  blacklist: { id: string; count: number } | null;
  activeId: string | null;
  hiddenIds: string[];
  onOpen: (kind: "view" | "list", id: string) => void;
  onToggleHidden: (id: string) => void;
  /** Every list but All, in the new order. Must update at once, or the row jumps back on drop. */
  onReorder: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hidden = new Set(hiddenIds);

  function close() {
    setOpen(false);
  }

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPosition({
        top: rect.bottom + 4,
        left: Math.min(
          Math.max(8, rect.right - MENU_WIDTH),
          window.innerWidth - MENU_WIDTH - 8,
        ),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Element;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      )
        return;
      // A row's own three-dot menu opens in its own layer: clicks there keep More open.
      if (target.closest?.('[role="menu"]')) return;
      close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const movable = tabs.filter((tab) => !tab.pinned);

  function reorder(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = movable.findIndex((tab) => tab.id === active.id);
    const to = movable.findIndex((tab) => tab.id === over.id);
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(movable, from, to).map((tab) => tab.id));
  }

  function row(tab: MoreMenuTab, sortable: boolean) {
    return (
      <MenuRow
        key={tab.id}
        tab={tab}
        sortable={sortable}
        active={tab.id === activeId}
        hidden={hidden.has(tab.id)}
        onOpen={() => {
          close();
          onOpen(tab.kind, tab.id);
        }}
        onToggleHidden={tab.pinned ? undefined : () => onToggleHidden(tab.id)}
      />
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-tab-fixed
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        style={{ order: 100001 }}
        className={`mb-1 ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-white shadow-sm transition-colors ${
          open ? "bg-slate-900" : "bg-slate-700 hover:bg-slate-800"
        }`}
        title="All your lists: open, reorder, show or hide"
      >
        All Lists
        <ChevronDown className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              className="fixed z-[220] max-h-[70vh] overflow-y-auto rounded-lg border border-slate-300 bg-white py-2 shadow-[0_16px_40px_-10px_rgba(15,23,42,0.45),0_2px_6px_rgba(15,23,42,0.08)]"
              style={{
                width: MENU_WIDTH,
                top: position?.top ?? 0,
                left: position?.left ?? 0,
                visibility: position ? "visible" : "hidden",
              }}
            >
              {tabs.filter((tab) => tab.pinned).map((tab) => row(tab, false))}
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={reorder}
              >
                <SortableContext
                  items={movable.map((tab) => tab.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {movable.map((tab) => row(tab, true))}
                </SortableContext>
              </DndContext>
              {blacklist ? (
                <>
                  <div className="my-1.5 border-t border-slate-200" />
                  <div
                    className={`flex items-center gap-1 px-3 ${
                      activeId === blacklist.id
                        ? "bg-sky-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="w-[1.375rem] shrink-0" aria-hidden />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        onOpen("list", blacklist.id);
                      }}
                      className={`flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-sm ${
                        activeId === blacklist.id
                          ? "font-medium text-sky-800"
                          : "text-slate-700"
                      }`}
                      title="People campaigns never take. Open it to take people off."
                    >
                      <Ban
                        className="h-3.5 w-3.5 shrink-0 text-rose-500"
                        aria-hidden
                      />
                      <span className="min-w-0 truncate">Blacklist</span>
                      <span className="ml-auto shrink-0 pl-2 text-xs font-medium tabular-nums text-slate-500">
                        {blacklist.count.toLocaleString()}
                      </span>
                    </button>
                  </div>
                </>
              ) : null}
              <p className="mt-1 border-t border-slate-200 px-4 pb-0.5 pt-2 text-xs text-slate-500">
                Drag to change the order. The three dots hide or delete a list.
              </p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function MenuRow({
  tab,
  sortable,
  active,
  hidden,
  onOpen,
  onToggleHidden,
}: {
  tab: MoreMenuTab;
  sortable: boolean;
  active: boolean;
  hidden: boolean;
  onOpen: () => void;
  onToggleHidden?: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: tab.id,
    disabled: !sortable,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className={`group flex items-center gap-1 px-3 ${
        active ? "bg-sky-50" : "hover:bg-slate-50"
      } ${isDragging ? "bg-white shadow-md" : ""}`}
    >
      {sortable ? (
        <span
          className="cursor-grab touch-none rounded p-1 text-slate-400 opacity-0 transition-opacity hover:text-slate-600 focus-visible:opacity-100 active:cursor-grabbing group-hover:opacity-100"
          aria-label={`Drag ${tab.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" aria-hidden />
        </span>
      ) : (
        <span className="w-[1.375rem] shrink-0" aria-hidden />
      )}
      <button
        type="button"
        role="menuitem"
        onClick={onOpen}
        className={`flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-sm ${
          active
            ? "font-medium text-sky-800"
            : hidden
              ? "text-slate-400"
              : "text-slate-700"
        }`}
        title={hidden ? `${tab.name} (hidden from the tabs)` : tab.name}
      >
        {tab.pinned ? (
          <Lock className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
        ) : tab.smart ? (
          <Zap className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden />
        ) : tab.importing ? (
          <Loader2
            className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-600"
            aria-hidden
          />
        ) : null}
        <span className="min-w-0 truncate">{tab.name}</span>
        {typeof tab.count === "number" && tab.count > 0 ? (
          <span className="ml-auto shrink-0 pl-2 text-xs font-medium tabular-nums text-slate-500">
            {tab.count.toLocaleString()}
          </span>
        ) : null}
      </button>
      <TabOverflowMenu
        label={tab.name}
        canDelete={Boolean(tab.canDelete)}
        canDuplicate={Boolean(tab.onDuplicate)}
        disabled={tab.menuDisabled}
        onDelete={tab.onDelete}
        onDuplicate={tab.onDuplicate}
        onEditRules={tab.onEditRules}
        link={tab.link}
        onHide={onToggleHidden}
        isHidden={hidden}
      />
    </div>
  );
}
