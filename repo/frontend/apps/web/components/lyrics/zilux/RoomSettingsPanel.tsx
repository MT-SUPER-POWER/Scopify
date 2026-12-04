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
  ToggleRow,
  type SettingsGroupDef,
} from "@/components/lyrics/folia/src/components/visualizer/panelRows";
import {
  DEFAULT_ROOM_TUNING,
  ROOM_PRESETS,
  ROOM_TUNING_LIMITS,
} from "@/lib/lyrics/zilux/roomTuning";
import type { RoomPresetId, RoomTuning } from "@/types/lyrics/zilux/room";

export const ROOM_PRESET_LABEL_KEYS: Record<RoomPresetId, TranslationKey> = {
  mint: "folia.options.roomPresetMint",
  theme: "folia.options.roomPresetTheme",
  cream: "folia.options.roomPresetCream",
  midnight: "folia.options.roomPresetMidnight",
  sakura: "folia.options.roomPresetSakura",
};

const LOOK_GROUP: SettingsGroupDef = {
  id: "vis-room-look",
  titleKey: "folia.options.roomGroupLook",
};

const SPACE_GROUP: SettingsGroupDef = {
  id: "vis-room-space",
  titleKey: "folia.options.roomGroupSpace",
};

const RoomSettingsPanel: React.FC<VisualizerSettingsPanelProps> = ({
  t,
  isDaylight,
  theme,
  controlCardBg,
  rangeInputClass,
  roomTuning,
  onRoomTuningChange,
  onSliderPointerDown,
  onSliderCommit,
}) => {
  const resolved = roomTuning ?? DEFAULT_ROOM_TUNING;
  const onChange = (patch: Partial<RoomTuning>) => onRoomTuningChange?.(patch);
  const drag = { onDragStart: onSliderPointerDown, onDragEnd: onSliderCommit };

  return (
    <PanelFrame
      title={t("folia.ui.visualizerRoom")}
      t={t}
      isDaylight={isDaylight}
      theme={theme}
      controlCardBg={controlCardBg}
      rangeInputClass={rangeInputClass}
    >
      <Group def={LOOK_GROUP}>
        <Row label={t("folia.options.roomPreset")}>
          <Segmented
            value={resolved.preset}
            options={ROOM_PRESETS.map((preset) => ({
              value: preset,
              label: t(ROOM_PRESET_LABEL_KEYS[preset]),
            }))}
            onChange={(preset) => onChange({ preset })}
          />
        </Row>
        <SliderRow
          {...drag}
          label={t("folia.options.roomGlow")}
          value={resolved.glow}
          min={ROOM_TUNING_LIMITS.glow.min}
          max={ROOM_TUNING_LIMITS.glow.max}
          step={ROOM_TUNING_LIMITS.glow.step}
          format={percent}
          onChange={(glow) => onChange({ glow })}
        />
        <ToggleRow
          label={t("folia.options.roomRugVisible")}
          checked={resolved.rugVisible}
          onChange={(rugVisible) => onChange({ rugVisible })}
        />
        <ToggleRow
          label={t("folia.options.roomKeywordColors")}
          checked={resolved.keywordColors}
          onChange={(keywordColors) => onChange({ keywordColors })}
        />
      </Group>

      <Group def={SPACE_GROUP}>
        <SliderRow
          {...drag}
          label={t("folia.options.roomSpread")}
          value={resolved.spread}
          min={ROOM_TUNING_LIMITS.spread.min}
          max={ROOM_TUNING_LIMITS.spread.max}
          step={ROOM_TUNING_LIMITS.spread.step}
          format={times}
          onChange={(spread) => onChange({ spread })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.roomParticles")}
          value={resolved.particles}
          min={ROOM_TUNING_LIMITS.particles.min}
          max={ROOM_TUNING_LIMITS.particles.max}
          step={ROOM_TUNING_LIMITS.particles.step}
          format={percent}
          onChange={(particles) => onChange({ particles })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.roomCameraMotion")}
          value={resolved.cameraMotion}
          min={ROOM_TUNING_LIMITS.cameraMotion.min}
          max={ROOM_TUNING_LIMITS.cameraMotion.max}
          step={ROOM_TUNING_LIMITS.cameraMotion.step}
          format={times}
          onChange={(cameraMotion) => onChange({ cameraMotion })}
        />
        <Row label={t("folia.options.roomNeighborLines")}>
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

export default RoomSettingsPanel;
