import React from "react";
import { Disc3 } from "lucide-react";
import {
  FoliaQuickChip,
  FoliaQuickToggle,
} from "@scopify/ui/scopify/components/folia-panel/controls";
import VinylSettingsPanel, {
  VINYL_MOTION_LABEL_KEYS,
  VINYL_PRESET_LABEL_KEYS,
} from "@/components/lyrics/zilux/VinylSettingsPanel";
import {
  DEFAULT_VINYL_TUNING,
  VINYL_LYRIC_MOTIONS,
  VINYL_PRESETS,
} from "@/lib/lyrics/zilux/vinylTuning";
import type { VinylTuning } from "@/types/lyrics/zilux/vinyl";
import { defineVisualizer } from "../definition";

const VisualizerVinyl = React.lazy(() => import("@/components/lyrics/zilux/VisualizerVinyl"));

export default defineVisualizer({
  mode: "vinyl",
  order: 137,
  labelKey: "folia.ui.visualizerVinyl",
  labelFallback: "Vinyl",
  previewSeed: "zilux-vinyl",
  previewStartOffset: 2,
  tuningKind: "vinyl",
  render: (props) => <VisualizerVinyl {...props} />,
  renderSettingsPanel: (props) => <VinylSettingsPanel {...props} />,
  renderQuickControls: (props) => {
    const { t } = props;
    const tuning = props.vinylTuning ?? DEFAULT_VINYL_TUNING;
    const onTuningChange = (patch: Partial<VinylTuning>) => props.onVinylTuningChange?.(patch);
    const presetIdx = VINYL_PRESETS.indexOf(tuning.preset);
    const nextPreset =
      VINYL_PRESETS[(presetIdx + 1) % VINYL_PRESETS.length] ?? DEFAULT_VINYL_TUNING.preset;
    const motionIdx = VINYL_LYRIC_MOTIONS.indexOf(tuning.lyricMotion);
    const nextMotion =
      VINYL_LYRIC_MOTIONS[(motionIdx + 1) % VINYL_LYRIC_MOTIONS.length] ??
      DEFAULT_VINYL_TUNING.lyricMotion;
    const presetLabel = t(VINYL_PRESET_LABEL_KEYS[tuning.preset]);
    const motionLabel = t(VINYL_MOTION_LABEL_KEYS[tuning.lyricMotion]);
    return (
      <>
        <FoliaQuickChip
          label={presetLabel}
          title={`${t("folia.options.vinylPreset")}: ${presetLabel}`}
          onClick={() => onTuningChange({ preset: nextPreset })}
        />
        <FoliaQuickChip
          label={motionLabel}
          title={`${t("folia.options.vinylLyricMotion")}: ${motionLabel}`}
          onClick={() => onTuningChange({ lyricMotion: nextMotion })}
        />
        <FoliaQuickToggle
          active={tuning.showArm}
          label={t("folia.options.vinylShowArm")}
          onToggle={() => onTuningChange({ showArm: !tuning.showArm })}
        >
          <Disc3 size={14} />
        </FoliaQuickToggle>
      </>
    );
  },
  resetSettings: ({ resetVinylTuning, setDraftVinylTuning }) => {
    setDraftVinylTuning?.(DEFAULT_VINYL_TUNING);
    resetVinylTuning?.();
  },
});
