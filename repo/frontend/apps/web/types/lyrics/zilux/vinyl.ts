import type { ZiluxSongInput, ZiluxTint } from "./song";

export type VinylPresetId = "vinyl" | "theme" | "midnight" | "wine" | "cream";

export type VinylLyricMotion = "classic" | "rise" | "wave" | "swing" | "typewriter" | "spin";

/** Persisted user-configurable tuning for the Vinyl (唱片) lyric visualizer. */
export interface VinylTuning {
  armLiftOnPause: boolean;
  discSize: number;
  dust: number;
  grooveStrength: number;
  keywordColors: boolean;
  lyricMotion: VinylLyricMotion;
  neighborLines: 0 | 1 | 2;
  preset: VinylPresetId;
  rpm: number;
  showArm: boolean;
}

/** Full resolved runtime style consumed by the Vinyl Canvas/DOM scene engine. */
export interface VinylSceneStyle {
  accentColor: string;
  activeColor: string;
  activeOpacity: number;
  armLiftOnPause: boolean;
  bgBottom: string;
  bgTop: string;
  color: string;
  discColor: string;
  discSize: number;
  discX: number;
  discY: number;
  dpr: number;
  dust: number;
  dustSpeed: number;
  energy: number;
  fontFamilyStack: string;
  fontWeight: number;
  glow: number;
  glowColor: string;
  grain: number;
  grooveStrength: number;
  introTitle: boolean;
  isDaylight: boolean;
  isPreviewMode: boolean;
  keywordColors: boolean;
  labelColor: string;
  labelSize: number;
  labelText: boolean;
  letterSpacing: number;
  lyricMotion: VinylLyricMotion;
  lyricWidth: number;
  lyricX: number;
  lyricY: number;
  neighborLines: 0 | 1 | 2;
  rpm: number;
  sheen: number;
  showArm: boolean;
  showText: boolean;
  showTranslation: boolean;
  sizeScale: number;
  spinDirection: "cw" | "ccw";
  spotGlow: number;
  staticMode: boolean;
  sungColor: string;
  sungOpacity: number;
  transparentBackground: boolean;
  unsungOpacity: number;
  vignette: number;
}

export interface VinylSceneOptions {
  fallbackTitle?: string;
  onPainted?: () => void;
  onSeek?: (timeSeconds: number) => void;
  style?: Partial<VinylSceneStyle>;
}

export interface VinylSceneHandle {
  dispose: () => void;
  isAnimating: () => boolean;
  resize: () => void;
  readonly root: HTMLDivElement;
  setOnSeek: (handler: ((timeSeconds: number) => void) | undefined) => void;
  setSong: (song: ZiluxSongInput | null) => void;
  setStyle: (style: Partial<VinylSceneStyle>) => void;
  setTint: (tint: ZiluxTint | null) => void;
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}
