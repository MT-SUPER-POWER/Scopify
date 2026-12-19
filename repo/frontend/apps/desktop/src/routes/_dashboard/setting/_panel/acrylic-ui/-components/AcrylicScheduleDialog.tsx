// Dialog for configuring daily preset rotation and 24-hour time-of-day ambient glow schedules.
import { Button } from "@scopify/ui/shadcn/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scopify/ui/shadcn/components/select";
import { Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AcrylicDialog,
  AcrylicDialogContent,
  AcrylicDialogDescription,
  AcrylicDialogFooter,
  AcrylicDialogHeader,
  AcrylicDialogTitle,
} from "@/components/shared/AcrylicDialog";
import { ACRYLIC_BUILTIN_PRESETS } from "@/constants/acrylicUi";
import {
  formatAcrylicMinute,
  isValidAcrylicTimeSlots,
  resolveAcrylicPresetVisual,
} from "@/lib/settings/acrylicGlow";
import { cn } from "@/lib/utils";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";
import type { AcrylicPresetId, AcrylicTimeSlot } from "@/types/settings/acrylicUi";

interface AcrylicScheduleDialogProps {
  mode: "daily" | "schedule";
  onClose: () => void;
}

export function AcrylicScheduleDialog({ mode, onClose }: AcrylicScheduleDialogProps) {
  const { t } = useTranslation();
  const customPresets = useAcrylicUiStore((s) => s.customPresets);
  const savedDaily = useAcrylicUiStore((s) => s.dailyPresetIds);
  const savedSlots = useAcrylicUiStore((s) => s.timeSlots);
  const setDailyPresetIds = useAcrylicUiStore((s) => s.setDailyPresetIds);
  const setTimeSlots = useAcrylicUiStore((s) => s.setTimeSlots);

  const [dailyIds, setDailyIds] = useState<AcrylicPresetId[]>(savedDaily);
  const [slots, setSlots] = useState<AcrylicTimeSlot[]>(savedSlots);

  const options = [
    ...ACRYLIC_BUILTIN_PRESETS.map((item) => ({
      id: item.id as AcrylicPresetId,
      name: t(`settings.experimental.acrylicUi.preset.${item.id}`),
      gradient: item.previewGradient,
    })),
    ...customPresets.map((item) => ({
      id: item.id as AcrylicPresetId,
      name: item.name,
      gradient: `linear-gradient(135deg, ${item.primary} 0%, ${item.secondary} 100%)`,
    })),
  ];

  const valid = mode === "schedule" ? isValidAcrylicTimeSlots(slots) : dailyIds.length > 0;

  const toggleDaily = (id: AcrylicPresetId) => {
    setDailyIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  };

  const addSlot = () => {
    const gaps = slots.map((slot, index) => ({
      index,
      length: (slots[index + 1]?.start ?? 1440) - slot.start,
    }));
    const largest = gaps.reduce((a, b) => (b.length > a.length ? b : a));
    if (largest.length < 2) return;
    const next = [...slots];
    const unusedOption = options.find((opt) => !slots.some((slot) => slot.presetId === opt.id));
    next.splice(largest.index + 1, 0, {
      start: slots[largest.index].start + Math.floor(largest.length / 2),
      presetId: unusedOption?.id ?? slots[largest.index].presetId,
    });
    setSlots(next);
  };

  const handleSave = () => {
    if (!valid) return;
    if (mode === "schedule") setTimeSlots(slots);
    else setDailyPresetIds(dailyIds);
    onClose();
  };

  return (
    <AcrylicDialog open onOpenChange={(open) => !open && onClose()}>
      <AcrylicDialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <AcrylicDialogHeader>
          <AcrylicDialogTitle>
            {t(
              mode === "schedule"
                ? "settings.experimental.acrylicUi.schedule.dialogScheduleTitle"
                : "settings.experimental.acrylicUi.schedule.dialogDailyTitle",
            )}
          </AcrylicDialogTitle>
          <AcrylicDialogDescription>
            {t(
              mode === "schedule"
                ? "settings.experimental.acrylicUi.schedule.dialogScheduleHint"
                : "settings.experimental.acrylicUi.schedule.dialogDailyHint",
            )}
          </AcrylicDialogDescription>
        </AcrylicDialogHeader>

        {mode === "daily" ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {options.map((option) => {
              const order = dailyIds.indexOf(option.id);
              const selected = order !== -1;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDaily(option.id)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl p-2.5 text-left transition-all",
                    selected
                      ? "bg-content/[0.09] text-foreground ring-1 ring-brand/60 ring-inset"
                      : "bg-content/[0.03] text-muted-foreground hover:bg-content/[0.06] hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden
                    className="size-9 shrink-0 rounded-lg"
                    style={{ background: option.gradient }}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{option.name}</span>
                  {selected ? (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-brand-foreground tabular-nums">
                      {order + 1}
                    </span>
                  ) : (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-content/[0.08] text-transparent">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div aria-hidden className="flex h-10 overflow-hidden rounded-xl">
                {slots.map((slot, index) => {
                  const visual = resolveAcrylicPresetVisual(slot.presetId, customPresets);
                  const end = slots[index + 1]?.start ?? 1440;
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

            <div className="space-y-2">
              {slots.map((slot, index) => {
                const endMinute = slots[index + 1]?.start ?? 1440;
                return (
                  <div
                    key={index}
                    className="flex flex-wrap items-center gap-3 rounded-xl bg-content/[0.04] px-3 py-2.5"
                  >
                    <span
                      aria-hidden
                      className="w-5 text-xs font-medium text-content-subtle tabular-nums"
                    >
                      {(index + 1).toString().padStart(2, "0")}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        step={60}
                        required
                        disabled={index === 0}
                        aria-label={t("settings.experimental.acrylicUi.schedule.start")}
                        value={formatAcrylicMinute(slot.start)}
                        onChange={(event) => {
                          if (!event.target.value) return;
                          const [hour, minute] = event.target.value.split(":").map(Number);
                          setSlots((prev) =>
                            prev.map((item, pos) =>
                              pos === index ? { ...item, start: hour * 60 + minute } : item,
                            ),
                          );
                        }}
                        className="w-24 rounded-md border border-input bg-transparent px-2 py-1 text-sm text-foreground disabled:opacity-60"
                      />
                      <span className="text-xs text-muted-foreground">–</span>
                      <span className="w-12 font-mono text-xs text-muted-foreground tabular-nums">
                        {formatAcrylicMinute(endMinute)}
                      </span>
                    </div>
                    <Select
                      value={slot.presetId}
                      onValueChange={(value) =>
                        setSlots((prev) =>
                          prev.map((item, pos) =>
                            pos === index ? { ...item, presetId: value as AcrylicPresetId } : item,
                          ),
                        )
                      }
                    >
                      <SelectTrigger className="min-w-32 flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {options.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                aria-hidden
                                className="size-3 shrink-0 rounded-full"
                                style={{ background: opt.gradient }}
                              />
                              <span className="truncate">{opt.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === 0}
                      aria-label={t("settings.experimental.acrylicUi.schedule.remove")}
                      onClick={() => setSlots((prev) => prev.filter((_, pos) => pos !== index))}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>

            <Button type="button" variant="outline" onClick={addSlot} disabled={slots.length >= 12}>
              <Plus className="size-4" />
              {t("settings.experimental.acrylicUi.schedule.add")}
            </Button>
          </div>
        )}

        {!valid && mode === "schedule" ? (
          <p role="alert" className="text-xs text-danger">
            {t("settings.experimental.acrylicUi.schedule.invalidError")}
          </p>
        ) : null}

        <AcrylicDialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("settings.experimental.acrylicUi.customPreset.cancel")}
          </Button>
          <Button type="button" disabled={!valid} onClick={handleSave}>
            {t("settings.experimental.acrylicUi.schedule.apply")}
          </Button>
        </AcrylicDialogFooter>
      </AcrylicDialogContent>
    </AcrylicDialog>
  );
}
