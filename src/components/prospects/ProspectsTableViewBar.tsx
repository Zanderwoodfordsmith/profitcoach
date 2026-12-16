"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Lock, Plus, Zap } from "lucide-react";
import { TabOverflowMenu } from "@/components/table/TabOverflowMenu";
import { useSideWheel } from "@/components/table/useSideWheel";
import { fieldClass } from "@/components/ui/Field";
import {
  DEFAULT_PROSPECT_TABLE_VIEW_NAME,
  isDefaultProspectTableViewName,
  isProtectedProspectViewName,
} from "@/lib/prospects/prospectTableViews";

/** List tab looks, shared with the import-list tabs on Contacts. Solid grey so they read on the grey page and apart from the white table. */
export const VIEW_TAB_ACTIVE_CLASS = "border-b-[3px] border-sky-600 bg-sky-100 text-sky-800";
export const VIEW_TAB_IDLE_CLASS =
  "border-b-[3px] border-transparent bg-slate-300/60 text-slate-700 hover:bg-slate-300 hover:text-slate-900";
/** Smart lists: a shade darker than other lists, with the blue icon. */
export const VIEW_TAB_SMART_IDLE_CLASS =
  "border-b-[3px] border-transparent bg-slate-300 text-slate-800 hover:bg-slate-400/50 hover:text-slate-900";

/** Ghost add-tab control — same chrome as Pool, without a filled tab surface. */
export const VIEW_BAR_ADD_TAB_CLASS =
  "inline-flex shrink-0 items-center gap-1 rounded-tl-md rounded-tr-md border-b-[3px] border-transparent px-2 py-1.5 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-200/50 hover:text-slate-700";

type SavedViewTab = {
  id: string;
  name: string;
  canEdit: boolean;
  /** Smart list (Lead Lists, job 301): fills itself from rules. */
  smart?: boolean;
  /** People on it right now, when known. */
  count?: number | null;
};

type Props = {
  views: SavedViewTab[];
  activeViewId: string | null;
  onSwitchView: (viewId: string) => void;
  onAddView: (name: string) => void;
  onRenameView: (viewId: string, name: string) => void;
  onDeleteView: (viewId: string) => void;
  onReorderViews: (orderedViewIds: string[]) => void;
  /** Extra tabs after saved views (e.g. pool import lists), before + View. */
  afterViews?: ReactNode;
  /** Label for the add-tab control. */
  addViewLabel?: string;
  showAddView?: boolean;
  onDuplicateView?: (viewId: string) => void;
  /** Smart lists only: open the rules. */
  onEditRules?: (viewId: string) => void;
  /**
   * Contacts (job 455): tabs stop at the right edge instead of scrolling. Tabs that
   * don't fit are reported here; the page lists them in its More menu. Tabs carry
   * data-tab-id; controls that always stay (add list, More) carry data-tab-fixed.
   */
  onCollapsedChange?: (ids: string[]) => void;
  /** Tab ids the coach hid: shown only when open. */
  hiddenIds?: string[];
  /** Adds Hide to each tab's menu (not All). */
  onHideView?: (viewId: string) => void;
  /** The open tab, when it may be one of the page's own (afterViews); kept on the row. */
  activeTabId?: string | null;
  /**
   * Contacts (job 455): each tab's place among the page's own tabs, set in its
   * All Lists menu. Given, tabs sit in this order and don't drag on the row.
   */
  tabOrderIndex?: Map<string, number>;
};

const NO_IDS: string[] = [];

/** Fallback width for a tab not yet measured. */
const UNMEASURED_TAB_WIDTH = 120;

/**
 * Which tabs don't fit on the row. Widths are measured while a tab shows and
 * remembered, so tucked-away tabs still count. The open tab always stays: tabs
 * before it give way until it fits.
 */
