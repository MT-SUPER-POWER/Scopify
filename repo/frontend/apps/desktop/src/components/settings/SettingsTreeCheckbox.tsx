import { useEffect, useId, useRef } from "react";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SettingsTreeCheckboxProps } from "@/types/settings/components";

export function SettingsTreeCheckbox({
  checked,
  disabled = false,
  indeterminate = false,
  label,
  labelClassName,
  onCheckedChange,
}: SettingsTreeCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label
      htmlFor={id}
      className={cn(
        "group flex cursor-pointer items-center gap-3",
        disabled && "cursor-not-allowed opacity-55",
      )}
    >
      <span className="relative grid size-4 shrink-0 place-items-center">
        <input
          ref={inputRef}
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onCheckedChange(event.target.checked)}
          className="peer sr-only"
        />
        <span
          className={cn(
            "grid size-4 place-items-center rounded-[3px] border border-muted-foreground/50 bg-surface-sunken transition-colors group-hover:border-foreground/70 peer-focus-visible:ring-2 peer-focus-visible:ring-ring/60 [[data-acrylic-shell=true]_&]:bg-black/[0.04] dark:[[data-acrylic-shell=true]_&]:bg-white/[0.06]",
            disabled && "border-muted-foreground/35 group-hover:border-muted-foreground/35",
            (checked || indeterminate) &&
              "border-primary bg-primary text-primary-foreground group-hover:border-primary",
          )}
          aria-hidden="true"
        >
          {indeterminate ? (
            <Minus className="size-3" />
          ) : checked ? (
            <Check className="size-3" />
          ) : null}
        </span>
      </span>
      <span className={cn("text-sm font-medium text-foreground", labelClassName)}>{label}</span>
    </label>
  );
}
