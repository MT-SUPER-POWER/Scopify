import {
  colorWithAlpha,
  mixColors,
  parseColorChannels,
} from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import type { TemperaTuning, Theme } from "@/components/lyrics/folia/src/types";
import type { WenflashFlowStyle } from "./wenflashTypes";

export interface TemperaPalette {
  paper: string;
  ink: string;
  blockA: string;
  blockB: string;
  blockC: string;
  accent: string;
  line: string;
  shadow: string;
  tone1: string;
  tone2: string;
  tone3: string;
  tone4: string;
  gradient: string[] | null;
  textGradient: string[] | null;
}

export const TEMPERA_TONE_STOPS = [0.12, 0.3, 0.52, 0.72] as const;

const luminanceOf = (color: string) => {
  const channels = parseColorChannels(color);
  if (!channels) return 128;
  return channels.r * 0.2126 + channels.g * 0.7152 + channels.b * 0.0722;
};

const toGray = (color: string, fallback: string) => {
  const channels = parseColorChannels(color);
  if (!channels) return fallback;
  const luminance = Math.round(channels.r * 0.2126 + channels.g * 0.7152 + channels.b * 0.0722);
  return `rgb(${luminance}, ${luminance}, ${luminance})`;
};

const grayLevel = (color: string) => parseColorChannels(color)?.r ?? 128;

const MIN_INK_CONTRAST = 96;

export const ensureInkContrast = (paper: string, ink: string) => {
  if (Math.abs(luminanceOf(ink) - luminanceOf(paper)) >= MIN_INK_CONTRAST) return ink;
  const target = luminanceOf(paper) < 128 ? "#f4f4f2" : "#141414";
  const tinted = mixColors(target, ink, 0.14);
  return Math.abs(luminanceOf(tinted) - luminanceOf(paper)) >= MIN_INK_CONTRAST ? tinted : target;
};

const matchLuminance = (color: string, target: string) => {
  const channels = parseColorChannels(color);
  if (!channels) return target;
  const current = luminanceOf(color);
  const wanted = luminanceOf(target);
  if (current <= 0.5) return target;
  const gain = wanted / current;
  const scaled = {
    r: Math.round(Math.min(255, channels.r * gain)),
    g: Math.round(Math.min(255, channels.g * gain)),
    b: Math.round(Math.min(255, channels.b * gain)),
  };
  if (Math.abs(luminanceOf(`rgb(${scaled.r}, ${scaled.g}, ${scaled.b})`) - wanted) > 1.5) {
    return target;
  }
  return `rgb(${scaled.r}, ${scaled.g}, ${scaled.b})`;
};

const buildToneLadder = (paper: string, ink: string, tintA?: string, tintB?: string) => {
  const step = (index: number, tint?: string) => {
    const base = mixColors(paper, ink, TEMPERA_TONE_STOPS[index]!);
    return tint ? matchLuminance(mixColors(base, tint, 0.3), base) : base;
  };
  return {
    tone1: step(0, tintA),
    tone2: step(1, tintB),
    tone3: step(2, tintA),
    tone4: step(3),
  };
};

const buildGradientRamp = (paper: string, ink: string, sources: string[]) => {
  const usable = sources.map((color) => color.trim()).filter(Boolean);
  const ranked = [...usable].sort((a, b) => luminanceOf(a) - luminanceOf(b));
  const towardInk = luminanceOf(ink) < luminanceOf(paper);
  const ordered = towardInk ? ranked.reverse() : ranked;
  return TEMPERA_TONE_STOPS.map((stop, index) => {
    const rung = mixColors(paper, ink, stop);
    const hue = ordered[index % Math.max(ordered.length, 1)];
    return hue ? matchLuminance(mixColors(rung, hue, 0.78), rung) : rung;
  });
};

const enforceReadable = (paper: string, color: string) => {
  const paperLuminance = luminanceOf(paper);
  if (Math.abs(luminanceOf(color) - paperLuminance) >= 88) return color;
  const away = paperLuminance < 128 ? "#ffffff" : "#101010";
  for (let step = 1; step <= 5; step += 1) {
    const pushed = mixColors(color, away, step * 0.16);
    if (Math.abs(luminanceOf(pushed) - paperLuminance) >= 88) return pushed;
  }
  return mixColors(color, away, 0.8);
};

const THEME_HUE_MIX = 0.32;

const blendCoverWithTheme = (cover: string[], themeHues: string[]) =>
  cover
    .slice(0, 4)
    .map((color, index) => mixColors(color, themeHues[index % themeHues.length]!, THEME_HUE_MIX));

const buildTextGradient = (paper: string, sources: string[]) => {
  const usable = sources.map((color) => color.trim()).filter(Boolean);
  if (usable.length === 0) return null;
  return Array.from({ length: 4 }, (_, index) =>
    enforceReadable(paper, usable[index % usable.length]!),
  );
};

