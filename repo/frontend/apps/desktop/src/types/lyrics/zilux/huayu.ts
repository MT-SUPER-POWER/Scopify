import type { Theme } from "@/components/lyrics/folia/src/types";
import type { ZiluxLineTiming, ZiluxSongInput } from "@/types/lyrics/zilux/song";

export interface HuayuPiece extends ZiluxLineTiming {
  /** Shown only while this message is the newest one in its subtitle group. */
  liveTranslation?: string;
}

export interface HuayuSong extends ZiluxSongInput {
  lines: readonly HuayuPiece[];
}

export type HuayuSideMode = "random" | "alternate" | "left" | "right";
export type HuayuBubbleStyle = "auto" | "jelly" | "cream" | "ink";
export type HuayuEnter = "auto" | "hop" | "stretch" | "swing";
export type HuayuExit = "gentle" | "snappy";
export type HuayuAvatarShape = "circle" | "squircle";
export type HuayuBackdrop = "cover" | "off";

export type HuayuShape =
  | "bubble"
  | "pill"
  | "card"
  | "underline"
  | "rail"
  | "elbow"
  | "orbit"
  | "route"
  | "brackets"
  | "wave"
  | "ticket"
  | "receipt"
  | "ribbon"
  | "tab"
  | "stack"
  | "circuit"
  | "comet"
  | "needle"
  | "stitch"
  | "staff"
  | "ruler"
  | "braid"
  | "morse"
  | "postage"
  | "bookmark"
  | "film"
  | "scroll"
  | "cloud"
  | "folder"
  | "awning";

/** Persisted user-configurable tuning for the Huayu (话语) chat lyric visualizer. */
export interface HuayuTuning {
  chatWindow: boolean;
  cameraStrength: number;
  cameraZoom: number;
  cameraZoomSpeed: number;
  fontScale: number;
  visibleCount: number;
  baseRatio: number;
  widthRatio: number;
  radius: number;
  sideMode: HuayuSideMode;
  bubbleAlpha: number;
  unlitOpacity: number;
  glow: number;
  showTranslation: boolean;
  showTicks: boolean;
  showTime: boolean;
  showAvatar: boolean;
  showTyping: boolean;
  splitWords: boolean;
  splitChars: number;
  splitChance: number;
  quoteChance: number;
  revokeChance: number;
  revokeMs: number;
  enterMs: number;
  enterRise: number;
  enterDrift: number;
  overshoot: number;
  elasticity: number;
  enterElastic: number;
  popDepth: number;
  swayAngle: number;
  swaySpeed: number;
  riseSpeed: number;
  randomShapes: boolean;
  shapeChance: number;
  shapePool: HuayuShape[];
  shape: HuayuShape;
  bubbleStyle: HuayuBubbleStyle;
  enter: HuayuEnter;
  exit: HuayuExit;
  tilt: number;
  avatarLeftText: string;
  avatarRightText: string;
  avatarLeftImage: string;
  avatarRightImage: string;
  avatarShape: HuayuAvatarShape;
  bgMode: HuayuBackdrop;
}

export interface HuayuSceneOptions {
  countUnitLabel?: string;
  defaultTitle?: string;
  isDaylight?: boolean;
  lyricsFontScale?: number;
  onWake?: () => void;
  revokedLeftLabel?: string;
  revokedRightLabel?: string;
  revokedMessageLabel?: string;
  showText?: boolean;
  staticMode?: boolean;
  transparentBackground?: boolean;
  tuning?: Partial<HuayuTuning>;
}

export interface HuayuSceneHandle {
  readonly root: HTMLDivElement;
  dispose: () => void;
  isAnimating: () => boolean;
  setInteractive: (interactive: boolean) => void;
  setRenderFlags: (flags: {
    isDaylight: boolean;
    lyricsFontScale: number;
    showText: boolean;
    staticMode: boolean;
    transparentBackground: boolean;
  }) => void;
  setSong: (input: ZiluxSongInput | null) => void;
  setTheme: (theme: Theme) => void;
  setTuning: (tuning: HuayuTuning) => void;
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}

export type Site = "left" | "right";

export type SkinId = Exclude<HuayuBubbleStyle, "auto">;

export type EnterKind = Exclude<HuayuEnter, "auto">;

export interface Glyph {
  text: string;
  width: number;
  startMs: number;
  endMs: number;
}

export interface LaidRow {
  glyphs: Glyph[];
  width: number;
}

export interface BubbleLayout {
  rows: LaidRow[];
  translationRows: LaidRow[];
  width: number;
  height: number;
  bodySize: number;
  bodyLineHeight: number;
  transSize: number;
  transLineHeight: number;
  padX: number;
  padY: number;
  metaH: number;
  quoteText: string;
  quoteH: number;
}

export interface Entry {
  index: number;
  site: Site;
  layout: BubbleLayout;
  top: number;
  targetTop: number;
  phase: number;
  retiring: boolean;
  fade: number;
}

export interface Palette {
  leftFill: string;
  leftText: string;
  leftMuted: string;
  rightFill: string;
  rightFillEdge: string;
  rightText: string;
  rightMuted: string;
  hotOnLeft: string;
  hotOnRight: string;
  avatarLeft: string;
  avatarLeftText: string;
  avatarRight: string;
  avatarRightText: string;
  tick: string;
  typingFill: string;
  typingDot: string;
  chromeInk: string;
  chromeMuted: string;
  hairline: string;
  surfaceSubtle: string;
  bubbleBorder: string;
  bubbleShadow: string;
  linearBody: string;
  linearHot: string;
  motifInkMix: string;
  darkSurface: boolean;
}
