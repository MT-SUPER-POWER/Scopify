import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { AcrylicButton } from "@scopify/ui/scopify/components/acrylic-button";
import { useTranslation } from "react-i18next";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { runtime } from "@/lib/runtime";
import { useAudioOutputStore } from "@/store/module/audioOutput";
import type { AudioOutputDevicesErrorKey } from "@/types/audio/output";

export function AudioOutputDevicePanel() {
  const { t } = useTranslation();
  const availability = useAudioOutputStore((state) => state.availability);
  const devices = useAudioOutputStore((state) => state.devices);
  const selectedDeviceId = useAudioOutputStore((state) => state.selectedDeviceId);
  const setDevices = useAudioOutputStore((state) => state.setDevices);
  const setSelectedDeviceId = useAudioOutputStore((state) => state.setSelectedDeviceId);
  const [isLoading, setIsLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<AudioOutputDevicesErrorKey | null>(null);

  const isAvailable = availability?.available === true;

  const refreshDevices = async () => {
    setIsLoading(true);
    try {
      setDevices(await runtime.nativeAudio.getOutputDevices());
      setErrorKey(null);
    } catch {
      setErrorKey("audioSettings.outputLoadFailed");
    } finally {
      setIsLoading(false);
    }
  };

  const selectDevice = async (deviceId: string) => {
    try {
      const normalized = deviceId === "default" ? null : deviceId;
      const result = await runtime.nativeAudio.setOutputDevice(normalized);
      if (result.status !== "accepted") {
        setErrorKey("audioSettings.outputSelectFailed");
        return;
      }
      setSelectedDeviceId(normalized ?? "");
      setErrorKey(null);
    } catch {
      setErrorKey("audioSettings.outputSelectFailed");
    }
  };

  if (availability && !availability.available) {
    return (
      <p className="py-4 text-sm text-destructive">
        {t("audioSettings.nativeEngineUnavailable", { reason: availability.diagnostic })}
      </p>
    );
  }

  const defaultDevice = devices.find((device) => device.isDefault) ?? null;
  const defaultOutputLabel = defaultDevice
    ? t("audioSettings.outputDefaultWithName", { name: defaultDevice.name })
    : t("audioSettings.outputDefault");
  const outputItems = devices
    .filter((device) => device.id && device.id !== "default")
    .map((device) => ({ id: device.id, label: device.name }));

  return (
    <div className="space-y-2 py-1">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select
            disabled={!isAvailable || isLoading}
            onValueChange={(deviceId) => void selectDevice(deviceId)}
            value={selectedDeviceId || "default"}
          >
            <SelectTrigger
              aria-label={t("audioSettings.outputTitle")}
              className="h-10 w-full rounded-xl border-acrylic-border bg-content/[0.05] shadow-none hover:bg-content/[0.08]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start" className="z-2001" position="popper">
              <SelectItem value="default">{defaultOutputLabel}</SelectItem>
              {outputItems.map((device) => (
                <SelectItem key={device.id} value={device.id}>
                  {device.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <AcrylicButton
          aria-label={t("audioSettings.outputRefresh")}
          className="h-10 w-10 shrink-0 rounded-xl p-0"
          disabled={!isAvailable || isLoading}
          onClick={() => void refreshDevices()}
          size="icon"
          title={t("audioSettings.outputRefresh")}
          variant="default"
        >
          <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
        </AcrylicButton>
      </div>
      {errorKey ? <p className="text-xs text-destructive">{t(errorKey)}</p> : null}
    </div>
  );
}
