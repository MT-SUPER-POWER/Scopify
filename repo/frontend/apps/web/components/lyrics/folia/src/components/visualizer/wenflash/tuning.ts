import { defineVisualizerTuning } from "../tuningRegistry";

export default defineVisualizerTuning({
  mode: "wenflash",
  settingsKey: "wenflashTuning",
  settingsSetterKey: "handleSetWenflashTuning",
  apply: (props, tuning) => ({ ...props, wenflashTuning: tuning }),
});
