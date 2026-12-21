import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AutoMixConfig, AutoMixMode, CrossfadePreference } from "@shared/contract/automix";
import type {
  NativeAudioTransitionMode,
  NativeAudioTransitionReason,
} from "@shared/contract/nativeAudio";
import { runtime } from "@/lib/runtime";
import type {
  ActiveAutoMixTransition,
  AutoMixPersistedState,
  AutoMixRuntimeSync,
  AutoMixStore,
  AutoMixTransitionChangedEvent,
} from "@/types/audio/automix";

export const AUTOMIX_STORAGE_KEY = "automix-settings-storage";

export const AUTOMIX_MODE_OPTIONS: readonly AutoMixMode[] = [
  "off",
  "gapless",
  "crossfade",
  "automix",
];

export const AUTOMIX_CROSSFADE_PREFERENCE_OPTIONS: readonly CrossfadePreference[] = [
  "conservative",
  "balanced",
  "eager",
];

const NATIVE_TRANSITION_MODES: readonly NativeAudioTransitionMode[] = [
  "gapless",
  "crossfade",
  "automix",
];

const NATIVE_TRANSITION_REASONS: readonly NativeAudioTransitionReason[] = [
  "quiet",
  "planned",
  "eof",
  "deadline",
];

export const DEFAULT_AUTOMIX_CONFIG: Readonly<AutoMixConfig> = {
  mode: "automix",
  crossfadePreference: "balanced",
  allowZeroModelFallback: true,
};

function isAutoMixMode(value: unknown): value is AutoMixMode {
  return typeof value === "string" && AUTOMIX_MODE_OPTIONS.some((item) => item === value);
}

function isCrossfadePreference(value: unknown): value is CrossfadePreference {
  return (
    typeof value === "string" && AUTOMIX_CROSSFADE_PREFERENCE_OPTIONS.some((item) => item === value)
  );
}

function isNativeTransitionMode(value: unknown): value is NativeAudioTransitionMode {
  return typeof value === "string" && NATIVE_TRANSITION_MODES.some((item) => item === value);
}

function isNativeTransitionReason(value: unknown): value is NativeAudioTransitionReason {
  return typeof value === "string" && NATIVE_TRANSITION_REASONS.some((item) => item === value);
}

export function normalizeAutoMixPersistedState(raw: unknown): AutoMixPersistedState {
  const candidate =
    typeof raw === "object" && raw !== null ? (raw as Partial<Record<string, unknown>>) : {};
  return {
    mode: isAutoMixMode(candidate.mode) ? candidate.mode : DEFAULT_AUTOMIX_CONFIG.mode,
    crossfadePreference: isCrossfadePreference(candidate.crossfadePreference)
      ? candidate.crossfadePreference
      : DEFAULT_AUTOMIX_CONFIG.crossfadePreference,
    allowZeroModelFallback:
      typeof candidate.allowZeroModelFallback === "boolean"
        ? candidate.allowZeroModelFallback
        : DEFAULT_AUTOMIX_CONFIG.allowZeroModelFallback,
  };
}

function normalizeActiveTransition(
  event: AutoMixTransitionChangedEvent,
  fallbackMode: AutoMixMode,
): ActiveAutoMixTransition | null {
  if (!event.active) return null;
  const resolvedMode: NativeAudioTransitionMode = isNativeTransitionMode(event.mode)
    ? event.mode
    : fallbackMode !== "off"
      ? fallbackMode
      : "crossfade";
  const resolvedReason: NativeAudioTransitionReason = isNativeTransitionReason(event.reason)
    ? event.reason
    : "planned";
  const fadeSeconds =
    typeof event.fadeSeconds === "number" &&
    Number.isFinite(event.fadeSeconds) &&
    event.fadeSeconds >= 0
      ? event.fadeSeconds
      : null;
  return {
    mode: resolvedMode,
    reason: resolvedReason,
    fadeSeconds,
  };
}

let runtimeSyncHandler: AutoMixRuntimeSync | null = null;

/** Registers an optional runtime bridge called whenever persisted AutoMix settings change. */
export function setAutoMixRuntimeSync(handler: AutoMixRuntimeSync | null): void {
  runtimeSyncHandler = handler;
}

function notifyRuntimeSync(state: AutoMixConfig): void {
  runtimeSyncHandler?.({
    mode: state.mode,
    crossfadePreference: state.crossfadePreference,
    allowZeroModelFallback: state.allowZeroModelFallback,
  });
}

export const useAutoMixStore = create<AutoMixStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_AUTOMIX_CONFIG,
      activeTransition: null,
      setMode: (mode) => {
        if (!isAutoMixMode(mode)) return;
        set({ mode });
        notifyRuntimeSync(get());
      },
      setCrossfadePreference: (crossfadePreference) => {
        if (!isCrossfadePreference(crossfadePreference)) return;
        set({ crossfadePreference });
        notifyRuntimeSync(get());
      },
      setAllowZeroModelFallback: (allowZeroModelFallback) => {
        set({ allowZeroModelFallback });
        notifyRuntimeSync(get());
      },
      setActiveTransition: (activeTransition) => set({ activeTransition }),
      applyTransitionEvent: (event) => {
        set({ activeTransition: normalizeActiveTransition(event, get().mode) });
      },
      reset: () => {
        set({ ...DEFAULT_AUTOMIX_CONFIG, activeTransition: null });
        notifyRuntimeSync(get());
      },
    }),
    {
      name: AUTOMIX_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state): AutoMixPersistedState => ({
        mode: state.mode,
        crossfadePreference: state.crossfadePreference,
        allowZeroModelFallback: state.allowZeroModelFallback,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...normalizeAutoMixPersistedState(persisted),
      }),
    },
  ),
);

/**
 * Subscribes to native `transition-changed` events to drive transient UI transition state
 * with zero renderer timers or polling.
 */
export function subscribeAutoMixTransitionEvents(): () => void {
  return runtime.nativeAudio.onEvent((event) => {
    if (event.type !== "transition-changed") return;
    useAutoMixStore.getState().applyTransitionEvent(event);
  });
}
