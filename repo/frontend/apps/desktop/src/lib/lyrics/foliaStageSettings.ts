import {
  DEFAULT_CADENZA_TUNING,
  DEFAULT_CLASSIC_TUNING,
  DEFAULT_CLADDAGH_TUNING,
  DEFAULT_DIORAMA_TUNING,
  DEFAULT_FUME_TUNING,
  DEFAULT_HANABI_TUNING,
  DEFAULT_HUAYU_TUNING,
  DEFAULT_LATENT_BACKGROUND_TUNING,
  DEFAULT_MACHI_TUNING,
  DEFAULT_MONET_BACKGROUND_TUNING,
  DEFAULT_MONET_TUNING,
  DEFAULT_NEBBIA_TUNING,
  DEFAULT_NOMAND_BACKGROUND_TUNING,
  DEFAULT_SORA_BACKGROUND_TUNING,
  DEFAULT_PENDOLO_TUNING,
  DEFAULT_POEM_TUNING,
  DEFAULT_PARTITA_TUNING,
  DEFAULT_ROOM_TUNING,
  DEFAULT_SONNET_TUNING,
  DEFAULT_TEMPERA_TUNING,
  DEFAULT_TILT_TUNING,
  DEFAULT_WENFLASH_TUNING,
  TEMPERA_MAX_LAYER_IMAGES,
  type TemperaLayerImage,
} from "@/components/lyrics/folia/src/types";
import {
  DEFAULT_LYRIC_RENDER_QUALITY,
  normalizeLyricRenderOverride,
  normalizeLyricRenderQuality,
} from "@/components/lyrics/folia/src/utils/lyricRenderQuality";
import { normalizeMachiTuning } from "@/components/lyrics/folia/src/components/visualizer/machi/machiTuning";
import { DEFAULT_METAPHOR_TUNING, normalizeMetaphorTuning } from "@/lib/lyrics/metaphorTuning";
import { DEFAULT_TUNE_TUNING, normalizeTuneTuning } from "@/lib/lyrics/tuneTuning";
import { normalizePrismaTuning } from "@/lib/lyrics/prisma/tuning";
import { DEFAULT_PRISMA_TUNING } from "@/types/lyrics/prisma/model";
import { normalizeNebbiaTuning } from "@/components/lyrics/folia/src/components/visualizer/nebbia/nebbiaTuning";
import { normalizeHuayuTuning } from "@/lib/lyrics/zilux/huayuTuning";
import { normalizePoemTuning } from "@/lib/lyrics/zilux/poemTuning";
import { normalizeRoomTuning } from "@/lib/lyrics/zilux/roomTuning";
import { normalizeWenflashTuning } from "@/lib/lyrics/zilux/wenflash/wenflashConfig";
import {
  createBuiltinFoliaStageThemes,
  createFoliaStageTheme,
  getFoliaStageTheme,
  normalizeFoliaStageThemes,
} from "@scopify/ui/folia";
import type { FoliaStageSettings } from "@/types/lyrics/folia/stage";
import {
  DEFAULT_SUBTITLE_OVERLAY_LAYOUT,
  parseSubtitleOverlayLayout,
} from "@/lib/lyrics/subtitleOverlayLayout";
import { DEFAULT_FACET_BACKGROUND_TUNING } from "@/constants/facetBackground";
import { DEFAULT_RHINE_BACKGROUND_TUNING } from "@/constants/rhineBackground";
import {
  MONET_CUSTOM_DESCRIPTION_MAX_LENGTH,
  resolveMonetChromeVisibility,
} from "./folia/monetAppearance";

