import { useEffect, useState } from "react";
import {
  ChevronRight,
  Download,
  Folder,
  FolderOpen,
  Package,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { Button } from "@scopify/ui/shadcn/components/button";
import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";
import type { AiModelId } from "@shared/contract/aiModels";
import { SettingsTreeCheckbox } from "@/components/settings/SettingsTreeCheckbox";
import {
  AI_MODEL_GROUPS,
  formatMiB,
  getAiModelGroupSelectionState,
  getAiModelGroupSummary,
  summarizeSelectedAiModels,
} from "@/lib/settings/experimentalAudioLogic";
import { cn } from "@/lib/utils";
import { useAiModelsStore } from "@/store/module/aiModels";
import type { AiModelGroupId } from "@/types/settings/model";
import { AiModelDeleteConfirmDialog } from "./AiModelDeleteConfirmDialog";
import { AiModelRow } from "./AiModelRow";

type DeleteTarget =
  | { kind: "single"; id: AiModelId }
  | { kind: "group"; groupId: AiModelGroupId; ids: AiModelId[]; bytes: number }
  | { kind: "selected"; ids: AiModelId[]; bytes: number };

export function AiModelsPage() {
  const { t } = useTranslation();
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const models = useAiModelsStore();
  const [expandedGroups, setExpandedGroups] = useState<Record<AiModelGroupId, boolean>>({
    runtime: true,
    automix: true,
  });
  const [expandedModels, setExpandedModels] = useState<Set<AiModelId>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<AiModelId>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isRescanning, setIsRescanning] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const selection = summarizeSelectedAiModels(selectedIds, snapshot);
  const hasSelection = selection.count > 0;
  const busy = isRescanning || isDeleting;

  const groupLabels: Record<AiModelGroupId, { title: string; description: string }> = {
    runtime: {
      title: t("settings.experimental.models.group.runtime.title"),
      description: t("settings.experimental.models.group.runtime.description"),
    },
    automix: {
      title: t("settings.experimental.models.group.automix.title"),
      description: t("settings.experimental.models.group.automix.description"),
    },
  };

  const toggleGroupExpand = (groupId: AiModelGroupId) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const toggleModelExpand = (id: AiModelId) => {
    setExpandedModels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModelSelection = (id: AiModelId, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleGroupSelection = (groupId: AiModelGroupId, checked: boolean) => {
    const { selectableIds } = getAiModelGroupSummary(groupId, snapshot);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of selectableIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const handleRescan = async () => {
    if (isRescanning) return;
    setIsRescanning(true);
    try {
      await models.rescan();
    } finally {
      setIsRescanning(false);
    }
  };

  const handleDownloadGroup = (ids: readonly AiModelId[]) => {
    if (ids.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
    void models.downloadMany(ids);
  };

  const handleDownloadSelected = () => {
    const ids = selection.downloadableIds;
    if (ids.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
    void models.downloadMany(ids);
  };

  const openSingleDelete = (id: AiModelId) => {
    setDeleteTarget({ kind: "single", id });
  };

  const openGroupDelete = (groupId: AiModelGroupId) => {
    const summary = getAiModelGroupSummary(groupId, snapshot);
    if (summary.deletableIds.length === 0) return;
    const bytes = summary.deletableIds.reduce((sum, id) => {
      const entry = snapshot?.entries.find((item) => item.id === id);
      return sum + (entry?.bytes ?? 0);
    }, 0);
    setDeleteTarget({ kind: "group", groupId, ids: summary.deletableIds, bytes });
  };

  const openSelectedDelete = () => {
    if (selection.deletableIds.length === 0) return;
    setDeleteTarget({
      kind: "selected",
      ids: selection.deletableIds,
      bytes: selection.deletableBytes,
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    const removedIds = deleteTarget.kind === "single" ? [deleteTarget.id] : deleteTarget.ids;
    try {
      if (deleteTarget.kind === "single") {
        await models.remove(deleteTarget.id);
      } else {
        await models.removeMany(deleteTarget.ids);
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of removedIds) next.delete(id);
        return next;
      });
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const dialogTitle = !deleteTarget
    ? ""
    : deleteTarget.kind === "group"
      ? t("settings.experimental.confirm.deleteGroupTitle", {
          group: groupLabels[deleteTarget.groupId].title,
        })
      : deleteTarget.kind === "selected"
        ? t("settings.experimental.confirm.deleteSelectedTitle")
        : t("settings.experimental.confirm.deleteTitle");

  const dialogDescription = !deleteTarget
    ? ""
    : deleteTarget.kind === "single"
      ? t("settings.experimental.confirm.deleteSingleDescription", {
          name: t(`settings.experimental.models.name.${deleteTarget.id}`),
        })
      : t("settings.experimental.confirm.deleteBatchDescription", {
          count: deleteTarget.ids.length,
          size: formatMiB(deleteTarget.bytes),
        });

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">
          {t("settings.experimental.models.title")}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!snapshot}
            onClick={() => void models.openDirectory()}
            className="shrink-0"
          >
            <FolderOpen className="size-4" />
            {t("settings.experimental.models.openDirectory")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleRescan()}
            className="shrink-0"
          >
            <RefreshCw className={cn("size-4", isRescanning && "animate-spin")} />
            {t("settings.experimental.models.rescan")}
          </Button>
        </div>
      </div>

      <div className="space-y-6 pb-32" aria-busy={busy}>
        {!snapshot ? (
          <>
            <Skeleton className="h-44 w-full rounded-lg" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </>
        ) : (
          AI_MODEL_GROUPS.map((group) => {
            const summary = getAiModelGroupSummary(group.id, snapshot);
            const state = getAiModelGroupSelectionState(group.id, selectedIds, snapshot);
            const isExpanded = expandedGroups[group.id];
            const panelId = `ai-model-group-panel-${group.id}`;
            const FolderIcon = isExpanded ? FolderOpen : Folder;
            const groupEntries = group.modelIds
              .map((id) => snapshot.entries.find((entry) => entry.id === id))
              .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
            const checkboxDisabled = busy || summary.selectableIds.length === 0;
            const summaryLabel =
              summary.readyCount > 0
                ? t("settings.experimental.models.groupSummaryInstalled", {
                    ready: summary.readyCount,
                    total: summary.totalCount,
                    size: formatMiB(summary.installedBytes),
                  })
                : t("settings.experimental.models.groupSummaryIdle", {
                    total: summary.totalCount,
                    size: formatMiB(summary.totalBytes),
                  });

            return (
              <section key={group.id} className="border-b border-border pb-5 last:border-b-0">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      aria-label={t("settings.experimental.models.toggleExpand", {
                        name: groupLabels[group.id].title,
                      })}
                      onClick={() => toggleGroupExpand(group.id)}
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
                      disabled={checkboxDisabled}
                      label={groupLabels[group.id].title}
                      labelClassName="text-base font-semibold"
                      onCheckedChange={(checked) => toggleGroupSelection(group.id, checked)}
                    />
                    <button
                      type="button"
                      onClick={() => toggleGroupExpand(group.id)}
                      className="cursor-pointer text-sm text-muted-foreground tabular-nums transition-colors hover:text-foreground"
                    >
                      {summaryLabel}
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {summary.downloadableIds.length > 0 ? (
                      <Button
                        className="shrink-0"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        aria-label={`${t("settings.experimental.models.downloadGroup")} · ${groupLabels[group.id].title}`}
                        onClick={() => handleDownloadGroup(summary.downloadableIds)}
                      >
                        <Download className="size-4" />
                        {t("settings.experimental.models.downloadGroup")}
                      </Button>
                    ) : null}
                    {summary.deletableIds.length > 0 ? (
                      <Button
                        className="shrink-0"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        aria-label={`${t("settings.experimental.models.clearGroup")} · ${groupLabels[group.id].title}`}
                        onClick={() => openGroupDelete(group.id)}
                      >
                        <Trash2 className="size-4" />
                        {t("settings.experimental.models.clearGroup")}
                      </Button>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1.5 pl-8.5 text-sm leading-relaxed text-muted-foreground">
                  {groupLabels[group.id].description}
                </p>

                {isExpanded ? (
                  <div id={panelId} className="mt-3 divide-y divide-border/60 pl-8.5">
                    {groupEntries.map((entry) => (
                      <AiModelRow
                        key={entry.id}
                        entry={entry}
                        checked={selectedIds.has(entry.id)}
                        isExpanded={expandedModels.has(entry.id)}
                        onToggleExpand={toggleModelExpand}
                        onCheckedChange={toggleModelSelection}
                        onDownload={(id) => void models.download(id)}
                        onCancel={(id) => void models.cancel(id)}
                        onDelete={openSingleDelete}
                      />
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })
        )}
      </div>

      <div
        className={cn(
          "fixed bottom-28 left-1/2 z-50 w-full max-w-xl -translate-x-1/2 px-4 transition-all duration-300",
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
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Package className="size-3.5" />
            </span>
            <p className="truncate text-sm font-medium text-acrylic-foreground tabular-nums">
              {t("settings.experimental.models.selection", {
                count: selection.count,
                size: formatMiB(selection.totalBytes),
              })}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {selection.downloadableIds.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full px-5 py-2 text-sm font-bold transition-all hover:scale-105 active:scale-100"
                disabled={busy}
                onClick={handleDownloadSelected}
              >
                <Download className="size-3.5" />
                {t("settings.experimental.models.downloadSelected")}
              </Button>
            ) : null}
            {selection.deletableIds.length > 0 ? (
              <Button
                variant="destructive"
                size="sm"
                className="rounded-full px-5 py-2 text-sm font-bold transition-all hover:scale-105 active:scale-100"
                disabled={busy}
                onClick={openSelectedDelete}
              >
                <Trash2 className="size-3.5" />
                {t("settings.experimental.models.deleteSelected")}
              </Button>
            ) : null}
          </div>
        </Acrylic>
      </div>

      <AiModelDeleteConfirmDialog
        open={deleteTarget !== null}
        title={dialogTitle}
        description={dialogDescription}
        isDeleting={isDeleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
