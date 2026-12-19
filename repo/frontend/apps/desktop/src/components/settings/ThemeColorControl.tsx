import { HexColorInput, HexColorPicker } from "react-colorful";
import { Button } from "@scopify/ui/shadcn/components/button";
import {
  AcrylicPopover,
  AcrylicPopoverContent,
  AcrylicPopoverTrigger,
} from "@/components/shared/AcrylicPopover";
import type { ThemeColorControlProps } from "@/types/appearance/themeEditor";
import { SettingRow } from "./SettingsUI";

export function ThemeColorControl({
  label,
  value,
  onChange,
  readOnly = false,
}: ThemeColorControlProps) {
  return (
    <SettingRow
      label={label}
      control={
        readOnly ? (
          <span className="inline-flex items-center gap-2 text-sm">
            <span
              className="size-4 rounded-sm border border-border"
              style={{ backgroundColor: value }}
            />
            <span className="font-mono select-text">{value.toUpperCase()}</span>
          </span>
        ) : (
          <AcrylicPopover>
            <AcrylicPopoverTrigger asChild>
              <Button variant="outline" aria-label={label}>
                <span
                  className="size-4 rounded-sm border border-border"
                  style={{ backgroundColor: value }}
                />
                <span className="font-mono text-xs">{value.toUpperCase()}</span>
              </Button>
            </AcrylicPopoverTrigger>
            <AcrylicPopoverContent align="end" className="w-64 space-y-3">
              <p className="text-sm font-medium">{label}</p>
              <HexColorPicker color={value} onChange={onChange} style={{ width: "100%" }} />
              <HexColorInput
                aria-label={`${label} HEX`}
                color={value}
                onChange={onChange}
                prefixed
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </AcrylicPopoverContent>
          </AcrylicPopover>
        )
      }
    />
  );
}
