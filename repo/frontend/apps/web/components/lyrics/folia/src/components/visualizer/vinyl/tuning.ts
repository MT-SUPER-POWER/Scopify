import { defineVisualizerTuning } from "../tuningRegistry";

export default defineVisualizerTuning({
  mode: "vinyl",
  settingsKey: "vinylTuning",
  settingsSetterKey: "handleSetVinylTuning",
  apply: (props, tuning) => ({ ...props, vinylTuning: tuning }),
});
