import { FolderOpen, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { AiModelsList } from "@/components/settings/AiModelsList";
import { ModelDeleteConfirmDialog } from "@/components/settings/ModelDeleteConfirmDialog";
import { SettingButton } from "@/components/settings/SettingsUI";
import { ALL_MODEL_IDS } from "@/lib/settings/experimentalAudioLogic";
import { useAiModelsStore } from "@/store/module/aiModels";

export function AiModelsPage() {
  const { t } = useTranslation();
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const models = useAiModelsStore();
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const confirmDeleteAll = async () => {
    setConfirmingDeleteAll(false);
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
        onConfirm={() => void confirmDeleteAll()}
        onCancel={() => setConfirmingDeleteAll(false)}
      />
    </div>
  );
}
