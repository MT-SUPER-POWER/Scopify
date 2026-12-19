import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AiModelEntrySnapshot, AiModelId } from "@shared/contract/aiModels";

import { SettingButton } from "@/components/settings/SettingsUI";
import {
  EXPERIMENT_MODELS,
  formatMiB,
  resolveDependentExperiments,
  type AudioExperiment,
} from "@/lib/settings/experimentalAudioLogic";
import { cn } from "@/lib/utils";
import { useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";

import { ModelDeleteConfirmDialog } from "./ModelDeleteConfirmDialog";

const usedBy = (id: AiModelId): AudioExperiment[] =>
  (Object.keys(EXPERIMENT_MODELS) as AudioExperiment[]).filter((experiment) =>
    EXPERIMENT_MODELS[experiment].includes(id),
  );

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
              <SettingButton disabled={busy} onClick={onDownload}>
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
        <span className="font-mono text-xs break-all text-muted-foreground">
          {entry.file} · {formatMiB(entry.bytes)}
        </span>
        <span className="text-sm text-muted-foreground">
          {t("settings.experimental.models.usedByLabel", {
            features: usedBy(entry.id)
              .map((experiment) => t(`settings.experimental.models.usedBy.${experiment}`))
              .join(" / "),
          })}
        </span>
        <span className="text-sm text-foreground">
          {t(`settings.experimental.models.state.${entry.state}`)}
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
  const stemExperiment = useStemMixerStore((state) => state.experimentEnabled);
  const automixExperiment = useAutomixStore((state) => state.experimentEnabled);
  const [deletingId, setDeletingId] = useState<AiModelId | null>(null);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const dependents = deletingId
    ? resolveDependentExperiments([deletingId], {
        stemMixer: stemExperiment,
        automix: automixExperiment,
      })
    : [];

  const confirmDelete = async () => {
    if (!deletingId) return;
    const id = deletingId;
    setDeletingId(null);
    // 先关依赖它的实验开关，再删文件，避免功能在缺模型时继续运行。
    if (dependents.includes("stemMixer")) useStemMixerStore.getState().setExperimentEnabled(false);
    if (dependents.includes("automix")) useAutomixStore.getState().setExperimentEnabled(false);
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
        dependents={dependents}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeletingId(null)}
      />
    </>
  );
}
