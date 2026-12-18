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

import { formatMiB, type MissingModel } from "./experimentalAudioLogic";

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
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("settings.experimental.confirm.downloadTitle")}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm">
              <p>{t("settings.experimental.confirm.downloadBody")}</p>
              <ul className="space-y-1">
                {missing.map((model) => (
                  <li key={model.id} className="flex justify-between gap-4 text-foreground">
                    <span>{t(`settings.experimental.models.name.${model.id}`)}</span>
                    <span className="tabular-nums">{formatMiB(model.bytes)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-4 border-t border-border pt-1 font-medium text-foreground">
                  <span>{t("settings.experimental.confirm.total")}</span>
                  <span className="tabular-nums">{formatMiB(total)}</span>
                </li>
              </ul>
              {directory ? (
                <p className="break-all">
                  {t("settings.experimental.confirm.directory", { directory })}
                </p>
              ) : null}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>{t("common.action.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t("settings.experimental.confirm.downloadAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
