import type { ZiluxSongInput } from "./song";

export type PoemPaletteMode = "theme" | "aurora" | "dusk" | "mist";

/** Persisted user-configurable tuning for the Poem (长镜流诗) lyric visualizer. */
export interface PoemTuning {
  arcStrength: number;
  glow: number;
  lineSpacing: number;
  paletteMode: PoemPaletteMode;
  silkIntensity: number;
}

export type PoemRgb = [number, number, number];

/** Full resolved runtime style consumed by the Poem Canvas scene engine. */
export interface PoemSceneStyle {
  arcStrength: number;
  backdropColor: string;
  fontFamilyStack: string;
  fontScale: number;
  fontWeight: number;
  glow: number;
  isDaylight: boolean;
  isPreviewMode: boolean;
  lineSpacing: number;
  litColor: string;
  palette: [PoemRgb, PoemRgb, PoemRgb];
  shadeInnerAlpha: number;
  shadeOuterAlpha: number;
  shadeRgb: PoemRgb;
  showText: boolean;
  silkIntensity: number;
  staticMode: boolean;
  subtitleColor: string;
  titleColor: string;
  transparentBackground: boolean;
  unlitColor: string;
}

export interface PoemSceneOptions {
  defaultTitle?: string;
  onPainted?: () => void;
  onSeek?: (timeSeconds: number) => void;
  style?: Partial<PoemSceneStyle>;
  waitingText?: string;
}

export interface PoemSceneHandle {
  dispose: () => void;
  isAnimating: () => boolean;
  resize: () => void;
  readonly root: HTMLDivElement;
  setOnSeek: (handler: ((timeSeconds: number) => void) | undefined) => void;
  setSong: (song: ZiluxSongInput | null) => void;
  setStyle: (style: Partial<PoemSceneStyle>) => void;
  update: (positionMs: number, ambienceMs?: number) => void;
}
