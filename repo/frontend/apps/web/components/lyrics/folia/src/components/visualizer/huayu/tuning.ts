import { defineVisualizerTuning } from "../tuningRegistry";

export default defineVisualizerTuning({
  mode: "huayu",
  settingsKey: "huayuTuning",
  settingsSetterKey: "handleSetHuayuTuning",
  apply: (props, tuning) => ({ ...props, huayuTuning: tuning }),
});
