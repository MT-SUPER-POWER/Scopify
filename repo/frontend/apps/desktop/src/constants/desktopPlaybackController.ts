import type { VisualizerBackgroundMode } from "@/components/lyrics/folia/src/types";
import type { LyricVisualizerMode } from "@/types/lyrics/model";

export const DESKTOP_PLAYBACK_CONTROLLER_THEME_EDITOR_PATH =
  "/?desktopPlaybackController=edit-folia-theme";
export const DESKTOP_PLAYBACK_CONTROLLER_FOLIA_VISUAL_SETTINGS_PATH =
  "/?desktopPlaybackController=open-folia-visual-settings";

export const DESKTOP_FOLIA_VISUALIZER_OPTIONS = [
  { labelKey: "folia.ui.visualizerArchive", value: "archive" },
  { labelKey: "folia.ui.visualizerClassic", value: "classic" },
  { labelKey: "folia.ui.visualizerCadenze", value: "cadenza" },
  { labelKey: "folia.ui.visualizerPartita", value: "partita" },
  { labelKey: "folia.ui.visualizerFume", value: "fume" },
  { labelKey: "folia.ui.visualizerTilt", value: "tilt" },
  { labelKey: "folia.ui.visualizerCladdagh", value: "claddagh" },
  { labelKey: "folia.ui.visualizerMonet", value: "monet" },
  { labelKey: "folia.ui.visualizerPendolo", value: "pendolo" },
  { labelKey: "folia.ui.visualizerHuayu", value: "huayu" },
  { labelKey: "folia.ui.visualizerDiorama", value: "diorama" },
  { labelKey: "folia.ui.visualizerSonnet", value: "sonnet" },
  { labelKey: "folia.ui.visualizerStill", value: "still" },
  { labelKey: "folia.ui.visualizerTempera", value: "tempera" },
  { labelKey: "folia.ui.visualizerHanabi", value: "hanabi" },
  { labelKey: "folia.ui.visualizerMachi", value: "machi" },
  { labelKey: "folia.ui.visualizerNebbia", value: "nebbia" },
  { labelKey: "folia.ui.visualizerMetaphor", value: "metaphor" },
  { labelKey: "folia.ui.visualizerPrisma", value: "prisma" },
  { labelKey: "folia.ui.visualizerRoom", value: "room" },
  { labelKey: "folia.ui.visualizerPoem", value: "poem" },
  { labelKey: "folia.ui.visualizerTune", value: "tune" },
  { labelKey: "folia.ui.visualizerWenflash", value: "wenflash" },
] as const satisfies readonly { labelKey: string; value: LyricVisualizerMode }[];

export const DESKTOP_FOLIA_BACKGROUND_OPTIONS = [
  { labelKey: "folia.options.visualizerBackgroundModeCommon", value: "common" },
  { labelKey: "folia.options.visualizerBackgroundModeMonet", value: "monet" },
  { labelKey: "folia.options.visualizerBackgroundModeNomand", value: "nomand" },
  { labelKey: "folia.options.visualizerBackgroundModeLatent", value: "latent" },
  { labelKey: "folia.options.visualizerBackgroundModeUrl", value: "url" },
  { labelKey: "folia.options.visualizerBackgroundModeSora", value: "sora" },
  { labelKey: "folia.options.visualizerBackgroundModeRhine", value: "rhine" },
  { labelKey: "folia.options.visualizerBackgroundModeFacet", value: "facet" },
] as const satisfies readonly { labelKey: string; value: VisualizerBackgroundMode }[];

export const DESKTOP_FOLIA_ANIMATION_OPTIONS = [
  { labelKey: "folia.animation.calm", value: "calm" },
  { labelKey: "folia.animation.normal", value: "normal" },
  { labelKey: "folia.animation.chaotic", value: "chaotic" },
] as const;
