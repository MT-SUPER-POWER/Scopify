import { useEffect, useRef, useState } from "react";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { RotateCcw } from "lucide-react";
import {
  AcrylicAlertDialog,
  AcrylicAlertDialogContent,
  AcrylicAlertDialogDescription,
  AcrylicAlertDialogFooter,
  AcrylicAlertDialogHeader,
  AcrylicAlertDialogTitle,
} from "@/components/shared/AcrylicAlertDialog";
import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import type {
  SaveConfirmModalProps,
  SaveChangesButtonProps,
  SettingButtonProps,
  SettingPortInputProps,
  SettingRowProps,
  SettingSectionProps,
  SettingSliderProps,
} from "@/types/settings/components";

export function Toggle({ enabled, onChange }: { enabled: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
        enabled ? "bg-brand hover:bg-brand-hover" : "bg-muted hover:bg-accent",
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block size-5 transform rounded-full bg-content shadow ring-0 transition duration-200 ease-in-out",
          enabled ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}

export function SettingInput({
  value,
  onChange,
  onBlur,
  type = "text",
  inputMode,
  className = "w-28",
  disabled = false,
  placeholder,
  align,
  isInvalid = false,
}: {
  value: string | number;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: string;
  inputMode?: "search" | "text" | "none" | "tel" | "url" | "email" | "numeric" | "decimal";
  className?: string;
  disabled?: boolean;
  placeholder?: string;
  align?: "left" | "right";
  isInvalid?: boolean;
}) {
  const textAlign = align ?? (type === "number" ? "right" : "left");

  return (
    <input
      type={type}
      inputMode={inputMode}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      disabled={disabled}
      placeholder={placeholder}
      className={cn(
        "rounded border border-input bg-transparent px-3 py-1.5 text-sm font-medium text-foreground transition-colors outline-none placeholder:text-content-subtle hover:border-content focus:border-ring focus:ring-1 focus:ring-ring",
        textAlign === "right" ? "text-right" : "text-left",
        isInvalid &&
          "border-danger text-danger hover:border-danger focus:border-danger focus:ring-danger",
        disabled && "cursor-not-allowed opacity-40",
        className,
      )}
    />
  );
}

/**
 * 端口输入组件：使用 text 类型与数字 inputMode，避免原生 number 类型的微调箭头及清空时强制回填 0 的问题。
 */
export function SettingPortInput({
  value,
  onChange,
  onBlur,
  className = "w-28",
  disabled = false,
  placeholder,
  align = "right",
  isInvalid = false,
}: SettingPortInputProps) {
  const [draft, setDraft] = useState<string>(() => (value ? String(value) : ""));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value ? String(value) : "");
    }
  }, [value, isFocused]);

  const isOutOfRange = draft !== "" && (Number(draft) < 1 || Number(draft) > 65535);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value.replace(/\D/g, "");
    if (next.length > 5) return;
    setDraft(next);

    if (next === "") return;

    const parsed = Number.parseInt(next, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    if (draft === "") {
      setDraft(value ? String(value) : "");
    } else {
      const parsed = Number.parseInt(draft, 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535) {
        if (parsed !== value) {
          onChange(parsed);
        }
      } else {
        setDraft(value ? String(value) : "");
      }
    }
    onBlur?.();
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={draft}
      onChange={handleChange}
      onFocus={() => setIsFocused(true)}
      onBlur={handleBlur}
      disabled={disabled}
      placeholder={placeholder}
      className={cn(
        "rounded border border-input bg-transparent px-3 py-1.5 text-sm font-medium text-foreground transition-colors outline-none placeholder:text-content-subtle hover:border-content focus:border-ring focus:ring-1 focus:ring-ring",
        align === "right" ? "text-right" : "text-left",
        (isInvalid || isOutOfRange) &&
          "border-danger text-danger hover:border-danger focus:border-danger focus:ring-danger",
        disabled && "cursor-not-allowed opacity-40",
        className,
      )}
    />
  );
}

/**
 * 滑块与数值联动控件：双击右侧数值可直接输入精确数字，提交时无感收敛到 [min, max] 边界。
 */
