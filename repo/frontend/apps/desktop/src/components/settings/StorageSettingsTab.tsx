import { useState } from "react";
import { FolderOpen, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Input } from "@scopify/ui/shadcn/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scopify/ui/shadcn/components/select";

import { MOTION_COVER_LIMIT_OPTIONS, MOTION_COVER_SOURCE_OPTIONS } from "@/constants/cache";
import { pickCacheDirectory, resetCacheDirectory } from "@/lib/cache/cacheManagement";
import { formatCacheLimit } from "@/lib/cache/presentation";
import { runtime } from "@/lib/runtime";
import type { CachePreferences } from "@/types/cache/model";
import type { StorageSettingsTabProps } from "@/types/settings/components";
import { CacheSummaryRow } from "./CacheSummaryRow";
import { PageCacheAdvancedControls } from "./PageCacheAdvancedControls";
import { PlaybackCacheAdvancedControls } from "./PlaybackCacheAdvancedControls";
import { SettingButton, SettingRow, SettingSection } from "./SettingsUI";

export function StorageSettingsTab({
  cachePreferences,
  config,
  cacheStats,
  onChange,
  onCachePreferencesChange,
}: StorageSettingsTabProps) {
  const { t } = useTranslation();
  const [isSwitching, setIsSwitching] = useState(false);
  const directory = config?.cache.dir || cacheStats?.rootDir || "";
  const motionCover = cachePreferences?.motionCover;
  const motionCoverStats = cacheStats?.entries.find((entry) => entry.id === "motion-covers");
  const sourceLabels = {
    amFirst: t("settings.cache.motionCover.source.amFirst"),
    am: t("settings.cache.motionCover.source.am"),
    ncm: t("settings.cache.motionCover.source.ncm"),
    off: t("settings.cache.motionCover.source.off"),
  };

  const updatePreferences = <K extends keyof CachePreferences>(
    key: K,
    update: Partial<CachePreferences[K]>,
  ) => {
    if (!cachePreferences) return;
    onCachePreferencesChange({
      ...cachePreferences,
      [key]: { ...cachePreferences[key], ...update },
    });
  };

  const handleDirectoryChange = async (action: "pick" | "reset") => {
    if (!config || isSwitching) return;
    setIsSwitching(true);
    try {
      const result = await (action === "pick" ? pickCacheDirectory() : resetCacheDirectory());
      if (!result || result.reason === "canceled") return;
      if (!result.ok) {
        if (result.reason === "notEmpty") toast.error(t("settings.cache.dir.notEmpty"));
        else if (result.reason === "unsafe") toast.error(t("settings.cache.dir.unsafe"));
        else toast.error(t("settings.cache.dir.switchFailed"));
        return;
      }

      // The host stores the default location as an empty string even when picked manually.
      const saved = await runtime.config.loadHostConfig().catch((error: unknown) => {
        console.warn("[Settings] failed to read the saved cache directory:", error);
        return null;
      });
      const dir = saved?.cache.dir ?? (action === "reset" ? "" : result.dir);
      onChange("cache", "dir", dir);
      toast.success(t("settings.cache.dir.switchSuccess"));
    } catch (error) {
      console.error("[Settings] failed to switch cache directory:", error);
      toast.error(t("settings.cache.dir.switchFailed"));
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
      {config ? (
        <SettingSection title={t("settings.section.generalCache")}>
          <SettingRow
            label={t("settings.cache.dir.label")}
            sublabel={t("settings.cache.dir.sublabel")}
            isColumn
            control={
              <div className="space-y-3">
                <Input
                  readOnly
                  aria-label={t("settings.cache.dir.label")}
                  value={directory}
                  title={directory}
                  className="font-mono text-sm"
                  placeholder={t("settings.cache.dir.placeholder")}
                />
                <div className="flex flex-wrap gap-2">
                  <SettingButton
                    disabled={isSwitching}
                    onClick={() => void handleDirectoryChange("pick")}
                  >
                    <FolderOpen className="size-4" />
                    {t("settings.cache.dir.browse")}
                  </SettingButton>
                  <SettingButton
                    disabled={isSwitching}
                    onClick={() => void handleDirectoryChange("reset")}
                    title={t("settings.cache.dir.resetHint")}
                  >
                    <RotateCcw className="size-4" />
                    {t("settings.cache.dir.reset")}
                  </SettingButton>
                </div>
              </div>
            }
          />
        </SettingSection>
      ) : null}

      {motionCover ? (
        <SettingSection title={t("settings.cache.motionCover.title")}>
          <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
            {t("settings.cache.motionCover.description")}
          </p>
          <SettingRow
            label={t("settings.cache.motionCover.source.label")}
            sublabel={t("settings.cache.motionCover.source.description")}
            control={
              <Select
                value={motionCover.source}
                onValueChange={(value) => {
                  const source = MOTION_COVER_SOURCE_OPTIONS.find((option) => option === value);
                  if (source) updatePreferences("motionCover", { source });
                }}
              >
                <SelectTrigger
                  aria-label={t("settings.cache.motionCover.source.label")}
                  className="min-w-36"
                >
                  <SelectValue>{sourceLabels[motionCover.source]}</SelectValue>
                </SelectTrigger>
                <SelectContent position="popper" align="end">
                  {MOTION_COVER_SOURCE_OPTIONS.map((source) => (
                    <SelectItem key={source} value={source}>
                      {sourceLabels[source]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
          <SettingRow
            label={t("settings.cache.motionCover.limit.label")}
            sublabel={t("settings.cache.motionCover.limit.description")}
            control={
              <Select
                value={String(motionCover.maxSizeMB)}
                onValueChange={(value) => {
                  const maxSizeMB = MOTION_COVER_LIMIT_OPTIONS.find(
                    (option) => String(option) === value,
                  );
                  if (maxSizeMB) updatePreferences("motionCover", { maxSizeMB });
                }}
              >
                <SelectTrigger
                  aria-label={t("settings.cache.motionCover.limit.label")}
                  className="min-w-36"
                >
                  <SelectValue>{formatCacheLimit(motionCover.maxSizeMB)}</SelectValue>
                </SelectTrigger>
                <SelectContent position="popper" align="end">
                  {MOTION_COVER_LIMIT_OPTIONS.map((limit) => (
                    <SelectItem key={limit} value={String(limit)}>
                      {formatCacheLimit(limit)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
          <CacheSummaryRow
            maxSizeMB={motionCover.maxSizeMB}
            sizeBytes={motionCoverStats?.sizeBytes}
          />
        </SettingSection>
      ) : null}

      <SettingSection title={t("settings.cache.scope.page.title")}>
        {cachePreferences ? (
          <PageCacheAdvancedControls
            preferences={cachePreferences.page}
            onChange={(update) => updatePreferences("page", update)}
          />
        ) : null}
        <CacheSummaryRow
          maxSizeMB={cachePreferences?.page.maxSizeMB ?? 256}
          sizeBytes={cacheStats?.page.sizeBytes}
        />
      </SettingSection>

      <SettingSection title={t("settings.cache.scope.playback.title")}>
        <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
          {t("settings.cache.playbackExplanation")}
        </p>
        {cachePreferences ? (
          <PlaybackCacheAdvancedControls
            preferences={cachePreferences.playback}
            onChange={(update) => updatePreferences("playback", update)}
          />
        ) : null}
        <CacheSummaryRow
          maxSizeMB={cachePreferences?.playback.maxSizeMB ?? 64}
          sizeBytes={cacheStats?.playback.sizeBytes}
        />
      </SettingSection>
    </div>
  );
}
