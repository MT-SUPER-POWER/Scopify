import { defineVisualizerTuning } from "../tuningRegistry";

export {
  TUNE_CHARACTERS as characters,
  TUNE_SCENE_CHOICES as sceneChoices,
  TUNE_SCENES as scenes,
  type TuneCharacter as Character,
  type TuneSceneChoice as SceneChoice,
  type TuneTuning,
} from "@/types/lyrics/folia/tune";
export {
  DEFAULT_TUNE_TUNING as defaults,
  nextTuneScene as nextScene,
} from "@/lib/lyrics/tuneTuning";

export default defineVisualizerTuning({
  mode: "tune",
  settingsKey: "tuneTuning",
  settingsSetterKey: "handleSetTuneTuning",
  apply: (props, tuning) => ({ ...props, tuneTuning: tuning }),
});