const NUMERIC_RANGES = {
  "background.rhine.tuning.strength": [0, 2],
  "background.rhine.tuning.overlayOpacity": [0, 0.85],
  "background.facet.tuning.strength": [0, 2],
  "background.facet.tuning.overlayOpacity": [0, 0.85],
  "background.common.opacity": [0, 1],
  "background.latent.tuning.ditheringAudioSpeed": [0, 2],
  "background.latent.tuning.ditheringOpacity": [0, 1],
  "background.latent.tuning.ditheringSize": [0.5, 8],
  "background.latent.tuning.ditheringSpeed": [0, 2],
  "background.latent.tuning.meshAudioSpeed": [0, 2],
  "background.latent.tuning.meshDistortion": [0, 2],
  "background.latent.tuning.meshSpeed": [0, 2],
  "background.latent.tuning.meshSwirl": [0, 1],
  "background.latent.tuning.overlayOpacity": [0, 1],
  "background.monet.tuning.backgroundBlurPx": [0, 60],
  "background.monet.tuning.backgroundGrayscale": [0, 1],
  "background.monet.tuning.backgroundHalfPaneOffsetX": [-40, 40],
  "background.monet.tuning.backgroundOverlayOpacity": [0, 1],
  "background.monet.tuning.backgroundSaturation": [0, 2],
  "background.monet.tuning.backgroundWash": [0, 1],
  "background.nomand.tuning.colorSteps": [1, 7],
  "background.nomand.tuning.overlayOpacity": [0, 1],
  "background.nomand.tuning.size": [0.5, 20],
  "background.sora.tuning.accentRatio": [0, 1],
  "background.sora.tuning.audioSyncStrength": [0, 1],
  "background.sora.tuning.backgroundBrightness": [0.1, 1],
  "background.sora.tuning.starDensity": [0.35, 2],
  "background.sora.tuning.starSize": [0.2, 2.5],
  "background.sora.tuning.starSpeed": [0.2, 3],
  "background.sora.tuning.twinkleIntensity": [0, 1],
  "background.sora.tuning.vignetteSpread": [10, 60],
  fontScale: [0.85, 1.4],
  lyricOffsetMs: [-30_000, 30_000],
  subtitleFontScale: [0.85, 1.4],
  subtitleOverlayOpacity: [0.2, 1],
  "tunings.cadenza.beamIntensity": [0, 1.2],
  "tunings.cadenza.fontScale": [0.5, 2],
  "tunings.cadenza.glowIntensity": [0, 2],
  "tunings.cadenza.motionAmount": [0, 2],
  "tunings.cadenza.widthRatio": [0.3, 1],
  "tunings.classic.breathingFloatMultiplier": [0, 2],
  "tunings.classic.wordSpacing": [0, 2],
  "tunings.claddagh.positionX": [-40, 40],
  "tunings.claddagh.positionY": [-40, 40],
  "tunings.claddagh.translationScale": [0.5, 2],
  "tunings.claddagh.translationLetterSpacingOffset": [-5, 20],
  "tunings.claddagh.ellipseTiltDeg": [0, 60],
  "tunings.claddagh.focusScaleRatio": [0, 1.5],
  "tunings.claddagh.letterSpacingOffset": [-5, 20],
  "tunings.claddagh.radiusScale": [0.5, 1.5],
  "tunings.diorama.audioReactivity": [0, 1.5],
  "tunings.diorama.backgroundParticleCircumference": [4, 48],
  "tunings.diorama.backgroundParticleRadial": [1, 4],
  "tunings.diorama.cameraSpeed": [0.55, 1.85],
  "tunings.diorama.glowIntensity": [0.1, 1.5],
  "tunings.diorama.gradientIntensity": [0.1, 1.5],
  "tunings.diorama.motionAmount": [0.4, 1.6],
  "tunings.diorama.particleDensity": [96, 1536],
  "tunings.diorama.particleGlowIntensity": [0.1, 1.5],
  "tunings.diorama.particleScale": [0.65, 1.6],
  "tunings.diorama.soulIntensity": [0.1, 1.5],
  "tunings.fume.backgroundObjectOpacity": [0, 1],
  "tunings.fume.cameraSpeed": [0.55, 1.85],
  "tunings.fume.glowIntensity": [0, 1.8],
  "tunings.fume.heroScale": [0.82, 1.32],
  "tunings.fume.textHoldRatio": [0, 1],
  "tunings.monet.fontScale": [0.7, 1.5],
  "tunings.monet.portraitOffsetX": [-150, 0],
  "tunings.partita.staggerMax": [0, 180],
  "tunings.partita.staggerMin": [0, 180],
  "tunings.pendolo.hubViewBack": [0.2, 3],
  "tunings.pendolo.hubViewHeight": [0.4, 3],
  "tunings.pendolo.parallaxDepth": [0, 2],
  "tunings.pendolo.tiltAxisDeg": [-90, 90],
  "tunings.pendolo.tiltDeg": [-70, 70],
  "tunings.sonnet.cameraIntensity": [0, 2],
  "tunings.sonnet.mgDensity": [0, 2],
  "tunings.sonnet.postProcessContrast": [0, 1],
  "tunings.sonnet.postProcessGrain": [0, 1],
  "tunings.sonnet.postProcessHalftone": [0, 1],
  "tunings.sonnet.postProcessLensDispersion": [0, 1],
  "tunings.hanabi.ambient": [0, 2],
  "tunings.hanabi.blockOpacity": [0, 1],
  "tunings.hanabi.bloom": [0, 2],
  "tunings.hanabi.chorusBloom": [0, 2],
  "tunings.hanabi.collage": [0, 2],
  "tunings.hanabi.glow": [0, 2],
  "tunings.hanabi.ornamentAmount": [0, 2],
  "tunings.hanabi.riseSpeed": [0, 2],
  "tunings.hanabi.sky": [0, 1],
  "tunings.hanabi.sparkAmount": [0, 2],
  "tunings.hanabi.spin": [0, 2],
  "tunings.hanabi.textMotion": [0, 2],
  "tunings.sonnet.postProcessLensDistortion": [0, 2],
  "tunings.sonnet.postProcessRgbShift": [0, 1],
  "tunings.sonnet.postProcessVignette": [0, 2],
  "tunings.sonnet.textureResolution": [0.5, 4],
  "tunings.sonnet.typographyMotion": [0, 2],
  "tunings.tempera.cameraIntensity": [0, 2],
  "tunings.tempera.glyphMotion": [0, 2],
  "tunings.tempera.glyphSettleStretch": [0, 1],
  "tunings.tempera.layerImageFrequency": [0, 1],
  "tunings.tempera.postProcessContrast": [0, 1],
  "tunings.tempera.postProcessGrain": [0, 1],
  "tunings.tempera.postProcessLensDistortion": [0, 2],
  "tunings.tempera.postProcessRgbShift": [0, 1],
  "tunings.tempera.postProcessVignette": [0, 2],
  "tunings.tempera.textureResolution": [0.5, 4],
  "tunings.tilt.splitProbability": [0, 1],
  "tunings.tilt.tiltStyleProbability": [0, 1],
  visualizerOpacity: [0.2, 1],
} as const satisfies Record<string, readonly [number, number]>;

