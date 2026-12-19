import { Copy, FolderOpen, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AiModelEntrySnapshot, AiModelId } from "@shared/contract/aiModels";

import { SettingButton } from "@/components/settings/SettingsUI";
import {
  ALL_MODEL_IDS,
  EXPERIMENT_MODELS,
  formatMiB,
  resolveDependentExperiments,
  type AudioExperiment,
} from "@/lib/settings/experimentalAudioLogic";
import { useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";

import { ModelDeleteConfirmDialog } from "./ModelDeleteConfirmDialog";

interface DeleteRequest {
  ids: readonly AiModelId[];
  all: boolean;
}

const usedBy = (id: AiModelId): AudioExperiment[] =>
  (Object.keys(EXPERIMENT_MODELS) as AudioExperiment[]).filter((experiment) =>
    EXPERIMENT_MODELS[experiment].includes(id),
  );

function ModelCard({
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

export function AiModelsPage() {
  const { t } = useTranslation();
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const models = useAiModelsStore();
  const stemExperiment = useStemMixerStore((state) => state.experimentEnabled);
  const automixExperiment = useAutomixStore((state) => state.experimentEnabled);
  const [deleting, setDeleting] = useState<DeleteRequest | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const copyPath = async () => {
    if (!snapshot) return;
    await navigator.clipboard.writeText(snapshot.directory);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const dependents = deleting
    ? resolveDependentExperiments(deleting.ids, {
        stemMixer: stemExperiment,
        automix: automixExperiment,
      })
    : [];

  const confirmDelete = async () => {
    if (!deleting) return;
    const request = deleting;
    setDeleting(null);
    // 先关依赖它的实验开关，再删文件，避免功能在缺模型时继续运行。
    if (dependents.includes("stemMixer")) useStemMixerStore.getState().setExperimentEnabled(false);
    if (dependents.includes("automix")) useAutomixStore.getState().setExperimentEnabled(false);
    if (request.all) await models.removeAll();
    else await models.remove(request.ids[0]);
  };

  const hasInstalled = snapshot?.entries.some((entry) => entry.state !== "missing") ?? false;

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">
          {t("settings.experimental.models.title")}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <SettingButton disabled={!snapshot} onClick={() => void models.openDirectory()}>
            <FolderOpen className="size-4" />
            {t("settings.experimental.models.openDirectory")}
          </SettingButton>
          <SettingButton onClick={() => void models.rescan()}>
            <RefreshCw className="size-4" />
            {t("settings.experimental.models.rescan")}
          </SettingButton>
          <SettingButton
            disabled={!hasInstalled}
            onClick={() => setDeleting({ ids: ALL_MODEL_IDS, all: true })}
          >
            <Trash2 className="size-4" />
            {t("settings.experimental.models.deleteAll")}
          </SettingButton>
        </div>
      </div>

      <div className="mb-8 flex flex-col gap-2">
        <span className="text-sm text-muted-foreground">
          {t("settings.experimental.models.directory")}
        </span>
        <div className="flex items-center gap-2">
          <code className="block min-w-0 flex-1 rounded border border-input bg-surface-sunken px-3 py-2 font-mono text-xs font-medium break-all text-foreground select-text">
            {snapshot?.directory ?? "…"}
          </code>
          <SettingButton
            className="shrink-0"
            disabled={!snapshot}
            aria-label={t("settings.experimental.models.copyPath")}
            title={t("settings.experimental.models.copyPath")}
            onClick={() => void copyPath()}
          >
            <Copy className="size-4" />
            {copied ? t("settings.experimental.models.copied") : null}
          </SettingButton>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 pb-12 lg:grid-cols-2">
        {ALL_MODEL_IDS.map((id) => {
          const entry = snapshot?.entries.find((item) => item.id === id);
          return entry ? (
            <ModelCard
              key={id}
              entry={entry}
              onDownload={() => void models.download(id)}
              onCancel={() => void models.cancel(id)}
              onDelete={() => setDeleting({ ids: [id], all: false })}
            />
          ) : null;
        })}
      </div>

      <ModelDeleteConfirmDialog
        open={deleting !== null}
        all={deleting?.all ?? false}
        dependents={dependents}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
