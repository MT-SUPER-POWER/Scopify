import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AiModelEntrySnapshot, AiModelId } from "@shared/contract/aiModels";

import { SettingButton } from "@/components/settings/SettingsUI";
import { formatMiB } from "@/lib/settings/experimentalAudioLogic";
import { cn } from "@/lib/utils";
import { useAiModelsStore } from "@/store/module/aiModels";

import { ModelDeleteConfirmDialog } from "./ModelDeleteConfirmDialog";

function ModelItem({
  entry,
  onDownload,
  onCancel,
  onDelete,
}: {
  entry: AiModelEntrySnapshot;
  onDownload: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const total = entry.totalBytes || entry.bytes;
  const percent = total > 0 ? Math.min(100, Math.round((entry.downloadedBytes / total) * 100)) : 0;
  const busy = entry.state === "downloading" || entry.state === "verifying";
  const unsupported = entry.supported === false;

  return (
    <section>
      <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <h2 className="text-base font-semibold text-foreground">
          {t(`settings.experimental.models.name.${entry.id}`)}
        </h2>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {entry.state === "downloading" ? (
            <SettingButton onClick={onCancel}>{t("common.action.cancel")}</SettingButton>
          ) : (
            <>
              <SettingButton disabled={busy || unsupported} onClick={onDownload}>
                {t(
                  entry.state === "ready"
                    ? "settings.experimental.models.redownload"
                    : entry.state === "error"
                      ? "settings.experimental.models.retry"
                      : "settings.experimental.models.download",
                )}
              </SettingButton>
              <SettingButton disabled={busy || entry.state === "missing"} onClick={onDelete}>
                {t("settings.experimental.models.delete")}
              </SettingButton>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm text-muted-foreground">
          {t(`settings.experimental.models.description.${entry.id}`)}
        </p>
        <span className="font-mono text-xs break-all text-muted-foreground">
          {entry.file} · {formatMiB(entry.bytes)}
          {entry.fileCount && entry.fileCount > 1
            ? ` · ${t("settings.experimental.models.fileCount", { count: entry.fileCount })}`
            : ""}
        </span>
        <span className="text-sm text-foreground">
          {unsupported
            ? t("settings.experimental.models.state.unsupported")
            : t(`settings.experimental.models.state.${entry.state}`)}
          {entry.state === "downloading" && entry.mirrorHost ? ` · ${entry.mirrorHost}` : ""}
        </span>
      </div>
      {entry.state === "downloading" ? (
        <div className="mt-4 flex items-center gap-3">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-brand transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <span className="shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {formatMiB(entry.downloadedBytes)} / {formatMiB(total)}
          </span>
        </div>
      ) : null}
      {entry.state === "error" && entry.lastError ? (
        <p className="mt-3 text-sm break-words text-destructive">{entry.lastError}</p>
      ) : null}
    </section>
  );
}

interface AiModelsListProps {
  modelIds: readonly AiModelId[];
  className?: string;
}

export function AiModelsList({ modelIds, className }: AiModelsListProps) {
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const models = useAiModelsStore();
  const [deletingId, setDeletingId] = useState<AiModelId | null>(null);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const confirmDelete = async () => {
    if (!deletingId) return;
    const id = deletingId;
    setDeletingId(null);
    await models.remove(id);
  };

  return (
    <>
      <div
        className={cn("grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2", className)}
      >
        {modelIds.map((id) => {
          const entry = snapshot?.entries.find((item) => item.id === id);
          return entry ? (
            <ModelItem
              key={id}
              entry={entry}
              onDownload={() => void models.download(id)}
              onCancel={() => void models.cancel(id)}
              onDelete={() => setDeletingId(id)}
            />
          ) : null;
        })}
      </div>
      <ModelDeleteConfirmDialog
        open={deletingId !== null}
        all={false}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeletingId(null)}
      />
    </>
  );
}
