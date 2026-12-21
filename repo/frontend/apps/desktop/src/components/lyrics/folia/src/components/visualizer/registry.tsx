import { type VisualizerMode } from "../../types";
import { type VisualizerEntryModule, type VisualizerRegistryEntry } from "./definition";
import cadenzaEntry from "./cadenza/entry";
import claddaghEntry from "./claddagh/entry";
import classicEntry from "./classic/entry";
import dioramaEntry from "./diorama/entry";
import fumeEntry from "./fume/entry";
import hanabiEntry from "./hanabi/entry";
import huayuEntry from "./huayu/entry";
import machiEntry from "./machi/entry";
import metaphorEntry from "./metaphor/entry";
import monetEntry from "./monet/entry";
import nebbiaEntry from "./nebbia/entry";
import partitaEntry from "./partita/entry";
import pendoloEntry from "./pendolo/entry";
import poemEntry from "./poem/entry";
import roomEntry from "./room/entry";
import sonnetEntry from "./sonnet/entry";
import stillEntry from "./still/entry";
import prismaEntry from "./prisma/entry";
import temperaEntry from "./tempera/entry";
import tiltEntry from "./tilt/entry";
import tuneEntry from "./tune/entry";
import wenflashEntry from "./wenflash/entry";
import archiveEntry from "./archive/entry";

export type {
  VisualizerRegistryEntry,
  VisualizerSettingsPanelProps,
  VisualizerSettingsResetProps,
  VisualizerSharedProps,
  VisualizerTuningKind,
} from "./definition";

// Explicit entries keep Folia and the Scopify visualizers available to both desktop and docs.
const visualizerEntryModules: Record<string, VisualizerEntryModule> = {
  "./archive/entry.tsx": { default: archiveEntry },
  "./cadenza/entry.tsx": { default: cadenzaEntry },
  "./claddagh/entry.tsx": { default: claddaghEntry },
  "./classic/entry.tsx": { default: classicEntry },
  "./diorama/entry.tsx": { default: dioramaEntry },
  "./fume/entry.tsx": { default: fumeEntry },
  "./hanabi/entry.tsx": { default: hanabiEntry },
  "./huayu/entry.tsx": { default: huayuEntry },
  "./machi/entry.tsx": { default: machiEntry },
  "./metaphor/entry.tsx": { default: metaphorEntry },
  "./monet/entry.tsx": { default: monetEntry },
  "./nebbia/entry.tsx": { default: nebbiaEntry },
  "./partita/entry.tsx": { default: partitaEntry },
  "./pendolo/entry.tsx": { default: pendoloEntry },
  "./poem/entry.tsx": { default: poemEntry },
  "./prisma/entry.tsx": { default: prismaEntry },
  "./room/entry.tsx": { default: roomEntry },
  "./sonnet/entry.tsx": { default: sonnetEntry },
  "./still/entry.tsx": { default: stillEntry },
  "./tempera/entry.tsx": { default: temperaEntry },
  "./tilt/entry.tsx": { default: tiltEntry },
  "./tune/entry.tsx": { default: tuneEntry },
  "./wenflash/entry.tsx": { default: wenflashEntry },
};

const buildVisualizerRegistry = (modules: Record<string, VisualizerEntryModule>) => {
  const entries = Object.entries(modules).map(([path, module]) => {
    if (!module.default) {
      throw new Error(`[VisualizerRegistry] Missing default export in ${path}`);
    }

    return module.default;
  });
  const byMode: Partial<Record<VisualizerMode, VisualizerRegistryEntry>> = {};

  entries.forEach((entry) => {
    if (byMode[entry.mode]) {
      throw new Error(`[VisualizerRegistry] Duplicate visualizer mode "${entry.mode}"`);
    }

    byMode[entry.mode] = entry;
  });

  return {
    entries: [...entries].sort((left, right) => left.order - right.order),
    byMode,
  };
};

const { entries: VISUALIZER_REGISTRY, byMode: VISUALIZER_REGISTRY_BY_MODE } =
  buildVisualizerRegistry(visualizerEntryModules);

export { VISUALIZER_REGISTRY };

export const DEFAULT_VISUALIZER_MODE: VisualizerMode = "classic";

export const hasVisualizerMode = (mode: string | null | undefined): mode is VisualizerMode =>
  Boolean(mode && VISUALIZER_REGISTRY_BY_MODE[mode as VisualizerMode]);

export const getVisualizerRegistryEntry = (mode: VisualizerMode) =>
  VISUALIZER_REGISTRY_BY_MODE[mode] ?? VISUALIZER_REGISTRY_BY_MODE[DEFAULT_VISUALIZER_MODE]!;

export const getVisualizerModeLabel = (
  mode: VisualizerMode,
  t: import("@/types/i18n/model").TranslateFn,
) => {
  const entry = getVisualizerRegistryEntry(mode);
  const translated = t(entry.labelKey);
  return !translated || (translated as string) === entry.labelKey
    ? entry.labelFallback
    : translated;
};

export const getVisualizerPreviewStartOffset = (mode: VisualizerMode, loopDuration: number) => {
  if (loopDuration <= 0) {
    return 0;
  }

  return getVisualizerRegistryEntry(mode).previewStartOffset % loopDuration;
};

export const getVisualizerScopedSeed = (mode: VisualizerMode, scope: string) =>
  `${scope}-${getVisualizerRegistryEntry(mode).previewSeed}`;
