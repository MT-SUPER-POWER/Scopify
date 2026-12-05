import type { LyricAntialias, LyricRenderScale, Theme } from "@/components/lyrics/folia/src/types";
import { resolveLyricPixelRatio } from "@/components/lyrics/folia/src/utils/lyricRenderQuality";
import {
  destroyPixiDisplayTree,
  setPixiDisplayTreeVisibility,
  unloadPixiDisplayTree,
} from "@/components/lyrics/folia/src/components/visualizer/pixiDisplayResources";
import { PixiSceneCache } from "@/components/lyrics/folia/src/components/visualizer/pixiSceneCache";
import { PixiSongSwap } from "@/components/lyrics/folia/src/components/visualizer/pixiSongSwap";
import { loadPixi } from "@/lib/lyrics/folia/loadPixi";
import { snapResolutionToTexturePool } from "@/lib/lyrics/folia/pixiTextureBudget";
import { impactSpringDamping } from "./impactSpeedDamping";
import {
  resolveFollowRoll,
  resolveFollowStart,
  resolveLyricCoverageZoom,
  resolveLyricFollow,
} from "./wenflashCamera";
import {
  wenflashCameraBlend,
  wenflashCameraOverlap,
  wenflashCameraRotation,
  wenflashCameraSpeed,
  wenflashCameraSteps,
  wenflashCameraZoomBlend,
  wenflashCameraZoomSpeed,
  wenflashImpact,
  wenflashLetterboxPercent,
  wenflashLineRotation,
} from "./wenflashConfig";
import { createWenflashLetterbox } from "./wenflashLetterbox";
import { findTemperaParagraphIndexAtTime } from "./wenflashProgram";
import { hashTemperaSeed } from "./wenflashRandom";
import { buildWenflashRollTrack, sampleWenflashRoll } from "./wenflashRollTrack";
import {
  buildTemperaScene,
  temperaSceneSteps,
  type TemperaSceneBuildProgress,
  type TemperaSceneView,
} from "./wenflashSceneBuilder";
import { createWenflashPrintFilters, setTemperaTransitionBlur } from "./wenflashSceneFilters";
import {
  findTemperaActiveShotIndex,
  requiresTemperaSceneRebuild,
  resolveTemperaSceneTransitionFrame,
} from "./wenflashSceneFrame";
import {
  heldExitSeconds,
  resolveAnimationScale,
  resolveTemperaShotExit,
  updateTemperaShot,
} from "./wenflashShotFrame";
import type { TemperaProgram, WenflashFlowStyle, WenflashRuntimeTuning } from "./wenflashTypes";

type PixiModule = typeof import("pixi.js");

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

interface TemperaImpact {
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

interface TemperaStagedSong {
  scene: TemperaSceneView;
  index: number;
}

const smoothDamp = (
  current: number,
  target: number,
  velocity: number,
  smoothTime: number,
  dt: number,
) => {
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  return {
    value: target + (change + temp) * decay,
    velocity: (velocity - omega * temp) * decay,
  };
};

const WENFLASH_FOLLOW_PAN_SOFT = 0.6;
const WENFLASH_FOLLOW_ZOOM_SOFT = 0.56;
const WENFLASH_FOLLOW_ROLL_SOFT = 1.0;

/** 文闪 PixiJS WebGL 渲染运行时，负责分段场景缓存、跟随镜头、文字反色与后处理链 */
export class WenflashPixiRuntime {
  private readonly sceneCache = new PixiSceneCache<TemperaSceneView>({
    count: () => this.options.program.paragraphs.length,
    build: (index) => {
      const scene = buildTemperaScene(
        this.pixi,
        this.sceneBuildOptions(this.liveSong, index),
        this.liveSong.program.paragraphs[index]!,
      );
      this.sceneContainer.addChild(scene.container);
      return scene;
    },
    destroy: (scene) => this.destroyScene(scene),
    detach: (scene) => this.sceneContainer.removeChild(scene.container),
  });

  private activeParagraphIndex = -1;
  private pendingScene: {
    index: number;
    steps: Generator<void, TemperaSceneView, void>;
    holder: TemperaSceneBuildProgress;
  } | null = null;

  private followX = 0;
  private followY = 0;
  private followZoom = 1;
  private followRotation = 0;
  private followVX = 0;
  private followVY = 0;
  private followVZoom = 0;
  private followVRoll = 0;
  private lastTargetX = 0;
  private lastTargetY = 0;
  private lastTargetZoom = 1;
  private cameraTargetSpeed = 0;
  private followTime = Number.NEGATIVE_INFINITY;
  private cameraSampleTime = 0;

  private impactLine = "";
  private impacts: TemperaImpact[] = [];
  private impactPlan: { shotId: string; at: number; fired: boolean } | null = null;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;
  private lastWidth = 0;
  private lastHeight = 0;
  private renderResolution = 1;

