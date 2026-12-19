import { Button } from "@scopify/ui/shadcn/components/button";
import { Switch } from "@scopify/ui/shadcn/components/switch";
import { ChevronRight } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import Link from "@/components/shared/AppLink";
import { SettingRow, SettingSection } from "@/components/settings/SettingsUI";
import { formatMiB, summarizeInstalledModels } from "@/lib/settings/experimentalAudioLogic";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useAiModelsStore } from "@/store/module/aiModels";
import { useCinemaSceneStore } from "@/store/module/cinemaScene";

import { AudioExperimentsSection } from "./AudioExperimentsSection";

export function ExperimentalSettingsTab() {
  const { t } = useTranslation();
  const experimentEnabled = useCinemaSceneStore((state) => state.experimentEnabled);
  const updatePreferences = useCinemaSceneStore((state) => state.updatePreferences);
  const acrylicExperimentEnabled = useAcrylicUiStore((state) => state.experimentEnabled);
  const setAcrylicExperimentEnabled = useAcrylicUiStore((state) => state.setExperimentEnabled);
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const label = t("settings.experimental.cinema.label");

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const summary = summarizeInstalledModels(snapshot);
  const modelsSublabel =
    summary.readyCount > 0
      ? t("settings.experimental.models.entrySummary", {
          ready: summary.readyCount,
          total: summary.totalCount,
          size: formatMiB(summary.totalBytes),
        })
      : t("settings.experimental.models.entryEmpty");

  return (
    <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
      <div className="flex flex-col gap-10">
        <SettingSection title={t("settings.experimental.acrylicUi.sectionTitle")}>
          <SettingRow
            label={t("settings.experimental.acrylicUi.label")}
            isBeta
            sublabel={t("settings.experimental.acrylicUi.sublabel")}
            control={
              <Switch
                aria-label={t("settings.experimental.acrylicUi.label")}
                checked={acrylicExperimentEnabled}
                onCheckedChange={setAcrylicExperimentEnabled}
              />
            }
          />
        </SettingSection>
        <SettingSection title={t("folia.scene.title")}>
          <SettingRow
            label={label}
            isBeta
            sublabel={t("settings.experimental.cinema.sublabel")}
            control={
              <Switch
                aria-label={label}
                checked={experimentEnabled}
                onCheckedChange={(checked) => updatePreferences({ experimentEnabled: checked })}
              />
            }
          />
        </SettingSection>
        <SettingSection title={t("settings.experimental.models.title")}>
          <SettingRow
            label={t("settings.experimental.models.entryLabel")}
            sublabel={modelsSublabel}
            control={
              <Button variant="outline" size="sm" asChild>
                <Link href="/setting/ai-models">
                  {t("settings.experimental.models.manage")}
                  <ChevronRight />
                </Link>
              </Button>
            }
          />
        </SettingSection>
      </div>
      <AudioExperimentsSection />
    </div>
  );
}
