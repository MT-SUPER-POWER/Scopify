import type { SongDetail } from "@/types/song/api";
import type { RadioDetail, RadioHost, RadioProgram } from "@/types/radio/api";

export interface RadioContent {
  host?: RadioHost;
  programs: RadioProgram[];
  radio: RadioDetail;
  tracks: SongDetail[];
}

export interface RadioSubscriptionVariables {
  radioId: number | string;
  subscribe: boolean;
}

export interface RadioProgramPlaybackProgressInput {
  duration: number;
  isListened?: boolean;
  listenLocation?: number;
}

export type RadioProgramPlaybackProgress =
  | { kind: "complete" }
  | { kind: "none" }
  | { kind: "partial"; percentage: number };

export type RadioTracklistColumnId =
  | "duration"
  | "index"
  | "playCount"
  | "progress"
  | "title"
  | "updatedAt";

export type RadioTracklistResizableColumnId = Exclude<RadioTracklistColumnId, "index">;

export interface RadioTracklistColumnPair {
  left: RadioTracklistResizableColumnId;
  right: RadioTracklistResizableColumnId;
}

export interface RadioTracklistColumnResizeDragState {
  initialWidths: RadioTracklistColumnWidths;
  pair: RadioTracklistColumnPair;
  pointerId: number;
  startX: number;
}

export interface RadioTracklistColumnVisibility {
  showPlayCountColumn: boolean;
  showUpdatedAtColumn: boolean;
}

export type RadioTracklistColumnWidths = Record<RadioTracklistColumnId, number>;