  private sceneContainer!: import("pixi.js").Container;
  private rollTrackProgram?: TemperaProgram;
  private rollTrackOverlap = -1;
  private rollTrackStrength = Number.NaN;
  private rollTrack: ReturnType<typeof buildWenflashRollTrack> = [];
  private letterbox: ReturnType<typeof createWenflashLetterbox> | null = null;
  private letterboxLayer: import("pixi.js").Container | null = null;

  private printLayer!: import("pixi.js").Container;
  private printFilters: import("pixi.js").Filter[] = [];
  private printSeed = 0;

  private readonly songSwap = new PixiSongSwap<TemperaSongContext, TemperaStagedSong>({
    stage: (song) => this.stageSong(song),
    commit: (song, staged) => this.commitSongContext(song, staged),
    discard: (staged) => this.destroyScene(staged.scene),
  });

  private constructor(
    private readonly pixi: PixiModule,
    private readonly options: WenflashRuntimeOptions,
    private readonly app: import("pixi.js").Application,
  ) {}

  static async create(options: WenflashRuntimeOptions) {
    options.signal?.throwIfAborted();
    const pixi = await loadPixi();
    options.signal?.throwIfAborted();
    const app = new pixi.Application();
    const width = Math.max(options.host.clientWidth, 320);
    const height = Math.max(options.host.clientHeight, 240);
    const resolution = snapResolutionToTexturePool(
      width,
      height,
      resolveLyricPixelRatio(options.tuning.textureResolution, options.renderScale ?? 1),
    );
    try {
      await app.init({
        width,
        height,
        backgroundAlpha: 0,
        antialias: options.antialiasMode !== "off",
        autoDensity: true,
        resolution,
        autoStart: false,
        sharedTicker: false,
        preference: "webgl",
        powerPreference: "high-performance",
        useBackBuffer: true,
      });
    } catch (error) {
      if (app.renderer) app.destroy({ removeView: true }, { children: true });
      else app.stage.destroy({ children: true });
      throw error;
    }
    if (options.signal?.aborted) {
      app.destroy({ removeView: true }, { children: true, texture: true });
      throw new DOMException("Wenflash runtime creation was cancelled", "AbortError");
    }

    const runtime = new WenflashPixiRuntime(pixi, options, app);
    runtime.renderResolution = resolution;
    runtime.sceneContainer = new pixi.Container();
    runtime.sceneContainer.sortableChildren = true;
    runtime.printLayer = new pixi.Container();
    app.stage.addChild(runtime.printLayer);

    try {
      runtime.printSeed = hashTemperaSeed(String(options.songSeed ?? "wenflash"));
      runtime.printFilters =
        options.tuning.postProcessEnabled && !options.staticMode
          ? createWenflashPrintFilters(
              pixi,
              options.tuning,
              runtime.printSeed,
              runtime.renderResolution,
            )
          : [];
      if (runtime.printFilters.length > 0) {
        runtime.printLayer.filters = runtime.printFilters;
        runtime.printLayer.filterArea = new pixi.Rectangle(0, 0, width, height);
      }

      runtime.letterbox = createWenflashLetterbox(pixi);
      const foreground = new pixi.Container();
      foreground.addChild(runtime.sceneContainer);
      runtime.printLayer.addChild(foreground);
      foreground.filters = [runtime.letterbox.filter];
      foreground.filterArea = new pixi.Rectangle(0, 0, width, height);
      runtime.letterboxLayer = foreground;
      runtime.updateLetterbox(width, height);

      runtime.install();
    } catch (error) {
      runtime.destroy();
      throw error;
    }
    return runtime;
  }

  private runScoped<T>(fn: () => T): T {
    return this.options.wrapConfig ? this.options.wrapConfig(fn) : fn();
  }

  private install() {
    this.runScoped(() => this.resizeToHost());
    this.options.host.appendChild(this.app.canvas);
    this.app.canvas.style.cssText = "width:100%;height:100%;display:block";
    this.app.ticker.add(this.renderFrame);
    this.resizeObserver = new ResizeObserver(() => {
      if (this.destroyed) return;
      this.runScoped(() => {
        if (!this.resizeToHost()) return;
        if (this.options.paused) this.renderOnce();
      });
    });
    this.resizeObserver.observe(this.options.host);
    if (!this.options.paused) this.app.start();
  }

  private resolveRenderResolution(tuning: WenflashRuntimeTuning) {
    const width = this.lastWidth || Math.max(this.options.host.clientWidth, 320);
    const height = this.lastHeight || Math.max(this.options.host.clientHeight, 240);
    return snapResolutionToTexturePool(
      width,
      height,
      resolveLyricPixelRatio(tuning.textureResolution, this.options.renderScale ?? 1),
    );
  }

