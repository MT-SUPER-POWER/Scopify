import type {
  NativeAudioAvailability,
  NativeAudioDevice,
  NativeAudioStreamInfo,
} from "@shared/contract/nativeAudio";

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export type AudioOutputDevicesErrorKey =
  | "audioSettings.outputLoadFailed"
  | "audioSettings.outputSelectFailed"
  | "audioSettings.inputAccessFailed";

export interface AudioOutputStore {
  availability: NativeAudioAvailability | null;
  devices: NativeAudioDevice[];
  exclusiveMode: boolean;
  isPopoverOpen: boolean;
  lastFallbackReason: string | null;
  selectedDeviceId: string;
  selectedInputDeviceId: string;
  streamInfo: NativeAudioStreamInfo | null;
  setAvailability: (availability: NativeAudioAvailability | null) => void;
  setDevices: (devices: NativeAudioDevice[]) => void;
  setExclusiveMode: (enabled: boolean) => void;
  setLastFallbackReason: (reason: string | null) => void;
  setPopoverOpen: (open: boolean) => void;
  setSelectedDeviceId: (deviceId: string) => void;
  setSelectedInputDeviceId: (deviceId: string) => void;
  setStreamInfo: (info: NativeAudioStreamInfo | null) => void;
  togglePopover: () => void;
}