function useCollapsedTabs(
  navRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  activeId: string | null,
  hiddenIds: string[],
  onChange?: (ids: string[]) => void
): Set<string> {
  const widthsRef = useRef(new Map<string, number>());
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [navWidth, setNavWidth] = useState(0);

  useEffect(() => {
    const nav = navRef.current;
    if (!enabled || !nav) return;
    const observer = new ResizeObserver(() => setNavWidth(nav.clientWidth));
    observer.observe(nav);
    return () => observer.disconnect();
  }, [enabled, navRef]);

  // Runs after every render: cheap, and names, counts and new tabs change widths.
  // setCollapsed only changes state when the result differs, so it settles.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!enabled || !nav) return;
    const gap = parseFloat(getComputedStyle(nav).columnGap) || 0;
    // In the order they show (CSS order), not the order they're written in.
    const tabs = Array.from(nav.querySelectorAll<HTMLElement>("[data-tab-id]")).sort(
      (a, b) => (Number(a.style.order) || 0) - (Number(b.style.order) || 0)
    );
    for (const el of tabs) {
      const width = el.offsetWidth;
      if (width > 0) widthsRef.current.set(el.dataset.tabId ?? "", width);
    }
    const fixed = Array.from(
      nav.querySelectorAll<HTMLElement>("[data-tab-fixed]")
    ).reduce((sum, el) => sum + el.offsetWidth + gap, 0);
    const room = nav.clientWidth - fixed;
    const hidden = new Set(hiddenIds);
    const widthOf = (id: string) =>
      (widthsRef.current.get(id) ?? UNMEASURED_TAB_WIDTH) + gap;

    const shown: string[] = [];
    const out: string[] = [];
    let used = 0;
    for (const el of tabs) {
      const id = el.dataset.tabId ?? "";
      if (hidden.has(id) && id !== activeId) continue;
      if (out.length === 0 && used + widthOf(id) <= room) {
        shown.push(id);
        used += widthOf(id);
      } else {
        out.push(id);
      }
    }
    if (activeId && out.includes(activeId)) {
      while (shown.length > 1 && used + widthOf(activeId) > room) {
        const last = shown.pop() as string;
        used -= widthOf(last);
        out.unshift(last);
      }
      out.splice(out.indexOf(activeId), 1);
    }
    setCollapsed((prev) =>
      prev.length === out.length && prev.every((id, i) => id === out[i]) ? prev : out
    );
  });

  useEffect(() => {
    if (enabled) onChange?.(collapsed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed, enabled]);

  void navWidth;
  return useMemo(() => new Set(collapsed), [collapsed]);
}

