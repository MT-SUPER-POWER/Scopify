import { defineVisualizerTuning } from "../tuningRegistry";

export default defineVisualizerTuning({
  mode: "room",
  settingsKey: "roomTuning",
  settingsSetterKey: "handleSetRoomTuning",
  apply: (props, tuning) => ({ ...props, roomTuning: tuning }),
});