const STRING_ENUMS = {
  animationIntensity: ["calm", "normal", "chaotic"],
  "background.latent.tuning.colorSource": ["cover-theme", "cover-only"],
  "background.latent.tuning.displayMode": ["dithering", "mesh", "both"],
  "background.mode": ["common", "monet", "nomand", "latent", "url", "sora", "rhine", "facet"],
  "background.rhine.tuning.colorMode": ["auto", "light", "dark"],
  "background.rhine.tuning.quality": ["performance", "original", "high"],
  "background.rhine.tuning.rhythmStyle": ["still", "breath", "legacy", "wave", "lift", "beat"],
  "background.rhine.tuning.frameRate": ["30", "60"],
  "background.facet.tuning.quality": ["performance", "balanced", "high"],
  "background.facet.tuning.frameRate": ["30", "60"],
  "background.monet.tuning.backgroundLayout": ["full-overlay", "half-pane-gradient"],
  "background.monet.tuning.backgroundSource": ["cover-derived", "uploaded-global"],
  "background.monet.tuning.backgroundWashColorMode": ["theme", "custom"],
  "background.nomand.tuning.ditheringType": ["2x2", "4x4", "8x8"],
  "background.nomand.tuning.imageSource": ["cover-derived", "uploaded-global"],
  fontStyle: ["sans", "serif", "mono"],
  mode: [
    "archive",
    "cadenza",
    "claddagh",
    "classic",
    "diorama",
    "fume",
    "hanabi",
    "huayu",
    "machi",
    "metaphor",
    "monet",
    "nebbia",
    "partita",
    "pendolo",
    "poem",
    "prisma",
    "room",
    "sonnet",
    "still",
    "tempera",
    "tilt",
    "tune",
    "wenflash",
  ],
  subtitleContentMode: ["translation", "romanization", "both", "none"],
  subtitleFontStyle: ["sans", "serif", "mono"],
  themeVariant: ["dark", "light"],
  "tunings.diorama.geometryVisibility.mode": ["clouds", "corridor"],
  "tunings.fume.cameraTrackingMode": ["stepped", "smooth"],
  "tunings.hanabi.colorMode": ["theme", "vivid", "mixed"],
  "tunings.hanabi.renderQuality": ["full", "balanced", "low"],
  "tunings.monet.audioStyle": ["bar", "line"],
  "tunings.monet.portraitSource": ["cover", "custom", "none"],
  "tunings.monet.portraitStyle": ["square", "rectangular"],
  "tunings.sonnet.outerFrameMode": ["none", "frame", "full"],
  "tunings.tempera.colorMode": ["duo", "mono", "gradient"],
  "tunings.tempera.layerImageDepth": ["back", "front"],
  "tunings.tilt.colorScheme": ["default", "swap", "accentAll", "primaryAll"],
} as const satisfies Record<string, readonly string[]>;

