import { Button } from "@scopify/ui/shadcn/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scopify/ui/shadcn/components/select";
import { Switch } from "@scopify/ui/shadcn/components/switch";
import { ChevronRight } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import Link from "@/components/shared/AppLink";
import { summarizeAutoMixEnhancers } from "@/lib/settings/experimentalAudioLogic";
import { useAiModelsStore } from "@/store/module/aiModels";
import type { AutoMixMode, CrossfadePreference } from "@shared/contract/automix";
import type {
  NativeAudioTransitionMode,
  NativeAudioTransitionReason,
} from "@shared/contract/nativeAudio";
import {
  AUTOMIX_CROSSFADE_PREFERENCE_OPTIONS,
  AUTOMIX_MODE_OPTIONS,
  useAutoMixStore,
} from "@/store/module/automix";

import { SettingRow, SettingSection } from "./SettingsUI";

const MODE_LABEL_KEYS = {
  off: "audioSettings.automix.modes.off.label",
  gapless: "audioSettings.automix.modes.gapless.label",
  crossfade: "audioSettings.automix.modes.crossfade.label",
  automix: "audioSettings.automix.modes.automix.label",
} as const satisfies Record<AutoMixMode, string>;

const MODE_DESCRIPTION_KEYS = {
  off: "audioSettings.automix.modes.off.description",
  gapless: "audioSettings.automix.modes.gapless.description",
  crossfade: "audioSettings.automix.modes.crossfade.description",
  automix: "audioSettings.automix.modes.automix.description",
} as const satisfies Record<AutoMixMode, string>;

const TRANSITION_MODE_LABEL_KEYS = {
  gapless: "audioSettings.automix.modes.gapless.label",
  crossfade: "audioSettings.automix.modes.crossfade.label",
  automix: "audioSettings.automix.modes.automix.label",
} as const satisfies Record<NativeAudioTransitionMode, string>;

const PREFERENCE_LABEL_KEYS = {
  conservative: "audioSettings.automix.preferences.conservative",
  balanced: "audioSettings.automix.preferences.balanced",
  eager: "audioSettings.automix.preferences.eager",
} as const satisfies Record<CrossfadePreference, string>;

const REASON_LABEL_KEYS = {
  quiet: "audioSettings.automix.transitionReasons.quiet",
  planned: "audioSettings.automix.transitionReasons.planned",
  eof: "audioSettings.automix.transitionReasons.eof",
  deadline: "audioSettings.automix.transitionReasons.deadline",
} as const satisfies Record<NativeAudioTransitionReason, string>;

export function AutoMixSettingsSection() {
  const { t } = useTranslation();
  const mode = useAutoMixStore((state) => state.mode);
  const crossfadePreference = useAutoMixStore((state) => state.crossfadePreference);
  const allowZeroModelFallback = useAutoMixStore((state) => state.allowZeroModelFallback);
  const activeTransition = useAutoMixStore((state) => state.activeTransition);
  const setMode = useAutoMixStore((state) => state.setMode);
  const setCrossfadePreference = useAutoMixStore((state) => state.setCrossfadePreference);
  const setAllowZeroModelFallback = useAutoMixStore((state) => state.setAllowZeroModelFallback);
  const modelsSnapshot = useAiModelsStore((state) => state.snapshot);

  useEffect(() => {
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, []);

  const showCrossfadePreference = mode === "crossfade" || mode === "automix";
  const enhancerSummary = summarizeAutoMixEnhancers(modelsSnapshot);
  const enhancersSublabel =
    enhancerSummary.readyCount > 0
      ? t("audioSettings.automix.enhancersSummary", {
          ready: enhancerSummary.readyCount,
          total: enhancerSummary.totalCount,
        })
      : t("audioSettings.automix.enhancersEmpty");

  return (
    <SettingSection title={t("audioSettings.automix.title")}>
      <SettingRow
        isColumn
        label={t("audioSettings.automix.modeLabel")}
        sublabel={t("audioSettings.automix.modeDescription")}
        control={
          <div className="flex w-full flex-col gap-2">
            <Select value={mode} onValueChange={(value) => setMode(value as AutoMixMode)}>
              <SelectTrigger aria-label={t("audioSettings.automix.modeLabel")} className="w-full">
                <SelectValue>{t(MODE_LABEL_KEYS[mode])}</SelectValue>
              </SelectTrigger>
              <SelectContent position="popper">
                {AUTOMIX_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option} textValue={t(MODE_LABEL_KEYS[option])}>
                    <div className="flex flex-col gap-0.5 py-0.5">
                      <span className="font-medium">{t(MODE_LABEL_KEYS[option])}</span>
                      <span className="text-xs text-muted-foreground">
                        {t(MODE_DESCRIPTION_KEYS[option])}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t(MODE_DESCRIPTION_KEYS[mode])}</p>
          </div>
        }
      />

      {showCrossfadePreference ? (
        <SettingRow
          isColumn
          label={t("audioSettings.automix.preferenceLabel")}
          sublabel={t("audioSettings.automix.preferenceDescription")}
          control={
            <Select
              value={crossfadePreference}
              onValueChange={(value) => setCrossfadePreference(value as CrossfadePreference)}
            >
              <SelectTrigger
                aria-label={t("audioSettings.automix.preferenceLabel")}
                className="w-full"
              >
                <SelectValue>{t(PREFERENCE_LABEL_KEYS[crossfadePreference])}</SelectValue>
              </SelectTrigger>
              <SelectContent position="popper">
                {AUTOMIX_CROSSFADE_PREFERENCE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(PREFERENCE_LABEL_KEYS[option])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      ) : null}

      <SettingRow
        label={t("audioSettings.automix.zeroModelLabel")}
        sublabel={t("audioSettings.automix.zeroModelDescription")}
        control={
          <Switch
            aria-label={t("audioSettings.automix.zeroModelLabel")}
            checked={allowZeroModelFallback}
            onCheckedChange={setAllowZeroModelFallback}
          />
        }
      />

      <SettingRow
        label={t("audioSettings.automix.enhancersLabel")}
        sublabel={enhancersSublabel}
        control={
          <Button variant="outline" size="sm" asChild>
            <Link href="/setting/ai-models">
              {t("audioSettings.automix.enhancersManage")}
              <ChevronRight />
            </Link>
          </Button>
        }
      />

      {activeTransition ? (
        <p aria-live="polite" className="text-xs text-muted-foreground tabular-nums">
          {activeTransition.fadeSeconds !== null
            ? t("audioSettings.automix.activeStatusWithFade", {
                mode: t(TRANSITION_MODE_LABEL_KEYS[activeTransition.mode]),
                reason: t(REASON_LABEL_KEYS[activeTransition.reason]),
                seconds: activeTransition.fadeSeconds.toFixed(1),
              })
            : t("audioSettings.automix.activeStatus", {
                mode: t(TRANSITION_MODE_LABEL_KEYS[activeTransition.mode]),
                reason: t(REASON_LABEL_KEYS[activeTransition.reason]),
              })}
        </p>
      ) : null}
    </SettingSection>
  );
}
