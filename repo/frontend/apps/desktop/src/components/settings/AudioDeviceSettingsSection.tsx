import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scopify/ui/shadcn/components/select";
import { Switch } from "@scopify/ui/shadcn/components/switch";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAudioDevices } from "@/hooks/player/useAudioDevices";
import { runtime } from "@/lib/runtime";
import { useAudioOutputStore } from "@/store/module/audioOutput";

import { SettingRow, SettingSection } from "./SettingsUI";

export function AudioDeviceSettingsSection() {
  const { t } = useTranslation();
  const availability = useAudioOutputStore((state) => state.availability);
  const devices = useAudioOutputStore((state) => state.devices);
  const selectedOutputDeviceId = useAudioOutputStore((state) => state.selectedDeviceId);
  const selectedInputDeviceId = useAudioOutputStore((state) => state.selectedInputDeviceId);
  const exclusiveMode = useAudioOutputStore((state) => state.exclusiveMode);
  const lastFallbackReason = useAudioOutputStore((state) => state.lastFallbackReason);
  const setDevices = useAudioOutputStore((state) => state.setDevices);
  const setSelectedOutputDeviceId = useAudioOutputStore((state) => state.setSelectedDeviceId);
  const setSelectedInputDeviceId = useAudioOutputStore((state) => state.setSelectedInputDeviceId);
  const setExclusiveMode = useAudioOutputStore((state) => state.setExclusiveMode);
  const setLastFallbackReason = useAudioOutputStore((state) => state.setLastFallbackReason);

  const isAvailable = availability?.available === true;
  const isWindows = typeof navigator !== "undefined" && /win/i.test(navigator.userAgent);

  const {
    ensureLoaded,
    errorKey,
    inputDevices,
    isLoading,
    refresh,
    requestInputAccess,
    setErrorKey,
  } = useAudioDevices();
  const [isRefreshingOutput, setIsRefreshingOutput] = useState(false);
  const [isTestingInput, setIsTestingInput] = useState(false);
  const [inputVerified, setInputVerified] = useState(false);

  useEffect(() => ensureLoaded(), [ensureLoaded]);

  const refreshAllDevices = async () => {
    setIsRefreshingOutput(true);
    try {
      const list = await runtime.nativeAudio.getOutputDevices();
      setDevices(list);
      setErrorKey(null);
    } catch {
      setErrorKey("audioSettings.outputLoadFailed");
    } finally {
      setIsRefreshingOutput(false);
    }
    await refresh();
  };

  const selectOutput = async (deviceId: string) => {
    try {
      const normalized = deviceId === "default" ? null : deviceId;
      const result = await runtime.nativeAudio.setOutputDevice(normalized);
      if (result.status !== "accepted") {
        setErrorKey("audioSettings.outputSelectFailed");
        return;
      }
      setSelectedOutputDeviceId(normalized ?? "");
      setErrorKey(null);
    } catch {
      setErrorKey("audioSettings.outputSelectFailed");
    }
  };

  const verifyInput = async () => {
    setIsTestingInput(true);
    setInputVerified(false);
    const verified = await requestInputAccess(selectedInputDeviceId || "default");
    setInputVerified(verified);
    setIsTestingInput(false);
  };

  const defaultDevice = devices.find((device) => device.isDefault) ?? null;
  const defaultOutputLabel = defaultDevice
    ? t("audioSettings.outputDefaultWithName", { name: defaultDevice.name })
    : t("audioSettings.outputDefault");
  const outputItems = devices
    .filter((device) => device.id && device.id !== "default")
    .map((device) => ({ id: device.id, label: device.name }));
  const busy = isLoading || isRefreshingOutput;

  return (
    <SettingSection
      title={t("audioSettings.devicesTitle")}
      actions={
        <button
          aria-label={`${t("audioSettings.devicesRefresh")}：${t("audioSettings.outputRefresh")}`}
          className="shrink-0 cursor-pointer rounded border border-input p-2 text-foreground transition-colors hover:border-content hover:bg-accent disabled:cursor-wait disabled:opacity-50"
          disabled={busy}
          onClick={() => void refreshAllDevices()}
          title={t("audioSettings.devicesRefreshDescription")}
          type="button"
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
        </button>
      }
    >
      {availability && !availability.available ? (
        <p className="mb-4 text-xs text-destructive">
          {t("audioSettings.nativeEngineUnavailable", { reason: availability.diagnostic })}
        </p>
      ) : null}
      {isAvailable && isWindows ? (
        <SettingRow
          label={t("audioSettings.exclusiveModeTitle")}
          sublabel={
            lastFallbackReason
              ? t("audioSettings.exclusiveModeFallback", { reason: lastFallbackReason })
              : t("audioSettings.exclusiveModeDescription")
          }
          control={
            <Switch
              aria-label={t("audioSettings.exclusiveModeTitle")}
              checked={exclusiveMode}
              onCheckedChange={(checked) => {
                setLastFallbackReason(null);
                setExclusiveMode(checked);
              }}
            />
          }
        />
      ) : null}
      <SettingRow
        isColumn
        label={t("audioSettings.outputTitle")}
        sublabel={t("audioSettings.outputDescription")}
        control={
          <Select
            disabled={!isAvailable || isRefreshingOutput}
            onValueChange={(value) => void selectOutput(value)}
            value={selectedOutputDeviceId || "default"}
          >
            <SelectTrigger aria-label={t("audioSettings.outputTitle")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="default">{defaultOutputLabel}</SelectItem>
              {outputItems.map((device) => (
                <SelectItem key={device.id} value={device.id}>
                  {device.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <SettingRow
        isColumn
        label={t("audioSettings.inputTitle")}
        sublabel={t("audioSettings.inputDescription")}
        control={
          <Select
            disabled={isLoading}
            onValueChange={(value) => {
              setSelectedInputDeviceId(value);
              setInputVerified(false);
            }}
            value={String(selectedInputDeviceId || "default")}
          >
            <SelectTrigger aria-label={t("audioSettings.inputTitle")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="default">{t("audioSettings.inputDefault")}</SelectItem>
              {inputDevices
                .filter((device) => device.deviceId !== "default")
                .map((device, index) => (
                  <SelectItem key={device.deviceId} value={String(device.deviceId)}>
                    {device.label || t("audioSettings.inputUnnamed", { index: index + 1 })}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        }
      />
      <SettingRow
        label={t("audioSettings.inputAccess")}
        sublabel={
          inputVerified
            ? t("audioSettings.inputVerified")
            : t("audioSettings.inputAccessDescription")
        }
        control={
          <button
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded border border-input px-3.5 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-content hover:bg-accent disabled:cursor-wait disabled:opacity-50"
            disabled={isTestingInput}
            onClick={() => void verifyInput()}
            type="button"
          >
            <ShieldCheck className={inputVerified ? "size-4 text-success" : "size-4"} />
            {isTestingInput ? t("audioSettings.inputTesting") : t("audioSettings.inputTest")}
          </button>
        }
      />
      {errorKey ? <p className="text-xs text-destructive">{t(errorKey)}</p> : null}
    </SettingSection>
  );
}