export function createDefaultFoliaStageSettings(): FoliaStageSettings {
  return {
    animationIntensity: "normal",
    autoHideCursorWithChrome: true,
    harmonySubtitleBackground: true,
    showHarmonySubtitle: true,
    background: {
      common: {
        disableGeometricBackground: false,
        disableVignette: false,
        opacity: 0.75,
        useCoverColorBg: false,
      },
      latent: { tuning: structuredClone(DEFAULT_LATENT_BACKGROUND_TUNING) },
      mode: "latent",
      monet: { tuning: structuredClone(DEFAULT_MONET_BACKGROUND_TUNING) },
      nomand: { tuning: structuredClone(DEFAULT_NOMAND_BACKGROUND_TUNING) },
      sora: { tuning: structuredClone(DEFAULT_SORA_BACKGROUND_TUNING) },
      rhine: { tuning: structuredClone(DEFAULT_RHINE_BACKGROUND_TUNING) },
      facet: { tuning: structuredClone(DEFAULT_FACET_BACKGROUND_TUNING) },
      url: { items: [], selectedId: null },
    },
    fontFamily: null,
    fontScale: 1,
    randomVisualizerMode: false,
    randomVisualizerModes: [],
    fontStyle: "sans",
    hideTranslationSubtitle: false,
    lyricOffsetMs: 0,
    mode: "classic",
    progressBarChorusMarker: true,
    showSubtitleTranslation: true,
    sonnetPerformanceWarningDismissed: false,
    subtitleContentMode: "translation",
    subtitleFontFallbackFamilies: [],
    subtitleFontFamily: null,
    subtitleFontInheritsLyrics: true,
    subtitleFontScale: 1,
    subtitleFontStyle: "sans",
    subtitleOverlayBackground: true,
    subtitleOverlayLayout: DEFAULT_SUBTITLE_OVERLAY_LAYOUT,
    subtitleOverlayOpacity: 0.6,
    subtitleUpcomingLyricsBlur: true,
    themeId: "monochrome",
    themeRecentIds: [],
    themes: createBuiltinFoliaStageThemes(),
    themeVariant: "dark",
    lyricRenderQuality: { ...DEFAULT_LYRIC_RENDER_QUALITY },
    tunings: {
      cadenza: structuredClone(DEFAULT_CADENZA_TUNING),
      classic: structuredClone(DEFAULT_CLASSIC_TUNING),
      claddagh: structuredClone(DEFAULT_CLADDAGH_TUNING),
      diorama: structuredClone(DEFAULT_DIORAMA_TUNING),
      fume: structuredClone(DEFAULT_FUME_TUNING),
      hanabi: structuredClone(DEFAULT_HANABI_TUNING),
      huayu: structuredClone(DEFAULT_HUAYU_TUNING),
      machi: structuredClone(DEFAULT_MACHI_TUNING),
      metaphor: structuredClone(DEFAULT_METAPHOR_TUNING),
      monet: structuredClone(DEFAULT_MONET_TUNING),
      nebbia: structuredClone(DEFAULT_NEBBIA_TUNING),
      partita: structuredClone(DEFAULT_PARTITA_TUNING),
      pendolo: structuredClone(DEFAULT_PENDOLO_TUNING),
      poem: structuredClone(DEFAULT_POEM_TUNING),
      prisma: structuredClone(DEFAULT_PRISMA_TUNING),
      room: structuredClone(DEFAULT_ROOM_TUNING),
      sonnet: structuredClone(DEFAULT_SONNET_TUNING),
      tempera: structuredClone(DEFAULT_TEMPERA_TUNING),
      tilt: structuredClone(DEFAULT_TILT_TUNING),
      tune: structuredClone(DEFAULT_TUNE_TUNING),
      wenflash: structuredClone(DEFAULT_WENFLASH_TUNING),
    },
    visualizerOpacity: 1,
  };
}

