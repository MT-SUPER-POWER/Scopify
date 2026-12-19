import { Button } from "@scopify/ui/shadcn/components/button";
import { Switch } from "@scopify/ui/shadcn/components/switch";
import { ChevronRight, FolderOpen, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AiModelsList } from "@/components/settings/AiModelsList";
import { SettingButton, SettingRow, SettingSection } from "@/components/settings/SettingsUI";
import Link from "@/components/shared/AppLink";
import { CROSSFADE_MAX_SEC, CROSSFADE_MIN_SEC } from "@/lib/player/automix/crossfadePlanner";
import { EXPERIMENT_MODELS } from "@/lib/settings/experimentalAudioLogic";
import { cn } from "@/lib/utils";
import { useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";

export function AutomixSettingsPage() {
  const { t } = useTranslation();
  const automix = useAutomixStore();
  const models = useAiModelsStore();
  const stemExperiment = useStemMixerStore((state) => state.experimentEnabled);

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">
          {t("settings.experimental.automix.label")}
        </h1>
      </div>

      {!automix.experimentEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("settings.experimental.automix.lockedNotice")}
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/setting?tab=experimental">
              {t("settings.experimental.automix.goToExperimental")}
              <ChevronRight />
            </Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-10 pb-12">
          <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
            <SettingSection title={t("settings.experimental.automix.section.playback")}>
              <SettingRow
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
              <SettingRow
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
                <SettingRow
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
            </SettingSection>

            <SettingSection title={t("settings.experimental.automix.section.effects")}>
              <SettingRow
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
              <SettingRow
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
              {stemExperiment ? (
                <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                  {t("settings.experimental.exclusiveNote")}
                </p>
              ) : null}
            </SettingSection>
          </div>

          <SettingSection
            title={t("settings.experimental.automix.section.models")}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <SettingButton
                  disabled={!models.snapshot}
                  onClick={() => void models.openDirectory()}
                >
                  <FolderOpen className="size-4" />
                  {t("settings.experimental.models.openDirectory")}
                </SettingButton>
                <SettingButton onClick={() => void models.rescan()}>
                  <RefreshCw className="size-4" />
                  {t("settings.experimental.models.rescan")}
                </SettingButton>
              </div>
            }
          >
            <AiModelsList modelIds={EXPERIMENT_MODELS.automix} />
          </SettingSection>
        </div>
      )}
    </div>
  );
}
