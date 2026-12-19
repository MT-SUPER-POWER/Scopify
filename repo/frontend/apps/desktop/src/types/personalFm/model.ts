import type { PlaybackNextSource, PlayerTrack } from "@/types/player/model";

export type PersonalFmModeId =
  "DEFAULT" | "FAMILIAR" | "EXPLORE" | "SCENE_RCMD" | "PUZZLE_MODE_RCMD";

export type PersonalFmSceneCategory = "mood" | "activity" | "genre" | "language";

export interface PersonalFmSelection {
  mode: PersonalFmModeId;
  scene: string | null;
}

export type PersonalFmStatus = "idle" | "loading" | "active" | "error";

export interface PersonalFmRefreshButtonProps {
  isRefreshing: boolean;
  onRefresh(): void;
}

export interface PersonalFmStore {
  appendFeedbackTracks: (tracks: readonly PlayerTrack[]) => void;
  removeDislikedTrack: (track: PlayerTrack) => Promise<void>;
  advance: (source?: PlaybackNextSource) => Promise<void>;
  ensureReady: () => Promise<boolean>;
  error: string | null;
  selection: PersonalFmSelection;
  setSelection: (selection: PersonalFmSelection) => Promise<boolean>;
  start: () => Promise<boolean>;
  status: PersonalFmStatus;
  tracks: PlayerTrack[];
}
