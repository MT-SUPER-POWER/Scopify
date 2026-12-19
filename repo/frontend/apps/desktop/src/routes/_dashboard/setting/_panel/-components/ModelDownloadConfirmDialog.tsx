import { useTranslation } from "react-i18next";

import {
  AcrylicAlertDialog,
  AcrylicAlertDialogAction,
  AcrylicAlertDialogCancel,
  AcrylicAlertDialogContent,
  AcrylicAlertDialogDescription,
  AcrylicAlertDialogFooter,
  AcrylicAlertDialogHeader,
  AcrylicAlertDialogTitle,
} from "@/components/shared/AcrylicAlertDialog";

import { formatMiB, type MissingModel } from "@/lib/settings/experimentalAudioLogic";

interface ModelDownloadConfirmDialogProps {
  open: boolean;
  missing: readonly MissingModel[];
  directory: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

// 开启实验前确认下载：只列缺失的模型、精确大小与保存位置。
export function ModelDownloadConfirmDialog({
  open,
  missing,
  directory,
  onConfirm,
  onCancel,
}: ModelDownloadConfirmDialogProps) {
  const { t } = useTranslation();
  const total = missing.reduce((sum, model) => sum + model.bytes, 0);

  return (
    <AcrylicAlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AcrylicAlertDialogContent
        className="gap-6 rounded-2xl p-7 sm:max-w-md"
        overlayClassName="backdrop-blur-sm"
      >
        <AcrylicAlertDialogHeader className="gap-2">
          <AcrylicAlertDialogTitle className="text-lg font-semibold tracking-tight">
            {t("settings.experimental.confirm.downloadTitle")}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription className="text-sm leading-relaxed">
            {t("settings.experimental.confirm.downloadBody")}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>

        <div className="border-t border-dashed border-acrylic-border pt-4">
          <ul className="space-y-3">
            {missing.map((model) => (
              <li key={model.id} className="flex items-baseline gap-2.5 text-sm">
                <span className="shrink-0 font-medium text-acrylic-foreground">
                  {t(`settings.experimental.models.name.${model.id}`)}
                </span>
                <span aria-hidden className="flex-1 border-b border-dotted border-acrylic-border" />
                <span className="shrink-0 font-mono text-xs text-acrylic-foreground/90 tabular-nums">
                  {formatMiB(model.bytes)}
                </span>
              </li>
            ))}
          </ul>

          <div className="my-4 border-t border-dashed border-acrylic-border" />

          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold text-acrylic-foreground">
              {t("settings.experimental.confirm.total")}
            </span>
            <span className="font-mono text-base font-bold text-acrylic-foreground tabular-nums">
              {formatMiB(total)}
            </span>
          </div>

          {directory ? (
            <>
              <div className="mt-4 border-t border-dashed border-acrylic-border pt-4" />
              <p className="text-xs text-acrylic-muted-foreground">
                {t("settings.experimental.models.directory")}
              </p>
              <code className="mt-1.5 block font-mono text-xs leading-relaxed break-all text-acrylic-foreground/85 select-text">
                {directory}
              </code>
            </>
          ) : null}
        </div>

        <AcrylicAlertDialogFooter className="gap-2.5 sm:gap-3">
          <AcrylicAlertDialogCancel className="px-5" onClick={onCancel}>
            {t("common.action.cancel")}
          </AcrylicAlertDialogCancel>
          <AcrylicAlertDialogAction className="px-5" onClick={onConfirm}>
            {t("settings.experimental.confirm.downloadAction")}
          </AcrylicAlertDialogAction>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
