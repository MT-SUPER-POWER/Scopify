import type {
  CadenzaTuning,
  ClassicTuning,
  CladdaghTuning,
  DioramaTuning,
  FumeTuning,
  HanabiTuning,
  HuayuTuning,
  MachiTuning,
  NebbiaTuning,
  MonetTuning,
  PartitaTuning,
  PendoloTuning,
  PoemTuning,
  RoomTuning,
  SonnetTuning,
  TemperaTuning,
  TiltTuning,
  TuneTuning,
  VisualizerMode,
  WenflashTuning,
} from "../../types";
import type { MetaphorTuning } from "@/types/lyrics/folia/metaphor";
import type { VisualizerSharedProps } from "./definition";
import cadenzaTuning from "./cadenza/tuning";
import claddaghTuning from "./claddagh/tuning";
import classicTuning from "./classic/tuning";
import dioramaTuning from "./diorama/tuning";
import fumeTuning from "./fume/tuning";
import hanabiTuning from "./hanabi/tuning";
import huayuTuning from "./huayu/tuning";
import machiTuning from "./machi/tuning";
import metaphorTuning from "./metaphor/tuning";
import monetTuning from "./monet/tuning";
import nebbiaTuning from "./nebbia/tuning";
import prismaTuning from "./prisma/tuning";
import type { PrismaTuning } from "@/types/lyrics/prisma/model";
import partitaTuning from "./partita/tuning";
import pendoloTuning from "./pendolo/tuning";
import poemTuning from "./poem/tuning";
import roomTuning from "./room/tuning";
import sonnetTuning from "./sonnet/tuning";
import temperaTuning from "./tempera/tuning";
import tiltTuning from "./tilt/tuning";
import tuneTuning from "./tune/tuning";
import wenflashTuning from "./wenflash/tuning";

// src/components/visualizer/tuningRegistry.ts
// Pure-data registry for transporting heterogeneous visualizer tuning without importing renderers.
export interface VisualizerTuningMap {
  classic: ClassicTuning;
  cadenza: CadenzaTuning;
  partita: PartitaTuning;
  fume: FumeTuning;
  claddagh: CladdaghTuning;
  huayu: HuayuTuning;
  tilt: TiltTuning;
  diorama: DioramaTuning;
  monet: MonetTuning;
  pendolo: PendoloTuning;
  sonnet: SonnetTuning;
  tempera: TemperaTuning;
  hanabi: HanabiTuning;
  machi: MachiTuning;
  metaphor: MetaphorTuning;
  nebbia: NebbiaTuning;
  prisma: PrismaTuning;
  room: RoomTuning;
  poem: PoemTuning;
  tune: TuneTuning;
  wenflash: WenflashTuning;
}

export type VisualizerTuningMode = keyof VisualizerTuningMap;
export type VisualizerTuningBundle = Partial<VisualizerTuningMap>;

export interface VisualizerTuningAdapter<M extends VisualizerTuningMode = VisualizerTuningMode> {
  mode: M;
  settingsKey: string;
  settingsSetterKey: string;
  apply: (props: VisualizerSharedProps, tuning: VisualizerTuningMap[M]) => VisualizerSharedProps;
}

interface VisualizerTuningModule {
  default: VisualizerTuningAdapter;
}

/** A stored number clamped into [min, max]; anything that is not a finite number falls back. */
export const numberWithin = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

export function defineVisualizerTuning<M extends VisualizerTuningMode>(
  adapter: VisualizerTuningAdapter<M>,
) {
  return adapter;
}

// Next.js host adapter: this is the exact tuning set discovered by Folia's Vite glob.
const tuningModules: Record<string, VisualizerTuningModule> = {
  "./cadenza/tuning.ts": { default: cadenzaTuning as VisualizerTuningAdapter },
  "./claddagh/tuning.ts": { default: claddaghTuning as VisualizerTuningAdapter },
  "./classic/tuning.ts": { default: classicTuning as VisualizerTuningAdapter },
  "./diorama/tuning.ts": { default: dioramaTuning as VisualizerTuningAdapter },
  "./fume/tuning.ts": { default: fumeTuning as VisualizerTuningAdapter },
  "./hanabi/tuning.ts": { default: hanabiTuning as VisualizerTuningAdapter },
  "./huayu/tuning.ts": { default: huayuTuning as VisualizerTuningAdapter },
  "./machi/tuning.ts": { default: machiTuning as VisualizerTuningAdapter },
  "./metaphor/tuning.ts": { default: metaphorTuning as VisualizerTuningAdapter },
  "./monet/tuning.ts": { default: monetTuning as VisualizerTuningAdapter },
  "./nebbia/tuning.ts": { default: nebbiaTuning as VisualizerTuningAdapter },
  "./partita/tuning.ts": { default: partitaTuning as VisualizerTuningAdapter },
  "./pendolo/tuning.ts": { default: pendoloTuning as VisualizerTuningAdapter },
  "./poem/tuning.ts": { default: poemTuning as VisualizerTuningAdapter },
  "./prisma/tuning.ts": { default: prismaTuning as VisualizerTuningAdapter },
  "./room/tuning.ts": { default: roomTuning as VisualizerTuningAdapter },
  "./sonnet/tuning.ts": { default: sonnetTuning as VisualizerTuningAdapter },
  "./tempera/tuning.ts": { default: temperaTuning as VisualizerTuningAdapter },
  "./tilt/tuning.ts": { default: tiltTuning as VisualizerTuningAdapter },
  "./tune/tuning.ts": { default: tuneTuning as VisualizerTuningAdapter },
  "./wenflash/tuning.ts": { default: wenflashTuning as VisualizerTuningAdapter },
};
const adapters = Object.values(tuningModules).map((module) => module.default);
const adaptersByMode = new Map<VisualizerTuningMode, VisualizerTuningAdapter>();

adapters.forEach((adapter) => {
  if (adaptersByMode.has(adapter.mode)) {
    throw new Error(`[VisualizerTuningRegistry] Duplicate adapter for "${adapter.mode}"`);
  }
  adaptersByMode.set(adapter.mode, adapter);
});

export const applyVisualizerTuning = (
  mode: VisualizerMode,
  props: VisualizerSharedProps,
  bundle?: VisualizerTuningBundle,
): VisualizerSharedProps => {
  const adapter = adaptersByMode.get(mode as VisualizerTuningMode);
  const tuning = bundle?.[mode as VisualizerTuningMode];
  return adapter && tuning ? adapter.apply(props, tuning as never) : props;
};

export const getVisualizerTuningModes = (): VisualizerTuningMode[] => [...adaptersByMode.keys()];

export const hasVisualizerTuningMode = (mode: VisualizerMode): mode is VisualizerTuningMode =>
  adaptersByMode.has(mode as VisualizerTuningMode);

export const collectVisualizerTunings = (
  settings: Record<string, unknown>,
): VisualizerTuningBundle => {
  const bundle: VisualizerTuningBundle = {};
  adapters.forEach((adapter) => {
    const value = settings[adapter.settingsKey];
    if (value !== undefined) {
      (bundle as Record<string, unknown>)[adapter.mode] = value;
    }
  });
  return bundle;
};

export const applyVisualizerTuningsToSettings = (
  settings: Record<string, unknown>,
  bundle: VisualizerTuningBundle,
) => {
  adapters.forEach((adapter) => {
    const value = bundle[adapter.mode];
    const setter = settings[adapter.settingsSetterKey];
    if (value !== undefined && typeof setter === "function") {
      setter(value);
    }
  });
};
