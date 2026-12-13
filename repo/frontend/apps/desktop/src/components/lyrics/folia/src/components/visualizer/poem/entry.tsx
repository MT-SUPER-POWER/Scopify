import React from "react";
import { FoliaQuickChip } from "@scopify/ui/scopify/components/folia-panel/controls";
import PoemSettingsPanel, {
  POEM_PALETTE_LABEL_KEYS,
} from "@/components/lyrics/zilux/PoemSettingsPanel";
import { DEFAULT_POEM_TUNING, POEM_PALETTE_MODES } from "@/lib/lyrics/zilux/poemTuning";
import type { PoemTuning } from "@/types/lyrics/zilux/poem";
import { defineVisualizer } from "../definition";

const VisualizerPoem = React.lazy(() => import("@/components/lyrics/zilux/VisualizerPoem"));

export default defineVisualizer({
  mode: "poem",
  order: 138,
  labelKey: "folia.ui.visualizerPoem",
  labelFallback: "Poem",
  previewSeed: "zilux-poem",
  previewStartOffset: 2,
  tuningKind: "poem",
  render: (props) => <VisualizerPoem {...props} />,
  renderSettingsPanel: (props) => <PoemSettingsPanel {...props} />,
  renderQuickControls: (props) => {
    const { t } = props;
    const tuning = props.poemTuning ?? DEFAULT_POEM_TUNING;
    const onTuningChange = (patch: Partial<PoemTuning>) => props.onPoemTuningChange?.(patch);
    const paletteIdx = POEM_PALETTE_MODES.indexOf(tuning.paletteMode);
    const nextPalette =
      POEM_PALETTE_MODES[(paletteIdx + 1) % POEM_PALETTE_MODES.length] ??
      DEFAULT_POEM_TUNING.paletteMode;
    const paletteLabel = t(POEM_PALETTE_LABEL_KEYS[tuning.paletteMode]);
    return (
      <FoliaQuickChip
        label={paletteLabel}
        title={`${t("folia.options.poemPaletteMode")}: ${paletteLabel}`}
        onClick={() => onTuningChange({ paletteMode: nextPalette })}
      />
    );
  },
  resetSettings: ({ resetPoemTuning, setDraftPoemTuning }) => {
    setDraftPoemTuning?.(DEFAULT_POEM_TUNING);
    resetPoemTuning?.();
  },
});
