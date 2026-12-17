import { useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@scopify/ui/shadcn/components/button";
import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";
import { QueryBoundary } from "@/components/shared/QueryBoundary";
import { useCacheManagement } from "@/hooks/cache/useCacheManagement";
import { getCacheKindSelectionState, hasCacheData } from "@/lib/cache/cacheSelection";
import { formatCacheSize, getCacheCategoryLabels } from "@/lib/cache/presentation";
import { cn } from "@/lib/utils";
import type { CacheMediaKind } from "@/types/cache/model";
import { CacheCheckbox } from "./CacheCheckbox";
import { CacheCleanupConfirmDialog } from "./CacheCleanupConfirmDialog";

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
    error,
    isClearing,
    isLoading,
    kindSelection,
    refresh,
    selectedCategories,
    selection,
    stats,
    toggleCategory,
    toggleKind,
  } = useCacheManagement();
  const { t } = useTranslation();
  const [target, setTarget] = useState<CacheMediaKind | "selected" | null>(null);
  const pendingKind = target === "selected" ? null : target;
  const busy = isLoading || isClearing;
  const hasSelection = hasCacheData(selection);
  const kindLabels = {
    file: t("settings.cache.kind.file.title"),
    db: t("settings.cache.kind.db.title"),
  };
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

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="max-w-4xl">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">
              {t("settings.cache.cleanup.title")}
            </h1>
            {stats ? (
              <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <span>{t("settings.cache.dir.label")}</span>
                <code className="font-mono text-xs break-all select-text">{stats.rootDir}</code>
              </p>
            ) : null}
          </div>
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

        {error ? (
          <p role="alert" className="mb-6 text-sm text-destructive">
            {t("settings.cache.statsFailed")}
          </p>
        ) : null}

        <div className="space-y-8 pb-32" aria-busy={busy}>
          {!stats ? (
            <>
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-80 w-full" />
            </>
          ) : (
            (["file", "db"] as const).map((kind) => {
              const summary = stats.byKind[kind];
              const entries = stats.entries.filter((entry) => entry.kind === kind);
              const state = getCacheKindSelectionState(kind, selectedCategories, entries);
              const disabled = busy || !hasCacheData(summary);
              return (
                <section key={kind} className="border-b border-border pb-6 last:border-b-0">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <CacheCheckbox
                      checked={state.checked}
                      indeterminate={state.indeterminate}
                      disabled={disabled}
                      label={kindLabels[kind]}
                      onCheckedChange={(checked) => toggleKind(kind, checked)}
                    />
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {t("settings.cache.cleanup.kindSummary", {
                        count: summary.entryCount,
                        size: formatCacheSize(summary.sizeBytes),
                      })}
                    </p>
                    <Button
                      className="ml-auto"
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
                  <p className="mt-1 mb-3 ml-7 text-sm leading-relaxed text-muted-foreground">
                    {kind === "file"
                      ? t("settings.cache.kind.file.description")
                      : t("settings.cache.kind.db.description")}
                  </p>
                  <div className="ml-7 divide-y divide-border/65">
                    {entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex min-h-12 items-center justify-between gap-4 py-3"
                      >
                        <div className="min-w-0">
                          <CacheCheckbox
                            checked={selectedCategories.has(entry.id)}
                            disabled={busy || !hasCacheData(entry)}
                            label={categoryLabels[entry.id]}
                            onCheckedChange={(checked) => toggleCategory(entry.id, checked)}
                          />
                          <code className="mt-1 ml-7 block font-mono text-xs break-all text-muted-foreground select-text">
                            {entry.location}
                          </code>
                        </div>
                        <p className="shrink-0 text-right text-sm text-muted-foreground tabular-nums">
                          {t("settings.cache.cleanup.categorySummary", {
                            count: entry.entryCount,
                            size: formatCacheSize(entry.sizeBytes),
                          })}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>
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
        <div className="flex items-center justify-between gap-4 rounded-full border border-border/80 bg-surface-overlay/95 px-6 py-3.5 shadow-floating backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <Trash2 className="size-3.5" />
            </span>
            <p className="text-sm font-medium text-foreground">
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
        </div>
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
