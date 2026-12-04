import React from "react";
import { Layers } from "lucide-react";
import {
  FoliaQuickChip,
  FoliaQuickToggle,
} from "@scopify/ui/scopify/components/folia-panel/controls";
import RoomSettingsPanel, {
  ROOM_PRESET_LABEL_KEYS,
} from "@/components/lyrics/zilux/RoomSettingsPanel";
import { DEFAULT_ROOM_TUNING, ROOM_PRESETS } from "@/lib/lyrics/zilux/roomTuning";
import type { RoomTuning } from "@/types/lyrics/zilux/room";
import { defineVisualizer } from "../definition";

const VisualizerRoom = React.lazy(() => import("@/components/lyrics/zilux/VisualizerRoom"));

export default defineVisualizer({
  mode: "room",
  order: 136,
  labelKey: "folia.ui.visualizerRoom",
  labelFallback: "Room",
  previewSeed: "zilux-room",
  previewStartOffset: 2,
  tuningKind: "room",
  render: (props) => <VisualizerRoom {...props} />,
  renderSettingsPanel: (props) => <RoomSettingsPanel {...props} />,
  renderQuickControls: (props) => {
    const { t } = props;
    const tuning = props.roomTuning ?? DEFAULT_ROOM_TUNING;
    const onTuningChange = (patch: Partial<RoomTuning>) => props.onRoomTuningChange?.(patch);
    const presetIdx = ROOM_PRESETS.indexOf(tuning.preset);
    const nextPreset =
      ROOM_PRESETS[(presetIdx + 1) % ROOM_PRESETS.length] ?? DEFAULT_ROOM_TUNING.preset;
    const presetLabel = t(ROOM_PRESET_LABEL_KEYS[tuning.preset]);
    return (
      <>
        <FoliaQuickChip
          label={presetLabel}
          title={`${t("folia.options.roomPreset")}: ${presetLabel}`}
          onClick={() => onTuningChange({ preset: nextPreset })}
        />
        <FoliaQuickToggle
          active={tuning.rugVisible}
          label={t("folia.options.roomRugVisible")}
          onToggle={() => onTuningChange({ rugVisible: !tuning.rugVisible })}
        >
          <Layers size={14} />
        </FoliaQuickToggle>
      </>
    );
  },
  resetSettings: ({ resetRoomTuning, setDraftRoomTuning }) => {
    setDraftRoomTuning?.(DEFAULT_ROOM_TUNING);
    resetRoomTuning?.();
  },
});
