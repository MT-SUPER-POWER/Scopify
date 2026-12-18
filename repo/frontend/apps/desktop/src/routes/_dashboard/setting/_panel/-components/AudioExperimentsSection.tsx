import { Switch } from "@scopify/ui/shadcn/components/switch";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SettingButton, SettingRow, SettingSection } from "@/components/settings/SettingsUI";
import { CROSSFADE_MAX_SEC, CROSSFADE_MIN_SEC } from "@/lib/player/automix/crossfadePlanner";
import { cn } from "@/lib/utils";
import { useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";

import {
  computeDownloadProgress,
  computeMissingModels,
  EXPERIMENT_MODELS,
  isDownloading,
  type AudioExperiment,
  type MissingModel,
} from "./experimentalAudioLogic";
import { ModelDownloadConfirmDialog } from "./ModelDownloadConfirmDialog";

interface PendingConfirm {
  experiment: AudioExperiment;
  missing: MissingModel[];
}

function SubControlRow({
  label,
  sublabel,
  control,
}: {
  label: string;
  sublabel?: string;
  control: React.ReactNode;
}) {
  return (
    <div className="ml-4 border-l border-border pl-4">
      <SettingRow label={label} sublabel={sublabel} control={control} />
    </div>
  );
}

export function AudioExperimentsSection() {
  const { t } = useTranslation();
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const webGpuSupported = useAiModelsStore((state) => state.webGpuSupported);
  const downloadMany = useAiModelsStore((state) => state.downloadMany);
  const cancelModel = useAiModelsStore((state) => state.cancel);
  const stemExperiment = useStemMixerStore((state) => state.experimentEnabled);
  const setStemExperiment = useStemMixerStore((state) => state.setExperimentEnabled);
  const automix = useAutomixStore();
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [fetching, setFetching] = useState<AudioExperiment | null>(null);

  const setExperiment = (experiment: AudioExperiment, value: boolean) =>
    experiment === "stemMixer" ? setStemExperiment(value) : automix.setExperimentEnabled(value);

  const toggle = (experiment: AudioExperiment, checked: boolean) => {
    if (!checked) {
      setExperiment(experiment, false);
      return;
    }
    const missing = computeMissingModels(snapshot, EXPERIMENT_MODELS[experiment]);
    if (missing.length === 0) setExperiment(experiment, true);
    else setConfirm({ experiment, missing });
  };

  const startDownload = async () => {
    if (!confirm) return;
    const { experiment, missing } = confirm;
    setConfirm(null);
    setFetching(experiment);
    const ok = await downloadMany(missing.map((model) => model.id));
    setFetching(null);
    // 只有所需模型全部就绪才真正开启。
    const stillMissing = computeMissingModels(
      useAiModelsStore.getState().snapshot,
      EXPERIMENT_MODELS[experiment],
    );
    if (ok && stillMissing.length === 0) setExperiment(experiment, true);
  };

  const cancelDownload = (experiment: AudioExperiment) => {
    for (const id of EXPERIMENT_MODELS[experiment]) void cancelModel(id);
  };

  const gpuReason =
    webGpuSupported === false
      ? t("settings.experimental.webgpu.unsupported")
      : webGpuSupported === null
        ? t("settings.experimental.webgpu.probing")
        : null;

  const renderSwitch = (experiment: AudioExperiment, checked: boolean, label: string) => {
    const busy = fetching === experiment;
    const ids = EXPERIMENT_MODELS[experiment];
    if (busy) {
      const progress = computeDownloadProgress(snapshot, ids);
      return (
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground tabular-nums">
            {isDownloading(snapshot, ids) && progress !== null
              ? t("settings.experimental.downloadingPercent", {
                  percent: Math.round(progress * 100),
                })
              : t("settings.experimental.preparing")}
          </span>
          <SettingButton onClick={() => cancelDownload(experiment)}>
            {t("common.action.cancel")}
          </SettingButton>
        </div>
      );
    }
    return (
      <Switch
        aria-label={label}
        checked={checked}
        disabled={!checked && gpuReason !== null}
        onCheckedChange={(value) => toggle(experiment, value)}
      />
    );
  };

  const stemLabel = t("settings.experimental.stemMixer.label");
  const automixLabel = t("settings.experimental.automix.label");

  return (
    <SettingSection title={t("settings.experimental.audio.title")}>
      <SettingRow
        label={stemLabel}
        isBeta
        sublabel={[
          t("settings.experimental.stemMixer.sublabel"),
          !stemExperiment ? gpuReason : null,
        ]
          .filter(Boolean)
          .join(" ")}
        control={renderSwitch("stemMixer", stemExperiment, stemLabel)}
      />
      <SettingRow
        label={automixLabel}
        isBeta
        sublabel={[
          t("settings.experimental.automix.sublabel"),
          !automix.experimentEnabled ? gpuReason : null,
        ]
          .filter(Boolean)
          .join(" ")}
        control={renderSwitch("automix", automix.experimentEnabled, automixLabel)}
      />
      {automix.experimentEnabled ? (
        <>
          <SubControlRow
            label={t("settings.experimental.automix.enabled.label")}
            sublabel={t("settings.experimental.automix.enabled.sublabel")}
            control={
              <Switch
                aria-label={t("settings.experimental.automix.enabled.label")}
                checked={automix.enabled}
                onCheckedChange={automix.setEnabled}
              />
            }
          />
          <SubControlRow
            label={t("settings.experimental.automix.mode.label")}
            control={
              <div className="inline-flex gap-1 rounded-lg bg-muted p-1">
                {(["automix", "crossfade"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={automix.mode === mode}
                    onClick={() => automix.setMode(mode)}
                    className={cn(
                      "rounded-md px-3 py-1 text-sm transition-colors",
                      automix.mode === mode
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(`settings.experimental.automix.mode.${mode}`)}
                  </button>
                ))}
              </div>
            }
          />
          {automix.mode === "crossfade" ? (
            <SubControlRow
              label={t("settings.experimental.automix.crossfadeSec.label")}
              sublabel={t("settings.experimental.automix.crossfadeSec.sublabel")}
              control={
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    aria-label={t("settings.experimental.automix.crossfadeSec.label")}
                    min={CROSSFADE_MIN_SEC}
                    max={CROSSFADE_MAX_SEC}
                    step={1}
                    value={automix.crossfadeMaxSec}
                    onChange={(event) => automix.setCrossfadeMaxSec(Number(event.target.value))}
                    className="w-32 accent-brand"
                  />
                  <span className="w-10 text-right text-sm tabular-nums">
                    {t("settings.experimental.automix.crossfadeSec.value", {
                      seconds: automix.crossfadeMaxSec,
                    })}
                  </span>
                </div>
              }
            />
          ) : null}
          <SubControlRow
            label={t("settings.experimental.automix.performance.label")}
            sublabel={t("settings.experimental.automix.performance.sublabel")}
            control={
              <Switch
                aria-label={t("settings.experimental.automix.performance.label")}
                checked={automix.performance}
                onCheckedChange={automix.setPerformance}
              />
            }
          />
          <SubControlRow
            label={t("settings.experimental.automix.animation.label")}
            sublabel={t("settings.experimental.automix.animation.sublabel")}
            control={
              <Switch
                aria-label={t("settings.experimental.automix.animation.label")}
                checked={automix.transitionAnimation}
                onCheckedChange={automix.setTransitionAnimation}
              />
            }
          />
        </>
      ) : null}
      {stemExperiment && automix.experimentEnabled ? (
        <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
          {t("settings.experimental.exclusiveNote")}
        </p>
      ) : null}
      <ModelDownloadConfirmDialog
        open={confirm !== null}
        missing={confirm?.missing ?? []}
        directory={snapshot?.directory ?? null}
        onConfirm={() => void startDownload()}
        onCancel={() => setConfirm(null)}
      />
    </SettingSection>
  );
}
