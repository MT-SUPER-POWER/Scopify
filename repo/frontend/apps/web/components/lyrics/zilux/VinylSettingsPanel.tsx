"use client";

import React from "react";
import type { TranslationKey } from "@/lib/i18n";
import type { VisualizerSettingsPanelProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import {
  Group,
  PanelFrame,
  percent,
  Row,
  Segmented,
  SliderRow,
  ToggleRow,
  type SettingsGroupDef,
} from "@/components/lyrics/folia/src/components/visualizer/panelRows";
import {
  DEFAULT_VINYL_TUNING,
  VINYL_LYRIC_MOTIONS,
  VINYL_PRESETS,
  VINYL_TUNING_LIMITS,
} from "@/lib/lyrics/zilux/vinylTuning";
import type { VinylLyricMotion, VinylPresetId, VinylTuning } from "@/types/lyrics/zilux/vinyl";

export const VINYL_PRESET_LABEL_KEYS: Record<VinylPresetId, TranslationKey> = {
  vinyl: "folia.options.vinylPresetClassic",
  theme: "folia.options.vinylPresetTheme",
  midnight: "folia.options.vinylPresetMidnight",
  wine: "folia.options.vinylPresetWine",
  cream: "folia.options.vinylPresetCream",
};

export const VINYL_MOTION_LABEL_KEYS: Record<VinylLyricMotion, TranslationKey> = {
  classic: "folia.options.vinylMotionClassic",
  rise: "folia.options.vinylMotionRise",
  wave: "folia.options.vinylMotionWave",
  swing: "folia.options.vinylMotionSwing",
  typewriter: "folia.options.vinylMotionTypewriter",
  spin: "folia.options.vinylMotionSpin",
};

const DISC_GROUP: SettingsGroupDef = {
  id: "vis-vinyl-disc",
  titleKey: "folia.options.vinylGroupDisc",
};

const LYRICS_GROUP: SettingsGroupDef = {
  id: "vis-vinyl-lyrics",
  titleKey: "folia.options.vinylGroupLyrics",
};

const rpmLabel = (value: number) => `${value.toFixed(1)} RPM`;
const countLabel = (value: number) => `${Math.round(value)}`;

const VinylSettingsPanel: React.FC<VisualizerSettingsPanelProps> = ({
  t,
  isDaylight,
  theme,
  controlCardBg,
  rangeInputClass,
  vinylTuning,
  onVinylTuningChange,
  onSliderPointerDown,
  onSliderCommit,
}) => {
  const resolved = vinylTuning ?? DEFAULT_VINYL_TUNING;
  const onChange = (patch: Partial<VinylTuning>) => onVinylTuningChange?.(patch);
  const drag = { onDragStart: onSliderPointerDown, onDragEnd: onSliderCommit };

  return (
    <PanelFrame
      title={t("folia.ui.visualizerVinyl")}
      t={t}
      isDaylight={isDaylight}
      theme={theme}
      controlCardBg={controlCardBg}
      rangeInputClass={rangeInputClass}
    >
      <Group def={DISC_GROUP}>
        <Row label={t("folia.options.vinylPreset")}>
          <Segmented
            value={resolved.preset}
            options={VINYL_PRESETS.map((preset) => ({
              value: preset,
              label: t(VINYL_PRESET_LABEL_KEYS[preset]),
            }))}
            onChange={(preset) => onChange({ preset })}
          />
        </Row>
        <SliderRow
          {...drag}
          label={t("folia.options.vinylDiscSize")}
          value={resolved.discSize}
          min={VINYL_TUNING_LIMITS.discSize.min}
          max={VINYL_TUNING_LIMITS.discSize.max}
          step={VINYL_TUNING_LIMITS.discSize.step}
          format={percent}
          onChange={(discSize) => onChange({ discSize })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.vinylRpm")}
          value={resolved.rpm}
          min={VINYL_TUNING_LIMITS.rpm.min}
          max={VINYL_TUNING_LIMITS.rpm.max}
          step={VINYL_TUNING_LIMITS.rpm.step}
          format={rpmLabel}
          onChange={(rpm) => onChange({ rpm })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.vinylGrooveStrength")}
          value={resolved.grooveStrength}
          min={VINYL_TUNING_LIMITS.grooveStrength.min}
          max={VINYL_TUNING_LIMITS.grooveStrength.max}
          step={VINYL_TUNING_LIMITS.grooveStrength.step}
          format={percent}
          onChange={(grooveStrength) => onChange({ grooveStrength })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.vinylDust")}
          value={resolved.dust}
          min={VINYL_TUNING_LIMITS.dust.min}
          max={VINYL_TUNING_LIMITS.dust.max}
          step={VINYL_TUNING_LIMITS.dust.step}
          format={countLabel}
          onChange={(dust) => onChange({ dust })}
        />
        <ToggleRow
          label={t("folia.options.vinylShowArm")}
          checked={resolved.showArm}
          onChange={(showArm) => onChange({ showArm })}
        />
        <ToggleRow
          label={t("folia.options.vinylArmLiftOnPause")}
          checked={resolved.armLiftOnPause}
          disabled={!resolved.showArm}
          sub
          onChange={(armLiftOnPause) => onChange({ armLiftOnPause })}
        />
      </Group>

      <Group def={LYRICS_GROUP}>
        <Row label={t("folia.options.vinylLyricMotion")}>
          <Segmented
            value={resolved.lyricMotion}
            options={VINYL_LYRIC_MOTIONS.map((motion) => ({
              value: motion,
              label: t(VINYL_MOTION_LABEL_KEYS[motion]),
            }))}
            onChange={(lyricMotion) => onChange({ lyricMotion })}
          />
        </Row>
        <ToggleRow
          label={t("folia.options.vinylKeywordColors")}
          checked={resolved.keywordColors}
          onChange={(keywordColors) => onChange({ keywordColors })}
        />
        <Row label={t("folia.options.vinylNeighborLines")}>
          <Segmented
            value={String(resolved.neighborLines) as "0" | "1" | "2"}
            options={[
              { value: "0", label: "0" },
              { value: "1", label: "1" },
              { value: "2", label: "2" },
            ]}
            onChange={(value) => onChange({ neighborLines: Number(value) as 0 | 1 | 2 })}
          />
        </Row>
      </Group>
    </PanelFrame>
  );
};

export default VinylSettingsPanel;
