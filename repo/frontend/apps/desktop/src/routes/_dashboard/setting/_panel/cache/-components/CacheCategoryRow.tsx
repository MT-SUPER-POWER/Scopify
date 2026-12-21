import {
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  FolderSearch,
  Loader2,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@scopify/ui/shadcn/components/button";
import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";
import { useCacheCategoryItems } from "@/hooks/cache/useCacheCategoryItems";
import { hasCacheData } from "@/lib/cache/cacheSelection";
import { formatCacheItemPresentation, formatCacheSize } from "@/lib/cache/presentation";
import { cn } from "@/lib/utils";
import { SettingsTreeCheckbox } from "@/components/settings/SettingsTreeCheckbox";
import type { CacheCategoryRowProps } from "@/types/cache/components";

export function CacheCategoryRow({
  entry,
  label,
  checked,
  busy,
  deletingKey,
  isExpanded,
  onToggleExpand,
  onCheckedChange,
  onDeleteItem,
  onRevealItem,
}: CacheCategoryRowProps) {
  const { t } = useTranslation();
  const hasData = hasCacheData(entry);
  const canExpand = hasData;
  const expanded = canExpand && isExpanded;
  const panelId = `cache-category-panel-${entry.id}`;
  const FolderIcon = expanded ? FolderOpen : Folder;

  const {
    items,
    remainingCount,
    hasNextPage,
    isLoading,
    isFetchingNextPage,
    error,
    fetchNextPage,
    refetch,
  } = useCacheCategoryItems(entry.id, expanded);

  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {canExpand ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              aria-label={t("settings.cache.items.toggleExpand", { name: label })}
              onClick={() => onToggleExpand(entry.id)}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ChevronRight
                className={cn("size-4 transition-transform duration-150", expanded && "rotate-90")}
              />
            </button>
          ) : (
            <span className="size-6 shrink-0" aria-hidden="true" />
          )}
          <FolderIcon
            className={cn("size-4 shrink-0 text-muted-foreground", !hasData && "opacity-45")}
            aria-hidden="true"
          />
          <SettingsTreeCheckbox
            checked={checked}
            disabled={busy || !hasData}
            label={label}
            onCheckedChange={(nextChecked) => onCheckedChange(entry.id, nextChecked)}
          />
        </div>
        <button
          type="button"
          disabled={!canExpand}
          onClick={() => canExpand && onToggleExpand(entry.id)}
          className={cn(
            "shrink-0 text-right text-sm text-muted-foreground tabular-nums",
            canExpand && "cursor-pointer transition-colors hover:text-foreground",
          )}
        >
          {t("settings.cache.cleanup.categorySummary", {
            count: entry.entryCount,
            size: formatCacheSize(entry.sizeBytes),
          })}
        </button>
      </div>

      {expanded ? (
        <div id={panelId} className="mb-2 ml-3 border-l border-border/50 pl-5">
          {isLoading ? (
            <div className="space-y-2 py-2">
              <Skeleton className="h-9 w-full rounded" />
              <Skeleton className="h-9 w-full rounded" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <span className="text-destructive">{t("settings.cache.items.loadFailed")}</span>
              <Button variant="ghost" size="sm" onClick={() => void refetch()}>
                {t("settings.cache.items.retry")}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="py-2.5 text-xs text-muted-foreground">
              {t("settings.cache.items.empty")}
            </p>
          ) : (
            <div className="divide-y divide-border/40">
              {items.map((item) => {
                const presentation = formatCacheItemPresentation(entry.id, item, t);
                const isDeleting = deletingKey === item.key;
                return (
                  <div
                    key={item.key}
                    className="group flex items-center justify-between gap-4 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <FileText
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/75"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="truncate text-sm text-foreground">
                            {presentation.title}
                          </span>
                          {presentation.badges.map((badge) => (
                            <span
                              key={badge}
                              className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] leading-none text-muted-foreground"
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                        {presentation.subtitle ? (
                          <code className="mt-0.5 block truncate font-mono text-xs text-muted-foreground/80 select-text">
                            {presentation.subtitle}
                          </code>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="mr-1 text-xs text-muted-foreground tabular-nums">
                        {formatCacheSize(item.sizeBytes)}
                      </span>
                      {item.revealable ? (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={t("settings.cache.items.reveal")}
                          title={t("settings.cache.items.reveal")}
                          onClick={() => onRevealItem(item.key)}
                          className="flex size-7 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <FolderSearch className="size-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy || isDeleting}
                        aria-label={t("settings.cache.items.delete")}
                        title={t("settings.cache.items.delete")}
                        onClick={() => onDeleteItem(item)}
                        className="flex size-7 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isDeleting ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              {hasNextPage ? (
                <div className="py-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isFetchingNextPage}
                    onClick={() => void fetchNextPage()}
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {isFetchingNextPage ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    {t("settings.cache.items.loadMore", { count: remainingCount })}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
