import React from "react";
import { type MotionValue } from "framer-motion";
import type { TranslationKey } from "@/lib/i18n";
import type { TranslateFn } from "@/types/i18n/model";
import {
  type AudioBands,
  type CappellaAvatarImage,
  type CappellaEmojiImage,
  type CappellaTuning,
  type CadenzaTuning,
  type ClassicTuning,
  type CladdaghTuning,
  type DioramaTuning,
  type FumeTuning,
  type HanabiTuning,
  type MachiTuning,
  type NebbiaTuning,
  type MetaphorTuning,
  type Line,
  type MonetPortraitImage,
  type MonetTuning,
  type PartitaTuning,
  type PendoloTuning,
  type PoemTuning,
  type RoomTuning,
  type SonnetTuning,
  type SubtitleContentMode,
  type TemperaTuning,
  type Theme,
  type TiltTuning,
  type VinylTuning,
  type VisualizerMode,
} from "../../types";
import type { PrismaTuning } from "@/types/lyrics/prisma/model";
import type { VisualizerTuningBundle } from "./tuningRegistry";
import type { VisualizerBackgroundConfig } from "./backgrounds/definition";

// src/components/visualizer/definition.ts
// Shared contracts for discoverable visualizer modes.
export type VisualizerTuningKind =
  | "none"
  | "classic"
  | "cadenza"
  | "partita"
  | "fume"
  | "claddagh"
  | "cappella"
  | "tilt"
  | "monet"
  | "diorama"
  | "pendolo"
  | "sonnet"
  | "tempera"
  | "hanabi"
  | "machi"
  | "nebbia"
  | "metaphor"
  | "prisma"
  | "room"
  | "vinyl"
  | "poem";

export interface VisualizerSharedProps {
  currentTime: MotionValue<number>;
  currentLineIndex: number;
  lines: Line[];
  theme: Theme;
  subtitleTheme?: Theme;
  isDaylight?: boolean;
  audioPower: MotionValue<number>;
  audioBands: AudioBands;
  showText?: boolean;
  songTitle?: string | null;
  songArtist?: string | null;
  songAlbum?: string | null;
  songDurationSeconds?: number;
  coverUrl?: string | null;
  temperaLayerImageAssets?: { id: string; name: string; url: string }[];
  seed?: string | number;
  staticMode?: boolean;
  backgroundStaticMode?: boolean;
  visualizerOpacity?: number;
  background?: VisualizerBackgroundConfig;
  lyricsFontScale?: number;
  subtitleFontScale?: number;
  subtitleOverlayOpacity?: number;
  subtitleOverlayBackground?: boolean;
  showHarmonySubtitle?: boolean;
  harmonySubtitleBackground?: boolean;
  isPlayerChromeHidden?: boolean;
  hideTranslationSubtitle?: boolean;
  showSubtitleTranslation?: boolean;
  subtitleContentMode?: SubtitleContentMode;
  paused?: boolean;
  onBack?: () => void;
  alwaysShowBackButton?: boolean;
  onLyricLineSeek?: (lyricTimeSec: number) => void;
  isPreviewMode?: boolean;
  visualizerTunings?: VisualizerTuningBundle;
  classicTuning?: ClassicTuning;
  cadenzaTuning?: CadenzaTuning;
  partitaTuning?: PartitaTuning;
  fumeTuning?: FumeTuning;
  claddaghTuning?: CladdaghTuning;
  onCladdaghTuningChange?: (patch: Partial<CladdaghTuning>) => void;
  cappellaTuning?: CappellaTuning;
  cappellaCustomEmojiImages?: CappellaEmojiImage[];
  cappellaCustomAvatarImages?: CappellaAvatarImage[];
  tiltTuning?: TiltTuning;
  dioramaTuning?: DioramaTuning;
  monetTuning?: MonetTuning;
  monetPortraitImage?: MonetPortraitImage | null;
  onMonetTuningChange?: (patch: Partial<MonetTuning>) => void;
  pendoloTuning?: PendoloTuning;
  onPendoloTuningChange?: (patch: Partial<PendoloTuning>) => void;
  sonnetTuning?: SonnetTuning;
  onSonnetTuningChange?: (patch: Partial<SonnetTuning>) => void;
  temperaTuning?: TemperaTuning;
  onTemperaTuningChange?: (patch: Partial<TemperaTuning>) => void;
  hanabiTuning?: HanabiTuning;
  onHanabiTuningChange?: (patch: Partial<HanabiTuning>) => void;
  machiTuning?: MachiTuning;
  onMachiTuningChange?: (patch: Partial<MachiTuning>) => void;
  nebbiaTuning?: NebbiaTuning;
  onNebbiaTuningChange?: (patch: Partial<NebbiaTuning>) => void;
  metaphorTuning?: MetaphorTuning;
  onMetaphorTuningChange?: (patch: Partial<MetaphorTuning>) => void;
  prismaTuning?: PrismaTuning;
  onPrismaTuningChange?: (patch: Partial<PrismaTuning>) => void;
  roomTuning?: RoomTuning;
  onRoomTuningChange?: (patch: Partial<RoomTuning>) => void;
  vinylTuning?: VinylTuning;
  onVinylTuningChange?: (patch: Partial<VinylTuning>) => void;
  poemTuning?: PoemTuning;
  onPoemTuningChange?: (patch: Partial<PoemTuning>) => void;
}

