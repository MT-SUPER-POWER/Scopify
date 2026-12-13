import React from "react";
import { FoliaQuickChip } from "@scopify/ui/scopify/components/folia-panel/controls";
import WenflashSettingsPanel, {
  WENFLASH_ARRANGEMENT_LABEL_KEYS,
  WENFLASH_TEXT_COLOR_LABEL_KEYS,
} from "@/components/lyrics/zilux/WenflashSettingsPanel";
import {
  DEFAULT_WENFLASH_TUNING,
  WENFLASH_ARRANGEMENTS,
  WENFLASH_TEXT_COLOR_MODES,
} from "@/lib/lyrics/zilux/wenflash/wenflashConfig";
import type { WenflashTuning } from "@/types/lyrics/zilux/wenflash";
import { defineVisualizer } from "../definition";

const VisualizerWenflash = React.lazy(() => import("@/components/lyrics/zilux/VisualizerWenflash"));

export default defineVisualizer({
  mode: "wenflash",
  order: 95,
  labelKey: "folia.ui.visualizerWenflash",
  labelFallback: "Wenflash",
  previewSeed: "zilux-wenflash",
  previewStartOffset: 3,
  tuningKind: "wenflash",
  render: (props) => <VisualizerWenflash {...props} />,
  renderSettingsPanel: (props) => <WenflashSettingsPanel {...props} />,
  renderQuickControls: (props) => {
    const { t } = props;
    const tuning = props.wenflashTuning ?? DEFAULT_WENFLASH_TUNING;
    const onTuningChange = (patch: Partial<WenflashTuning>) =>
      props.onWenflashTuningChange?.(patch);
    const arrangementIdx = WENFLASH_ARRANGEMENTS.indexOf(tuning.arrangement);
    const nextArrangement =
      WENFLASH_ARRANGEMENTS[(arrangementIdx + 1) % WENFLASH_ARRANGEMENTS.length] ??
      DEFAULT_WENFLASH_TUNING.arrangement;
    const arrangementLabel = t(WENFLASH_ARRANGEMENT_LABEL_KEYS[tuning.arrangement]);

    const colorIdx = WENFLASH_TEXT_COLOR_MODES.indexOf(tuning.textColorMode);
    const nextColor =
      WENFLASH_TEXT_COLOR_MODES[(colorIdx + 1) % WENFLASH_TEXT_COLOR_MODES.length] ??
      DEFAULT_WENFLASH_TUNING.textColorMode;
    const colorLabel = t(WENFLASH_TEXT_COLOR_LABEL_KEYS[tuning.textColorMode]);

    const flashActive = tuning.chance > 0;
    const nextChance = flashActive ? 0 : DEFAULT_WENFLASH_TUNING.chance;

    return (
      <>
        <FoliaQuickChip
          label={arrangementLabel}
          title={`${t("folia.options.wenflashArrangement")}: ${arrangementLabel}`}
          onClick={() => onTuningChange({ arrangement: nextArrangement })}
        />
        <FoliaQuickChip
          label={colorLabel}
          title={`${t("folia.options.wenflashTextColorMode")}: ${colorLabel}`}
          onClick={() => onTuningChange({ textColorMode: nextColor })}
        />
        <FoliaQuickChip
          label={`${t("folia.options.wenflashChance")} ${Math.round(tuning.chance)}%`}
          title={t("folia.options.wenflashChance")}
          onClick={() => onTuningChange({ chance: nextChance })}
        />
      </>
    );
  },
  resetSettings: ({ resetWenflashTuning, setDraftWenflashTuning }) => {
    setDraftWenflashTuning?.(DEFAULT_WENFLASH_TUNING);
    resetWenflashTuning?.();
  },
});