  private resizeToHost() {
    if (this.destroyed) return false;
    const width = Math.max(this.options.host.clientWidth, 320);
    const height = Math.max(this.options.host.clientHeight, 240);
    const resolution = this.resolveRenderResolution(this.options.tuning);
    if (
      width === this.lastWidth &&
      height === this.lastHeight &&
      resolution === this.renderResolution
    ) {
      return false;
    }
    this.lastWidth = width;
    this.lastHeight = height;
    this.renderResolution = resolution;
    this.app.renderer.resize(width, height, this.renderResolution);
    this.songSwap.dropStaged();
    this.clearScenes();
    if (this.letterboxLayer) {
      this.letterboxLayer.filterArea = new this.pixi.Rectangle(0, 0, width, height);
      this.updateLetterbox(width, height);
    }
    if (this.printFilters.length > 0) {
      this.printLayer.filterArea = new this.pixi.Rectangle(0, 0, width, height);
      this.printFilters.forEach((filter) => {
        filter.resolution = this.renderResolution;
      });
    }
    return true;
  }

  private clearScenes() {
    this.cancelPendingScene();
    this.sceneCache.clear();
    this.activeParagraphIndex = -1;
  }

  private retireScenes() {
    this.cancelPendingScene();
    this.sceneCache.retireAll();
    this.activeParagraphIndex = -1;
  }

  private destroyScene(scene: TemperaSceneView) {
    this.sceneContainer.removeChild(scene.container);
    unloadPixiDisplayTree(scene.container);
    scene.container.filters = null;
    scene.shots.forEach((shot) => {
      shot.textLayer.filters = null;
      if (shot.marquee) {
        shot.marquee.glow.filters = null;
        shot.marquee.blur.destroy();
      }
      if (shot.bottomLine) {
        shot.bottomLine.glow.filters = null;
        shot.bottomLine.blur.destroy();
      }
      for (const glyph of shot.glyphs) {
        if (glyph.glow) {
          glyph.glow.display.filters = null;
          glyph.glow.gradient?.filter.destroy();
          glyph.glow.filter?.destroy();
        }
        if (glyph.sungBlur) {
          glyph.display.filters = null;
          glyph.sungBlur.filter?.destroy();
        }
      }
    });
    scene.postProcessFilters.forEach((filter) => filter.destroy());
    destroyPixiDisplayTree(scene.container);
  }

  private sceneBuildOptions(song: TemperaSongContext, index: number) {
    return {
      programSeed: song.program.seed,
      host: this.options.host,
      theme: song.theme,
      tuning: this.options.tuning,
      flowStyle: song.flowStyle,
      renderResolution: this.renderResolution,
      lyricsFontScale: this.options.lyricsFontScale,
      staticMode: this.options.staticMode,
      previousLineAnchor:
        index > 0 ? (this.sceneCache.get(index - 1)?.lastLineAnchor ?? null) : null,
      coverColors: song.coverColors,
    };
  }

  private startPendingScene(index: number) {
    if (this.pendingScene || index < 0 || index >= this.options.program.paragraphs.length) return;
    if (this.sceneCache.has(index)) return;
    const song = this.liveSong;
    const holder: TemperaSceneBuildProgress = {};
    const steps = temperaSceneSteps(
      this.pixi,
      this.sceneBuildOptions(song, index),
      song.program.paragraphs[index]!,
      holder,
    );
    this.pendingScene = { index, steps, holder };
    this.advancePendingScene(0);
  }

  private advancePendingScene(budgetMs: number) {
    const pending = this.pendingScene;
    if (!pending) return;
    const until = performance.now() + Math.max(0, budgetMs);
    do {
      const step = pending.steps.next();
      if (step.done) {
        const scene = step.value;
        this.sceneContainer.addChild(scene.container);
        this.sceneCache.adopt(pending.index, scene);
        this.pendingScene = null;
        return;
      }
    } while (performance.now() < until);
  }

  private cancelPendingScene() {
    const pending = this.pendingScene;
    if (!pending) return;
    this.pendingScene = null;
    const container = pending.holder.container;
    if (!container) return;
    unloadPixiDisplayTree(container);
    container.filters = null;
    pending.holder.postProcessFilters?.forEach((filter) => filter.destroy());
    destroyPixiDisplayTree(container);
  }

  private get liveSong(): TemperaSongContext {
    return {
      seed: this.options.songSeed,
      program: this.options.program,
      theme: this.options.theme,
      coverColors: this.options.coverColors ?? [],
      flowStyle: this.options.flowStyle,
    };
  }

