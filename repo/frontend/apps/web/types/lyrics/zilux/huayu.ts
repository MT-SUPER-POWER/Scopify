import type { Theme } from "@/components/lyrics/folia/src/types";
import type { ZiluxSongInput } from "@/types/lyrics/zilux/song";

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
    staticMode: boolean;
    transparentBackground: boolean;
  }) => void;
  setSong: (input: ZiluxSongInput | null) => void;
  setTheme: (theme: Theme) => void;
  setTuning: (tuning: HuayuTuning) => void;
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}
