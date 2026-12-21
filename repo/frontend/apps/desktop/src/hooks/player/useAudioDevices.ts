import { useCallback, useEffect, useRef, useState } from "react";

import type { AudioDeviceOption, AudioOutputDevicesErrorKey } from "@/types/audio/output";

let cachedInputDevices: MediaDeviceInfo[] | null = null;

/** Enumerates microphone input devices and checks browser permission on user request. */
export function useAudioDevices() {
  const isSupported =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.enumerateDevices === "function";
  const [devices, setDevices] = useState<MediaDeviceInfo[]>(() => cachedInputDevices ?? []);
  const [hasLoaded, setHasLoaded] = useState(() => cachedInputDevices !== null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<AudioOutputDevicesErrorKey | null>(null);
  const isLoadingRef = useRef(false);

  const load = useCallback(async () => {
    if (!isSupported) {
      setDevices([]);
      return;
    }
    if (isLoadingRef.current) return;

    isLoadingRef.current = true;
    setIsLoading(true);
    setErrorKey(null);
    try {
      const enumerated = await navigator.mediaDevices.enumerateDevices();
      cachedInputDevices = enumerated.filter((device) => device.kind === "audioinput");
      setDevices(cachedInputDevices);
      setHasLoaded(true);
    } catch {
      setErrorKey("audioSettings.inputAccessFailed");
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
    }
  }, [isSupported]);

  const ensureLoaded = useCallback(() => {
    if (cachedInputDevices === null && !isLoadingRef.current) void load();
  }, [load]);

  const refresh = useCallback(() => {
    cachedInputDevices = null;
    return load();
  }, [load]);

  const requestInputAccess = useCallback(
    async (deviceId: string) => {
      if (typeof navigator.mediaDevices?.getUserMedia !== "function") {
        setErrorKey("audioSettings.inputAccessFailed");
        return false;
      }
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId && deviceId !== "default" ? { deviceId: { exact: deviceId } } : true,
        });
        cachedInputDevices = null;
        await load();
        return true;
      } catch {
        setErrorKey("audioSettings.inputAccessFailed");
        return false;
      } finally {
        stream?.getTracks().forEach((track) => track.stop());
      }
    },
    [load],
  );

  useEffect(() => {
    if (!isSupported || !hasLoaded) return;
    const handleDeviceChange = () => {
      cachedInputDevices = null;
      void load();
    };
    navigator.mediaDevices.addEventListener("devicechange", handleDeviceChange);
    return () => navigator.mediaDevices.removeEventListener("devicechange", handleDeviceChange);
  }, [hasLoaded, isSupported, load]);

  return {
    inputDevices: devices.map<AudioDeviceOption>((device) => ({
      deviceId: device.deviceId,
      label: device.label,
    })),
    ensureLoaded,
    errorKey,
    isLoading,
    refresh,
    requestInputAccess,
    setErrorKey,
  };
}
