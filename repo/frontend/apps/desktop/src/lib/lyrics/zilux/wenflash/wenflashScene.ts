import { DEFAULT_TEMPERA_TUNING, type Line, type Theme } from "@/components/lyrics/folia/src/types";
import { extractCoverColorsFromUrl } from "@/lib/lyrics/zilux/coverColors";
import { extractZiluxKeywords } from "@/lib/lyrics/zilux/keywords";
import type { ZiluxSongInput } from "@/types/lyrics/zilux/song";
import type {
  WenflashSceneHandle,
  WenflashSceneOptions,
  WenflashTuning,
} from "@/types/lyrics/zilux/wenflash";
import {
  DEFAULT_WENFLASH_TUNING,
  normalizeWenflashTuning,
  wenflashArrangement,
  wenflashLayout,
  wenflashPhraseSize,
  wenflashRenderFps,
  wenflashStructureSignature,
  withWenflashConfig,
} from "./wenflashConfig";
import { applyFlowMotion } from "./wenflashMotion";
import { compileTemperaProgram } from "./wenflashProgram";
import { WenflashPixiRuntime } from "./wenflashRuntime";
import type { TemperaSongContext } from "@/types/lyrics/zilux/wenflashRuntime";
import type {
  WenflashFlowStyle,
  WenflashRuntimeTuning,
} from "@/types/lyrics/zilux/wenflashProgram";

const DEFAULT_FALLBACK_THEME: Theme = {
  name: "wenflash",
  backgroundColor: "#000000",
  primaryColor: "#e8f1f6",
  accentColor: "#5fd6c9",
  secondaryColor: "#7c8fff",
  fontStyle: "sans",
  animationIntensity: "normal",
};

const CREDIT_LINE =
  /^\s*(作词|作曲|编曲|词|曲|制作人|出品|监制|录音|混音|母带|吉他|贝斯|鼓|和声|弦乐|统筹|企划|发行|OP|SP|Lyrics?|Music|Arrang\w*|Producer|Mixed|Mastered)\s*[:：]/i;

const songSignature = (input: ZiluxSongInput | null): string => {
  if (!input) return "";
  return JSON.stringify([
    input.trackKey,
    input.coverUrl ?? "",
    input.lyricOffsetMs ?? 0,
    input.lines,
  ]);
};

const themeSignature = (value: Theme): string =>
  [
    value.backgroundColor,
    value.primaryColor,
    value.accentColor,
    value.secondaryColor,
    value.fontStyle,
    value.fontFamily ?? "",
    value.fontFamilyStack?.join(",") ?? "",
    value.fontWeight ?? "",
    value.animationIntensity,
    (value.wordColors ?? []).map((word) => `${word.word}:${word.color}`).join(","),
  ].join("|");

const buildFlowStyle = (cfg: WenflashTuning): WenflashFlowStyle => {
  const layout = withWenflashConfig(cfg, 0, () => wenflashLayout());
  return {
    background: "cover",
    text: "cover",
    paper: "#05080f",
    ink: "#e8f1f6",
    accent: "#5fd6c9",
    motion: "horizontal",
    intensity: 1.82,
    inversion: false,
    horizontalDirection: "right",
    verticalDirection: "random",
    rotationDirection: "random",
    diagonalDirection: "random",
    rotationZoom: "random",
    sizeScale: 1.12,
    fontWeight: 700,
    glyphMotion: 0.82,
    glyphSettleStretch: 1.32,
    wholeLineLyrics: layout === "whole",
    showBlocks: false,
    showDecor: false,
    showCornerMarks: false,
    enableTransitions: false,
    textureResolution: 1.5,
    postProcessTextureCompression: false,
    postProcessGrain: cfg.grain,
    postProcessContrast: cfg.contrast,
    postProcessRgbShift: cfg.rgbShift,
    postProcessVignette: cfg.vignette,
    postProcessLensDistortion: cfg.lensDistortion,
  };
};

const buildRuntimeTuning = (flowStyle: WenflashFlowStyle): WenflashRuntimeTuning => ({
  ...DEFAULT_TEMPERA_TUNING,
  ...flowStyle,
  textInversion: false,
  cameraIntensity: flowStyle.intensity,
  postProcessEnabled: true,
});

const nextRunSeed = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    return String(crypto.getRandomValues(new Uint32Array(1))[0]);
  }
  return String(Math.floor(Math.random() * 4294967296));
};

