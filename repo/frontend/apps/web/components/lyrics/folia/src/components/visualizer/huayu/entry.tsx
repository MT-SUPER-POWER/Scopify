import React from "react";
import { FoliaQuickChip } from "@scopify/ui/scopify/components/folia-panel/controls";
import HuayuSettingsPanel, {
  HUAYU_STYLE_LABEL_KEYS,
} from "@/components/lyrics/zilux/HuayuSettingsPanel";
import { DEFAULT_HUAYU_TUNING, HUAYU_STYLES } from "@/lib/lyrics/zilux/huayuTuning";
import type { HuayuTuning } from "@/types/lyrics/zilux/huayu";
import { defineVisualizer } from "../definition";

const VisualizerHuayu = React.lazy(() => import("@/components/lyrics/zilux/VisualizerHuayu"));

export default defineVisualizer({
  mode: "huayu",
  order: 50,
  labelKey: "folia.ui.visualizerHuayu",
  labelFallback: "Huayu",
  previewSeed: "zilux-huayu",
  previewStartOffset: 4,
  tuningKind: "huayu",
  render: (props) => <VisualizerHuayu {...props} />,
  renderSettingsPanel: (props) => <HuayuSettingsPanel {...props} />,
  renderQuickControls: (props) => {
    const { t } = props;
    const tuning = props.huayuTuning ?? DEFAULT_HUAYU_TUNING;
    const onTuningChange = (patch: Partial<HuayuTuning>) => props.onHuayuTuningChange?.(patch);
    const styleIdx = HUAYU_STYLES.indexOf(tuning.bubbleStyle);
    const nextStyle =
      HUAYU_STYLES[(styleIdx + 1) % HUAYU_STYLES.length] ?? DEFAULT_HUAYU_TUNING.bubbleStyle;
    const styleLabel = t(HUAYU_STYLE_LABEL_KEYS[tuning.bubbleStyle]);
    return (
      <>
        <FoliaQuickChip
          label={styleLabel}
          title={`${t("folia.options.huayuBubbleStyle")}: ${styleLabel}`}
          onClick={() => onTuningChange({ bubbleStyle: nextStyle })}
        />
      </>
    );
  },
  resetSettings: ({ resetHuayuTuning, setDraftHuayuTuning }) => {
    setDraftHuayuTuning?.(DEFAULT_HUAYU_TUNING);
    resetHuayuTuning?.();
  },
});