  private renderFrame = () => {
    if (this.destroyed) return;
    const time = this.options.currentTime.get();
    this.songSwap.advance();
    if (this.options.program.paragraphs.length === 0) {
      this.sceneContainer.visible = false;
      this.updateLetterbox(this.lastWidth, this.lastHeight, time);
      return;
    }
    const paragraphIndex = findTemperaParagraphIndexAtTime(this.options.program, time);
    if (paragraphIndex < 0) {
      this.activeParagraphIndex = -1;
      this.sceneContainer.visible = false;
      this.updateLetterbox(this.lastWidth, this.lastHeight, time);
      return;
    }
    this.sceneContainer.visible = true;
    if (paragraphIndex !== this.activeParagraphIndex) {
      this.activeParagraphIndex = paragraphIndex;
      if (this.pendingScene) {
        if (this.pendingScene.index === paragraphIndex) {
          this.advancePendingScene(Number.POSITIVE_INFINITY);
        } else if (Math.abs(this.pendingScene.index - paragraphIndex) > 1) {
          this.cancelPendingScene();
        }
      }
      this.sceneCache.ensure(paragraphIndex);
      const retained = new Set<number>();
      const exitWindow = heldExitSeconds();
      for (let i = 0; i < paragraphIndex; i++) {
        if (
          this.options.program.paragraphs[i]!.shots.some(
            (shot) => shot.holdUntil !== undefined && time < shot.holdUntil + exitWindow,
          )
        ) {
          retained.add(i);
          this.sceneCache.ensure(i);
        }
      }
      this.sceneCache.prune(paragraphIndex, retained);
    } else if (!this.songSwap.active) {
      const next = paragraphIndex + 1;
      const previous = paragraphIndex - 1;
      if (this.sceneCache.hasRetired) {
        this.sceneCache.drainRetired();
      } else if (this.pendingScene) {
        this.advancePendingScene(4);
      } else if (next < this.options.program.paragraphs.length && !this.sceneCache.has(next)) {
        this.startPendingScene(next);
      } else if (previous >= 0 && !this.sceneCache.has(previous)) {
        this.startPendingScene(previous);
      }
    }

    const width = this.lastWidth || Math.max(this.options.host.clientWidth, 320);
    const height = this.lastHeight || Math.max(this.options.host.clientHeight, 240);

    this.sceneCache.forEach((scene, index) => {
      const isActive = index === paragraphIndex;
      const hasHeldLyric =
        index < paragraphIndex &&
        scene.shots.some(
          (view) => view.shot.holdUntil !== undefined && resolveTemperaShotExit(view, time) < 1,
        );
      setPixiDisplayTreeVisibility(scene.container, isActive || hasHeldLyric);
      scene.container.zIndex = isActive ? this.options.program.paragraphs.length : index;
      scene.container.sortableChildren = true;
      if (!scene.container.visible) {
        scene.shots.forEach((shot) => {
          shot.container.visible = false;
        });
        scene.activeShotIndex = -1;
        return;
      }

      const paragraphTransitionFrame = resolveTemperaSceneTransitionFrame(
        this.options.program,
        scene,
        index,
        time,
        false,
        null,
        false,
      );
      const activeShotIndex = findTemperaActiveShotIndex(scene, time);

      const rotationCamera = scene.shots[activeShotIndex]?.shot.cameraMotion === "rotation";
      const transitionFrame = rotationCamera
        ? { ...paragraphTransitionFrame, x: 0, y: 0, scale: 1, rotation: 0 }
        : paragraphTransitionFrame;
      scene.shots.forEach((shot, shotIndex) => {
        const isShotActive = !hasHeldLyric && shotIndex === activeShotIndex;
        const isHandingOff =
          (hasHeldLyric ? shot.shot.holdUntil !== undefined : shotIndex < activeShotIndex) &&
          resolveTemperaShotExit(shot, time) < 1;
        setPixiDisplayTreeVisibility(shot.container, isShotActive || isHandingOff);
        if (!shot.container.visible) return;
        shot.container.zIndex = isShotActive ? scene.shots.length + 1 : shotIndex + 1;
        updateTemperaShot(shot, time, width, height, this.options.tuning, this.options.theme);
      });
      scene.activeShotIndex = activeShotIndex;

      scene.container.alpha = transitionFrame.alpha;
      scene.container.pivot.set(width / 2, height / 2);
      scene.container.position.set(
        width / 2 + transitionFrame.x * width,
        height / 2 + transitionFrame.y * height,
      );
      scene.container.scale.set(transitionFrame.scale);
      scene.container.rotation = transitionFrame.rotation;
      setTemperaTransitionBlur(scene, transitionFrame.blur);
    });

    if (this.options.cameraFollow === true) {
      type ShotView = TemperaSceneView["shots"][number];
      let current: ShotView | null = null;
      let currentSceneIndex = -1;
      let currentShotIndex = -1;
      for (let index = paragraphIndex; index >= 0 && !current; index -= 1) {
        const scene = this.sceneCache.get(index);
        if (!scene) continue;
        const last =
          index === paragraphIndex
            ? Math.min(scene.activeShotIndex, scene.shots.length - 1)
            : scene.shots.length - 1;
        for (let shotIndex = last; shotIndex >= 0; shotIndex -= 1) {
          const shot = scene.shots[shotIndex]!;
          if (shot.glyphs.length) {
            current = shot;
            currentSceneIndex = index;
            currentShotIndex = shotIndex;
            break;
          }
        }
      }
      const sourceOf = (shot: ShotView) => {
        const glyphs = shot.glyphs;
        const roll = glyphs.length ? (glyphs[0]!.motion.lineRotation ?? 0) : 0;
        const rollStart = glyphs.length
          ? Math.min(...glyphs.map((glyph) => glyph.motion.startTime))
          : shot.shot.startTime;
        const rollEnd = glyphs.length
          ? Math.max(...glyphs.map((glyph) => glyph.motion.settleTime))
          : rollStart + 1;
        return {
          glyphs,
          offsetX: shot.frameX,
          offsetY: shot.frameY,
          scale: shot.frameScale,
          orientation: shot.orientation,
          roll,
          rollStart,
          rollEnd,
        };
      };
      const currentSource = current ? sourceOf(current) : null;
      let nextSource: ReturnType<typeof sourceOf> | null = null;
      if (current && currentSceneIndex >= 0) {
        const currentLineIndex = current.shot.slices[0]?.lineIndex;
        const nextLine = (candidate: ShotView) => {
          if (!candidate.glyphs.length) return true;
          return (
            currentLineIndex !== undefined &&
            candidate.shot.slices[0]?.lineIndex === currentLineIndex
          );
        };
        const scene = this.sceneCache.get(currentSceneIndex);
        if (scene) {
          for (let index = currentShotIndex + 1; index < scene.shots.length; index += 1) {
            const candidate = scene.shots[index]!;
            if (nextLine(candidate)) continue;
            nextSource = sourceOf(candidate);
            break;
          }
        }
        if (!nextSource) {
          const nextScene = this.sceneCache.get(currentSceneIndex + 1);
          if (nextScene) {
            for (const candidate of nextScene.shots) {
              if (nextLine(candidate)) continue;
              nextSource = sourceOf(candidate);
              break;
            }
          }
        }
      }

      const seek = Math.abs(time - this.followTime) > 1.2;
      if (seek) {
        this.impacts.length = 0;
        this.impactPlan = null;
      }
      const spawnImpact = (hash: number, at: number, now: ReturnType<typeof wenflashImpact>) => {
        const elastic = Math.max(0.2, now.shakeElastic);
        const damping = Math.max(0.15, now.shakeDamping);
        const speedDamp = impactSpringDamping(
          this.cameraTargetSpeed,
          now.shakeSpeedDamp,
          now.shakeSpeedFrom,
        );
        this.impacts.push({
          start: at,
          angle: (((hash >>> 8) % 360) * Math.PI) / 180,
          pxX: now.shakeX * speedDamp.amplitude,
          pxY: now.shakeY * speedDamp.amplitude,
          depth: (now.shakeDepth / 100) * speedDamp.amplitude,
          z: now.shakeZ * speedDamp.amplitude,
          rollDeg: now.shakeRollDeg * speedDamp.amplitude,
          decay: ((0.14 * elastic) / damping) * speedDamp.decay,
          omega:
            now.shakeSwing < 0.02
              ? 0
              : (46 / Math.sqrt(elastic)) * now.shakeSwing * speedDamp.frequency,
          attack: Math.max(0.005, now.shakeAttack),
        });
        if (this.impacts.length > 6) this.impacts.shift();
      };
      const impactNow = wenflashImpact();
      const impactKey = `line:${current?.shot.slices[0]?.lineIndex ?? current?.shot.id ?? ""}`;
      if (current && impactKey !== this.impactLine) {
        this.impactLine = impactKey;
        const hash = hashTemperaSeed(impactKey);
        if (((hash >>> 0) % 100000) / 100000 < impactNow.shakeChance) {
          const span = Math.max(0.2, current.shot.endTime - current.shot.startTime);
          const share = Math.min(1, Math.max(0, impactNow.shakeAt / 100));
          this.impactPlan = {
            shotId: impactKey,
            at: current.shot.startTime + span * share,
            fired: false,
          };
        } else {
          this.impactPlan = null;
        }
      }
      if (this.impactPlan && !this.impactPlan.fired && time >= this.impactPlan.at) {
        this.impactPlan.fired = true;
        spawnImpact(hashTemperaSeed(this.impactPlan.shotId), this.impactPlan.at, impactNow);
      }

      let impactKickX = 0;
      let impactKickY = 0;
      let impactRoll = 0;
      let impactZoom = 1;
      let impactDolly = 1;
      for (const impact of this.impacts) {
        const t = time - impact.start;
        const life = impact.attack + impact.decay * 6.5;
        if (t < 0 || t > life + 0.3) continue;
        const rise = Math.min(1, t / impact.attack);
        const env =
          rise * rise * (3 - 2 * rise) * Math.exp(-Math.max(0, t - impact.attack) / impact.decay);
        const osc = impact.omega > 0 ? Math.sin(t * impact.omega) : 1;
        const oscY = impact.omega > 0 ? Math.sin(t * impact.omega + 0.55) : 1;
        const oscRoll = impact.omega > 0 ? Math.sin(t * impact.omega * 0.74 + 2.1) : 1;
        const oscDepth = impact.omega > 0 ? Math.sin(t * impact.omega * 0.65 + 1.4) : 1;
        const oscZ = impact.omega > 0 ? Math.sin(t * impact.omega * 0.85 + 0.9) : 1;
        impactKickX += impact.pxX * env * osc;
        impactKickY += impact.pxY * env * oscY;
        impactRoll +=
          ((impact.rollDeg * Math.PI) / 180) *
          (Math.cos(impact.angle) >= 0 ? 1 : -1) *
          env *
          oscRoll;
        impactZoom *=
          1 -
          impact.depth * Math.max(0, Math.exp(-t / (impact.decay * 0.5))) +
          impact.depth * 0.6 * env * oscDepth;
        impactDolly *= 1 + (impact.z / 2400) * env * oscZ;
      }
      this.impacts = this.impacts.filter(
        (impact) => time - impact.start < impact.attack + impact.decay * 6.5 + 0.4,
      );

      const visualStart = current
        ? resolveFollowStart(currentSource ?? { glyphs: current.glyphs }, current.shot.startTime)
        : 0;
      const follow = currentSource
        ? resolveLyricFollow(currentSource, time, visualStart, width, height, {
            gain: 1,
            clamp: false,
            zoom: resolveLyricCoverageZoom(currentSource, time, width, height),
          })
        : { x: this.followX, y: this.followY, zoom: this.followZoom };
      const nextStart = nextSource ? resolveFollowStart(nextSource, 0) : 0;
      const nextFollow = nextSource
        ? resolveLyricFollow(nextSource, time, nextStart, width, height, {
            gain: 1,
            clamp: false,
            zoom: resolveLyricCoverageZoom(nextSource, time, width, height),
          })
        : null;
      const nextBlend = nextFollow ? wenflashCameraBlend(time, nextStart) : 0;
      const nextZoomBlend = nextFollow ? wenflashCameraZoomBlend(time, nextStart) : 0;
      const targetX = nextFollow ? follow.x + (nextFollow.x - follow.x) * nextBlend : follow.x;
      const targetY = nextFollow ? follow.y + (nextFollow.y - follow.y) * nextBlend : follow.y;
      const targetZoom = nextFollow
        ? follow.zoom + (nextFollow.zoom - follow.zoom) * nextZoomBlend
        : follow.zoom;
      const glyphMotion =
        this.options.tuning.glyphMotion * resolveAnimationScale(this.options.theme);
      const targetRoll = currentSource
        ? -resolveFollowRoll(currentSource, time) * glyphMotion * wenflashCameraRotation()
        : 0;

      const dt = Math.max(0, Math.min(0.1, time - this.followTime));
      const cameraSteps = wenflashCameraSteps();
      const cameraInterval = cameraSteps > 1 ? 1 / cameraSteps : 0;
      const cameraDue =
        cameraSteps <= 1 || seek || time - this.cameraSampleTime >= cameraInterval - 1e-4;
      const cameraDt =
        cameraSteps > 1 ? Math.max(0, Math.min(0.5, time - this.cameraSampleTime)) : dt;

      if (!seek && dt > 0) {
        const travelRate = Math.max(dt, 1 / 240);
        const zoomed = Math.max(0.2, this.followZoom);
        const panTravel =
          (Math.hypot(targetX - this.lastTargetX, targetY - this.lastTargetY) * zoomed) /
          travelRate;
        const zoomTravel =
          (Math.abs(targetZoom - this.lastTargetZoom) * Math.max(width, height) * 0.35) /
          travelRate;
        const instantSpeed = Math.min(8000, panTravel + zoomTravel);
        this.cameraTargetSpeed = this.cameraTargetSpeed * 0.65 + instantSpeed * 0.35;
      }
      this.lastTargetX = targetX;
      this.lastTargetY = targetY;
      this.lastTargetZoom = targetZoom;

      if (seek) {
        this.cameraTargetSpeed = 0;
        this.followX = targetX;
        this.followY = targetY;
        this.followZoom = targetZoom;
        this.followRotation = targetRoll;
        this.followVX = 0;
        this.followVY = 0;
        this.followVZoom = 0;
        this.followVRoll = 0;
        this.cameraSampleTime = time;
      } else if (dt > 0 && cameraDue) {
        const followGlyphs = currentSource?.glyphs ?? [];
        let lyricFirst = visualStart;
        let lyricLast = visualStart;
        for (const glyph of followGlyphs) {
          const start = glyph.motion.startTime;
          if (start < lyricFirst) lyricFirst = start;
          if (start > lyricLast) lyricLast = start;
        }
        const lyricProgress =
          lyricLast > lyricFirst
            ? Math.max(0, Math.min(1, (time - lyricFirst) / (lyricLast - lyricFirst)))
            : 1;
        const panSoft = WENFLASH_FOLLOW_PAN_SOFT / wenflashCameraSpeed(lyricProgress);
        const zoomSoft = WENFLASH_FOLLOW_ZOOM_SOFT / wenflashCameraZoomSpeed(lyricProgress);
        const x = smoothDamp(this.followX, targetX, this.followVX, panSoft, cameraDt);
        this.followX = x.value;
        this.followVX = x.velocity;
        const y = smoothDamp(this.followY, targetY, this.followVY, panSoft, cameraDt);
        this.followY = y.value;
        this.followVY = y.velocity;
        const zoom = smoothDamp(this.followZoom, targetZoom, this.followVZoom, zoomSoft, cameraDt);
        this.followZoom = zoom.value;
        this.followVZoom = zoom.velocity;
        const rollTravel = Math.abs(targetRoll - this.followRotation);
        const rollSoft = Math.min(
          3.2,
          Math.max(0.35, WENFLASH_FOLLOW_ROLL_SOFT + rollTravel * 0.18),
        );
        const roll = smoothDamp(
          this.followRotation,
          targetRoll,
          this.followVRoll,
          rollSoft,
          cameraDt,
        );
        this.followRotation = roll.value;
        this.followVRoll = roll.velocity;
        this.cameraSampleTime = time;
      }
      this.followTime = time;

      const zoomed = this.followZoom;
      const shakeRoll = this.followRotation + impactRoll;
      const rollCos = Math.cos(shakeRoll);
      const rollSin = Math.sin(shakeRoll);
      const panX = this.followX * zoomed + impactKickX;
      const panY = this.followY * zoomed + impactKickY;
      this.sceneContainer.pivot.set(width / 2, height / 2);
      this.sceneContainer.rotation = shakeRoll;
      this.sceneContainer.position.set(
        width / 2 + panX * rollCos - panY * rollSin,
        height / 2 + panX * rollSin + panY * rollCos,
      );
      this.sceneContainer.scale.set(zoomed * impactZoom * impactDolly);
    }

    this.updateLetterbox(width, height, time);
  };

