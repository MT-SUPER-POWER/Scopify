import React from "react";
import { FoliaQuickChip } from "@scopify/ui/scopify/components/folia-panel/controls";
import { DEFAULT_TUNE_TUNING, nextTuneScene } from "@/lib/lyrics/tuneTuning";
import { TUNE_CHARACTERS } from "@/types/lyrics/folia/tune";
import { defineVisualizer } from "../definition";
import { getShownScene } from "./shownScene";
import TuneSettingsPanel from "./TuneSettingsPanel";

// One Pixi stage survives track changes so the old scenery can dissolve into the new one.
const VisualizerTune = React.lazy(() => import("./VisualizerTune"));

const cycleValue = <T,>(choices: readonly T[], current: T): T =>
  choices[(choices.indexOf(current) + 1) % choices.length]!;

const SCENE_LABEL_KEYS = {
  auto: "folia.options.tuneScene_auto",
  flight: "folia.options.tuneScene_flight",
  hills: "folia.options.tuneScene_hills",
  room: "folia.options.tuneScene_room",
  snow: "folia.options.tuneScene_snow",
} as const;

const CHARACTER_LABEL_KEYS = {
  original: "folia.options.tuneName_original",
  chatgpt: "folia.options.tuneName_chatgpt",
  claude: "folia.options.tuneName_claude",
  deepseek: "folia.options.tuneName_deepseek",
  gemini: "folia.options.tuneName_gemini",
  folia: "folia.options.tuneName_folia",
  kimi: "folia.options.tuneName_kimi",
  glm: "folia.options.tuneName_glm",
} as const;

export default defineVisualizer({
  mode: "tune",
  order: 5,
  labelKey: "folia.ui.visualizerTune",
  labelFallback: "调谐",
  previewSeed: "tune",
  previewStartOffset: 0,
  tuningKind: "tune",
  render: (props) => (
    <VisualizerTune {...props} tuneTuning={props.tuneTuning ?? DEFAULT_TUNE_TUNING} />
  ),
  renderSettingsPanel: (props) => <TuneSettingsPanel {...props} />,
  renderQuickControls: ({ tuneTuning = DEFAULT_TUNE_TUNING, onTuneTuningChange, t }) => {
    if (!onTuneTuningChange) return null;
    const characterLabel = t(CHARACTER_LABEL_KEYS[tuneTuning.character]);
    const sceneLabel = t(SCENE_LABEL_KEYS[tuneTuning.scene]);
    return (
      <>
        <FoliaQuickChip
          title={t("folia.options.tuneCharacter")}
          label={characterLabel}
          onClick={() =>
            onTuneTuningChange({ character: cycleValue(TUNE_CHARACTERS, tuneTuning.character) })
          }
        />
        <FoliaQuickChip
          title={`${t("folia.options.tuneSceneNext")}: ${sceneLabel}`}
          label={sceneLabel}
          onClick={() =>
            onTuneTuningChange({ scene: nextTuneScene(tuneTuning.scene, getShownScene()) })
          }
        />
      </>
    );
  },
  resetSettings: ({ resetTuneTuning, setDraftTuneTuning }) => {
    setDraftTuneTuning?.(DEFAULT_TUNE_TUNING);
    resetTuneTuning?.();
  },
});
