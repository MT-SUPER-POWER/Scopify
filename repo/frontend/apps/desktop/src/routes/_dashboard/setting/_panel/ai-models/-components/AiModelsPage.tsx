import { FolderOpen, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { AiModelsList } from "@/components/settings/AiModelsList";
import { ModelDeleteConfirmDialog } from "@/components/settings/ModelDeleteConfirmDialog";
import { SettingButton } from "@/components/settings/SettingsUI";
import { ALL_MODEL_IDS, resolveDependentExperiments } from "@/lib/settings/experimentalAudioLogic";
import { useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";

export function AiModelsPage() {
  const { t } = useTranslation();
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const models = useAiModelsStore();
  const stemExperiment = useStemMixerStore((state) => state.experimentEnabled);
  const automixExperiment = useAutomixStore((state) => state.experimentEnabled);
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const dependents = confirmingDeleteAll
    ? resolveDependentExperiments(ALL_MODEL_IDS, {
        stemMixer: stemExperiment,
        automix: automixExperiment,
      })
    : [];

  const confirmDeleteAll = async () => {
    setConfirmingDeleteAll(false);
    // 先关依赖它的实验开关，再删文件，避免功能在缺模型时继续运行。
    if (dependents.includes("stemMixer")) useStemMixerStore.getState().setExperimentEnabled(false);
    if (dependents.includes("automix")) useAutomixStore.getState().setExperimentEnabled(false);
    await models.removeAll();
  };

  const hasInstalled = snapshot?.entries.some((entry) => entry.state !== "missing") ?? false;

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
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
          <SettingButton disabled={!hasInstalled} onClick={() => setConfirmingDeleteAll(true)}>
            <Trash2 className="size-4" />
            {t("settings.experimental.models.deleteAll")}
          </SettingButton>
        </div>
      </div>

      <AiModelsList modelIds={ALL_MODEL_IDS} className="pb-12" />

      <ModelDeleteConfirmDialog
        open={confirmingDeleteAll}
        all
        dependents={dependents}
        onConfirm={() => void confirmDeleteAll()}
        onCancel={() => setConfirmingDeleteAll(false)}
      />
    </div>
  );
}
