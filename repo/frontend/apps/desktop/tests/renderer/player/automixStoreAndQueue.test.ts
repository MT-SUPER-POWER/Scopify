import { beforeEach, describe, expect, it, vi } from "vitest";

import { createPlaybackQueue, type PlaybackQueueSnapshot } from "@/lib/player/playbackQueue";

const release = vi.hoisted(() => vi.fn());
vi.mock("@/lib/player/automix/analysisGpu", () => ({
  probeWebGpuAvailable: async () => true,
  releaseAnalysisGpu: release,
}));
vi.mock("@/lib/runtime", () => ({ runtime: { aiModels: {} } }));

const { useAutomixStore } = await import("@/store/module/automix");
const { useStemMixerStore } = await import("@/store/module/stemMixer");
const { isAiModelReady } = await import("@/store/module/aiModels");
const { isAutomixRunnable, toAutomixLines } = await import("@/hooks/player/useAutomixDecks");

describe("automix / stem mixer stores", () => {
  beforeEach(() => {
    useAutomixStore.setState({ experimentEnabled: false, enabled: false });
    useStemMixerStore.setState({ experimentEnabled: false, enabled: false });
    release.mockClear();
  });

  it("only turns on while the experiment is on", () => {
    useAutomixStore.getState().setEnabled(true);
    expect(useAutomixStore.getState().enabled).toBe(false);
    useAutomixStore.getState().setExperimentEnabled(true);
    useAutomixStore.getState().setEnabled(true);
    expect(useAutomixStore.getState().enabled).toBe(true);
  });

  it("turning the experiment off disables the feature and frees the GPU but keeps prefs", () => {
    const store = useAutomixStore.getState();
    store.setExperimentEnabled(true);
    store.setEnabled(true);
    store.setMode("crossfade");
    store.setCrossfadeMaxSec(6);
    store.setExperimentEnabled(false);
    const state = useAutomixStore.getState();
    expect(state.enabled).toBe(false);
    expect(state.mode).toBe("crossfade");
    expect(state.crossfadeMaxSec).toBe(6);
    expect(release).toHaveBeenCalled();
  });

  it("clamps the crossfade length", () => {
    useAutomixStore.getState().setCrossfadeMaxSec(9_999);
    expect(useAutomixStore.getState().crossfadeMaxSec).toBeLessThanOrEqual(25);
    useAutomixStore.getState().setCrossfadeMaxSec(-3);
    expect(useAutomixStore.getState().crossfadeMaxSec).toBeGreaterThanOrEqual(1);
  });

  it("keeps Automix and the stem mixer mutually exclusive at runtime", () => {
    useAutomixStore.getState().setExperimentEnabled(true);
    useStemMixerStore.getState().setExperimentEnabled(true);
    useStemMixerStore.getState().setEnabled(true);
    expect(useStemMixerStore.getState().enabled).toBe(true);
    useAutomixStore.getState().setEnabled(true);
    expect(useStemMixerStore.getState().enabled).toBe(false);
    useStemMixerStore.getState().setEnabled(true);
    expect(useAutomixStore.getState().enabled).toBe(false);
    expect(useStemMixerStore.getState().enabled).toBe(true);
  });

  it("stem mixer experiment off forces it off but keeps gains", () => {
    const store = useStemMixerStore.getState();
    store.setExperimentEnabled(true);
    store.setEnabled(true);
    store.applyPreset("karaoke");
    const gains = useStemMixerStore.getState().gains;
    store.setExperimentEnabled(false);
    expect(useStemMixerStore.getState().enabled).toBe(false);
    expect(useStemMixerStore.getState().gains).toEqual(gains);
  });
});

describe("isAutomixRunnable", () => {
  const base = {
    enabled: true,
    experimentEnabled: true,
    mode: "automix" as const,
    modelsReady: { beatThis: true, htdemucs: true },
    stemMixerEnabled: false,
  };
  it("needs both models for automix mode but none for crossfade", () => {
    expect(isAutomixRunnable(base)).toBe(true);
    expect(isAutomixRunnable({ ...base, modelsReady: { beatThis: true, htdemucs: false } })).toBe(
      false,
    );
    expect(
      isAutomixRunnable({
        ...base,
        mode: "crossfade",
        modelsReady: { beatThis: false, htdemucs: false },
      }),
    ).toBe(true);
  });
  it("yields to the stem mixer and to the switches", () => {
    expect(isAutomixRunnable({ ...base, stemMixerEnabled: true })).toBe(false);
    expect(isAutomixRunnable({ ...base, enabled: false })).toBe(false);
    expect(isAutomixRunnable({ ...base, experimentEnabled: false })).toBe(false);
  });
});

describe("isAiModelReady / toAutomixLines", () => {
  it("reads readiness from the snapshot", () => {
    const snapshot = {
      directory: "/m",
      entries: [
        { id: "beat_this", state: "ready" },
        { id: "htdemucs", state: "downloading" },
      ],
    };
    expect(isAiModelReady(snapshot as never, "beat_this")).toBe(true);
    expect(isAiModelReady(snapshot as never, "htdemucs")).toBe(false);
    expect(isAiModelReady(null, "beat_this")).toBe(false);
  });
  it("converts lyric lines to seconds", () => {
    expect(toAutomixLines(null)).toBeNull();
    const lines = toAutomixLines({ lrc: { lyric: "[00:01.00]a\n[00:03.00]b" } } as never);
    expect(lines?.[0]).toMatchObject({ fullText: "a", startTime: 1 });
  });
});

describe("peekNextTrack", () => {
  const queue = createPlaybackQueue<string>(
    (tracks) => [...tracks].reverse(),
    (track) => track,
  );
  const snapshot = (
    over: Partial<PlaybackQueueSnapshot<string>> = {},
  ): PlaybackQueueSnapshot<string> => ({
    historyIndex: 0,
    historyStack: [0],
    isShuffle: false,
    originalQueue: ["a", "b", "c"],
    playlistId: null,
    queue: ["a", "b", "c"],
    queueIndex: 0,
    repeatMode: "off",
    ...over,
  });
  const peek = (s: PlaybackQueueSnapshot<string>) => queue.peekNextTrack(s, { currentTrack: "a" });

  it("returns the following track without touching the snapshot", () => {
    const s = snapshot();
    expect(peek(s)).toBe("b");
    expect(s.queueIndex).toBe(0);
  });
  it("is null for repeat-one and the end of the queue with repeat off", () => {
    expect(peek(snapshot({ repeatMode: "one" }))).toBeNull();
    expect(peek(snapshot({ queueIndex: 2, historyIndex: 2, historyStack: [0, 1, 2] }))).toBeNull();
  });
  it("wraps with repeat-all unless shuffled", () => {
    const end = { queueIndex: 2, historyIndex: 2, historyStack: [0, 1, 2] };
    expect(peek(snapshot({ ...end, repeatMode: "all" }))).toBe("a");
    expect(peek(snapshot({ ...end, repeatMode: "all", isShuffle: true }))).toBeNull();
  });
});
