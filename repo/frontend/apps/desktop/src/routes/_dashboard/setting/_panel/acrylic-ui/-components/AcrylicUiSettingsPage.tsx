import { Button } from "@scopify/ui/shadcn/components/button";
import { Switch } from "@scopify/ui/shadcn/components/switch";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useTheme } from "@/components/providers/theme-provider";
import {
  SettingButton,
  SettingRow,
  SettingSection,
  SettingSlider,
} from "@/components/settings/SettingsUI";
import Link from "@/components/shared/AppLink";
import {
  ACRYLIC_BUILTIN_PRESETS,
  ACRYLIC_LIGHT_STYLES,
  ACRYLIC_SCHEDULE_MODES,
} from "@/constants/acrylicUi";
import { useResolvedAcrylicGlow } from "@/hooks/settings/useResolvedAcrylicGlow";
import { resolveAcrylicPresetVisual } from "@/lib/settings/acrylicGlow";
import { cn } from "@/lib/utils";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";
import type {
  AcrylicBuiltinPresetId,
  AcrylicCustomPreset,
  AcrylicLightStyle,
  AcrylicPresetId,
} from "@/types/settings/acrylicUi";

import { AcrylicCustomPresetDialog } from "./AcrylicCustomPresetDialog";
import { AcrylicScheduleDialog } from "./AcrylicScheduleDialog";

function isAcrylicBuiltinPresetId(id: AcrylicPresetId): id is AcrylicBuiltinPresetId {
  return !id.startsWith("custom:");
}

function getLightStylePreview(
  style: AcrylicLightStyle,
  primary: string,
  secondary: string,
  isLight: boolean,
): string {
  const base = isLight ? "#ece9e5" : "#0e1015";
  switch (style) {
    case "mesh":
      return `radial-gradient(circle at 20% 24%, ${primary}, transparent 60%), radial-gradient(circle at 82% 20%, ${secondary}, transparent 60%), radial-gradient(circle at 75% 84%, ${primary}cc, transparent 62%), ${base}`;
    case "aurora":
      return `linear-gradient(125deg, ${base} 10%, ${primary}dd 38%, ${secondary}cc 62%, ${base} 92%)`;
    case "wash":
      return `linear-gradient(135deg, ${primary}aa 0%, ${secondary}99 100%)`;
    case "rim":
      return `radial-gradient(ellipse 56% 52% at 50% 50%, ${base} 36%, ${primary}cc 76%, ${secondary} 100%)`;
    case "spotlight":
      return `radial-gradient(ellipse 76% 78% at 50% -10%, ${primary}, ${secondary}55 48%, ${base} 85%)`;
    case "corners":
      return `radial-gradient(circle at 92% 10%, ${primary}, transparent 52%), radial-gradient(circle at 8% 92%, ${secondary}, transparent 52%), ${base}`;
  }
}

