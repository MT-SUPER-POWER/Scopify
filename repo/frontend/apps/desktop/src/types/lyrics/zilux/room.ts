import type { ZiluxKeyword, ZiluxSongInput, ZiluxTint } from "./song";

export type RoomPresetId = "mint" | "theme" | "cream" | "midnight" | "sakura";

/** Persisted user-configurable tuning for the Room (房间) lyric visualizer. */
export interface RoomTuning {
  cameraMotion: number;
  glow: number;
  keywordColors: boolean;
  neighborLines: 0 | 1 | 2;
  particles: number;
  preset: RoomPresetId;
  rugVisible: boolean;
  spread: number;
}

/** Full resolved runtime style consumed by the Room Canvas/DOM scene engine. */
export interface RoomSceneStyle {
  activeColor: string;
  activeOpacity: number;
  areaBottom: number;
  areaTop: number;
  bgAngle: number;
  bgBottom: string;
  bgTop: string;
  camHeight: number;
  centerGlow: number;
  color: string;
  creep: number;
  depthSpread: number;
  dpr: number;
  energy: number;
  entrance: boolean;
  entranceMs: number;
  fadeGhost: number;
  focusDepth: number;
  fontFamilyStack: string;
  fontWeight: number;
  glow: number;
  glowColor: string;
  grain: number;
  introTitle: boolean;
  introTitleScale: number;
  isDaylight: boolean;
  isPreviewMode: boolean;
  keywordColors: boolean;
  keywordScale: number;
  letterSpacing: number;
  lineGap: number;
  neighborLines: 0 | 1 | 2;
  particleBrightness: number;
  particleCount: number;
  particleDrift: number;
  particleSize: number;
  particleSpeed: number;
  pullChance: number;
  pullDistance: number;
  rollMax: number;
  rollMin: number;
  rotation: number;
  rugBandGap: number;
  rugColor: string;
  rugFar: number;
  rugNear: number;
  rugOpacity: number;
  rugVisible: boolean;
  rugWidth: number;
  shake: number;
  showText: boolean;
  sizeScale: number;
  spreadX: number;
  staticMode: boolean;
  streakCount: number;
  streakLength: number;
  streakSpeed: number;
  streakStrength: number;
  streakWidth: number;
  sungColor: string;
  sungOpacity: number;
  transparentBackground: boolean;
  unsungOpacity: number;
  vignette: number;
}

export interface RoomSceneOptions {
  emptyMainText?: string;
  emptySubText?: string;
  nowPlayingLabel?: string;
  onPainted?: () => void;
  onSeek?: (timeSeconds: number) => void;
  style?: Partial<RoomSceneStyle>;
}

export interface RoomSceneHandle {
  dispose: () => void;
  resize: () => void;
  readonly root: HTMLDivElement;
  setOnSeek: (handler: ((timeSeconds: number) => void) | undefined) => void;
  setSong: (song: ZiluxSongInput | null) => void;
  setStyle: (style: Partial<RoomSceneStyle>) => void;
  setTint: (tint: ZiluxTint | null) => void;
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}

export interface WordLayout {
  depth: number;
  endMs: number;
  entDelayMs: number;
  entDx: number;
  entDy: number;
  entMs: number;
  entRot: number;
  keyword?: ZiluxKeyword | null;
  nx: number;
  ny: number;
  pop: number;
  rot: number;
  sizeFrac: number;
  span: HTMLSpanElement | null;
  startMs: number;
  state: number;
  text: string;
  tintKey?: string;
}

export interface LineLayout {
  durationMs: number;
  timeMs: number;
  words: WordLayout[];
  z: number;
}

export interface Particle {
  alpha: number;
  depth: number;
  drift: number;
  size: number;
  speed: number;
  x: number;
  y: number;
}

export interface RoomPalette {
  activeColor: string;
  bgBottom: string;
  bgTop: string;
  centerGlow: number;
  color: string;
  glowColor: string;
  rugColor: string;
  sungColor: string;
  vignette: number;
}