export function SettingSlider({
  value,
  min,
  max,
  step = 1,
  unit = "",
  formatValue,
  ariaLabel,
  sliderClassName,
  valueClassName,
  className,
  id,
  onChange,
}: SettingSliderProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  const clampValue = (next: number) => {
    const rounded = Number.isInteger(step) ? Math.round(next) : next;
    return Math.min(max, Math.max(min, rounded));
  };

  const startEditing = () => {
    setDraft(String(value));
    setEditing(true);
  };

  const commit = () => {
    const trimmed = draft.trim();
    const withoutUnit =
      unit && trimmed.endsWith(unit)
        ? trimmed.slice(0, trimmed.length - unit.length).trim()
        : trimmed;
    const parsed = Number(withoutUnit);
    if (withoutUnit !== "" && Number.isFinite(parsed)) {
      const clamped = clampValue(parsed);
      if (clamped !== value) onChange(clamped);
    }
    setEditing(false);
  };

  const cancel = () => {
    setEditing(false);
  };

  const displayText = formatValue ? formatValue(value) : `${value}${unit}`;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        aria-valuetext={displayText}
        onChange={(event) => onChange(Number(event.target.value))}
        className={cn("w-32 cursor-pointer accent-brand", sliderClassName)}
      />
      {editing ? (
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          aria-label={ariaLabel}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            } else if (event.key === "Escape") {
              event.preventDefault();
              cancel();
            } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              const base = Number(draft);
              const current = Number.isFinite(base) ? base : value;
              const delta = event.key === "ArrowUp" ? step : -step;
              setDraft(String(clampValue(current + delta)));
            }
          }}
          className={cn(
            "w-14 shrink-0 rounded border border-ring/70 bg-transparent px-1.5 py-0.5 text-right text-sm text-foreground tabular-nums outline-none",
            valueClassName,
          )}
        />
      ) : (
        <span
          role="button"
          tabIndex={0}
          title={t("settings.slider.doubleClickHint")}
          onDoubleClick={startEditing}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              startEditing();
            }
          }}
          className={cn(
            "min-w-12 shrink-0 cursor-text rounded px-1.5 py-0.5 text-right text-sm tabular-nums transition-colors hover:bg-black/[0.06] dark:hover:bg-white/[0.08]",
            valueClassName,
          )}
        >
          {displayText}
        </span>
      )}
    </div>
  );
}

export function SettingRow({
  label,
  sublabel,
  control,
  isColumn = false,
  requiresRestart = false,
  isDebug = false,
  isBeta = false,
  badge,
  className,
}: SettingRowProps) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        "mb-6 flex w-full",
        isColumn ? "flex-col items-start gap-3" : "items-center justify-between gap-6",
        className,
      )}
    >
      <div className={cn("flex flex-col gap-1", isColumn ? "w-full" : "min-w-0 flex-1")}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-medium text-foreground">{label}</span>
          {isDebug ? (
            <span className="inline-flex items-center rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-warning uppercase">
              DEBUG
            </span>
          ) : null}
          {isBeta ? (
            <span className="inline-flex items-center rounded border border-info/40 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-info uppercase">
              BETA
            </span>
          ) : null}
          {requiresRestart ? (
            <span className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/10 px-1.5 py-0.5 text-xs font-medium text-violet-600 dark:text-violet-400">
              <RotateCcw className="size-2.5" />
              {t("settings.restartRequired")}
            </span>
          ) : null}
          {badge}
        </div>
        {sublabel ? (
          <span className="text-sm leading-relaxed break-words text-muted-foreground">
            {sublabel}
          </span>
        ) : null}
      </div>
      <div className={cn(isColumn ? "w-full" : "shrink-0")}>{control}</div>
    </div>
  );
}