export function AcrylicUiSettingsPage() {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === "light";
  const acrylic = useAcrylicUiStore();
  const resolved = useResolvedAcrylicGlow();

  const [presetDialogOpen, setPresetDialogOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<AcrylicCustomPreset | null>(null);
  const [scheduleDialogMode, setScheduleDialogMode] = useState<"daily" | "schedule" | null>(null);

  const getPresetLabel = (id: AcrylicPresetId, customName?: string): string => {
    if (customName !== undefined) return customName;
    if (isAcrylicBuiltinPresetId(id)) {
      return t(`settings.experimental.acrylicUi.preset.${id}`);
    }
    return t("settings.experimental.acrylicUi.preset.aurora");
  };

  const activeName = getPresetLabel(resolved.activeId, resolved.customName);

  const openCreateDialog = () => {
    setEditingPreset(null);
    setPresetDialogOpen(true);
  };

  const openEditDialog = (preset: AcrylicCustomPreset) => {
    setEditingPreset(preset);
    setPresetDialogOpen(true);
  };

  return (
    <div className="flex flex-col pb-10 md:pb-12">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
          <Link href="/setting?tab=appearance">
            <ArrowLeft className="size-4" />
            {t("settings.experimental.acrylicUi.back")}
          </Link>
        </Button>
      </div>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">
            {t("settings.experimental.acrylicUi.pageTitle")}
          </h1>
          <span className="inline-flex items-center rounded border border-info/40 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-info uppercase">
            BETA
          </span>
        </div>
        {acrylic.experimentEnabled ? (
          <SettingButton onClick={acrylic.reset}>
            <RotateCcw className="size-4" />
            {t("settings.experimental.acrylicUi.reset")}
          </SettingButton>
        ) : null}
      </div>

      {!acrylic.experimentEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("settings.experimental.acrylicUi.disabledNotice")}
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/setting?tab=experimental">
              {t("settings.experimental.acrylicUi.goToExperimental")}
              <ChevronRight />
            </Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
          <div className="min-w-0 space-y-10">
            <SettingSection title={t("settings.experimental.acrylicUi.section.tuning")}>
              <SettingRow
                label={t("settings.experimental.acrylicUi.ambientGlow.label")}
                sublabel={t("settings.experimental.acrylicUi.ambientGlow.sublabel")}
                control={
                  <Switch
                    aria-label={t("settings.experimental.acrylicUi.ambientGlow.label")}
                    checked={acrylic.ambientGlowEnabled}
                    onCheckedChange={acrylic.setAmbientGlowEnabled}
                  />
                }
              />

              <SettingRow
                label={t("settings.experimental.acrylicUi.panelOpacity.label")}
                sublabel={t("settings.experimental.acrylicUi.panelOpacity.sublabel")}
                control={
                  <SettingSlider
                    ariaLabel={t("settings.experimental.acrylicUi.panelOpacity.label")}
                    min={25}
                    max={92}
                    step={1}
                    unit="%"
                    value={acrylic.panelOpacity}
                    onChange={acrylic.setPanelOpacity}
                  />
                }
              />

              <SettingRow
                label={t("settings.experimental.acrylicUi.glassBlur.label")}
                sublabel={t("settings.experimental.acrylicUi.glassBlur.sublabel")}
                control={
                  <SettingSlider
                    ariaLabel={t("settings.experimental.acrylicUi.glassBlur.label")}
                    min={8}
                    max={64}
                    step={1}
                    unit="px"
                    value={acrylic.glassBlur}
                    onChange={acrylic.setGlassBlur}
                  />
                }
              />

              <SettingRow
                label={t("settings.experimental.acrylicUi.grain.label")}
                sublabel={t("settings.experimental.acrylicUi.grain.sublabel")}
                control={
                  <Switch
                    aria-label={t("settings.experimental.acrylicUi.grain.label")}
                    checked={acrylic.grainEnabled}
                    onCheckedChange={acrylic.setGrainEnabled}
                  />
                }
              />

              {acrylic.ambientGlowEnabled ? (
                <>
                  <SettingRow
                    label={t("settings.experimental.acrylicUi.motion.label")}
                    sublabel={t("settings.experimental.acrylicUi.motion.sublabel")}
                    control={
                      <Switch
                        aria-label={t("settings.experimental.acrylicUi.motion.label")}
                        checked={acrylic.motionEnabled}
                        onCheckedChange={acrylic.setMotionEnabled}
                      />
                    }
                  />

                  <SettingRow
                    label={t("settings.experimental.acrylicUi.intensity.label")}
                    sublabel={t("settings.experimental.acrylicUi.intensity.sublabel")}
                    control={
                      <SettingSlider
                        ariaLabel={t("settings.experimental.acrylicUi.intensity.label")}
                        min={0}
                        max={100}
                        step={1}
                        unit="%"
                        value={acrylic.intensity}
                        onChange={acrylic.setIntensity}
                      />
                    }
                  />

                  <SettingRow
                    label={t("settings.experimental.acrylicUi.saturation.label")}
                    sublabel={t("settings.experimental.acrylicUi.saturation.sublabel")}
                    control={
                      <SettingSlider
                        ariaLabel={t("settings.experimental.acrylicUi.saturation.label")}
                        min={70}
                        max={160}
                        step={1}
                        unit="%"
                        value={acrylic.saturation}
                        onChange={acrylic.setSaturation}
                      />
                    }
                  />
                </>
              ) : null}
            </SettingSection>

            {acrylic.ambientGlowEnabled ? (
              <SettingSection title={t("settings.experimental.acrylicUi.section.lightStyle")}>
                <div className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-3">
                  {ACRYLIC_LIGHT_STYLES.map((style) => {
                    const active = acrylic.lightStyle === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        aria-pressed={active}
                        onClick={() => acrylic.setLightStyle(style)}
                        className={cn(
                          "group flex cursor-pointer flex-col gap-2 rounded-xl p-2.5 text-left transition-all",
                          active
                            ? "bg-black/[0.06] text-foreground ring-1 ring-brand/60 ring-inset dark:bg-white/[0.09]"
                            : "bg-black/[0.03] text-muted-foreground hover:bg-black/[0.06] hover:text-foreground dark:bg-white/[0.03] dark:hover:bg-white/[0.06]",
                        )}
                      >
                        <div
                          className="relative h-12 w-full overflow-hidden rounded-lg"
                          style={{
                            background: getLightStylePreview(
                              style,
                              resolved.primary,
                              resolved.secondary,
                              isLight,
                            ),
                          }}
                        >
                          {active ? (
                            <span className="absolute right-1.5 bottom-1.5 flex size-4.5 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                              <Check className="size-2.5" />
                            </span>
                          ) : null}
                        </div>
                        <span className="truncate text-xs font-medium">
                          {t(`settings.experimental.acrylicUi.lightStyle.${style}`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </SettingSection>
            ) : null}
          </div>

          {acrylic.ambientGlowEnabled ? (
            <div className="min-w-0 space-y-10">
              <SettingSection
                title={t("settings.experimental.acrylicUi.section.preset")}
                actions={
                  acrylic.scheduleMode !== "fixed" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.05] px-2.5 py-1 text-xs font-medium text-foreground dark:bg-white/[0.08]">
                      <span
                        aria-hidden
                        className="size-2 rounded-full"
                        style={{ background: resolved.previewGradient }}
                      />
                      {t("settings.experimental.acrylicUi.schedule.activeBadge", {
                        name: activeName,
                      })}
                    </span>
                  ) : null
                }
              >
                <div className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-3">
                  {ACRYLIC_BUILTIN_PRESETS.map((option) => {
                    const active = resolved.activeId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => acrylic.setPreset(option.id)}
                        className={cn(
                          "group flex cursor-pointer flex-col gap-2 rounded-xl p-2.5 text-left transition-all",
                          active
                            ? "bg-black/[0.06] text-foreground ring-1 ring-brand/60 ring-inset dark:bg-white/[0.09]"
                            : "bg-black/[0.03] text-muted-foreground hover:bg-black/[0.06] hover:text-foreground dark:bg-white/[0.03] dark:hover:bg-white/[0.06]",
                        )}
                      >
                        <div
                          className="relative h-12 w-full overflow-hidden rounded-lg"
                          style={{ background: option.previewGradient }}
                        >
                          {active ? (
                            <span className="absolute right-1.5 bottom-1.5 flex size-4.5 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                              <Check className="size-2.5" />
                            </span>
                          ) : null}
                        </div>
                        <span className="truncate text-xs font-medium">
                          {t(`settings.experimental.acrylicUi.preset.${option.id}`)}
                        </span>
                      </button>
                    );
                  })}

                  {acrylic.customPresets.map((preset) => {
                    const active = resolved.activeId === preset.id;
                    const background = `linear-gradient(135deg, ${preset.primary} 0%, ${preset.secondary} 100%)`;
                    return (
                      <div key={preset.id} className="group/custom relative min-w-0">
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => acrylic.setPreset(preset.id)}
                          className={cn(
                            "flex w-full cursor-pointer flex-col gap-2 rounded-xl p-2.5 text-left transition-all",
                            active
                              ? "bg-black/[0.06] text-foreground ring-1 ring-brand/60 ring-inset dark:bg-white/[0.09]"
                              : "bg-black/[0.03] text-muted-foreground hover:bg-black/[0.06] hover:text-foreground dark:bg-white/[0.03] dark:hover:bg-white/[0.06]",
                          )}
                        >
                          <div
                            className="relative h-12 w-full overflow-hidden rounded-lg"
                            style={{ background }}
                          >
                            {active ? (
                              <span className="absolute right-1.5 bottom-1.5 flex size-4.5 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                                <Check className="size-2.5" />
                              </span>
                            ) : null}
                          </div>
                          <span className="truncate text-xs font-medium" title={preset.name}>
                            {preset.name}
                          </span>
                        </button>
                        <div className="absolute top-3.5 right-3.5 flex items-center gap-1 opacity-0 transition-opacity group-focus-within/custom:opacity-100 group-hover/custom:opacity-100">
                          <button
                            type="button"
                            aria-label={`${t("settings.experimental.acrylicUi.customPreset.edit")} · ${preset.name}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              openEditDialog(preset);
                            }}
                            className="flex size-6 cursor-pointer items-center justify-center rounded-md bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/75"
                          >
                            <Pencil className="size-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`${t("settings.experimental.acrylicUi.customPreset.delete")} · ${preset.name}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              acrylic.deleteCustomPreset(preset.id);
                            }}
                            className="flex size-6 cursor-pointer items-center justify-center rounded-md bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-danger"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={openCreateDialog}
                    className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 bg-black/[0.02] p-2.5 text-muted-foreground transition-all hover:border-foreground/30 hover:bg-black/[0.05] hover:text-foreground dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
                  >
                    <span className="flex h-12 w-full items-center justify-center rounded-lg">
                      <Plus className="size-5" />
                    </span>
                    <span className="truncate text-xs font-medium">
                      {t("settings.experimental.acrylicUi.customPreset.new")}
                    </span>
                  </button>
                </div>
              </SettingSection>

              <SettingSection title={t("settings.experimental.acrylicUi.section.schedule")}>
                <SettingRow
                  label={t("settings.experimental.acrylicUi.schedule.modeLabel")}
                  sublabel={t("settings.experimental.acrylicUi.schedule.modeSublabel")}
                  control={
                    <div className="inline-flex gap-1 rounded-lg bg-muted p-1 [[data-acrylic-shell=true]_&]:bg-black/[0.05] dark:[[data-acrylic-shell=true]_&]:bg-white/[0.06]">
                      {ACRYLIC_SCHEDULE_MODES.map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={acrylic.scheduleMode === mode}
                          onClick={() => acrylic.setScheduleMode(mode)}
                          className={cn(
                            "cursor-pointer rounded-md px-3 py-1 text-sm font-medium transition-colors",
                            acrylic.scheduleMode === mode
                              ? "acrylic-active-pill bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {t(`settings.experimental.acrylicUi.schedule.mode.${mode}`)}
                        </button>
                      ))}
                    </div>
                  }
                />

                {acrylic.scheduleMode === "daily" ? (
                  <div className="space-y-3 rounded-xl bg-black/[0.04] p-4 dark:bg-white/[0.04]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t("settings.experimental.acrylicUi.schedule.dailySummary", {
                          count: acrylic.dailyPresetIds.length,
                        })}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setScheduleDialogMode("daily")}
                      >
                        <SlidersHorizontal className="size-3.5" />
                        {t("settings.experimental.acrylicUi.schedule.configureDaily")}
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {acrylic.dailyPresetIds.map((presetId, index) => {
                        const visual = resolveAcrylicPresetVisual(presetId, acrylic.customPresets);
                        const name = getPresetLabel(visual.id, visual.customName);
                        return (
                          <span
                            key={`${presetId}-${index}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.05] px-2.5 py-1 text-xs font-medium text-foreground dark:bg-white/[0.07]"
                          >
                            <span
                              aria-hidden
                              className="size-2.5 rounded-full"
                              style={{ background: visual.previewGradient }}
                            />
                            {name}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {acrylic.scheduleMode === "schedule" ? (
                  <div className="space-y-3 rounded-xl bg-black/[0.04] p-4 dark:bg-white/[0.04]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t("settings.experimental.acrylicUi.schedule.scheduleSummary", {
                          count: acrylic.timeSlots.length,
                        })}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setScheduleDialogMode("schedule")}
                      >
                        <SlidersHorizontal className="size-3.5" />
                        {t("settings.experimental.acrylicUi.schedule.configureSchedule")}
                      </Button>
                    </div>
                    <div className="space-y-1.5">
                      <div aria-hidden className="flex h-10 overflow-hidden rounded-lg">
                        {acrylic.timeSlots.map((slot, index) => {
                          const visual = resolveAcrylicPresetVisual(
                            slot.presetId,
                            acrylic.customPresets,
                          );
                          const end = acrylic.timeSlots[index + 1]?.start ?? 1440;
                          return (
                            <div
                              key={`${slot.start}-${index}`}
                              className="min-w-0 border-r border-white/15 last:border-0"
                              style={{
                                flex: Math.max(0, end - slot.start),
                                background: visual.previewGradient,
                              }}
                            />
                          );
                        })}
                      </div>
                      <div
                        aria-hidden
                        className="flex justify-between font-mono text-[10px] text-muted-foreground"
                      >
                        <span>00:00</span>
                        <span>06:00</span>
                        <span>12:00</span>
                        <span>18:00</span>
                        <span>24:00</span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </SettingSection>
            </div>
          ) : null}
        </div>
      )}

      <AcrylicCustomPresetDialog
        open={presetDialogOpen}
        editing={editingPreset}
        lightStyle={acrylic.lightStyle}
        isLight={isLight}
        existingCount={acrylic.customPresets.length}
        onClose={() => setPresetDialogOpen(false)}
        onSave={acrylic.saveCustomPreset}
        onDelete={acrylic.deleteCustomPreset}
      />

      {scheduleDialogMode ? (
        <AcrylicScheduleDialog
          mode={scheduleDialogMode}
          onClose={() => setScheduleDialogMode(null)}
        />
      ) : null}
    </div>
  );
}
