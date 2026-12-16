"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createPoolTableViewRemote,
  deletePoolTableViewRemote,
  fetchPoolTableViews,
  updatePoolTableViewPreferencesRemote,
  updatePoolTableViewRemote,
} from "@/lib/pool/poolTableViewsClient";
import {
  createAllPoolTableViewSettings,
  createPoolTableView,
  DEFAULT_POOL_TABLE_VIEW_NAME,
  isDefaultProspectTableViewName,
  nonAllPoolViewOrder,
  orderPoolTableViews,
  poolTableViewSettingsEqual,
  uniquePoolViewCopyName,
  type PoolTableView,
  type PoolTableViewSettings,
  type PoolTableViewsPayload,
  type PoolTableViewsStorage,
} from "@/lib/pool/poolTableViews";

const EMPTY_IDS: string[] = [];

type Args = {
  currentSettings: PoolTableViewSettings;
  onApplySettings: (settings: PoolTableViewSettings) => void;
  getAuthHeaders: () => Promise<Record<string, string> | null>;
  ready?: boolean;
};

function payloadToStorage(payload: PoolTableViewsPayload): PoolTableViewsStorage {
  const viewOrder = Array.isArray(payload.viewOrder)
    ? payload.viewOrder
    : nonAllPoolViewOrder(payload.views);
  const views = orderPoolTableViews(payload.views, viewOrder);
  const allViewId = views.find((view) =>
    isDefaultProspectTableViewName(view.name)
  )?.id;
  const activeViewId = views.some((view) => view.id === payload.activeViewId)
    ? payload.activeViewId
    : allViewId ?? views[0]?.id ?? payload.activeViewId;
  return {
    version: 1,
    views,
    activeViewId,
    autosave: true,
    viewOrder: nonAllPoolViewOrder(views),
    hiddenTabIds: payload.hiddenTabIds ?? [],
    tabOrder: payload.tabOrder ?? [],
  };
}