/**
 * 创建文闪 PixiJS 歌词舞台实例
 * @param options - 舞台回调与初始渲染参数
 * @returns 舞台控制句柄
 */
export function createWenflashScene(options: WenflashSceneOptions = {}): WenflashSceneHandle {
  const root = document.createElement("div");
  root.className = "zl-flow-scene";
  root.style.cssText = "position:absolute;inset:0;overflow:hidden";

  let cfg: WenflashTuning = normalizeWenflashTuning({
    ...DEFAULT_WENFLASH_TUNING,
    ...options.tuning,
  });
  let tuningInput: WenflashTuning | undefined;
  let structureKey = wenflashStructureSignature(cfg);
  let lyricsFontScale = options.lyricsFontScale ?? 1;
  let staticMode = Boolean(options.staticMode);
  let transparentBackground = Boolean(options.transparentBackground);
  let renderScale = options.renderScale;
  let antialiasMode = options.antialiasMode;

  let runtime: WenflashPixiRuntime | null = null;
  let song: ZiluxSongInput | null = null;
  let lastSongKey = "";
  let theme: Theme = DEFAULT_FALLBACK_THEME;
  let themeKey = themeSignature(theme);
  let coverColors: string[] = [];
  let coverToken = 0;

  let currentTimeSeconds = 0;
  const clock = {
    get: () => currentTimeSeconds,
    set: (value: number) => {
      currentTimeSeconds = value;
    },
  };

  const abort = new AbortController();
  let dirty = false;
  let scheduled = 0;
  let disposed = false;
  let revision = 0;
  let configRevision = 1;
  let lastTimeMs = 0;
  let lastPaintAt = 0;
  let lastPlaying = false;
  let settleFramesRemaining = 0;
  let starting: Promise<void> | null = null;
  let runSeed = nextRunSeed();

  const runScoped = <T>(fn: () => T): T => withWenflashConfig(cfg, configRevision, fn);

  let flowStyle = buildFlowStyle(cfg);
  let runtimeTuning = buildRuntimeTuning(flowStyle);
  let context: TemperaSongContext = compile();

  const paintBackdrop = () => {
    if (transparentBackground) {
      root.style.backgroundColor = "transparent";
      return;
    }
    const mode = cfg.backdropMode;
    root.style.backgroundColor =
      mode === "custom"
        ? cfg.backdropColor
        : mode === "black"
          ? "#000000"
          : mode === "white"
            ? "#ffffff"
            : "transparent";
  };
  paintBackdrop();

  function compile(): TemperaSongContext {
    return runScoped(() => {
      flowStyle = buildFlowStyle(cfg);
      runtimeTuning = buildRuntimeTuning(flowStyle);
      const source = (song?.lines ?? []).filter((line) => !CREDIT_LINE.test(line.text));
      const lines: Line[] = source.map((line) => ({
        startTime: line.timeMs / 1000,
        endTime: (line.timeMs + Math.max(20, line.durationMs)) / 1000,
        fullText: line.text,
        translation: line.translation || undefined,
        words: line.words.map((word) => ({
          text: `${word.spaceBefore ? " " : ""}${word.text}`,
          startTime: word.startMs / 1000,
          endTime: Math.max(word.startMs + 1, word.endMs) / 1000,
        })),
      }));
      const lyricsLayout = wenflashLayout();
      const program = compileTemperaProgram(lines, song?.trackKey || "wenflash", {
        wholeLineLyrics: flowStyle.wholeLineLyrics,
        shortPhrases: lyricsLayout !== "whole",
        mixedPhrases: lyricsLayout === "mixed",
        glyphOrder: cfg.order,
        phraseSize: wenflashPhraseSize(),
      });

      const lyrics = program.paragraphs
        .flatMap((p) => p.shots)
        .filter((shot) => !shot.isBridge && shot.slices.length);
      lyrics.forEach((shot, index) => {
        const nextLyric = lyrics[index + 1];
        const exitAt = nextLyric
          ? Math.max(shot.lyricEndTime, nextLyric.startTime + 0.5)
          : shot.lyricEndTime + 0.5;
        shot.holdUntil = exitAt;
        shot.exitAt = exitAt;
      });

      const seed = `${runSeed}:${song?.trackKey || "wenflash"}`;
      for (const paragraph of program.paragraphs) {
        for (const shot of paragraph.shots) {
          applyFlowMotion(shot, flowStyle, seed);
        }
      }

      const keywordColors =
        coverColors.length >= 2
          ? [coverColors[1] ?? coverColors[0]!, coverColors[0]!, coverColors[2] ?? coverColors[0]!]
          : [theme.accentColor, theme.primaryColor, theme.secondaryColor];
      const keywords = theme.wordColors?.length
        ? theme.wordColors
        : extractZiluxKeywords(song?.lines ?? [], null, keywordColors).map((keyword) => ({
            word: keyword.text,
            color: keyword.color,
          }));
      return {
        seed: song?.trackKey || "wenflash",
        program,
        theme: {
          ...theme,
          wordColors: keywords,
          fontWeight: flowStyle.fontWeight,
        },
        coverColors,
        flowStyle,
      };
    });
  }

  function fail(error: unknown) {
    if (disposed || abort.signal.aborted) return;
    options.onError?.(error);
  }

  function wake() {
    settleFramesRemaining = Math.max(settleFramesRemaining, 4);
    options.onWake?.();
  }

  function flush() {
    if (scheduled) {
      window.cancelAnimationFrame(scheduled);
      scheduled = 0;
    }
    if (disposed || !dirty) return;
    dirty = false;
    context = compile();
    if (runtime) void applySong().catch(fail);
  }

  function invalidate() {
    if (disposed) return;
    revision++;
    dirty = true;
    wake();
    if (!scheduled) scheduled = window.requestAnimationFrame(flush);
  }

  async function applySong() {
    if (!runtime || disposed) return;
    const activeRuntime = runtime;
    runScoped(() => {
      activeRuntime.setTuning(runtimeTuning);
    });
    const applyingRevision = revision;
    await runScoped(() => activeRuntime.swapSong(context, abort.signal));
    if (!disposed && activeRuntime === runtime && applyingRevision === revision) {
      runScoped(() => {
        activeRuntime.renderOnce();
      });
      lastPaintAt = performance.now();
      wake();
    }
  }

  async function initializeRuntime() {
    await document.fonts.ready;
    while (!disposed) {
      if (dirty) flush();
      const createdRevision = revision;
      const initialAntialias = antialiasMode;
      const created = await runScoped(() =>
        WenflashPixiRuntime.create({
          host: root,
          songSeed: context.seed,
          program: context.program,
          theme: context.theme,
          tuning: runtimeTuning,
          flowStyle: context.flowStyle,
          currentTime: clock,
          lyricsFontScale,
          staticMode,
          coverColors,
          cameraFollow: runScoped(() => wenflashArrangement() !== "graphic"),
          paused: true,
          renderScale,
          antialiasMode: initialAntialias,
          wrapConfig: runScoped,
          signal: abort.signal,
        }),
      );
      if (disposed) {
        created.destroy();
        return;
      }
      if (initialAntialias !== antialiasMode) {
        created.destroy();
        continue;
      }
      runtime = created;
      if (dirty) flush();
      else if (createdRevision !== revision) void applySong().catch(fail);
      runScoped(() => {
        created.setRenderFlags({ lyricsFontScale, staticMode, renderScale });
        created.renderOnce();
      });
      lastPaintAt = performance.now();
      options.onPainted?.();
      return;
    }
  }

  function start(): Promise<void> {
    if (starting) return starting;
    if (runtime || disposed || !root.isConnected) return Promise.resolve();
    starting = initializeRuntime()
      .catch((error) => {
        runtime?.destroy();
        runtime = null;
        throw error;
      })
      .finally(() => {
        starting = null;
      });
    void starting.catch(fail);
    return starting;
  }

  return {
    root,
    ready: () => start(),
    resize() {
      void start();
    },
    isAnimating() {
      if (disposed) return false;
      if (dirty || (runtime && (lastPlaying || settleFramesRemaining > 0))) return true;
      return runtime?.isAnimating() ?? false;
    },
    update(positionMs: number, playing: boolean) {
      if (disposed) return;
      const nextTimeMs = Number.isFinite(positionMs) ? Math.max(0, positionMs) : 0;
      const paintImmediately = !playing && (nextTimeMs !== lastTimeMs || lastPlaying);
      lastPlaying = playing;
      if (settleFramesRemaining > 0) settleFramesRemaining -= 1;
      if (nextTimeMs < 500 && lastTimeMs > 2000) {
        runSeed = nextRunSeed();
        invalidate();
      }
      lastTimeMs = nextTimeMs;
      clock.set((lastTimeMs + (song?.lyricOffsetMs || 0)) / 1000);
      if (dirty) flush();
      if (runtime) {
        const activeRuntime = runtime;
        const fps = runScoped(() => wenflashRenderFps());
        const now = performance.now();
        if (paintImmediately || fps <= 1 || now - lastPaintAt >= 1000 / fps - 0.5) {
          lastPaintAt = now;
          runScoped(() => {
            activeRuntime.renderOnce();
          });
        }
      }
    },
    setTheme(next: Theme) {
      const normalized = { ...next, backgroundColor: "#000000" };
      const nextKey = themeSignature(normalized);
      if (nextKey === themeKey) return;
      themeKey = nextKey;
      theme = normalized;
      paintBackdrop();
      invalidate();
    },
    setSong(input: ZiluxSongInput | null) {
      if (disposed || input === song) return;
      const nextKey = songSignature(input);
      if (nextKey === lastSongKey) return;
      lastSongKey = nextKey;
      if (input?.trackKey !== song?.trackKey) {
        runSeed = nextRunSeed();
      }
      const coverChanged = (input?.coverUrl ?? "") !== (song?.coverUrl ?? "");
      song = input;
      clock.set((lastTimeMs + (song?.lyricOffsetMs || 0)) / 1000);
      if (coverChanged) {
        coverToken += 1;
        const token = coverToken;
        if (!input?.coverUrl) {
          coverColors = [];
        } else {
          void extractCoverColorsFromUrl(input.coverUrl).then((extracted) => {
            if (disposed || token !== coverToken) return;
            const palette = extracted?.palette ?? [];
            if (JSON.stringify(palette) === JSON.stringify(coverColors)) return;
            coverColors = [...palette];
            invalidate();
          });
        }
      }
      invalidate();
    },
    setTuning(next: WenflashTuning) {
      if (disposed || next === tuningInput) return;
      tuningInput = next;
      const normalized = normalizeWenflashTuning(next);
      const nextStructureKey = wenflashStructureSignature(normalized);
      cfg = normalized;
      configRevision += 1;
      paintBackdrop();
      const postChanged =
        flowStyle.postProcessGrain !== normalized.grain ||
        flowStyle.postProcessContrast !== normalized.contrast ||
        flowStyle.postProcessRgbShift !== normalized.rgbShift ||
        flowStyle.postProcessVignette !== normalized.vignette ||
        flowStyle.postProcessLensDistortion !== normalized.lensDistortion;
      if (nextStructureKey !== structureKey || postChanged) {
        structureKey = nextStructureKey;
        if (runtime) {
          runScoped(() => {
            runtime?.setCameraFollow(wenflashArrangement() !== "graphic");
          });
        }
        invalidate();
      } else if (runtime) {
        runScoped(() => {
          runtime?.setCameraFollow(wenflashArrangement() !== "graphic");
          runtime?.renderOnce();
        });
        wake();
      }
    },
    setRenderFlags(flags) {
      if (disposed) return;
      const backdropChanged = transparentBackground !== flags.transparentBackground;
      const antialiasChanged = antialiasMode !== flags.antialiasMode;
      const runtimeChanged =
        lyricsFontScale !== flags.lyricsFontScale ||
        staticMode !== flags.staticMode ||
        renderScale !== flags.renderScale;
      lyricsFontScale = flags.lyricsFontScale;
      staticMode = flags.staticMode;
      transparentBackground = flags.transparentBackground;
      renderScale = flags.renderScale;
      antialiasMode = flags.antialiasMode;
      if (backdropChanged) paintBackdrop();
      if (runtime && antialiasChanged) {
        runtime.destroy();
        runtime = null;
        const restart = () => {
          void start();
        };
        if (starting) void starting.then(restart, restart);
        else restart();
      } else if (runtime && runtimeChanged) {
        runScoped(() => {
          runtime?.setRenderFlags({
            lyricsFontScale,
            staticMode,
            renderScale,
          });
          runtime?.renderOnce();
        });
        wake();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scheduled) {
        window.cancelAnimationFrame(scheduled);
        scheduled = 0;
      }
      abort.abort();
      runtime?.destroy();
      runtime = null;
      root.remove();
    },
  };
}
