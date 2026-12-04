/*
 * Adapted from Zilux2 (https://github.com/KaFuuChino2006/Zilux2, MIT License).
 * Continuous camera silk-field lyric visualizer ("长镜流诗" / Poem).
 */
import { parseColorChannels } from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import { poemActiveIndex, poemCamera, poemClamp, poemEase } from "@/lib/lyrics/zilux/poemMotion";
import { DEFAULT_POEM_TUNING, resolvePoemSceneStyle } from "@/lib/lyrics/zilux/poemTuning";
import type {
  PoemRgb,
  PoemSceneHandle,
  PoemSceneOptions,
  PoemSceneStyle,
} from "@/types/lyrics/zilux/poem";
import type { ZiluxSongInput } from "@/types/lyrics/zilux/song";

interface Span {
  end: number;
  start: number;
  width: number;
  x: number;
}

interface Row {
  spans: Span[];
  text: string;
  width: number;
  y: number;
}

interface Layout {
  family: string;
  font: number;
  height: number;
  rows: Row[];
  translations: string[];
}

interface LineHitBox {
  h: number;
  timeMs: number;
  w: number;
  x: number;
  y: number;
}

const colorRgba = (c: PoemRgb, alpha = 1) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`;

const mixRgb = (a: PoemRgb, b: PoemRgb, t: number): PoemRgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const DEFAULT_FALLBACK_STYLE: PoemSceneStyle = resolvePoemSceneStyle(DEFAULT_POEM_TUNING, {
  isDaylight: false,
  theme: {
    name: "monochrome",
    backgroundColor: "#080e19",
    primaryColor: "#fff7e9",
    accentColor: "#649bac",
    secondaryColor: "#8896aa",
    fontStyle: "sans",
    animationIntensity: "normal",
  },
});

export function createPoemScene(options: PoemSceneOptions = {}): PoemSceneHandle {
  let cfg: PoemSceneStyle = { ...DEFAULT_FALLBACK_STYLE, ...options.style };
  let onSeekHandler = options.onSeek;

  const root = document.createElement("div");
  root.className = "zl-poem-scene";
  root.style.cssText = "position:absolute;inset:0;overflow:hidden;";

  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", options.defaultTitle ?? "Poem");
  canvas.style.cssText = "display:block;width:100%;height:100%;";
  root.append(canvas);

  const context = canvas.getContext("2d", { alpha: true });
  const silk = document.createElement("canvas");
  silk.width = 640;
  silk.height = 360;
  const field = silk.getContext("2d", { alpha: true });

  let song: ZiluxSongInput | null = null;
  let starts: number[] = [];
  const layouts = new Map<number, Layout>();
  let hitBoxes: LineHitBox[] = [];
  let width = 0;
  let height = 0;
  let ratio = 1;
  let disposed = false;
  let painted = false;

  let palette: [PoemRgb, PoemRgb, PoemRgb] = cfg.palette;
  let paletteFrom: [PoemRgb, PoemRgb, PoemRgb] = cfg.palette;
  let paletteTo: [PoemRgb, PoemRgb, PoemRgb] = cfg.palette;
  let paletteAt = -Infinity;
  let paletteSettled = true;
  let lastPosition = 0;
  let lastAmbience = 0;
  let lastLabel = "";
  let dirty = true;

  const reduced =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function resize() {
    const bounds = root.getBoundingClientRect();
    const w = bounds.width || root.clientWidth || 1200;
    const h = bounds.height || root.clientHeight || 800;
    const nextRatio = Math.min(2, window.devicePixelRatio || 1);
    if (w === width && h === height && ratio === nextRatio) return;
    width = w;
    height = h;
    ratio = nextRatio;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    layouts.clear();
    dirty = true;
  }

  function layout(index: number): Layout {
    const existing = layouts.get(index);
    if (existing) return existing;
    const line = song?.lines[index];
    const maxWidth = width * 0.76;
    const lineFamily = cfg.fontFamilyStack;
    if (!line) {
      const empty: Layout = {
        rows: [],
        translations: [],
        font: 18,
        height: 0,
        family: lineFamily,
      };
      layouts.set(index, empty);
      return empty;
    }
    let font = Math.max(18, Math.min(56, width * 0.047, height * 0.078)) * cfg.fontScale;

    const timed =
      line.words.length > 0 &&
      line.words
        .map((w) => `${w.spaceBefore ? " " : ""}${w.text}`)
        .join("")
        .replace(/\s/g, "") === line.text.replace(/\s/g, "");
    const parts = timed
      ? line.words.map((w) => ({
          text: `${w.spaceBefore ? " " : ""}${w.text}`,
          start: w.startMs,
          end: w.endMs,
        }))
      : [
          {
            text: line.text,
            start: line.timeMs,
            end: line.timeMs + Math.max(1, line.durationMs),
          },
        ];

    const glyphs = parts.flatMap((part) => {
      const chars = Array.from(part.text);
      const count = Math.max(1, chars.length);
      return chars.map((text, i) => ({
        text,
        start: part.start + ((part.end - part.start) * i) / count,
        end: part.start + ((part.end - part.start) * (i + 1)) / count,
      }));
    });

    let rows: Row[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      if (context) context.font = `${cfg.fontWeight} ${font}px ${lineFamily}`;
      rows = [{ text: "", y: 0, width: 0, spans: [] }];
      for (let glyphIndex = 0; glyphIndex < glyphs.length; glyphIndex += 1) {
        const glyph = glyphs[glyphIndex];
        if (!glyph) continue;
        let row = rows[rows.length - 1];
        if (!row) {
          row = { text: "", y: 0, width: 0, spans: [] };
          rows.push(row);
        }
        const measureText = (t: string) =>
          context ? context.measureText(t).width : t.length * font * 0.55;
        let nextWidth = measureText(row.text + glyph.text);
        let wordWidth = 0;
        const prevGlyph = glyphIndex > 0 ? glyphs[glyphIndex - 1] : undefined;
        if (/[a-z0-9]/i.test(glyph.text) && (!prevGlyph || !/[a-z0-9']/i.test(prevGlyph.text))) {
          let word = glyph.text;
          for (let j = glyphIndex + 1; j < glyphs.length; j += 1) {
            const lookahead = glyphs[j];
            if (!lookahead || !/[a-z0-9']/i.test(lookahead.text)) break;
            word += lookahead.text;
          }
          wordWidth = measureText(word);
        }
        if (
          row.text &&
          (nextWidth > maxWidth || (wordWidth <= maxWidth && row.width + wordWidth > maxWidth))
        ) {
          row = { text: "", y: rows.length * font * 1.36, width: 0, spans: [] };
          rows.push(row);
          nextWidth = measureText(glyph.text);
        }
        row.spans.push({
          start: glyph.start,
          end: glyph.end,
          x: row.width,
          width: nextWidth - row.width,
        });
        row.text += glyph.text;
        row.width = nextWidth;
      }
      if (rows.length * font * 1.36 < height * 0.34 || font <= 14) break;
      font = Math.max(14, font * 0.82);
    }

    const translations: string[] = [];
    const trFontSize = Math.max(12, font * 0.34);
    if (context) context.font = `400 ${trFontSize}px ${lineFamily}`;
    for (const char of Array.from(line.translation || "")) {
      if (!translations.length) translations.push("");
      const n = translations.length - 1;
      const current = translations[n] ?? "";
      const nextW = context
        ? context.measureText(current + char).width
        : (current.length + 1) * trFontSize * 0.6;
      if (nextW > maxWidth) translations.push(char);
      else translations[n] = current + char;
    }

    const result = {
      rows,
      translations,
      font,
      height: rows.length * font * 1.36,
      family: lineFamily,
    };
    layouts.set(index, result);
    return result;
  }

  function background(time: number, camera: number, now: number) {
    if (!context || !field) return;
    if (cfg.transparentBackground && cfg.silkIntensity <= 0.01) {
      context.clearRect(0, 0, width, height);
      return;
    }

    const staticMotion = Boolean(reduced?.matches) || cfg.staticMode;
    const t = staticMotion ? 0 : time / 1000;
    const blend = staticMotion || paletteAt === -Infinity ? 1 : poemEase((now - paletteAt) / 2400);
    if (blend >= 1) paletteSettled = true;
    palette = [
      mixRgb(paletteFrom[0], paletteTo[0], blend),
      mixRgb(paletteFrom[1], paletteTo[1], blend),
      mixRgb(paletteFrom[2], paletteTo[2], blend),
    ];

    if (cfg.transparentBackground) {
      field.clearRect(0, 0, 640, 360);
    } else {
      field.fillStyle = cfg.backdropColor;
      field.fillRect(0, 0, 640, 360);
    }

    const silkAlpha = Math.max(0, cfg.silkIntensity);
    if (silkAlpha > 0.01) {
      for (let layer = 0; layer < 3; layer += 1) {
        const layerColor = palette[layer] ?? { r: 238, g: 242, b: 250 };
        const x = 320 + Math.sin(t * 0.07 + layer * 2.1) * 230;
        const y = 170 + Math.cos(t * 0.09 + layer) * 115;
        const glow = field.createRadialGradient(x, y, 0, x, y, 370);
        glow.addColorStop(0, colorRgba(layerColor, 0.24 * silkAlpha));
        glow.addColorStop(1, colorRgba(layerColor, 0));
        field.fillStyle = glow;
        field.fillRect(0, 0, 640, 360);
      }

      for (let layer = 0; layer < 3; layer += 1) {
        const layerColor = palette[layer] ?? { r: 238, g: 242, b: 250 };
        for (let strip = 0; strip < 22; strip += 1) {
          const band = strip / 22;
          const drift = staticMotion ? 0 : Math.sin(camera * 0.24) * 12;
          const base = 80 + layer * 88 + (band - 0.5) * 92 + drift;
          const wave = Math.sin(t * 0.13 + layer * 1.8) * 65;
          field.beginPath();
          field.moveTo(-50, base + wave);
          field.bezierCurveTo(
            130,
            base - 115 + Math.sin(t * 0.1 + layer) * 45,
            390,
            base + 120 + wave,
            690,
            base - 65,
          );
          field.lineTo(690, base - 60);
          field.bezierCurveTo(
            390,
            base + 125 + wave,
            130,
            base - 110 + Math.sin(t * 0.1 + layer) * 45,
            -50,
            base + wave + 5,
          );
          field.closePath();
          field.fillStyle = colorRgba(
            layerColor,
            Math.pow(Math.sin(band * Math.PI), 3) * 0.11 * silkAlpha,
          );
          field.fill();
        }
      }
    }

    if (!cfg.transparentBackground) {
      const shade = field.createRadialGradient(320, 170, 30, 320, 170, 365);
      shade.addColorStop(0, colorRgba(cfg.shadeRgb, cfg.shadeInnerAlpha));
      shade.addColorStop(1, colorRgba(cfg.shadeRgb, cfg.shadeOuterAlpha));
      field.fillStyle = shade;
      field.fillRect(0, 0, 640, 360);
    }

    context.clearRect(0, 0, width, height);
    context.drawImage(silk, 0, 0, width, height);
  }

  function update(positionMs: number, ambienceMs = positionMs) {
    if (disposed || !context) return;
    resize();
    const nextPosition = Number.isFinite(positionMs) ? positionMs : 0;
    const nextAmbience = Number.isFinite(ambienceMs) ? ambienceMs : 0;
    if (
      !dirty &&
      nextPosition === lastPosition &&
      nextAmbience === lastAmbience &&
      paletteSettled
    ) {
      return;
    }
    lastPosition = nextPosition;
    lastAmbience = nextAmbience;
    dirty = false;
    if (width < 1 || height < 1) return;

    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const time = lastPosition + (song?.lyricOffsetMs || 0);
    const camera = poemCamera(starts, time);
    const active = poemActiveIndex(starts, time);
    background(lastAmbience, camera, performance.now());
    hitBoxes = [];

    if (!cfg.showText) {
      if (!painted) {
        painted = true;
        options.onPainted?.();
      }
      return;
    }

    const label = song?.lines[active]?.text || song?.title || options.defaultTitle || "Poem";
    if (label !== lastLabel) {
      canvas.setAttribute("aria-label", label);
      lastLabel = label;
    }

    const firstStart = starts[0];
    const entrance =
      cfg.isPreviewMode || cfg.staticMode
        ? 1
        : firstStart !== undefined
          ? poemEase((time - firstStart + 1800) / 1400)
          : 0;

    if (!song || !starts.length || entrance < 1) {
      context.save();
      context.globalAlpha = 1 - entrance;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = cfg.titleColor;
      context.font = `${cfg.fontWeight} ${Math.max(22, Math.min(44, width * 0.055)) * cfg.fontScale}px ${cfg.fontFamilyStack}`;
      context.fillText(
        song?.title || options.defaultTitle || "Poem",
        width / 2,
        height * 0.46,
        width * 0.8,
      );
      context.font = `400 ${Math.max(12, Math.min(17, width * 0.022)) * cfg.fontScale}px ${cfg.fontFamilyStack}`;
      context.fillStyle = cfg.subtitleColor;
      context.fillText(
        song?.artist || options.waitingText || "Waiting for music...",
        width / 2,
        height * 0.46 + 46,
        width * 0.8,
      );
      context.restore();
      if (!song || !starts.length || entrance === 0) {
        if (!painted) {
          painted = true;
          options.onPainted?.();
        }
        return;
      }
    }

    const staticMotion = Boolean(reduced?.matches) || cfg.staticMode;
    const center = Math.round(camera);
    for (const index of layouts.keys()) {
      if (Math.abs(index - center) > 5) layouts.delete(index);
    }

    const glowRgb = parseColorChannels(cfg.litColor);
    const glowCss = glowRgb ? `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0.48)` : cfg.litColor;

    for (
      let index = Math.max(0, center - 3);
      index <= Math.min(starts.length - 1, center + 3);
      index += 1
    ) {
      const distance = index - camera;
      const focus = Math.exp(-distance * distance * 2.6);
      const item = layout(index);
      const { font } = item;
      const scale = 0.82 + 0.18 * focus;
      const x =
        width / 2 +
        (staticMotion
          ? 0
          : (Math.sin(index * 0.67) - Math.sin(camera * 0.67)) * width * 0.055 * cfg.arcStrength);
      const y = height * 0.46 + distance * height * 0.4 * cfg.lineSpacing;
      const edgeFade =
        poemEase((y - height * 0.08) / (height * 0.14)) *
        poemEase((height * 0.94 - y) / (height * 0.14));
      const alpha = entrance * Math.exp(-Math.abs(distance) * 1.35) * edgeFade;
      if (alpha < 0.001) continue;

      let maxRowW = 0;
      context.save();
      context.translate(x, y);
      context.scale(scale, scale);
      context.globalAlpha = alpha;
      context.font = `${cfg.fontWeight} ${font}px ${item.family}`;
      context.textAlign = "left";
      context.textBaseline = "middle";

      for (const row of item.rows) {
        if (row.width > maxRowW) maxRowW = row.width;
        const left = -row.width / 2;
        const top = row.y - (item.height - font * 1.36) / 2;
        context.fillStyle = cfg.unlitColor;
        context.fillText(row.text, left, top);

        context.save();
        context.beginPath();
        for (const span of row.spans) {
          const progress = poemClamp((time - span.start) / Math.max(1, span.end - span.start));
          if (progress <= 0) continue;
          context.rect(left + span.x - 0.5, top - font, span.width * progress + 0.5, font * 2);
        }
        context.clip();
        if (cfg.glow > 0.01 && focus > 0.25) {
          context.shadowColor = glowCss;
          context.shadowBlur = font * 0.32 * cfg.glow * focus;
        }
        context.fillStyle = cfg.litColor;
        context.fillText(row.text, left, top);
        context.restore();
      }

      if (item.translations.length > 0) {
        context.globalAlpha = alpha * (0.35 + focus * 0.65);
        context.textAlign = "center";
        context.fillStyle = cfg.subtitleColor;
        const trFont = Math.max(12, font * 0.34);
        item.translations.forEach((text, i) => {
          context.font = `400 ${trFont}px ${item.family}`;
          context.fillText(text, 0, item.height / 2 + font * 0.5 + i * Math.max(17, font * 0.48));
        });
      }
      context.restore();

      const lineTimeMs = song.lines[index]?.timeMs;
      if (onSeekHandler && maxRowW > 0 && lineTimeMs !== undefined) {
        const bw = maxRowW * scale + 24;
        const bh = item.height * scale + 18;
        hitBoxes.push({
          timeMs: lineTimeMs,
          x: x - bw / 2,
          y: y - bh / 2,
          w: bw,
          h: bh,
        });
      }
    }

    if (!painted) {
      painted = true;
      options.onPainted?.();
    }
  }

  const handleCanvasClick = (event: MouseEvent): void => {
    if (!onSeekHandler || hitBoxes.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const cx = event.clientX - rect.left;
    const cy = event.clientY - rect.top;
    for (const box of hitBoxes) {
      if (cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h) {
        event.stopPropagation();
        onSeekHandler(box.timeMs / 1000);
        return;
      }
    }
  };
  canvas.addEventListener("click", handleCanvasClick);

  const observer = new ResizeObserver(() => update(lastPosition, lastAmbience));
  observer.observe(root);

  const fontsReady = () => {
    layouts.clear();
    dirty = true;
    update(lastPosition, lastAmbience);
  };
  const motionChanged = () => {
    dirty = true;
    update(lastPosition, lastAmbience);
  };
  reduced?.addEventListener("change", motionChanged);
  document.fonts?.addEventListener("loadingdone", fontsReady);

  return {
    root,
    update,
    resize,
    isAnimating(): boolean {
      return !disposed && !cfg.staticMode && !reduced?.matches && !paletteSettled;
    },
    setOnSeek(handler) {
      onSeekHandler = handler;
      canvas.style.cursor = handler ? "pointer" : "";
    },
    setStyle(next: Partial<PoemSceneStyle>) {
      if (disposed) return;
      const prevPalette = cfg.palette;
      const prevFont = `${cfg.fontFamilyStack}|${cfg.fontScale}|${cfg.fontWeight}`;
      cfg = { ...cfg, ...next };
      const nextFont = `${cfg.fontFamilyStack}|${cfg.fontScale}|${cfg.fontWeight}`;
      if (prevFont !== nextFont) {
        layouts.clear();
      }
      if (JSON.stringify(prevPalette) !== JSON.stringify(cfg.palette)) {
        if (cfg.staticMode || reduced?.matches) {
          palette = cfg.palette;
          paletteFrom = cfg.palette;
          paletteTo = cfg.palette;
          paletteAt = -Infinity;
          paletteSettled = true;
        } else {
          paletteFrom = [
            [...palette[0]] as PoemRgb,
            [...palette[1]] as PoemRgb,
            [...palette[2]] as PoemRgb,
          ];
          paletteTo = cfg.palette;
          paletteAt = performance.now();
          paletteSettled = false;
        }
      }
      dirty = true;
      update(lastPosition, lastAmbience);
    },
    setSong(input: ZiluxSongInput | null) {
      if (disposed) return;
      const merged: ZiluxSongInput["lines"][number][] = [];
      for (const line of [...(input?.lines ?? [])]
        .filter((l) => l.text.trim() && Number.isFinite(l.timeMs))
        .sort((a, b) => a.timeMs - b.timeMs)) {
        const previous = merged.at(-1);
        if (previous?.timeMs === line.timeMs) {
          merged[merged.length - 1] = {
            ...previous,
            text: `${previous.text} ${line.text}`,
            translation: [previous.translation, line.translation].filter(Boolean).join(" / "),
            durationMs: Math.max(previous.durationMs, line.durationMs),
            words: [...previous.words, ...line.words],
          };
        } else {
          merged.push(line);
        }
      }
      song = input ? { ...input, lines: merged } : null;
      starts = song?.lines.map((line) => line.timeMs) ?? [];
      layouts.clear();
      dirty = true;
      update(lastPosition, lastAmbience);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener("click", handleCanvasClick);
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fontsReady);
      reduced?.removeEventListener("change", motionChanged);
      layouts.clear();
      canvas.width = canvas.height = 1;
      root.remove();
    },
  };
}
