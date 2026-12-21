import type { AutoMixConfig, AutoMixMode, CrossfadePreference } from "@shared/contract/automix";
import type {
  NativeAudioEvent,
  NativeAudioTransitionMode,
  NativeAudioTransitionReason,
} from "@shared/contract/nativeAudio";

export interface ActiveAutoMixTransition {
  fadeSeconds: number | null;
  mode: NativeAudioTransitionMode;
  reason: NativeAudioTransitionReason;
}

export type AutoMixPersistedState = AutoMixConfig;

export type AutoMixRuntimeSync = (config: AutoMixConfig) => void;

export type AutoMixTransitionChangedEvent = Extract<
  NativeAudioEvent,
  { type: "transition-changed" }
>;

export interface AutoMixStore extends AutoMixConfig {
  activeTransition: ActiveAutoMixTransition | null;
  applyTransitionEvent: (event: AutoMixTransitionChangedEvent) => void;
  reset: () => void;
  setActiveTransition: (transition: ActiveAutoMixTransition | null) => void;
  setAllowZeroModelFallback: (enabled: boolean) => void;
  setCrossfadePreference: (preference: CrossfadePreference) => void;
  setMode: (mode: AutoMixMode) => void;
}