function SortableViewTab({
  view,
  active,
  renamingViewId,
  renameValue,
  renameInputRef,
  onSwitchView,
  onStartRename,
  onRenameChange,
  onSubmitRename,
  onCancelRename,
  onDeleteView,
  canDelete,
  canRename,
  canDuplicate,
  onDuplicate,
  onEditRules,
  onHide,
  concealed = false,
  order,
}: {
  view: SavedViewTab;
  active: boolean;
  renamingViewId: string | null;
  renameValue: string;
  renameInputRef: React.RefObject<HTMLInputElement | null>;
  onSwitchView: (viewId: string) => void;
  onStartRename: (view: SavedViewTab) => void;
  onRenameChange: (value: string) => void;
  onSubmitRename: (viewId: string) => void;
  onCancelRename: () => void;
  onDeleteView: (viewId: string) => void;
  canDelete: boolean;
  canRename: boolean;
  canDuplicate?: boolean;
  onDuplicate?: () => void;
  onEditRules?: () => void;
  onHide?: () => void;
  /** Not on the row: hidden by the coach or no room (job 455). */
  concealed?: boolean;
  /** Place on the row when the page sets the order (Contacts); no dragging then. */
  order?: number;
}) {
  const isAllView = isDefaultProspectTableViewName(view.name);
  const isProtected = isProtectedProspectViewName(view.name);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: view.id,
    disabled: isProtected || order !== undefined,
  });
  const draggable = !isProtected && order === undefined;

  const style = {
    order,
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  const tabSurface = active
    ? VIEW_TAB_ACTIVE_CLASS
    : view.smart
      ? VIEW_TAB_SMART_IDLE_CLASS
      : VIEW_TAB_IDLE_CLASS;

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-tab-id={view.id}
      className={`shrink-0 items-stretch ${concealed ? "hidden" : "flex"}`}
    >
      {renamingViewId === view.id ? (
        <form
          className={`flex items-center rounded-tl-md rounded-tr-md px-2 py-1.5 ${tabSurface}`}
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitRename(view.id);
          }}
        >
          <input
            ref={renameInputRef}
            type="text"
            value={renameValue}
            onChange={(e) => onRenameChange(e.target.value)}
            onBlur={() => onSubmitRename(view.id)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onCancelRename();
            }}
            className={fieldClass("input", "small", "w-32")}
            aria-label="Rename view"
          />
        </form>
      ) : (
        <div
          className={`group relative flex touch-none items-center rounded-tl-md rounded-tr-md ${tabSurface} ${
            draggable ? "cursor-grab active:cursor-grabbing" : ""
          }`}
          {...(draggable ? { ...attributes, ...listeners } : {})}
        >
          <button
            type="button"
            onClick={() => onSwitchView(view.id)}
            data-tour={view.smart ? "pool-smart-list" : undefined}
            className={`inline-flex items-center gap-1.5 px-2 py-1.5 text-sm font-medium transition-colors ${
              canRename || canDelete || canDuplicate || onEditRules ? "pr-6" : ""
            }`}
            title={
              isAllView
                ? "Built-in list. Everyone in this list."
                : isProtected
                  ? `${view.name}. Built-in list. Cannot be renamed or deleted.`
                  : view.smart
                    ? `${view.name}. Smart list: updates itself from its rules.`
                    : view.name
            }
          >
            {isProtected ? (
              <Lock className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
            ) : view.smart ? (
              <Zap className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-label="Smart list" />
            ) : null}
            <span className={active ? "whitespace-nowrap" : "max-w-[12rem] truncate"}>
              {isAllView ? DEFAULT_PROSPECT_TABLE_VIEW_NAME : view.name}
            </span>
            {view.smart && typeof view.count === "number" ? (
              <span className="shrink-0 text-xs font-medium text-sky-600">
                {view.count.toLocaleString()}
              </span>
            ) : null}
          </button>
          <div
            className="absolute right-0.5 top-1/2 -translate-y-1/2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <TabOverflowMenu
              label={view.name}
              canRename={canRename}
              canDelete={canDelete}
              canDuplicate={canDuplicate}
              onRename={() => onStartRename(view)}
              onDelete={() => onDeleteView(view.id)}
              onDuplicate={onDuplicate}
              onEditRules={onEditRules}
              onHide={onHide}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function ProspectsTableViewBar({
  views,
  activeViewId,
  onSwitchView,
  onAddView,
  onRenameView,
  onDeleteView,
  onReorderViews,
  afterViews,
  addViewLabel = "View",
  showAddView = true,
  onDuplicateView,
  onEditRules,
  onCollapsedChange,
  hiddenIds = NO_IDS,
  onHideView,
  activeTabId,
  tabOrderIndex,
}: Props) {
  const [addingView, setAddingView] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const [renamingViewId, setRenamingViewId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const tabsRef = useRef<HTMLElement>(null);
  useSideWheel(tabsRef);
  const collapseOverflow = Boolean(onCollapsedChange);
  const collapsed = useCollapsedTabs(
    tabsRef,
    collapseOverflow,
    activeTabId === undefined ? activeViewId : activeTabId,
    hiddenIds,
    onCollapsedChange
  );
  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const addInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const sortableIds = useMemo(() => views.map((view) => view.id), [views]);
  const draggingView = draggingId
    ? views.find((view) => view.id === draggingId) ?? null
    : null;

  useEffect(() => {
    if (addingView) addInputRef.current?.focus();
  }, [addingView]);

  useEffect(() => {
    if (renamingViewId) renameInputRef.current?.focus();
  }, [renamingViewId]);

  function submitNewView() {
    const trimmed = newViewName.trim();
    if (!trimmed) {
      setAddingView(false);
      setNewViewName("");
      return;
    }
    onAddView(trimmed);
    setAddingView(false);
    setNewViewName("");
  }

  function submitRename(viewId: string) {
    const trimmed = renameValue.trim();
    if (trimmed) onRenameView(viewId, trimmed);
    setRenamingViewId(null);
    setRenameValue("");
  }

  function commitOrder(nextViews: SavedViewTab[]) {
    onReorderViews(
      nextViews
        .filter((view) => !isDefaultProspectTableViewName(view.name))
        .map((view) => view.id)
    );
  }

  function handleDragStart(event: DragStartEvent) {
    setDraggingId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setDraggingId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = views.findIndex((view) => view.id === active.id);
    const newIndex = views.findIndex((view) => view.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    if (isProtectedProspectViewName(views[oldIndex]?.name ?? "")) return;

    const allIndex = views.findIndex((view) =>
      isDefaultProspectTableViewName(view.name)
    );
    const lastPinnedIndex = views.reduce((last, view, index) => {
      return isProtectedProspectViewName(view.name) ? index : last;
    }, allIndex);
    // Dropped on All: goes right after it.
    const minIndex = Math.max(lastPinnedIndex + 1, allIndex === 0 ? 1 : 0);
    const clampedNewIndex = Math.max(newIndex, minIndex);
    if (oldIndex === clampedNewIndex) return;

    commitOrder(arrayMove(views, oldIndex, clampedNewIndex));
  }

  function handleDragCancel() {
    setDraggingId(null);
  }

  return (
    <nav
      ref={tabsRef}
      className={`flex min-w-0 flex-1 items-end gap-1 pt-1 ${
        collapseOverflow ? "overflow-hidden" : "overflow-x-auto"
      }`}
      aria-label="Saved prospect views"
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <SortableContext
          items={sortableIds}
          strategy={horizontalListSortingStrategy}
        >
          {views.map((view) => {
            const active = view.id === activeViewId;
            const isProtected = isProtectedProspectViewName(view.name);
            const canDelete = views.length > 1 && view.canEdit && !isProtected;
            const canRename = view.canEdit && !isProtected;

            return (
              <SortableViewTab
                key={view.id}
                view={view}
                active={active}
                renamingViewId={renamingViewId}
                renameValue={renameValue}
                renameInputRef={renameInputRef}
                onSwitchView={onSwitchView}
                onStartRename={(row) => {
                  setRenamingViewId(row.id);
                  setRenameValue(row.name);
                }}
                onRenameChange={setRenameValue}
                onSubmitRename={submitRename}
                onCancelRename={() => {
                  setRenamingViewId(null);
                  setRenameValue("");
                }}
                onDeleteView={onDeleteView}
                canDelete={canDelete}
                canRename={canRename}
                canDuplicate={Boolean(onDuplicateView)}
                onDuplicate={
                  onDuplicateView
                    ? () => onDuplicateView(view.id)
                    : undefined
                }
                onEditRules={
                  onEditRules && view.smart && view.canEdit
                    ? () => onEditRules(view.id)
                    : undefined
                }
                onHide={
                  onHideView && !isDefaultProspectTableViewName(view.name)
                    ? () => onHideView(view.id)
                    : undefined
                }
                concealed={
                  !active && (collapsed.has(view.id) || hiddenSet.has(view.id))
                }
                order={tabOrderIndex ? (tabOrderIndex.get(view.id) ?? 0) : undefined}
              />
            );
          })}
        </SortableContext>
        <DragOverlay dropAnimation={null}>
          {draggingView ? (
            <div className="inline-flex cursor-grabbing items-center gap-1 rounded-tl-md rounded-tr-md border-b-[3px] border-sky-600 bg-sky-100 px-2 py-1.5 text-sm font-medium text-sky-800 shadow-md">
              <GripVertical className="h-3.5 w-3.5 text-sky-500" aria-hidden />
              <span className="max-w-[12rem] truncate">{draggingView.name}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {afterViews}

      {showAddView ? (
        addingView ? (
          <form
            className="flex items-center gap-2 rounded-tl-md rounded-tr-md border-b-[3px] border-transparent px-2 py-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              submitNewView();
            }}
          >
            <input
              ref={addInputRef}
              type="text"
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              onBlur={() => {
                if (!newViewName.trim()) {
                  setAddingView(false);
                  setNewViewName("");
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setAddingView(false);
                  setNewViewName("");
                }
              }}
              placeholder="View name"
              className={fieldClass("input", "small", "w-36")}
              aria-label="New view name"
            />
            <button
              type="submit"
              className="rounded px-2 py-0.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
            >
              Add
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingView(true)}
            className={VIEW_BAR_ADD_TAB_CLASS}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {addViewLabel}
          </button>
        )
      ) : null}
    </nav>
  );
}
