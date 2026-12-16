import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionValue } from "framer-motion";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import VisualizerWenflash from "@/components/lyrics/zilux/VisualizerWenflash";
import "@/lib/i18n";
import {
  DEFAULT_WENFLASH_TUNING,
  withWenflashConfig,
} from "@/lib/lyrics/zilux/wenflash/wenflashConfig";
import { createWenflashScene } from "@/lib/lyrics/zilux/wenflash/wenflashScene";
import { WenflashPixiRuntime } from "@/lib/lyrics/zilux/wenflash/wenflashRuntime";
import { isWenflashTextInverted } from "@/lib/lyrics/zilux/wenflash/wenflashShotFrame";
import type { ZiluxSongInput } from "@/types/lyrics/zilux/song";
import type { WenflashSceneHandle } from "@/types/lyrics/zilux/wenflash";
import type { WenflashRuntimeOptions } from "@/types/lyrics/zilux/wenflashRuntime";

function makeSong(startMs: number): ZiluxSongInput {
  return {
    trackKey: "wenflash-test-track",
    durationMs: 10_000,
    album: "",
    artist: "",
    title: "",
    lines: [
      {
        text: "Test",
        timeMs: startMs,
        durationMs: 1000,
        translation: "",
        words: [{ text: "Test", startMs, endMs: startMs + 1000 }],
      },
    ],
  };
}

function mockRuntime({ currentTime }: WenflashRuntimeOptions, frames: number[] = []) {
  const destroy = vi.fn(() => {});
  const swapSong = vi.fn<WenflashPixiRuntime["swapSong"]>(async () => {});
  const runtime = {
    destroy,
    isAnimating: () => false,
    renderOnce: () => frames.push(currentTime.get()),
    setRenderFlags: () => {},
    setTuning: () => {},
    swapSong,
  } as unknown as WenflashPixiRuntime;
  return { destroy, frames, runtime, swapSong };
}

describe("Wenflash scene", () => {
  let scene: WenflashSceneHandle | undefined;
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

  beforeEach(() => {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        fonts: { ready: Promise.resolve() },
        createElement: () => ({ isConnected: true, style: {}, remove() {} }),
      },
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { requestAnimationFrame: () => 1, cancelAnimationFrame() {} },
    });
  });

  afterEach(() => {
    scene?.dispose();
    scene = undefined;
    vi.restoreAllMocks();
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });

  it("recompiles changed timestamps for the same song and lyric text", async () => {
    const runtimes: ReturnType<typeof mockRuntime>[] = [];
    const create = vi.spyOn(WenflashPixiRuntime, "create").mockImplementation(async (options) => {
      const instance = mockRuntime(options);
      runtimes.push(instance);
      return instance.runtime;
    });
    scene = createWenflashScene();
    scene.setSong(makeSong(1000));
    await scene.ready();
    expect(create.mock.calls[0]?.[0].program.paragraphs[0]?.startTime).toBe(1);

    scene.setSong(makeSong(2500));
    scene.update(2600, false);
    expect(runtimes[0]?.swapSong.mock.calls[0]?.[0].program.paragraphs[0]?.startTime).toBe(2.5);
  });

  it("paints a paused seek immediately while keeping the playing frame cap", async () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    const frames: number[] = [];
    vi.spyOn(WenflashPixiRuntime, "create").mockImplementation(
      async (options) => mockRuntime(options, frames).runtime,
    );
    scene = createWenflashScene({ tuning: { renderFps: 2 } });
    await scene.ready();

    clock.mockReturnValue(1010);
    scene.update(2000, true);
    expect(frames).toEqual([0]);
    scene.update(2000, false);
    scene.update(4000, false);
    expect(frames).toEqual([0, 2, 4]);
  });

  it("reports initialization failure once and can recover on explicit retry", async () => {
    const error = new Error("WebGL unavailable");
    const onError = vi.fn(() => {});
    const onPainted = vi.fn(() => {});
    const create = vi
      .spyOn(WenflashPixiRuntime, "create")
      .mockRejectedValueOnce(error)
      .mockImplementation(async (options) => mockRuntime(options).runtime);
    scene = createWenflashScene({ onError, onPainted });
    await expect(scene.ready()).rejects.toThrow(error);
    scene.update(1000, true);
    scene.update(1200, false);
    expect(create).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(error);
    expect(onPainted).not.toHaveBeenCalled();

    await scene.ready();
    expect(create).toHaveBeenCalledTimes(2);
    expect(onPainted).toHaveBeenCalledTimes(1);
  });

  it("recreates the renderer with changed antialiasing at the current playhead", async () => {
    const runtimes: ReturnType<typeof mockRuntime>[] = [];
    const create = vi.spyOn(WenflashPixiRuntime, "create").mockImplementation(async (options) => {
      const instance = mockRuntime(options);
      runtimes.push(instance);
      return instance.runtime;
    });
    scene = createWenflashScene({ antialiasMode: "on" });
    scene.setSong(makeSong(1000));
    scene.update(4000, false);
    await scene.ready();
    scene.setRenderFlags({
      antialiasMode: "off",
      lyricsFontScale: 1,
      staticMode: false,
      transparentBackground: false,
    });
    await scene.ready();

    expect(create.mock.calls.map(([options]) => options.antialiasMode)).toEqual(["on", "off"]);
    expect(runtimes[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(runtimes[1]?.frames).toEqual([4]);
    expect(create.mock.calls[1]?.[0].program.paragraphs[0]?.startTime).toBe(1);
  });
});

describe("Wenflash text inversion", () => {
  it("uses the current shot time and ends the effect without a persistent inversion", () => {
    const shot = { id: "keyword", slices: [], startTime: 1 };
    const invertTuning = { ...DEFAULT_WENFLASH_TUNING, textColorMode: "invert" as const };
    withWenflashConfig(invertTuning, 1, () => {
      expect(isWenflashTextInverted(shot, 1, 0.99)).toBe(false);
      expect(isWenflashTextInverted(shot, 1, 1.07)).toBe(true);
      expect(isWenflashTextInverted(shot, 1, 1.25)).toBe(false);
      expect(isWenflashTextInverted(shot, 1, 1.02)).toBe(false);
    });
    withWenflashConfig({ ...invertTuning, invertFlash: false }, 2, () => {
      expect(isWenflashTextInverted(shot, 1, 1.07)).toBe(false);
    });
  });
});

it("renders translation and romanization from the shared subtitle overlay in Wenflash", () => {
  const energy = motionValue(0);
  const markup = renderToStaticMarkup(
    createElement(VisualizerWenflash, {
      audioBands: { bass: energy, lowMid: energy, mid: energy, vocal: energy, treble: energy },
      audioPower: energy,
      background: { transparent: true },
      currentLineIndex: 0,
      currentTime: motionValue(1),
      isDaylight: false,
      lines: [
        {
          fullText: "君の名は",
          startTime: 0,
          endTime: 2,
          words: [],
          translation: "你的名字",
          romanization: "kimi no na wa",
        },
      ],
      subtitleContentMode: "both",
      theme: {
        name: "test",
        backgroundColor: "#000000",
        primaryColor: "#ffffff",
        secondaryColor: "#999999",
        accentColor: "#3377ff",
        fontStyle: "sans",
        animationIntensity: "normal",
      },
    }),
  );
  expect(markup).toContain("你的名字");
  expect(markup).toContain("kimi no na wa");
});