export const resolveTemperaPalette = (
  theme: Theme,
  tuning: Pick<TemperaTuning, "colorMode">,
  coverColors: string[] = [],
): TemperaPalette => {
  if (tuning.colorMode === "mono") {
    const paper = toGray(theme.backgroundColor, "#111111");
    let ink = toGray(theme.primaryColor, "#f5f5f5");
    if (Math.abs(grayLevel(ink) - grayLevel(paper)) < 96) {
      ink = grayLevel(paper) < 128 ? "#f2f2f2" : "#141414";
    }
    return {
      paper,
      ink,
      blockA: mixColors(paper, ink, 0.08),
      blockB: mixColors(paper, ink, 0.18),
      blockC: mixColors(paper, ink, 0.34),
      accent: mixColors(paper, ink, 0.85),
      line: colorWithAlpha(mixColors(paper, ink, 0.55), 0.55),
      shadow: colorWithAlpha(mixColors(paper, ink, 0.75), 0.35),
      ...buildToneLadder(paper, ink),
      gradient: null,
      textGradient: null,
    };
  }
  const paper = theme.backgroundColor;
  const ink = ensureInkContrast(paper, theme.primaryColor);
  if (tuning.colorMode === "gradient") {
    const themeHues = [theme.accentColor, theme.secondaryColor, theme.primaryColor, ink];
    const hues = coverColors.length >= 2 ? blendCoverWithTheme(coverColors, themeHues) : themeHues;
    const ramp = buildGradientRamp(paper, ink, hues);
    return {
      paper,
      ink,
      blockA: ramp[0]!,
      blockB: ramp[1]!,
      blockC: ramp[2]!,
      accent: theme.accentColor,
      line: colorWithAlpha(mixColors(paper, ink, 0.6), 0.5),
      shadow: colorWithAlpha(mixColors(paper, ink, 0.8), 0.32),
      tone1: ramp[0]!,
      tone2: ramp[1]!,
      tone3: ramp[2]!,
      tone4: ramp[3]!,
      gradient: ramp,
      textGradient: buildTextGradient(paper, hues),
    };
  }
  return {
    paper,
    ink,
    blockA: mixColors(paper, theme.accentColor, 0.55),
    blockB: mixColors(paper, theme.secondaryColor, 0.6),
    blockC: mixColors(paper, ink, 0.78),
    accent: theme.accentColor,
    line: colorWithAlpha(mixColors(paper, ink, 0.6), 0.5),
    shadow: colorWithAlpha(mixColors(paper, ink, 0.8), 0.32),
    ...buildToneLadder(paper, ink, theme.accentColor, theme.secondaryColor),
    gradient: null,
    textGradient: null,
  };
};

export const repaintTemperaTones = (
  palette: TemperaPalette,
  tintA?: string,
  tintB?: string,
): TemperaPalette => {
  const ladderInk = ensureInkContrast(palette.paper, palette.ink);
  const ladder = buildToneLadder(palette.paper, ladderInk, tintA, tintB);
  palette.tone1 = ladder.tone1;
  palette.tone2 = ladder.tone2;
  palette.tone3 = ladder.tone3;
  palette.tone4 = ladder.tone4;
  palette.line = colorWithAlpha(mixColors(palette.paper, ladderInk, 0.6), 0.5);
  palette.shadow = colorWithAlpha(mixColors(palette.paper, ladderInk, 0.8), 0.32);
  return palette;
};

export function applyFlowPalette(
  palette: TemperaPalette,
  settings: WenflashFlowStyle,
  cover: string[],
  seed: number,
) {
  const fallback = ["#7c8fff", "#ee729d", "#65d7bf", "#ffc577"];
  const base = cover.length >= 2 ? cover : fallback;
  const rotated = Array.from({ length: 4 }, (_, i) => base[(i + (seed >>> 0)) % base.length]!);
  const tint = (hex: string, amount: number) =>
    /^#[0-9a-f]{6}$/i.test(hex)
      ? "#" +
        [1, 3, 5]
          .map((i) =>
            Math.max(
              0,
              Math.min(
                255,
                Math.round(
                  amount < 0
                    ? parseInt(hex.slice(i, i + 2), 16) * (1 + amount)
                    : parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + 255 * amount,
                ),
              ),
            )
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
      : hex;
  let backgroundColors: string[] | null = null;
  if (settings.background !== "original") {
    backgroundColors =
      settings.background === "custom"
        ? [settings.paper, settings.accent, settings.paper, settings.accent]
        : settings.background === "lyrics"
          ? rotated
          : base;
    const colors = backgroundColors;
    palette.paper = settings.background === "custom" ? settings.paper : tint(colors[0]!, -0.78);
    palette.blockA = colors[0]!;
    palette.blockB = colors[1 % colors.length]!;
    palette.blockC = colors[2 % colors.length]!;
    palette.accent = colors[1 % colors.length]!;
    palette.gradient = null;
  }
  if (settings.text !== "original") {
    const colors =
      settings.text === "custom"
        ? [settings.ink, settings.ink]
        : settings.text === "lyrics"
          ? rotated
          : base;
    palette.ink = settings.text === "custom" ? settings.ink : tint(colors[0]!, 0.6);
    palette.textGradient = colors.map((c) => (settings.text === "custom" ? c : tint(c, 0.6)));
  }
  if (backgroundColors) {
    if (settings.text !== "custom") palette.ink = ensureInkContrast(palette.paper, palette.ink);
    const tintA = settings.background === "custom" ? undefined : backgroundColors[1];
    const tintB =
      settings.background === "custom" ? undefined : backgroundColors[2 % backgroundColors.length];
    repaintTemperaTones(palette, tintA, tintB);
  }
}