export function normalizeFoliaStageSettings(
  candidate: unknown,
  fallback?: FoliaStageSettings,
): FoliaStageSettings {
  const defaults = createDefaultFoliaStageSettings();
  const normalizedFallback = fallback ? normalizeAgainstSchema(fallback, defaults, "") : defaults;
  const normalized = normalizeAgainstSchema(
    withRhineRhythmMigration(withThemeLibraryMigration(withLegacyAliases(candidate))),
    normalizedFallback,
    "",
  );
  normalized.themes = normalizeFoliaStageThemes(normalized.themes);
  if (!normalized.themes.some((theme) => theme.id === normalized.themeId)) {
    normalized.themeId = normalized.themes[0].id;
  }
  normalized.themeRecentIds = normalized.themeRecentIds
    .filter((id) => id !== normalized.themeId)
    .filter((id, index, ids) => ids.indexOf(id) === index)
    .filter((id) => normalized.themes.some((theme) => theme.id === id))
    .slice(0, 4);

  const items = normalized.background.url?.items ?? [];
  const selectedId = normalized.background.url?.selectedId ?? null;
  if (selectedId !== null && !items.some((item) => item.id === selectedId)) {
    normalized.background.url = { items, selectedId: null };
  }

  const partita = normalized.tunings.partita;
  if (partita && partita.staggerMin > partita.staggerMax) {
    partita.staggerMin = partita.staggerMax;
  }

  return normalized;
}

export function selectFoliaStageSettings(state: FoliaStageSettings): FoliaStageSettings {
  return normalizeFoliaStageSettings(state);
}

function migrateVisualizerMode(mode: string) {
  return mode === "cappella" ? "huayu" : mode;
}

