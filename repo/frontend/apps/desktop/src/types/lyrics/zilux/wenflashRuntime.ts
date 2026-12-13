import type {
  TemperaDecorFragment,
  TemperaDecorWatermark,
  TemperaParagraph,
  TemperaProgram,
  TemperaShot,
  WenflashFlowStyle,
  WenflashRuntimeTuning,
} from "@/types/lyrics/zilux/wenflashProgram";
import type { LyricAntialias, LyricRenderScale, Theme } from "@/components/lyrics/folia/src/types";
import type { buildPhraseArt } from "@/lib/lyrics/zilux/wenflash/wenflashPhraseArt";
import type {
  PhraseScore,
  TemperaSceneFilterTarget,
  WenflashGlowFilter,
  WenflashKineticDecor,
} from "@/types/lyrics/zilux/wenflashEffects";
import type {
  TemperaGlyphPlacement,
  TemperaLineAnchor,
  TemperaPalette,
} from "@/types/lyrics/zilux/wenflashLayout";
import type { TemperaGlyphMotionInput } from "@/types/lyrics/zilux/wenflashMotion";

export type PixiModule = typeof import("pixi.js");

export interface WenflashClock {
  get: () => number;
  set: (value: number) => void;
}

export interface TemperaSongContext {
  seed: string | number | undefined;
  program: TemperaProgram;
  theme: Theme;
  coverColors: string[];
  flowStyle?: WenflashFlowStyle;
}

export interface WenflashRuntimeOptions {
  host: HTMLDivElement;
  songSeed?: string | number;
  program: TemperaProgram;
  theme: Theme;
  tuning: WenflashRuntimeTuning;
  flowStyle?: WenflashFlowStyle;
  currentTime: WenflashClock;
  lyricsFontScale: number;
  staticMode: boolean;
  coverColors?: string[];
  cameraFollow?: boolean;
  paused: boolean;
  renderScale?: LyricRenderScale;
  antialiasMode?: LyricAntialias;
  wrapConfig?: <T>(fn: () => T) => T;
  signal?: AbortSignal;
}

export interface TemperaImpact {
  start: number;
  angle: number;
  pxX: number;
  pxY: number;
  depth: number;
  z: number;
  rollDeg: number;
  decay: number;
  omega: number;
  attack: number;
}

export interface TemperaStagedSong {
  scene: TemperaSceneView;
  index: number;
}

export interface TemperaShotView {
  shot: TemperaShot;
  container: import("pixi.js").Container;
  glyphs: TemperaGlyphView[];
  baseX: number;
  baseY: number;
  frameX: number;
  frameY: number;
  frameScale: number;
  orientation: number;
  textLayer: import("pixi.js").Container;
  textInvertFilter: import("pixi.js").ColorMatrixFilter | null;
  lineFlashBox: import("pixi.js").Graphics | null;
  lineFlashVertical: boolean;
  lineFlashBoxRect: { x: number; y: number; width: number; height: number } | null;
  lineFlashOrder: TemperaGlyphView[];
  lineFlashBoxFontSize: number;
  lineFlashBoxColors: { accent: string; ink: string; paper: string } | null;
  lineFlashBoxSignature?: string;
  invertKeywordAt: number | null;
  phraseArt: ReturnType<typeof buildPhraseArt>;
  phraseScore: PhraseScore | null;
  glyphAccents: import("pixi.js").Graphics | null;
  kinetic: WenflashKineticDecor | null;
  marquee: {
    glow: import("pixi.js").Graphics;
    core: import("pixi.js").Graphics;
    blur: import("pixi.js").BlurFilter;
    rect: { x: number; y: number; width: number; height: number };
    fontSize: number;
  } | null;
  bottomLine: {
    glow: import("pixi.js").Graphics;
    core: import("pixi.js").Graphics;
    blur: import("pixi.js").BlurFilter;
    rect: { x: number; y: number; width: number; height: number };
    fontSize: number;
  } | null;
  revealDoneTime: number;
}

export interface TemperaSceneBuildProgress {
  container?: import("pixi.js").Container;
  postProcessFilters?: import("pixi.js").Filter[];
}

export interface TemperaSceneView extends TemperaSceneFilterTarget {
  paragraph: TemperaParagraph;
  container: import("pixi.js").Container;
  shots: TemperaShotView[];
  palette: TemperaPalette;
  postProcessFilters: import("pixi.js").Filter[];
  activeShotIndex: number;
  lastLineAnchor: TemperaLineAnchor | null;
}

export interface TemperaSceneBuildOptions {
  programSeed: string;
  host: HTMLDivElement;
  theme: Theme;
  tuning: WenflashRuntimeTuning;
  renderResolution: number;
  lyricsFontScale: number;
  staticMode: boolean;
  previousLineAnchor?: TemperaLineAnchor | null;
  coverColors: string[];
  flowStyle?: WenflashFlowStyle;
}

export interface TemperaGlyphView {
  rowIndex: number;
  display: import("pixi.js").Text;
  shadow: import("pixi.js").Text | null;
  sungBlur?: {
    filter: import("pixi.js").BlurFilter | null;
    maximum: number;
    create: () => import("pixi.js").BlurFilter;
  };
  glow?: {
    display: import("pixi.js").Text;
    filter: import("pixi.js").BlurFilter | null;
    maximum: number;
    create: () => import("pixi.js").BlurFilter;
    keyword: boolean;
    colors: [string, string, string];
    gradient?: WenflashGlowFilter;
  };
  echoes: import("pixi.js").Text[];
  ghosts: import("pixi.js").Text[];
  motion: TemperaGlyphMotionInput;
  fill: string;
  keyword: string | null;
  /** 文闪镂空专用描边副本，避免篡改基字形填充导致残留 */
  outline?: import("pixi.js").Text;
  posterEcho?: import("pixi.js").Text;
  masked?: boolean;
  maskStep?: number;
  flashPaint?: "solid" | "outline";
  invertPainted?: boolean;
  flashOutlineWidth?: number;
  hollowUntil?: number;
  hollowRolled?: boolean;
  hollowSeen?: boolean;
  /** 落定后触发抽帧放大时锁定镂空至本句结束 */
  hollowLocked?: boolean;
  exitHollow?: boolean;
  flashBox?: import("pixi.js").Graphics;
  flashBoxRect?: { x: number; y: number; width: number; height: number };
  flashBoxColors?: { accent: string; ink: string; paper: string };
  flashBoxSignature?: string;
  baseX: number;
  baseY: number;
  shadowDX: number;
  shadowDY: number;
}

export interface TemperaTextViewOptions {
  placements: TemperaGlyphPlacement[];
  palette: TemperaPalette;
  fontFamily: string;
  fontWeight: number;
  shadowEnabled: boolean;
  blurAfterSinging?: boolean;
  echoCount: number;
  textLayer: import("pixi.js").Container;
  echoLayer: import("pixi.js").Container;
  keywordLayer: import("pixi.js").Container;
  glowLayer: import("pixi.js").Container;
  glowAll?: boolean;
  flashBoxLayer?: import("pixi.js").Container;
}

export interface TemperaFragmentViewOptions {
  fragments: TemperaDecorFragment[];
  palette: TemperaPalette;
  fontFamily: string;
  fontWeight: number;
  baseFontSize: number;
  width: number;
  height: number;
  layer: import("pixi.js").Container;
}

export interface TemperaWatermarkOptions {
  watermark: TemperaDecorWatermark;
  palette: TemperaPalette;
  fontFamily: string;
  fontWeight: number;
  baseFontSize: number;
  width: number;
  height: number;
  layer: import("pixi.js").Container;
}
