"use client";

import { ChevronDown } from "lucide-react";
import { useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { FoliaToggle } from "@scopify/ui/scopify/components/folia-panel/controls";

// Frameless flat settings grouping: a subtle underlined heading above hairline-divided rows.
export function FoliaSettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section data-slot="folia-settings-group" aria-labelledby={id}>
      <h3
        id={id}
        className="border-b border-[var(--st-line2)] pb-2 text-xs font-semibold text-[color:var(--st-t2)]"
      >
        {title}
      </h3>
      <div className="[&>*+*]:border-t [&>*+*]:border-[var(--st-line)]">{children}</div>
    </section>
  );
}

export function FoliaSettingsRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-[color:var(--st-t2)]">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function FoliaSettingsSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <select
        {...props}
        className={`h-8 max-w-44 cursor-pointer appearance-none rounded-lg border border-[var(--st-line2)] bg-[var(--st-fill)] py-1 pr-8 pl-3 text-sm text-[color:var(--st-t1)] transition-colors outline-none hover:bg-[var(--st-fill2)] focus-visible:border-[var(--st-accent)] ${className ?? ""}`}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 text-[color:var(--st-t2)]"
      />
    </span>
  );
}

export function FoliaSettingsToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <span id={id} className="text-sm">
          {label}
        </span>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-[color:var(--st-t2)]">{description}</p>
        ) : null}
      </div>
      <FoliaToggle checked={checked} onChange={onChange} labelledBy={id} />
    </div>
  );
}

export function FoliaSettingsRange({
  label,
  value,
  min,
  max,
  step,
  onChange,
  valueText,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  valueText: string;
}) {
  const id = useId();
  const progress = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div className="space-y-2 py-3">
      <div className="flex justify-between gap-3 text-sm">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="text-[color:var(--st-t2)] tabular-nums">
          {valueText}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className="folia-studio-range w-full cursor-pointer"
        style={{
          background: `linear-gradient(to right, var(--st-accent) ${progress}%, var(--st-track) ${progress}%)`,
        }}
      />
    </div>
  );
}