  private updateLetterbox(width: number, height: number, time?: number) {
    if (!this.letterbox) return;
    const limit = Math.min(0.3, Math.max(0, wenflashLetterboxPercent()));
    const zoom = Math.max(0.01, this.sceneContainer.scale.x);
    this.letterbox.params.uViewWidth = width;
    if (time !== undefined) {
      const rollGain = this.options.cameraFollow
        ? -this.options.tuning.glyphMotion *
          resolveAnimationScale(this.options.theme) *
          wenflashCameraRotation()
        : 1;
      const strength = wenflashLineRotation() * rollGain;
      const overlap = wenflashCameraOverlap();
      if (
        this.rollTrackProgram !== this.options.program ||
        this.rollTrackStrength !== strength ||
        this.rollTrackOverlap !== overlap
      ) {
        this.rollTrack = buildWenflashRollTrack(this.options.program, strength, overlap);
        this.rollTrackOverlap = overlap;
        this.rollTrackProgram = this.options.program;
        this.rollTrackStrength = strength;
      }
      this.letterbox.params.uAngle = sampleWenflashRoll(this.rollTrack, time);
    }
    this.letterbox.params.uViewHeight = height;
    this.letterbox.params.uThickness = (height * limit) / (1 + Math.pow(zoom, 4));
    this.letterbox.filter.enabled = limit > 0;
  }

