import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NativeAudioSnapshot } from "@shared/contract/nativeAudio";

type AutoMixStoreModule = typeof import("@/store/module/automix");

const EMPTY_SNAPSHOT: NativeAudioSnapshot = {
  durationMs: 180_000,
  error: null,
  generation: 1,
  loadId: "load-1",
  phase: "playing",
  playbackRate: 1,
  positionMs: 175_000,
  volume: 80,
};

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      return store.get(key) ?? null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(key);
    },
    setItem(key, value) {
      store.set(key, value);
    },
  };
}

describe("useAutoMixStore", () => {
  let storage: Storage;
  let mod: AutoMixStoreModule;

  beforeEach(async () => {
    storage = createMemoryStorage();
    vi.resetModules();
    vi.stubGlobal("localStorage", storage);
    mod = await import("@/store/module/automix");
    mod.setAutoMixRuntimeSync(null);
    mod.useAutoMixStore.getState().reset();
  });

  afterEach(() => {
    mod.setAutoMixRuntimeSync(null);
    vi.unstubAllGlobals();
  });

  it("initializes with pure-DSP AutoMix defaults and no active transition", () => {
    const state = mod.useAutoMixStore.getState();
    expect(state.mode).toBe(mod.DEFAULT_AUTOMIX_CONFIG.mode);
    expect(state.crossfadePreference).toBe(mod.DEFAULT_AUTOMIX_CONFIG.crossfadePreference);
    expect(state.allowZeroModelFallback).toBe(true);
    expect(state.activeTransition).toBeNull();
  });

  it("normalizes corrupted or partial persisted state safely", () => {
    expect(mod.normalizeAutoMixPersistedState(null)).toEqual(mod.DEFAULT_AUTOMIX_CONFIG);
    expect(mod.normalizeAutoMixPersistedState("invalid")).toEqual(mod.DEFAULT_AUTOMIX_CONFIG);
    expect(
      mod.normalizeAutoMixPersistedState({
        mode: "unknown-mode",
        crossfadePreference: "ultra",
        allowZeroModelFallback: "yes",
      }),
    ).toEqual(mod.DEFAULT_AUTOMIX_CONFIG);
    expect(
      mod.normalizeAutoMixPersistedState({
        mode: "crossfade",
        crossfadePreference: "eager",
        allowZeroModelFallback: false,
      }),
    ).toEqual({
      mode: "crossfade",
      crossfadePreference: "eager",
      allowZeroModelFallback: false,
    });
  });

  it("persists preferences without transient state and normalizes on rehydrate", async () => {
    mod.useAutoMixStore.getState().setMode("crossfade");
    mod.useAutoMixStore.getState().setCrossfadePreference("eager");
    mod.useAutoMixStore.getState().setAllowZeroModelFallback(false);
    mod.useAutoMixStore.getState().applyTransitionEvent({
      type: "transition-changed",
      active: true,
      mode: "crossfade",
      reason: "quiet",
      fadeSeconds: 2.5,
      snapshot: EMPTY_SNAPSHOT,
    });

    const persistedRaw = storage.getItem(mod.AUTOMIX_STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    const persisted = JSON.parse(persistedRaw ?? "{}") as { state?: Record<string, unknown> };
    expect(persisted.state).toEqual({
      mode: "crossfade",
      crossfadePreference: "eager",
      allowZeroModelFallback: false,
    });
    expect(persisted.state).not.toHaveProperty("activeTransition");

    storage.setItem(
      mod.AUTOMIX_STORAGE_KEY,
      JSON.stringify({
        state: {
          mode: "bogus",
          crossfadePreference: "max",
          allowZeroModelFallback: 123,
        },
        version: 0,
      }),
    );
    await mod.useAutoMixStore.persist.rehydrate();
    expect(mod.useAutoMixStore.getState().mode).toBe(mod.DEFAULT_AUTOMIX_CONFIG.mode);
    expect(mod.useAutoMixStore.getState().crossfadePreference).toBe(
      mod.DEFAULT_AUTOMIX_CONFIG.crossfadePreference,
    );
    expect(mod.useAutoMixStore.getState().allowZeroModelFallback).toBe(true);
  });

  it("updates persisted preferences and notifies the runtime sync hook", () => {
    const onSync = vi.fn();
    mod.setAutoMixRuntimeSync(onSync);

    mod.useAutoMixStore.getState().setMode("crossfade");
    mod.useAutoMixStore.getState().setCrossfadePreference("conservative");
    mod.useAutoMixStore.getState().setAllowZeroModelFallback(false);

    const state = mod.useAutoMixStore.getState();
    expect(state.mode).toBe("crossfade");
    expect(state.crossfadePreference).toBe("conservative");
    expect(state.allowZeroModelFallback).toBe(false);
    expect(onSync).toHaveBeenLastCalledWith({
      mode: "crossfade",
      crossfadePreference: "conservative",
      allowZeroModelFallback: false,
    });
  });

  it("updates and clears transient activeTransition from transition-changed events", () => {
    mod.useAutoMixStore.getState().applyTransitionEvent({
      type: "transition-changed",
      active: true,
      mode: "automix",
      reason: "planned",
      fadeSeconds: 4.25,
      snapshot: EMPTY_SNAPSHOT,
    });

    expect(mod.useAutoMixStore.getState().activeTransition).toEqual({
      mode: "automix",
      reason: "planned",
      fadeSeconds: 4.25,
    });

    mod.useAutoMixStore.getState().applyTransitionEvent({
      type: "transition-changed",
      active: true,
      mode: "gapless",
      reason: "eof",
      fadeSeconds: Number.NaN,
      snapshot: EMPTY_SNAPSHOT,
    });

    expect(mod.useAutoMixStore.getState().activeTransition).toEqual({
      mode: "gapless",
      reason: "eof",
      fadeSeconds: null,
    });

    mod.useAutoMixStore.getState().applyTransitionEvent({
      type: "transition-changed",
      active: false,
      snapshot: EMPTY_SNAPSHOT,
    });

    expect(mod.useAutoMixStore.getState().activeTransition).toBeNull();
  });

  it("falls back to safe defaults on active transition event with missing metadata", () => {
    mod.useAutoMixStore.getState().setMode("crossfade");
    mod.useAutoMixStore.getState().applyTransitionEvent({
      type: "transition-changed",
      active: true,
      snapshot: EMPTY_SNAPSHOT,
    });

    expect(mod.useAutoMixStore.getState().activeTransition).toEqual({
      mode: "crossfade",
      reason: "planned",
      fadeSeconds: null,
    });

    mod.useAutoMixStore.getState().setMode("off");
    mod.useAutoMixStore.getState().applyTransitionEvent({
      type: "transition-changed",
      active: true,
      fadeSeconds: -1,
      snapshot: EMPTY_SNAPSHOT,
    });

    expect(mod.useAutoMixStore.getState().activeTransition).toEqual({
      mode: "crossfade",
      reason: "planned",
      fadeSeconds: null,
    });
  });
});