export function SettingSection({ title, actions, children }: SettingSectionProps) {
  return (
    <section>
      <div className="mb-6 flex min-h-11 items-center justify-between gap-3 border-b border-border pb-2">
        <h3 className="text-xs font-bold tracking-widest text-foreground uppercase">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function SettingButton({
  children,
  onClick,
  disabled = false,
  className,
  type = "button",
  title,
  "aria-label": ariaLabel,
}: SettingButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded border border-input bg-transparent px-3.5 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-content hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SettingsLoadingState() {
  return (
    <div className="relative flex min-h-[80vh] w-full animate-in flex-col pb-10 duration-500 fade-in md:pb-12">
      {/* 标题骨架 */}
      <div className="mb-8 flex items-center justify-between">
        <Skeleton className="h-10 w-32 bg-skeleton" />
      </div>

      <div className="grid grow grid-cols-1 items-start gap-x-16 gap-y-10 pb-20 lg:grid-cols-2">
        {/* 左侧栏骨架 */}
        <div className="flex flex-col gap-10">
          <div>
            <div className="mb-6 border-b border-border pb-2">
              <Skeleton className="h-4 w-28 bg-skeleton" />
            </div>
            <div className="space-y-6">
              {[1, 2, 3].map((id) => (
                <div key={id} className="flex items-center justify-between">
                  <div className="max-w-[70%] flex-1 space-y-1.5">
                    <Skeleton className="h-5 w-40 bg-skeleton" />
                    <Skeleton className="h-3 w-64 bg-skeleton" />
                  </div>
                  <Skeleton className="h-6 w-11 rounded-full bg-skeleton" />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-6 border-b border-border pb-2">
              <Skeleton className="h-4 w-32 bg-skeleton" />
            </div>
            <div className="space-y-6">
              {[1, 2].map((id) => (
                <div key={id} className="flex items-center justify-between">
                  <div className="max-w-[70%] flex-1 space-y-1.5">
                    <Skeleton className="h-5 w-32 bg-skeleton" />
                    <Skeleton className="h-3 w-48 bg-skeleton" />
                  </div>
                  <Skeleton className="h-8 w-24 bg-skeleton" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 右侧栏骨架 */}
        <div className="flex flex-col gap-10">
          <div>
            <div className="mb-6 border-b border-border pb-2">
              <Skeleton className="h-4 w-24 bg-skeleton" />
            </div>
            <div className="space-y-6">
              {[1, 2].map((id) => (
                <div key={id} className="flex items-center justify-between">
                  <div className="max-w-[70%] flex-1 space-y-1.5">
                    <Skeleton className="h-5 w-44 bg-skeleton" />
                    <Skeleton className="h-3 w-56 bg-skeleton" />
                  </div>
                  <Skeleton className="h-8 w-28 bg-skeleton" />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-6 border-b border-border pb-2">
              <Skeleton className="h-4 w-28 bg-skeleton" />
            </div>
            <div className="space-y-6">
              {[1, 2].map((id) => (
                <div key={id} className="flex items-center justify-between">
                  <div className="max-w-[70%] flex-1 space-y-1.5">
                    <Skeleton className="h-5 w-36 bg-skeleton" />
                    <Skeleton className="h-3 w-52 bg-skeleton" />
                  </div>
                  <Skeleton className="h-8 w-20 bg-skeleton" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SaveChangesButton({
  visible,
  onClick,
  onSave,
  onDiscard,
  isSaving = false,
}: SaveChangesButtonProps) {
  const { t } = useTranslation();
  const handleSave = onSave ?? onClick;

  return (
    <div
      className={cn(
        "fixed bottom-28 left-1/2 z-50 -translate-x-1/2 transition-all duration-300",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <Acrylic elevation="floating" radius="full" className="flex items-center gap-2 p-1.5">
        {onDiscard ? (
          <button
            type="button"
            onClick={onDiscard}
            disabled={isSaving}
            className="flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold text-acrylic-muted-foreground transition-all hover:bg-content/[0.06] hover:text-acrylic-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" />
            {t("settings.discard")}
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-brand-foreground shadow-brand transition-all hover:scale-105 hover:bg-brand-hover active:scale-100 disabled:pointer-events-none disabled:opacity-50"
        >
          {isSaving ? `${t("settings.confirm.confirm")}...` : t("settings.save")}
        </button>
      </Acrylic>
    </div>
  );
}

export function SaveConfirmModal({
  open,
  isSaving,
  onClose,
  onConfirm,
  requiresRestart = false,
}: SaveConfirmModalProps) {
  const { t } = useTranslation();

  const subtitle = requiresRestart
    ? t("settings.confirm.subtitle.restart")
    : t("settings.confirm.subtitle.instant");

  return (
    <AcrylicAlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <AcrylicAlertDialogContent
        className="w-100 rounded-xl p-8 text-center"
        overlayClassName="backdrop-blur-sm"
      >
        <AcrylicAlertDialogHeader className="mb-8 w-full space-y-2 text-center sm:place-items-center sm:text-center">
          <AcrylicAlertDialogTitle className="text-2xl font-bold tracking-tight">
            {t("settings.confirm.title")}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription className="text-sm">
            {subtitle}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>

        <AcrylicAlertDialogFooter className="flex w-full flex-col gap-4 sm:flex-col">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSaving}
            className="flex w-full flex-col items-center justify-center rounded-full bg-brand py-3.5 transition-all hover:scale-105 hover:bg-brand-hover active:scale-100 disabled:opacity-50 disabled:hover:scale-100"
          >
            <span className="text-base font-bold text-brand-foreground">
              {isSaving ? `${t("settings.confirm.confirm")}...` : t("settings.confirm.confirm")}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex w-full flex-col items-center justify-center rounded-full border border-input bg-transparent py-3.5 text-foreground transition-all hover:scale-105 hover:border-content active:scale-100"
          >
            <span className="text-base font-bold">{t("settings.confirm.cancel")}</span>
          </button>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
