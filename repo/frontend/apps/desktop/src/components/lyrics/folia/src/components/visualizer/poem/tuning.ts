import { defineVisualizerTuning } from "../tuningRegistry";

export default defineVisualizerTuning({
  mode: "poem",
  settingsKey: "poemTuning",
  settingsSetterKey: "handleSetPoemTuning",
  apply: (props, tuning) => ({ ...props, poemTuning: tuning }),
});