  /** 切换图形排版时关闭镜头跟随，切回横排/竖排时开启 */
  setCameraFollow(enabled: boolean) {
    this.options.cameraFollow = enabled;
    if (enabled) return;
    this.followX = 0;
    this.followY = 0;
    this.followZoom = 1;
    this.followRotation = 0;
    this.followVX = 0;
    this.followVY = 0;
    this.followVZoom = 0;
    this.followVRoll = 0;
    this.cameraSampleTime = 0;
    this.sceneContainer.pivot.set(0, 0);
    this.sceneContainer.position.set(0, 0);
    this.sceneContainer.scale.set(1);
    this.sceneContainer.rotation = 0;
  }

  /** 更新字号缩放与静态预览模式标记 */
  setRenderFlags(flags: {
    lyricsFontScale: number;
    staticMode: boolean;
    renderScale?: LyricRenderScale;
  }) {
    if (this.destroyed) return;
    const scaleChanged =
      this.options.lyricsFontScale !== flags.lyricsFontScale ||
      this.options.staticMode !== flags.staticMode ||
      this.options.renderScale !== flags.renderScale;
    this.options.lyricsFontScale = flags.lyricsFontScale;
    this.options.staticMode = flags.staticMode;
    this.options.renderScale = flags.renderScale;
    if (scaleChanged) {
      const nextResolution = this.resolveRenderResolution(this.options.tuning);
      if (nextResolution !== this.renderResolution) {
        this.renderResolution = nextResolution;
        this.app.renderer.resolution = nextResolution;
      }
      this.songSwap.dropStaged();
      this.clearScenes();
      this.rebuildPrintPass(this.options.tuning, this.options.tuning, true);
    }
  }

