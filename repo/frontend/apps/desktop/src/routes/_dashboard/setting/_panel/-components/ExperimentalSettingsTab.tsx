import { Switch } from "@scopify/ui/shadcn/components/switch";
import { useTranslation } from "react-i18next";

import { SettingRow, SettingSection } from "@/components/settings/SettingsUI";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useCinemaSceneStore } from "@/store/module/cinemaScene";

export function ExperimentalSettingsTab() {
  const { t } = useTranslation();
  const experimentEnabled = useCinemaSceneStore((state) => state.experimentEnabled);
  const updatePreferences = useCinemaSceneStore((state) => state.updatePreferences);
  const acrylicExperimentEnabled = useAcrylicUiStore((state) => state.experimentEnabled);
  const setAcrylicExperimentEnabled = useAcrylicUiStore((state) => state.setExperimentEnabled);
  const label = t("settings.experimental.cinema.label");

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
      </div>
    </div>
  );
}