export function usePoolTableViews({
  currentSettings,
  onApplySettings,
  getAuthHeaders,
  ready = true,
}: Args) {
  const [storage, setStorage] = useState<PoolTableViewsStorage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  /**
   * Tab switches, new tabs and deletes still waiting on the server. While any
   * is waiting, the screen can show one tab's settings while the old tab is
   * still marked active, so nothing autosaves (30 Nov: clicking two tabs
   * quickly saved VIP's rules into Jack's Referral list).
   */
  const applyingViewRef = useRef(0);
  /** The tab last clicked, so a slower earlier reply can't take over. */
  const wantedViewIdRef = useRef<string | null>(null);
  /**
   * The tab whose settings are on screen. A tab only ever saves the settings
   * loaded for it: if the screen and the active tab disagree (a tab switch
   * the server didn't confirm), nothing saves (1 Dec: a failed switch saved
   * VIP's rules into All, and Connected owners' into VIP).
   */
  const screenViewIdRef = useRef<string | null>(null);
  const onApplySettingsRef = useRef(onApplySettings);
  onApplySettingsRef.current = onApplySettings;

  const applyPayload = useCallback((payload: PoolTableViewsPayload) => {
    const wanted = wantedViewIdRef.current;
    setStorage(
      payloadToStorage(
        wanted && payload.views.some((view) => view.id === wanted)
          ? { ...payload, activeViewId: wanted }
          : payload
      )
    );
  }, []);

  const runMutation = useCallback(
    async (
      mutate: (headers: Record<string, string>) => Promise<PoolTableViewsPayload>
    ) => {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error("Missing access token.");
      const payload = await mutate(headers);
      if (!Array.isArray(payload?.views)) throw new Error("Unable to load views.");
      applyPayload(payload);
      return payload;
    },
    [applyPayload, getAuthHeaders]
  );

  useEffect(() => {
    if (!ready || hasLoaded) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const headers = await getAuthHeaders();
        if (!headers) {
          const defaults = createAllPoolTableViewSettings();
          const allView = createPoolTableView(DEFAULT_POOL_TABLE_VIEW_NAME, defaults, {
            canEdit: true,
          });
          if (cancelled) return;
          setStorage({
            version: 1,
            views: [allView],
            activeViewId: allView.id,
            autosave: true,
            viewOrder: [],
          });
          screenViewIdRef.current = allView.id;
          onApplySettingsRef.current(defaults);
          return;
        }
        const payload = await fetchPoolTableViews(headers);
        if (cancelled) return;
        applyPayload(payload);
        const active =
          payload.views.find((view) => view.id === payload.activeViewId) ??
          payload.views[0];
        if (active) {
          screenViewIdRef.current = active.id;
          onApplySettingsRef.current(active.settings);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Unable to load views.");
        const defaults = createAllPoolTableViewSettings();
        const allView = createPoolTableView(DEFAULT_POOL_TABLE_VIEW_NAME, defaults, {
          canEdit: true,
        });
        setStorage({
          version: 1,
          views: [allView],
          activeViewId: allView.id,
          autosave: true,
          viewOrder: [],
        });
        screenViewIdRef.current = allView.id;
        onApplySettingsRef.current(defaults);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setHasLoaded(true);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [applyPayload, getAuthHeaders, hasLoaded, ready]);

  const views = storage?.views ?? [];
  const activeView =
    views.find((view) => view.id === storage?.activeViewId) ?? views[0] ?? null;
  const isDirty = Boolean(
    activeView &&
      !poolTableViewSettingsEqual(currentSettings, activeView.settings)
  );

  const updateActiveViewSettings = useCallback(
    async (settings: PoolTableViewSettings) => {
      if (!activeView?.canEdit) return;
      if (screenViewIdRef.current !== activeView.id) return;
      await runMutation((headers) =>
        updatePoolTableViewRemote(headers, activeView.id, { settings })
      );
    },
    [activeView, runMutation]
  );

  const switchView = useCallback(
    async (viewId: string) => {
      const view = storage?.views.find((row) => row.id === viewId);
      if (!view) return;
      if (
        viewId !== storage?.activeViewId &&
        isDirty &&
        activeView?.canEdit &&
        applyingViewRef.current === 0
      ) {
        try {
          await updateActiveViewSettings(currentSettings);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Unable to autosave view."
          );
          return;
        }
      }
      wantedViewIdRef.current = viewId;
      applyingViewRef.current += 1;
      // Switch here straight away, so the active tab matches the screen even
      // if the server never confirms it.
      setStorage((prev) => (prev ? { ...prev, activeViewId: viewId } : prev));
      screenViewIdRef.current = viewId;
      onApplySettingsRef.current(view.settings);
      try {
        await runMutation((headers) =>
          updatePoolTableViewPreferencesRemote(headers, { activeViewId: viewId })
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to switch view.");
      } finally {
        queueMicrotask(() => {
          applyingViewRef.current -= 1;
        });
      }
    },
    [
      activeView?.canEdit,
      currentSettings,
      isDirty,
      runMutation,
      storage?.activeViewId,
      storage?.views,
      updateActiveViewSettings,
    ]
  );

  useEffect(() => {
    if (!isDirty || !activeView?.canEdit) return;
    if (applyingViewRef.current > 0) return;
    const handle = window.setTimeout(() => {
      void updateActiveViewSettings(currentSettings).catch((err) => {
        setError(err instanceof Error ? err.message : "Unable to autosave view.");
      });
    }, 600);
    return () => window.clearTimeout(handle);
  }, [activeView?.canEdit, currentSettings, isDirty, updateActiveViewSettings]);

  const addViewFromCurrent = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      wantedViewIdRef.current = null;
      screenViewIdRef.current = null;
      applyingViewRef.current += 1;
      onApplySettingsRef.current(currentSettings);
      try {
        setError(null);
        const created = await runMutation((headers) =>
          createPoolTableViewRemote(headers, {
            name: trimmed,
            settings: currentSettings,
            makeActive: true,
          })
        );
        screenViewIdRef.current = created.activeViewId;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to save view.");
      } finally {
        queueMicrotask(() => {
          applyingViewRef.current -= 1;
        });
      }
    },
    [currentSettings, runMutation]
  );

  /** New tab with its own settings, e.g. a fresh smart list (job 301). */
  const addViewWithSettings = useCallback(
    async (name: string, settings: PoolTableViewSettings) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      wantedViewIdRef.current = null;
      screenViewIdRef.current = null;
      applyingViewRef.current += 1;
      onApplySettingsRef.current(settings);
      try {
        setError(null);
        const created = await runMutation((headers) =>
          createPoolTableViewRemote(headers, {
            name: trimmed,
            settings,
            makeActive: true,
          })
        );
        screenViewIdRef.current = created.activeViewId;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to save list.");
      } finally {
        queueMicrotask(() => {
          applyingViewRef.current -= 1;
        });
      }
    },
    [runMutation]
  );

  const duplicateView = useCallback(
    async (viewId: string) => {
      const view = storage?.views.find((row) => row.id === viewId);
      if (!view) return;
      const settings =
        viewId === storage?.activeViewId ? currentSettings : view.settings;
      const name = uniquePoolViewCopyName(
        view.name,
        (storage?.views ?? []).map((row) => row.name)
      );
      wantedViewIdRef.current = null;
      screenViewIdRef.current = null;
      applyingViewRef.current += 1;
      onApplySettingsRef.current(settings);
      try {
        setError(null);
        const created = await runMutation((headers) =>
          createPoolTableViewRemote(headers, {
            name,
            settings,
            makeActive: true,
          })
        );
        screenViewIdRef.current = created.activeViewId;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to duplicate view."
        );
      } finally {
        queueMicrotask(() => {
          applyingViewRef.current -= 1;
        });
      }
    },
    [currentSettings, runMutation, storage?.activeViewId, storage?.views]
  );

  const saveView = useCallback(async () => {
    if (!activeView?.canEdit) return;
    try {
      setError(null);
      await updateActiveViewSettings(currentSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save view.");
    }
  }, [activeView?.canEdit, currentSettings, updateActiveViewSettings]);

  const saveAsNewView = useCallback(
    async (name: string) => {
      await addViewFromCurrent(name);
    },
    [addViewFromCurrent]
  );

  const updateAllView = useCallback(async () => {
    const allView = views.find((view) =>
      isDefaultProspectTableViewName(view.name)
    );
    if (!allView) return;
    try {
      setError(null);
      await runMutation((headers) =>
        updatePoolTableViewRemote(headers, allView.id, {
          settings: currentSettings,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update All.");
    }
  }, [currentSettings, runMutation, views]);

  const revertChanges = useCallback(() => {
    if (!activeView) return;
    applyingViewRef.current += 1;
    screenViewIdRef.current = activeView.id;
    onApplySettingsRef.current(activeView.settings);
    queueMicrotask(() => {
      applyingViewRef.current -= 1;
    });
  }, [activeView]);

  const toggleAutosave = useCallback(async () => {
    if (!storage) return;
    const nextAutosave = !storage.autosave;
    try {
      if (nextAutosave && isDirty && activeView?.canEdit) {
        await updateActiveViewSettings(currentSettings);
      }
      await runMutation((headers) =>
        updatePoolTableViewPreferencesRemote(headers, { autosave: nextAutosave })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update autosave.");
    }
  }, [
    activeView?.canEdit,
    currentSettings,
    isDirty,
    runMutation,
    storage,
    updateActiveViewSettings,
  ]);

  const renameView = useCallback(
    async (viewId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const view = storage?.views.find((row) => row.id === viewId);
      if (!view?.canEdit || isDefaultProspectTableViewName(view.name)) return;
      try {
        await runMutation((headers) =>
          updatePoolTableViewRemote(headers, viewId, { name: trimmed })
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to rename view.");
      }
    },
    [runMutation, storage?.views]
  );

  const deleteView = useCallback(
    async (viewId: string) => {
      const view = storage?.views.find((row) => row.id === viewId);
      if (!view?.canEdit || isDefaultProspectTableViewName(view.name)) return;
      const wasActive = viewId === storage?.activeViewId;
      try {
        const payload = await runMutation((headers) =>
          deletePoolTableViewRemote(headers, viewId)
        );
        // Load the tab that takes over, so the deleted tab's filters (or a
        // smart list's rules) don't stay on screen and save into it.
        if (wasActive) {
          const next =
            payload.views.find((row) => row.id === payload.activeViewId) ??
            payload.views.find((row) => isDefaultProspectTableViewName(row.name)) ??
            payload.views[0];
          if (next) {
            applyingViewRef.current += 1;
            screenViewIdRef.current = next.id;
            onApplySettingsRef.current(next.settings);
            queueMicrotask(() => {
              applyingViewRef.current -= 1;
            });
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to delete view.");
      }
    },
    [runMutation, storage?.activeViewId, storage?.views]
  );

  const reorderViews = useCallback(
    async (orderedViewIds: string[]) => {
      try {
        await runMutation((headers) =>
          updatePoolTableViewPreferencesRemote(headers, {
            viewOrder: orderedViewIds,
          })
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to reorder views.");
      }
    },
    [runMutation]
  );

  /** Hide or show tabs (job 455): saved views and import lists alike, by id. */
  const setHiddenTabIds = useCallback(
    async (ids: string[]) => {
      setStorage((current) => (current ? { ...current, hiddenTabIds: ids } : current));
      try {
        await runMutation((headers) =>
          updatePoolTableViewPreferencesRemote(headers, { hiddenTabIds: ids })
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to hide that list.");
      }
    },
    [runMutation]
  );
  const hiddenTabIds = storage?.hiddenTabIds;

  /** One order for saved views and import lists (job 455). Shows at once, saves behind. */
  const setTabOrder = useCallback(
    async (ids: string[]) => {
      setStorage((current) => (current ? { ...current, tabOrder: ids } : current));
      const viewIds = new Set(views.map((view) => view.id));
      try {
        // Saved views keep their own order too, for places that list only them.
        await runMutation((headers) =>
          updatePoolTableViewPreferencesRemote(headers, {
            tabOrder: ids,
            viewOrder: ids.filter((id) => viewIds.has(id)),
          })
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to save the order.");
      }
    },
    [runMutation, views]
  );
  const tabOrder = storage?.tabOrder;

  return useMemo(
    () => ({
      views,
      activeView,
      activeViewId: storage?.activeViewId ?? null,
      autosave: true,
      isDirty,
      loading,
      error,
      canEditActiveView: Boolean(activeView?.canEdit),
      canUpdateAllView: Boolean(
        views.find((view) => isDefaultProspectTableViewName(view.name))
      ),
      switchView,
      addViewFromCurrent,
      addViewWithSettings,
      duplicateView,
      saveView,
      saveAsNewView,
      updateAllView,
      revertChanges,
      toggleAutosave,
      renameView,
      deleteView,
      reorderViews,
      hiddenTabIds: hiddenTabIds ?? EMPTY_IDS,
      setHiddenTabIds,
      tabOrder: tabOrder ?? EMPTY_IDS,
      setTabOrder,
    }),
    [
      hiddenTabIds,
      setHiddenTabIds,
      tabOrder,
      setTabOrder,
      activeView,
      addViewFromCurrent,
      addViewWithSettings,
      duplicateView,
      deleteView,
      error,
      isDirty,
      loading,
      renameView,
      reorderViews,
      revertChanges,
      saveAsNewView,
      saveView,
      storage?.activeViewId,
      storage?.autosave,
      switchView,
      toggleAutosave,
      updateAllView,
      views,
    ]
  );
}