  /** 主动渲染单帧画面 */
  renderOnce() {
    if (this.destroyed || !this.app.canvas.isConnected) return;
    this.renderFrame();
    if (this.destroyed) return;
    this.app.renderer.render(this.app.stage);
  }

  /** 仅在仍有弹簧/撞击余震或两帧交接未完成时继续驱动动画循环 */
  isAnimating() {
    if (this.destroyed) return false;
    return (
      this.songSwap.active ||
      this.impacts.length > 0 ||
      Math.hypot(this.followVX, this.followVY) > 0.5 ||
      Math.abs(this.followVZoom) > 0.002 ||
      Math.abs(this.followVRoll) > 0.002
    );
  }

  swapSong(next: TemperaSongContext, signal?: AbortSignal): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    if (
      next.seed === this.options.songSeed ||
      this.songSwap.active ||
      this.lastWidth === 0 ||
      this.options.program.paragraphs.length === 0 ||
      this.options.paused ||
      signal?.aborted
    ) {
      this.commitSongContext(next);
      if (this.options.paused) this.renderOnce();
      return Promise.resolve();
    }
    return this.songSwap.begin(next, signal);
  }

  private commitSongContext(next: TemperaSongContext, staged?: TemperaStagedSong | null) {
    this.options.songSeed = next.seed;
    this.options.program = next.program;
    this.options.theme = next.theme;
    this.options.coverColors = next.coverColors;
    this.options.flowStyle = next.flowStyle;
    if (staged) {
      this.retireScenes();
      staged.scene.container.visible = true;
      this.sceneContainer.addChild(staged.scene.container);
      this.sceneCache.adopt(staged.index, staged.scene);
      this.activeParagraphIndex = staged.index;
    } else {
      this.clearScenes();
    }
  }

