import { createSonnetLensFilter } from "@/components/lyrics/folia/src/components/visualizer/sonnet/sonnetLensFilter";
import { createSonnetPrintFilters } from "@/components/lyrics/folia/src/components/visualizer/sonnet/sonnetPrintFilters";
import type { WenflashRuntimeTuning } from "./wenflashTypes";

type PixiModule = typeof import("pixi.js");
type TemperaResolutionTuning = Pick<WenflashRuntimeTuning, "postProcessTextureCompression">;

export const resolveTemperaPassResolution = (
  tuning: TemperaResolutionTuning,
  renderResolution: number,
): number | "inherit" =>
  tuning.postProcessTextureCompression ? compressedPassResolution(renderResolution) : "inherit";

const compressedPassResolution = (renderResolution: number) => Math.min(1, renderResolution);

export const resolveTemperaTransitionBlurResolution = (
  tuning: TemperaResolutionTuning,
  renderResolution: number,
) =>
  (tuning.postProcessTextureCompression
    ? compressedPassResolution(renderResolution)
    : renderResolution) * 0.5;

export interface TemperaSceneFilterTarget {
  container: import("pixi.js").Container;
  baseFilters: import("pixi.js").Filter[];
  transitionBlurFilter: import("pixi.js").BlurFilter | null;
  transitionBlurAttached: boolean;
}

const BLUR_ACTIVE_STRENGTH = 0.01;

export const setTemperaTransitionBlur = (scene: TemperaSceneFilterTarget, strength: number) => {
  const filter = scene.transitionBlurFilter;
  if (!filter) return;
  const active = strength > BLUR_ACTIVE_STRENGTH;
  if (active) filter.strength = strength;
  if (active === scene.transitionBlurAttached) return;
  scene.transitionBlurAttached = active;
  scene.container.filters = active ? [...scene.baseFilters, filter] : scene.baseFilters;
};

/**
 * Screen-space Sonnet post-process chain for Wenflash (`lensDistortion`, `grain`,
 * `contrast`, `rgbShift`, `vignette`), built identically to Scopify's `sonnetPostProcess.ts`.
 */
export const createWenflashPrintFilters = (
  pixi: PixiModule,
  tuning: WenflashRuntimeTuning,
  seed: number,
  renderResolution: number,
): import("pixi.js").Filter[] => {
  const filters: import("pixi.js").Filter[] = [];
  const distortion = tuning.postProcessLensDistortion;
  const noise = tuning.postProcessGrain * 0.35;
  const contrast = tuning.postProcessContrast * 0.5;
  const rgbShift = tuning.postProcessRgbShift;
  const vignette = tuning.postProcessVignette;

  if (distortion > 0) {
    filters.push(createSonnetLensFilter(pixi, { distortion, dispersion: 0 }));
  }
  if (noise > 0) {
    filters.push(
      new pixi.NoiseFilter({
        noise,
        seed: (seed % 10_000) / 10_000,
        antialias: "on",
      }),
    );
  }
  if (contrast > 0) {
    const colorMatrix = new pixi.ColorMatrixFilter();
    colorMatrix.contrast(contrast, false);
    colorMatrix.antialias = "on";
    filters.push(colorMatrix);
  }
  filters.push(
    ...createSonnetPrintFilters(pixi, {
      rgbShift,
      halftone: 0,
      vignette,
    }),
  );

  const resolution = resolveTemperaPassResolution(tuning, renderResolution);
  for (const filter of filters) {
    filter.resolution = resolution;
  }
  return filters;
};
