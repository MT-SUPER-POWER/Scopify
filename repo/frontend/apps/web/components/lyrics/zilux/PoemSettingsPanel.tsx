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
  times,
  type SettingsGroupDef,
} from "@/components/lyrics/folia/src/components/visualizer/panelRows";
import {
  DEFAULT_POEM_TUNING,
  POEM_PALETTE_MODES,
  POEM_TUNING_LIMITS,
} from "@/lib/lyrics/zilux/poemTuning";
import type { PoemPaletteMode, PoemTuning } from "@/types/lyrics/zilux/poem";

export const POEM_PALETTE_LABEL_KEYS: Record<PoemPaletteMode, TranslationKey> = {
  theme: "folia.options.poemPaletteTheme",
  aurora: "folia.options.poemPaletteAurora",
  dusk: "folia.options.poemPaletteDusk",
  mist: "folia.options.poemPaletteMist",
};

const STAGE_GROUP: SettingsGroupDef = {
  id: "vis-poem-stage",
  titleKey: "folia.options.poemGroupStage",
};

const PoemSettingsPanel: React.FC<VisualizerSettingsPanelProps> = ({
  t,
  isDaylight,
  theme,
  controlCardBg,
  rangeInputClass,
  poemTuning,
  onPoemTuningChange,
  onSliderPointerDown,
  onSliderCommit,
}) => {
  const resolved = poemTuning ?? DEFAULT_POEM_TUNING;
  const onChange = (patch: Partial<PoemTuning>) => onPoemTuningChange?.(patch);
  const drag = { onDragStart: onSliderPointerDown, onDragEnd: onSliderCommit };

  return (
    <PanelFrame
      title={t("folia.ui.visualizerPoem")}
      t={t}
      isDaylight={isDaylight}
      theme={theme}
      controlCardBg={controlCardBg}
      rangeInputClass={rangeInputClass}
    >
      <Group def={STAGE_GROUP}>
        <Row label={t("folia.options.poemPaletteMode")}>
          <Segmented
            value={resolved.paletteMode}
            options={POEM_PALETTE_MODES.map((mode) => ({
              value: mode,
              label: t(POEM_PALETTE_LABEL_KEYS[mode]),
            }))}
            onChange={(paletteMode) => onChange({ paletteMode })}
          />
        </Row>
        <SliderRow
          {...drag}
          label={t("folia.options.poemSilkIntensity")}
          value={resolved.silkIntensity}
          min={POEM_TUNING_LIMITS.silkIntensity.min}
          max={POEM_TUNING_LIMITS.silkIntensity.max}
          step={POEM_TUNING_LIMITS.silkIntensity.step}
          format={percent}
          onChange={(silkIntensity) => onChange({ silkIntensity })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.poemArcStrength")}
          value={resolved.arcStrength}
          min={POEM_TUNING_LIMITS.arcStrength.min}
          max={POEM_TUNING_LIMITS.arcStrength.max}
          step={POEM_TUNING_LIMITS.arcStrength.step}
          format={times}
          onChange={(arcStrength) => onChange({ arcStrength })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.poemLineSpacing")}
          value={resolved.lineSpacing}
          min={POEM_TUNING_LIMITS.lineSpacing.min}
          max={POEM_TUNING_LIMITS.lineSpacing.max}
          step={POEM_TUNING_LIMITS.lineSpacing.step}
          format={times}
          onChange={(lineSpacing) => onChange({ lineSpacing })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.poemGlow")}
          value={resolved.glow}
          min={POEM_TUNING_LIMITS.glow.min}
          max={POEM_TUNING_LIMITS.glow.max}
          step={POEM_TUNING_LIMITS.glow.step}
          format={percent}
          onChange={(glow) => onChange({ glow })}
        />
      </Group>
    </PanelFrame>
  );
};

export default PoemSettingsPanel;