export interface VisualizerSettingsPanelProps {
  t: TranslateFn;
  isDaylight: boolean;
  theme: Theme;
  controlCardBg: string;
  rangeInputClass: string;
  classicTuning?: ClassicTuning;
  onClassicTuningChange?: (patch: Partial<ClassicTuning>) => void;
  cadenzaTuning?: CadenzaTuning;
  onCadenzaTuningChange?: (patch: Partial<CadenzaTuning>) => void;
  partitaTuning?: PartitaTuning;
  onPartitaTuningChange?: (patch: Partial<PartitaTuning>) => void;
  fumeTuning?: FumeTuning;
  onFumeTuningChange?: (patch: Partial<FumeTuning>) => void;
  claddaghTuning?: CladdaghTuning;
  onCladdaghTuningChange?: (patch: Partial<CladdaghTuning>) => void;
  cappellaTuning?: CappellaTuning;
  cappellaCustomEmojiImages?: CappellaEmojiImage[];
  onCappellaTuningChange?: (patch: Partial<CappellaTuning>) => void;
  cappellaCustomEmojiCount?: number;
  hasCappellaCustomEmojiPack?: boolean;
  isCappellaCustomEmojiPackLoading?: boolean;
  onImportCappellaCustomEmojiPack?: (files: File[]) => Promise<{ ok: boolean; error?: string }>;
  onClearCappellaCustomEmojiPack?: () => Promise<void> | void;
  cappellaCustomAvatarImages?: CappellaAvatarImage[];
  onImportCappellaCustomAvatar?: (files: File[]) => Promise<{ ok: boolean; error?: string }>;
  onClearCappellaCustomAvatar?: () => Promise<void> | void;
  hasCappellaCustomAvatar?: boolean;
  isCappellaCustomAvatarLoading?: boolean;
  tiltTuning?: TiltTuning;
  onTiltTuningChange?: (patch: Partial<TiltTuning>) => void;
  dioramaTuning?: DioramaTuning;
  onDioramaTuningChange?: (patch: Partial<DioramaTuning>) => void;
  monetTuning?: MonetTuning;
  onMonetTuningChange?: (patch: Partial<MonetTuning>) => void;
  monetPortraitImage?: MonetPortraitImage | null;
  onUploadMonetPortraitImage?: (files: File[]) => Promise<{ ok: boolean; error?: string }>;
  onClearMonetPortraitImage?: () => Promise<void> | void;
  isLoadingMonetPortraitImage?: boolean;
  pendoloTuning?: PendoloTuning;
  onPendoloTuningChange?: (patch: Partial<PendoloTuning>) => void;
  sonnetTuning?: SonnetTuning;
  onSonnetTuningChange?: (patch: Partial<SonnetTuning>) => void;
  temperaTuning?: TemperaTuning;
  onTemperaTuningChange?: (patch: Partial<TemperaTuning>) => void;
  hanabiTuning?: HanabiTuning;
  onHanabiTuningChange?: (patch: Partial<HanabiTuning>) => void;
  machiTuning?: MachiTuning;
  onMachiTuningChange?: (patch: Partial<MachiTuning>) => void;
  nebbiaTuning?: NebbiaTuning;
  onNebbiaTuningChange?: (patch: Partial<NebbiaTuning>) => void;
  metaphorTuning?: MetaphorTuning;
  onMetaphorTuningChange?: (patch: Partial<MetaphorTuning>) => void;
  prismaTuning?: PrismaTuning;
  onPrismaTuningChange?: (patch: Partial<PrismaTuning>) => void;
  roomTuning?: RoomTuning;
  onRoomTuningChange?: (patch: Partial<RoomTuning>) => void;
  vinylTuning?: VinylTuning;
  onVinylTuningChange?: (patch: Partial<VinylTuning>) => void;
  poemTuning?: PoemTuning;
  onPoemTuningChange?: (patch: Partial<PoemTuning>) => void;
  /** Closes the player panel the controls sit in: for a control that opens something on the player page itself (Machi's viewfinder bar). */
  onClosePanel?: () => void;
  /** Mark slider drag start so onChange only updates draft. */
  onSliderPointerDown?: () => void;
  /** Commit draft values to persistent store on slider release. */
  onSliderCommit?: () => void;
}

