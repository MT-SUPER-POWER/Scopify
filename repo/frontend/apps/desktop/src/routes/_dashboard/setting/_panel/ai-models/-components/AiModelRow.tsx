import {
  ChevronRight,
  Cpu,
  Download,
  FileText,
  Loader2,
  Package,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  formatMiB,
  isAiModelBusy,
  isAiModelSelectable,
} from "@/lib/settings/experimentalAudioLogic";
import { cn } from "@/lib/utils";
import type { AiModelRowProps } from "@/types/settings/components";
import { SettingsTreeCheckbox } from "@/components/settings/SettingsTreeCheckbox";

export function AiModelRow({
  entry,
  checked,
  isExpanded,
  onToggleExpand,
  onCheckedChange,
  onDownload,
  onCancel,
  onDelete,
}: AiModelRowProps) {
  const { t } = useTranslation();
  const total = entry.totalBytes || entry.bytes;
  const percent = total > 0 ? Math.min(100, Math.round((entry.downloadedBytes / total) * 100)) : 0;
  const busy = isAiModelBusy(entry);
  const unsupported = entry.supported === false;
  const selectable = isAiModelSelectable(entry);
  const canDelete = !busy && entry.state !== "missing";
  const panelId = `ai-model-panel-${entry.id}`;
  const modelName = t(`settings.experimental.models.name.${entry.id}`);
  const ItemIcon = entry.id === "onnx_runtime" ? Cpu : Package;
  const componentFiles =
    entry.files && entry.files.length > 0
      ? entry.files
      : [{ file: entry.file, bytes: entry.bytes }];
  const hasSeparateArchive =
    entry.files !== undefined &&
    entry.files.length > 0 &&
    !entry.files.some((item) => item.file === entry.file);

  const stateLabel = unsupported
    ? t("settings.experimental.models.state.unsupported")
    : entry.state === "downloading"
      ? `${t("settings.experimental.models.state.downloading")} ${percent}%`
      : t(`settings.experimental.models.state.${entry.state}`);

  const stateBadgeClass = unsupported
    ? "bg-muted text-muted-foreground"
    : entry.state === "ready"
      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
      : entry.state === "downloading"
        ? "bg-brand/12 text-brand"
        : entry.state === "verifying"
          ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
          : entry.state === "error"
            ? "bg-destructive/12 text-destructive"
            : "bg-muted text-muted-foreground";

  const downloadActionLabel =
    entry.state === "ready"
      ? t("settings.experimental.models.redownload")
      : entry.state === "error"
        ? t("settings.experimental.models.retry")
        : t("settings.experimental.models.download");

  const summaryText =
    entry.fileCount && entry.fileCount > 1
      ? `${t("settings.experimental.models.fileCount", { count: entry.fileCount })} · ${formatMiB(entry.bytes)}`
      : formatMiB(entry.bytes);

  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={panelId}
            aria-label={t("settings.experimental.models.toggleExpand", { name: modelName })}
            onClick={() => onToggleExpand(entry.id)}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ChevronRight
              className={cn("size-4 transition-transform duration-150", isExpanded && "rotate-90")}
            />
          </button>
          <ItemIcon
            className={cn(
              "size-4 shrink-0 text-muted-foreground",
              (entry.state === "missing" || unsupported) && "opacity-45",
            )}
            aria-hidden="true"
          />
          <SettingsTreeCheckbox
            checked={checked}
            disabled={!selectable}
            label={modelName}
            onCheckedChange={(nextChecked) => onCheckedChange(entry.id, nextChecked)}
          />
          <span
            className={cn(
              "shrink-0 rounded px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums",
              stateBadgeClass,
            )}
          >
            {stateLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleExpand(entry.id)}
            className="mr-1 cursor-pointer text-right text-sm text-muted-foreground tabular-nums transition-colors hover:text-foreground"
          >
            {summaryText}
          </button>
          {entry.state === "downloading" ? (
            <button
              type="button"
              aria-label={t("common.action.cancel")}
              title={t("common.action.cancel")}
              onClick={() => onCancel(entry.id)}
              className="flex size-7 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy || unsupported}
                aria-label={downloadActionLabel}
                title={downloadActionLabel}
                onClick={() => onDownload(entry.id)}
                className="flex size-7 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                {entry.state === "verifying" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : entry.state === "ready" || entry.state === "error" ? (
                  <RotateCw className="size-3.5" />
                ) : (
                  <Download className="size-3.5" />
                )}
              </button>
              <button
                type="button"
                disabled={!canDelete}
                aria-label={t("settings.experimental.models.delete")}
                title={t("settings.experimental.models.delete")}
                onClick={() => onDelete(entry.id)}
                className="flex size-7 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="size-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {entry.state === "downloading" ? (
        <div className="flex items-center gap-3 pb-2.5 pl-8">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-brand transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <span className="shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {formatMiB(entry.downloadedBytes)} / {formatMiB(total)}
            {entry.mirrorHost ? ` · ${entry.mirrorHost}` : ""}
          </span>
        </div>
      ) : null}

      {entry.state === "error" && entry.lastError ? (
        <p className="pb-2.5 pl-8 text-xs break-words text-destructive">{entry.lastError}</p>
      ) : null}

      {isExpanded ? (
        <div id={panelId} className="mb-2 ml-3 border-l border-border/50 pl-5">
          <p className="py-2 text-xs leading-relaxed text-muted-foreground">
            {t(`settings.experimental.models.description.${entry.id}`)}
          </p>
          <div className="divide-y divide-border/40">
            {hasSeparateArchive ? (
              <div className="flex items-center justify-between gap-4 py-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Package
                    className="size-3.5 shrink-0 text-muted-foreground/75"
                    aria-hidden="true"
                  />
                  <code className="truncate font-mono text-xs text-foreground select-text">
                    {entry.file}
                  </code>
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] leading-none text-muted-foreground">
                    {t("settings.experimental.models.archiveFile")}
                  </span>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatMiB(entry.bytes)}
                </span>
              </div>
            ) : null}
            {componentFiles.map((fileItem) => (
              <div key={fileItem.file} className="flex items-center justify-between gap-4 py-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <FileText
                    className="size-3.5 shrink-0 text-muted-foreground/75"
                    aria-hidden="true"
                  />
                  <code className="truncate font-mono text-xs text-muted-foreground/90 select-text">
                    {fileItem.file}
                  </code>
                </div>
                {typeof fileItem.bytes === "number" ? (
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatMiB(fileItem.bytes)}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