  private stageSong(song: TemperaSongContext): TemperaStagedSong | null {
    const index = findTemperaParagraphIndexAtTime(song.program, this.options.currentTime.get());
    if (index < 0 || index >= song.program.paragraphs.length) return null;
    const scene = buildTemperaScene(
      this.pixi,
      this.sceneBuildOptions(song, index),
      song.program.paragraphs[index]!,
    );
    scene.container.visible = false;
    this.sceneContainer.addChild(scene.container);
    return { scene, index };
  }

  setTuning(tuning: WenflashRuntimeTuning) {
    if (this.destroyed) return;
    const previous = this.options.tuning;
    this.options.tuning = tuning;
    this.rebuildPrintPass(previous, tuning);
    const resolution = this.resolveRenderResolution(tuning);
    if (resolution !== this.renderResolution) {
      this.renderResolution = resolution;
      this.app.renderer.resolution = resolution;
    }
    if (requiresTemperaSceneRebuild(previous, tuning)) {
      this.songSwap.dropStaged();
      this.clearScenes();
    }
    if (this.options.paused) this.renderOnce();
  }

  private rebuildPrintPass(
    previous: WenflashRuntimeTuning,
    next: WenflashRuntimeTuning,
    force = false,
  ) {
    const key = (t: WenflashRuntimeTuning) =>
      [
        t.postProcessEnabled,
        t.postProcessLensDistortion,
        t.postProcessRgbShift,
        t.postProcessGrain,
        t.postProcessContrast,
        t.postProcessVignette,
      ].join("|");
    if (!force && key(previous) === key(next)) return;
    this.printFilters.forEach((filter) => filter.destroy());
    this.printFilters =
      next.postProcessEnabled && !this.options.staticMode
        ? createWenflashPrintFilters(this.pixi, next, this.printSeed, this.renderResolution)
        : [];
    this.printLayer.filters = this.printFilters.length > 0 ? this.printFilters : null;
    if (this.printFilters.length > 0) {
      const width = this.lastWidth || this.options.host.clientWidth || 1;
      const height = this.lastHeight || this.options.host.clientHeight || 1;
      this.printLayer.filterArea = new this.pixi.Rectangle(0, 0, width, height);
    }
  }

  setPaused(paused: boolean) {
    if (this.destroyed) return;
    this.options.paused = paused;
    if (paused) {
      this.app.stop();
      this.renderOnce();
    } else {
      this.app.start();
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.songSwap.settle(false);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.app.stop();
    this.app.ticker.remove(this.renderFrame);
    this.printFilters.forEach((filter) => filter.destroy());
    this.printFilters = [];
    this.cancelPendingScene();
    this.sceneCache.destroyAll();
    if (this.letterboxLayer) this.letterboxLayer.filters = null;
    this.letterbox?.filter.destroy();
    this.app.destroy({ removeView: true }, { children: true, texture: true });
  }
}