function normalizeAgainstSchema(
  candidate: unknown,
  schema: FoliaStageSettings,
  path: "",
): FoliaStageSettings;
function normalizeAgainstSchema<T>(candidate: unknown, schema: T, path: string): T;
function normalizeAgainstSchema<T>(candidate: unknown, schema: T, path: string): T {
  if (path === "subtitleOverlayLayout") {
    return (parseSubtitleOverlayLayout(candidate) ?? schema) as T;
  }

  if (
    path === "fontFamily" ||
    path === "subtitleFontFamily" ||
    path === "background.url.selectedId"
  ) {
    return (typeof candidate === "string" || candidate === null ? candidate : schema) as T;
  }

  if (path === "subtitleFontFallbackFamilies") {
    return (
      Array.isArray(candidate)
        ? candidate.filter((value): value is string => typeof value === "string")
        : schema
    ) as T;
  }

  if (path === "randomVisualizerModes") {
    if (!Array.isArray(candidate)) return schema;
    // A pool containing just the old mode would otherwise fall back to every visualizer.
    const modes = candidate.filter((value): value is string => typeof value === "string");
    return [...new Set(modes.map(migrateVisualizerMode))] as T;
  }

  if (path === "themeRecentIds") {
    return (
      Array.isArray(candidate)
        ? candidate.filter((value): value is string => typeof value === "string").slice(0, 4)
        : schema
    ) as T;
  }

  if (path === "background.url.items") {
    return (Array.isArray(candidate) ? candidate.flatMap(normalizeUrlBackgroundItem) : schema) as T;
  }

  // 町景 / 雾笺 carry nested objects and lists; their own normalizers (also used upstream for stored,
  // imported and synced values) clamp every field.
  if (path === "tunings.machi") {
    return (candidate === undefined ? schema : normalizeMachiTuning(candidate)) as T;
  }

  if (path === "tunings.nebbia") {
    return (candidate === undefined ? schema : normalizeNebbiaTuning(candidate)) as T;
  }

  if (path === "tunings.huayu") {
    return (candidate === undefined ? schema : normalizeHuayuTuning(candidate)) as T;
  }

  if (path === "tunings.room") {
    return (candidate === undefined ? schema : normalizeRoomTuning(candidate)) as T;
  }

  if (path === "tunings.poem") {
    return (candidate === undefined ? schema : normalizePoemTuning(candidate)) as T;
  }

  if (path === "tunings.wenflash") {
    return (candidate === undefined ? schema : normalizeWenflashTuning(candidate)) as T;
  }

  if (path === "tunings.metaphor") {
    return (candidate === undefined ? schema : normalizeMetaphorTuning(candidate)) as T;
  }

  if (path === "tunings.tune") {
    return (candidate === undefined ? schema : normalizeTuneTuning(candidate)) as T;
  }

  if (path === "tunings.prisma") {
    return (candidate === undefined ? schema : normalizePrismaTuning(candidate)) as T;
  }

  if (path === "lyricRenderQuality") {
    return (candidate === undefined ? schema : normalizeLyricRenderQuality(candidate)) as T;
  }

  if (path.startsWith("tunings.") && path.endsWith(".render")) {
    return (candidate === undefined ? schema : normalizeLyricRenderOverride(candidate)) as T;
  }

  if (path === "tunings.tempera.layerImages") {
    return (
      Array.isArray(candidate)
        ? candidate.flatMap(normalizeTemperaLayerImage).slice(0, TEMPERA_MAX_LAYER_IMAGES)
        : schema
    ) as T;
  }

  if (typeof schema === "number") {
    if (typeof candidate !== "number" || !Number.isFinite(candidate)) return schema;
    const range = NUMERIC_RANGES[path as keyof typeof NUMERIC_RANGES];
    return (range ? Math.min(range[1], Math.max(range[0], candidate)) : candidate) as T;
  }

  if (typeof schema === "boolean") {
    return (typeof candidate === "boolean" ? candidate : schema) as T;
  }

  if (typeof schema === "string") {
    if (typeof candidate !== "string") return schema;
    const value = path === "mode" ? migrateVisualizerMode(candidate) : candidate;
    const allowed = STRING_ENUMS[path as keyof typeof STRING_ENUMS];
    return (!allowed || (allowed as readonly string[]).includes(value) ? value : schema) as T;
  }

  if (schema === null) {
    return (candidate === null ? candidate : schema) as T;
  }

  if (Array.isArray(schema)) {
    return (Array.isArray(candidate) ? candidate : schema) as T;
  }

  if (isRecord(schema)) {
    const source = isRecord(candidate) ? candidate : {};
    const normalized = Object.fromEntries(
      Object.entries(schema).map(([key, value]) => {
        const childPath = path ? `${path}.${key}` : key;
        return [key, normalizeAgainstSchema(source[key], value, childPath)];
      }),
    );
    if (path === "tunings.monet") {
      const descriptionVisibility = resolveMonetChromeVisibility(
        source.descriptionVisibility,
        source.showDescription,
        resolveMonetChromeVisibility(schema.descriptionVisibility, schema.showDescription),
      );
      const portraitHangerVisibility = resolveMonetChromeVisibility(
        source.portraitHangerVisibility,
        source.showPortraitDragHanger,
        resolveMonetChromeVisibility(
          schema.portraitHangerVisibility,
          schema.showPortraitDragHanger,
        ),
      );
      normalized.descriptionVisibility = descriptionVisibility;
      normalized.showDescription = descriptionVisibility !== "hidden";
      normalized.portraitHangerVisibility = portraitHangerVisibility;
      normalized.showPortraitDragHanger = portraitHangerVisibility !== "hidden";
      if (typeof normalized.customDescription === "string") {
        normalized.customDescription = normalized.customDescription.slice(
          0,
          MONET_CUSTOM_DESCRIPTION_MAX_LENGTH,
        );
      }
    }
    return normalized as T;
  }

  return schema;
}

function normalizeUrlBackgroundItem(candidate: unknown) {
  if (!isRecord(candidate)) return [];
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.note !== "string" ||
    typeof candidate.url !== "string"
  ) {
    return [];
  }
  return [{ id: candidate.id, note: candidate.note, url: candidate.url }];
}

