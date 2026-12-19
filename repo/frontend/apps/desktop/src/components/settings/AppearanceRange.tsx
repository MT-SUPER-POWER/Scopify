import { useId } from "react";
import { SettingSlider } from "@/components/settings/SettingsUI";
import type { AppearanceRangeProps } from "@/types/appearance/model";

export function AppearanceRange({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: AppearanceRangeProps) {
  const id = useId();
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <label htmlFor={id} className="text-base font-medium text-foreground">
        {label}
      </label>
      <SettingSlider
        id={id}
        min={min}
        max={max}
        step={step}
        unit={unit}
        value={value}
        onChange={onChange}
        className="flex min-w-40 flex-1 items-center gap-4 sm:max-w-[60%]"
        sliderClassName="h-1 w-full"
        valueClassName="w-16 shrink-0"
      />
    </div>
  );
}