export interface VisualizerSettingsResetProps {
  resetClassicTuning?: () => void;
  resetCadenzaTuning?: () => void;
  resetPartitaTuning?: () => void;
  resetFumeTuning?: () => void;
  resetCladdaghTuning?: () => void;
  resetCappellaTuning?: () => void;
  resetTiltTuning?: () => void;
  resetDioramaTuning?: () => void;
  resetMonetTuning?: () => void;
  resetPendoloTuning?: () => void;
  resetSonnetTuning?: () => void;
  resetTemperaTuning?: () => void;
  resetHanabiTuning?: () => void;
  resetMachiTuning?: () => void;
  resetNebbiaTuning?: () => void;
  resetPrismaTuning?: () => void;
  resetRoomTuning?: () => void;
  resetVinylTuning?: () => void;
  resetPoemTuning?: () => void;
  setDraftCadenzaTuning?: (tuning: CadenzaTuning) => void;
  setDraftFumeTuning?: (tuning: FumeTuning) => void;
  setDraftCladdaghTuning?: (tuning: CladdaghTuning) => void;
  setDraftPendoloTuning?: (tuning: PendoloTuning) => void;
  setDraftSonnetTuning?: (tuning: SonnetTuning) => void;
  setDraftTemperaTuning?: (tuning: TemperaTuning) => void;
  setDraftHanabiTuning?: (tuning: HanabiTuning) => void;
  setDraftMachiTuning?: (tuning: MachiTuning) => void;
  setDraftNebbiaTuning?: (tuning: NebbiaTuning) => void;
  setDraftPrismaTuning?: (tuning: PrismaTuning) => void;
  setDraftRoomTuning?: (tuning: RoomTuning) => void;
  setDraftVinylTuning?: (tuning: VinylTuning) => void;
  setDraftPoemTuning?: (tuning: PoemTuning) => void;
}

export interface VisualizerRegistryEntry {
  mode: VisualizerMode;
  order: number;
  labelKey: TranslationKey;
  labelFallback: string;
  previewSeed: string;
  previewStartOffset: number;
  tuningKind: VisualizerTuningKind;
  /**
   * Work started while the main window sits idle, so the style's first mount does not wait for it
   * (雾笺: nebbia/nebbiaShaderWarmup.ts compiles its shaders in the background). It must not block the
   * main thread for long, and it should import its code lazily. Run by prewarmVisualizers.ts.
   */
  prewarm?: () => void;
  /**
   * True when `prewarm` also runs for a style that is not the saved one, once the page is idle: for a
   * cost that otherwise lands on the first switch to the style (雾笺's cold shader compile, which can
   * outlast the switch's wait for the first frame). Only for a style whose first switch is slow.
   */
  prewarmWhenIdle?: boolean;
  render: (props: VisualizerSharedProps) => React.ReactElement;
  renderSettingsPanel?: (props: VisualizerSettingsPanelProps) => React.ReactNode;
  renderQuickControls?: (props: VisualizerSettingsPanelProps) => React.ReactNode;
  resetSettings?: (props: VisualizerSettingsResetProps) => void;
}

export interface VisualizerEntryModule {
  default: VisualizerRegistryEntry;
}

export const defineVisualizer = (entry: VisualizerRegistryEntry) => entry;