function normalizeTemperaLayerImage(candidate: unknown): TemperaLayerImage[] {
  if (
    !isRecord(candidate) ||
    typeof candidate.id !== "string" ||
    typeof candidate.name !== "string"
  ) {
    return [];
  }
  const aligns = ["left", "center", "right", "free"] as const;
  const verticalAligns = ["top", "center", "bottom", "free"] as const;
  return [
    {
      align: aligns.includes(candidate.align as (typeof aligns)[number])
        ? (candidate.align as TemperaLayerImage["align"])
        : "free",
      id: candidate.id,
      name: candidate.name,
      opacity:
        typeof candidate.opacity === "number" && Number.isFinite(candidate.opacity)
          ? Math.min(1, Math.max(0, candidate.opacity))
          : 1,
      scale:
        typeof candidate.scale === "number" && Number.isFinite(candidate.scale)
          ? Math.min(1.5, Math.max(0.15, candidate.scale))
          : 0.7,
      verticalAlign: verticalAligns.includes(
        candidate.verticalAlign as (typeof verticalAligns)[number],
      )
        ? (candidate.verticalAlign as TemperaLayerImage["verticalAlign"])
        : "bottom",
    },
  ];
}

function withLegacyAliases(candidate: unknown): unknown {
  if (!isRecord(candidate)) return candidate;
  const normalized =
    candidate.showSubtitleTranslation === undefined &&
    typeof candidate.showTranslation === "boolean"
      ? { ...candidate, showSubtitleTranslation: candidate.showTranslation }
      : candidate;
  const contentMode =
    normalized.subtitleContentMode ??
    (typeof normalized.showSubtitleTranslation === "boolean"
      ? normalized.showSubtitleTranslation
        ? "translation"
        : "none"
      : undefined);
  return {
    ...normalized,
    subtitleContentMode: contentMode,
    subtitleOverlayLayout:
      normalized.subtitleOverlayLayout ??
      (contentMode === "both" ? "romanization+translation" : contentMode),
  };
}

/** Rhine's music and breathing switches became styles of their own; the switches decided what was running. */
function withRhineRhythmMigration(candidate: unknown): unknown {
  if (!isRecord(candidate) || !isRecord(candidate.background)) return candidate;
  const rhine = candidate.background.rhine;
  if (!isRecord(rhine) || !isRecord(rhine.tuning) || rhine.tuning.musicEnabled !== false) {
    return candidate;
  }
  return {
    ...candidate,
    background: {
      ...candidate.background,
      rhine: {
        ...rhine,
        tuning: {
          ...rhine.tuning,
          rhythmStyle: rhine.tuning.breathingEnabled === false ? "still" : "breath",
        },
      },
    },
  };
}

function withThemeLibraryMigration(candidate: unknown): unknown {
  if (!isRecord(candidate) || Array.isArray(candidate.themes)) return candidate;

  const legacyPresetId =
    typeof candidate.themePresetId === "string" ? candidate.themePresetId : "midnight";
  const themes = createBuiltinFoliaStageThemes();
  const isCustomTheme = legacyPresetId === "custom";

  if (isCustomTheme && isRecord(candidate.customThemeColors)) {
    const legacyTheme = createFoliaStageTheme("自定义主题");
    legacyTheme.dark = {
      accentColor:
        typeof candidate.customThemeColors.accentColor === "string"
          ? candidate.customThemeColors.accentColor
          : legacyTheme.dark.accentColor,
      backgroundColor:
        typeof candidate.customThemeColors.backgroundColor === "string"
          ? candidate.customThemeColors.backgroundColor
          : legacyTheme.dark.backgroundColor,
      primaryColor:
        typeof candidate.customThemeColors.primaryColor === "string"
          ? candidate.customThemeColors.primaryColor
          : legacyTheme.dark.primaryColor,
      secondaryColor:
        typeof candidate.customThemeColors.secondaryColor === "string"
          ? candidate.customThemeColors.secondaryColor
          : legacyTheme.dark.secondaryColor,
    };
    themes.push(legacyTheme);
    return { ...candidate, themeId: legacyTheme.id, themeVariant: "dark", themes };
  }

  const themeId =
    legacyPresetId === "midnight" || legacyPresetId === "snow" ? "monochrome" : legacyPresetId;
  const theme = getFoliaStageTheme(themes, themeId);
  return {
    ...candidate,
    themeId: theme.id,
    themeVariant: legacyPresetId === "snow" ? "light" : "dark",
    themes,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
