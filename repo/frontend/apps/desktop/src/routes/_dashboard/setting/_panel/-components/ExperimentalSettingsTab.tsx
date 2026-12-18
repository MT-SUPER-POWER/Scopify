import { Switch } from "@scopify/ui/shadcn/components/switch";
import { useTranslation } from "react-i18next";

import { SettingRow, SettingSection } from "@/components/settings/SettingsUI";
import { useCinemaSceneStore } from "@/store/module/cinemaScene";

import { AiModelsManagerSection } from "./AiModelsManagerSection";
import { AudioExperimentsSection } from "./AudioExperimentsSection";

export function ExperimentalSettingsTab() {
  const { t } = useTranslation();
  const experimentEnabled = useCinemaSceneStore((state) => state.experimentEnabled);
  const updatePreferences = useCinemaSceneStore((state) => state.updatePreferences);
  const label = t("settings.experimental.cinema.label");

  return (
    <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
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
      <AudioExperimentsSection />
      <AiModelsManagerSection />
    </div>
  );
}
