import { useTranslation } from "react-i18next";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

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
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent
        className="gap-6 rounded-2xl border-border/80 bg-surface-overlay p-7 shadow-floating sm:max-w-md"
        overlayClassName="backdrop-blur-sm"
      >
        <AlertDialogHeader className="gap-2">
          <AlertDialogTitle className="text-lg font-semibold tracking-tight text-foreground">
            {t("settings.experimental.confirm.downloadTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
            {t("settings.experimental.confirm.downloadBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="border-t border-dashed border-border pt-4">
          <ul className="space-y-3">
            {missing.map((model) => (
              <li key={model.id} className="flex items-baseline gap-2.5 text-sm">
                <span className="shrink-0 font-medium text-foreground">
                  {t(`settings.experimental.models.name.${model.id}`)}
                </span>
                <span aria-hidden className="flex-1 border-b border-dotted border-border/70" />
                <span className="shrink-0 font-mono text-xs text-foreground/90 tabular-nums">
                  {formatMiB(model.bytes)}
                </span>
              </li>
            ))}
          </ul>

          <div className="my-4 border-t border-dashed border-border" />

          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold text-foreground">
              {t("settings.experimental.confirm.total")}
            </span>
            <span className="font-mono text-base font-bold text-foreground tabular-nums">
              {formatMiB(total)}
            </span>
          </div>

          {directory ? (
            <>
              <div className="mt-4 border-t border-dashed border-border pt-4" />
              <p className="text-xs text-muted-foreground">
                {t("settings.experimental.models.directory")}
              </p>
              <code className="mt-1.5 block font-mono text-xs leading-relaxed break-all text-foreground/85 select-text">
                {directory}
              </code>
            </>
          ) : null}
        </div>

        <AlertDialogFooter className="gap-2.5 sm:gap-3">
          <AlertDialogCancel className="px-5" onClick={onCancel}>
            {t("common.action.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction className="px-5" onClick={onConfirm}>
            {t("settings.experimental.confirm.downloadAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
