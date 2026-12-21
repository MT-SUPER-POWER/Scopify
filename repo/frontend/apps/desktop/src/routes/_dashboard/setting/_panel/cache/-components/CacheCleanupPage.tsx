import { useState } from "react";
import { ChevronRight, Folder, FolderOpen, RefreshCw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { Button } from "@scopify/ui/shadcn/components/button";
import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";
import { QueryBoundary } from "@/components/shared/QueryBoundary";
import { CACHE_DB_GROUP_CATEGORIES } from "@/constants/cache";
import { useCacheManagement } from "@/hooks/cache/useCacheManagement";
import { openCacheDirectory, revealCacheItem } from "@/lib/cache/cacheManagement";
import {
  getCacheDbGroupSelectionState,
  getCacheDbGroupSummary,
  getCacheKindSelectionState,
  hasCacheData,
} from "@/lib/cache/cacheSelection";
import {
  formatCacheSize,
  getCacheCategoryLabels,
  getCacheDbGroupLabels,
} from "@/lib/cache/presentation";
import { cn } from "@/lib/utils";
import type {
  CacheDbGroupId,
  CacheFileBucket,
  CacheInspectItem,
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheRegistryEntryStat,
} from "@/types/cache/model";
import { SettingsTreeCheckbox } from "@/components/settings/SettingsTreeCheckbox";
import { CacheCategoryRow } from "./CacheCategoryRow";
import { CacheCleanupConfirmDialog } from "./CacheCleanupConfirmDialog";

const DB_GROUPS: readonly CacheDbGroupId[] = ["page", "playback"];

export function CacheCleanupPage() {
  return (
    <QueryBoundary resetKey="settings:cache">
      <CacheCleanupContent />
    </QueryBoundary>
  );
}

function CacheCleanupContent() {
  const {
    clear,
    clearKind,
    deleteItem,
    deletingItem,
    error,
    isClearing,
    isLoading,
    kindSelection,
    refresh,
    selectedCategories,
    selection,
    stats,
    toggleCategory,
    toggleDbGroup,
    toggleKind,
  } = useCacheManagement();
  const { t } = useTranslation();
  const [target, setTarget] = useState<CacheMediaKind | "selected" | null>(null);
  const [expandedKinds, setExpandedKinds] = useState<Record<CacheMediaKind, boolean>>({
    file: true,
    db: true,
  });
  const [expandedDbGroups, setExpandedDbGroups] = useState<Record<CacheDbGroupId, boolean>>({
    page: true,
    playback: true,
  });
  const [expandedCategories, setExpandedCategories] = useState<Set<CacheManagedCategoryId>>(
    () => new Set(),
  );
  const pendingKind = target === "selected" ? null : target;
  const busy = isLoading || isClearing;
  const hasSelection = hasCacheData(selection);
  const toggleExpand = (kind: CacheMediaKind) => {
    setExpandedKinds((prev) => ({ ...prev, [kind]: !prev[kind] }));
  };
  const toggleDbGroupExpand = (group: CacheDbGroupId) => {
    setExpandedDbGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };
  const toggleCategoryExpand = (id: CacheManagedCategoryId) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const kindLabels = {
    file: t("settings.cache.kind.file.title"),
    db: t("settings.cache.kind.db.title"),
  };
  const dbGroupLabels = getCacheDbGroupLabels(t);
  const categoryLabels = getCacheCategoryLabels(t);

  const confirmClear = async () => {
    if (!target || busy) return;
    const result = pendingKind ? await clearKind(pendingKind) : await clear();
    setTarget(null);
    if (!result) return;
    if (result.failedCategories.length > 0) {
      toast.error(t("settings.cache.cleanup.partialFailure"));
      return;
    }
    toast.success(
      t("settings.cache.cleanup.success", {
        count: result.entryCount,
        size: formatCacheSize(result.sizeBytes),
      }),
    );
  };

  const handleDeleteItem = async (categoryId: CacheManagedCategoryId, item: CacheInspectItem) => {
    const ok = await deleteItem(categoryId, item.key);
    if (!ok) {
      toast.error(t("settings.cache.items.deleteFailed"));
      return;
    }
    toast.success(
      t("settings.cache.items.deleteSuccess", {
        size: formatCacheSize(item.sizeBytes),
      }),
    );
  };

  const handleRevealItem = async (categoryId: CacheFileBucket, key: string) => {
    await revealCacheItem({ categoryId, key });
  };

  const renderCategoryRow = (entry: CacheRegistryEntryStat) => (
    <CacheCategoryRow
      key={entry.id}
      entry={entry}
      label={categoryLabels[entry.id]}
      checked={selectedCategories.has(entry.id)}
      busy={busy}
      deletingKey={deletingItem?.categoryId === entry.id ? deletingItem.key : null}
      isExpanded={expandedCategories.has(entry.id)}
      onToggleExpand={toggleCategoryExpand}
      onCheckedChange={toggleCategory}
      onDeleteItem={(item) => void handleDeleteItem(entry.id, item)}
      onRevealItem={(key) => {
        if (entry.bucket) void handleRevealItem(entry.bucket, key);
      }}
    />
  );

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">
          {t("settings.cache.cleanup.title")}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!stats}
            onClick={() => void openCacheDirectory()}
            className="shrink-0"
          >
            <FolderOpen className="size-4" />
            {t("settings.cache.cleanup.openDirectory")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void refresh()}
            className="shrink-0"
          >
            <RefreshCw className={cn("size-4", isLoading && "animate-spin")} />
            {t("settings.cache.cleanup.refresh")}
          </Button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mb-6 text-sm text-destructive">
          {t("settings.cache.statsFailed")}
        </p>
      ) : null}

      <div className="space-y-6 pb-32" aria-busy={busy}>
        {!stats ? (
          <>
            <Skeleton className="h-44 w-full rounded-lg" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </>
        ) : (
          (["file", "db"] as const).map((kind) => {
            const summary = stats.byKind[kind];
            const entries = stats.entries.filter((entry) => entry.kind === kind);
            const entryById = new Map(entries.map((entry) => [entry.id, entry]));
            const state = getCacheKindSelectionState(kind, selectedCategories, entries);
            const disabled = busy || !hasCacheData(summary);
            const isExpanded = expandedKinds[kind];
            const panelId = `cache-kind-panel-${kind}`;
            const FolderIcon = isExpanded ? FolderOpen : Folder;
            const standaloneEntry = kind === "db" ? entryById.get("motion-cover-map") : undefined;

            return (
              <section key={kind} className="border-b border-border pb-5 last:border-b-0">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      aria-label={kindLabels[kind]}
                      onClick={() => toggleExpand(kind)}
                      className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <ChevronRight
                        className={cn(
                          "size-4 transition-transform duration-150",
                          isExpanded && "rotate-90",
                        )}
                      />
                    </button>
                    <FolderIcon
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <SettingsTreeCheckbox
                      checked={state.checked}
                      indeterminate={state.indeterminate}
                      disabled={disabled}
                      label={kindLabels[kind]}
                      labelClassName="text-base font-semibold"
                      onCheckedChange={(checked) => toggleKind(kind, checked)}
                    />
                    <button
                      type="button"
                      onClick={() => toggleExpand(kind)}
                      className="cursor-pointer text-sm text-muted-foreground tabular-nums transition-colors hover:text-foreground"
                    >
                      {t("settings.cache.cleanup.kindSummary", {
                        count: summary.entryCount,
                        size: formatCacheSize(summary.sizeBytes),
                      })}
                    </button>
                  </div>
                  <Button
                    className="shrink-0"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    aria-label={`${t("settings.cache.cleanup.clearKind")} · ${kindLabels[kind]}`}
                    onClick={() => setTarget(kind)}
                  >
                    <Trash2 />
                    {t("settings.cache.cleanup.clearKind")}
                  </Button>
                </div>
                <p className="mt-1.5 pl-8.5 text-sm leading-relaxed text-muted-foreground">
                  {kind === "file"
                    ? t("settings.cache.kind.file.description")
                    : t("settings.cache.kind.db.description")}
                </p>

                {isExpanded ? (
                  kind === "file" ? (
                    <div id={panelId} className="mt-3 divide-y divide-border/60 pl-8.5">
                      {entries.map(renderCategoryRow)}
                    </div>
                  ) : (
                    <div id={panelId} className="mt-3 divide-y divide-border/60 pl-8.5">
                      {DB_GROUPS.map((group) => {
                        const groupSummary = getCacheDbGroupSummary(group, entries);
                        const groupState = getCacheDbGroupSelectionState(
                          group,
                          selectedCategories,
                          entries,
                        );
                        const groupExpanded = expandedDbGroups[group];
                        const groupHasData = hasCacheData(groupSummary);
                        const groupPanelId = `cache-db-group-${group}`;
                        const GroupFolderIcon = groupExpanded ? FolderOpen : Folder;
                        const groupEntries = CACHE_DB_GROUP_CATEGORIES[group]
                          .map((id) => entryById.get(id))
                          .filter((entry): entry is CacheRegistryEntryStat => Boolean(entry));

                        return (
                          <div key={group} className="py-1.5">
                            <div className="flex min-h-11 items-center justify-between gap-4 py-2">
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <button
                                  type="button"
                                  aria-expanded={groupExpanded}
                                  aria-controls={groupPanelId}
                                  aria-label={t("settings.cache.items.toggleExpand", {
                                    name: dbGroupLabels[group],
                                  })}
                                  onClick={() => toggleDbGroupExpand(group)}
                                  className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                                >
                                  <ChevronRight
                                    className={cn(
                                      "size-4 transition-transform duration-150",
                                      groupExpanded && "rotate-90",
                                    )}
                                  />
                                </button>
                                <GroupFolderIcon
                                  className={cn(
                                    "size-4 shrink-0 text-muted-foreground",
                                    !groupHasData && "opacity-45",
                                  )}
                                  aria-hidden="true"
                                />
                                <SettingsTreeCheckbox
                                  checked={groupState.checked}
                                  indeterminate={groupState.indeterminate}
                                  disabled={busy || !groupHasData}
                                  label={dbGroupLabels[group]}
                                  labelClassName="font-semibold"
                                  onCheckedChange={(checked) => toggleDbGroup(group, checked)}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleDbGroupExpand(group)}
                                className="shrink-0 cursor-pointer text-right text-sm text-muted-foreground tabular-nums transition-colors hover:text-foreground"
                              >
                                {t("settings.cache.cleanup.kindSummary", {
                                  count: groupSummary.entryCount,
                                  size: formatCacheSize(groupSummary.sizeBytes),
                                })}
                              </button>
                            </div>
                            {groupExpanded ? (
                              <div
                                id={groupPanelId}
                                className="ml-3 divide-y divide-border/50 border-l border-border/50 pl-5"
                              >
                                {groupEntries.map(renderCategoryRow)}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                      {standaloneEntry ? (
                        <div className="py-1.5">{renderCategoryRow(standaloneEntry)}</div>
                      ) : null}
                    </div>
                  )
                ) : null}
              </section>
            );
          })
        )}
      </div>

      <div
        className={cn(
          "fixed bottom-28 left-1/2 z-50 w-full max-w-lg -translate-x-1/2 px-4 transition-all duration-300",
          hasSelection
            ? "translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-4 scale-95 opacity-0",
        )}
        inert={!hasSelection}
      >
        <Acrylic
          elevation="floating"
          radius="full"
          className="flex items-center justify-between gap-4 px-6 py-3.5"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <Trash2 className="size-3.5" />
            </span>
            <p className="text-sm font-medium text-acrylic-foreground">
              {t("settings.cache.cleanup.selection", {
                count: selection.entryCount,
                size: formatCacheSize(selection.sizeBytes),
              })}
            </p>
          </div>
          <Button
            variant="destructive"
            size="sm"
            className="rounded-full px-6 py-2 text-sm font-bold transition-all hover:scale-105 active:scale-100"
            disabled={busy || !hasSelection}
            onClick={() => setTarget("selected")}
          >
            {t("settings.cache.cleanup.action")}
          </Button>
        </Acrylic>
      </div>

      <CacheCleanupConfirmDialog
        open={target !== null}
        isClearing={isClearing}
        kindLabel={pendingKind ? kindLabels[pendingKind] : null}
        selection={pendingKind ? kindSelection(pendingKind) : selection}
        onClose={() => setTarget(null)}
        onConfirm={() => void confirmClear()}
      />
    </div>
  );
}
