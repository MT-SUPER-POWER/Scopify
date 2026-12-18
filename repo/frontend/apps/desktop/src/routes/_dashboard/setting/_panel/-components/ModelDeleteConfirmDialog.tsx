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

import type { AudioExperiment } from "./experimentalAudioLogic";

interface ModelDeleteConfirmDialogProps {
  open: boolean;
  /** 删除后需要一并关闭的实验功能；为空时只是普通删除确认。 */
  dependents: readonly AudioExperiment[];
  all: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ModelDeleteConfirmDialog({
  open,
  dependents,
  all,
  onConfirm,
  onCancel,
}: ModelDeleteConfirmDialogProps) {
  const { t } = useTranslation();
  const features = dependents
    .map((experiment) => t(`settings.experimental.models.usedBy.${experiment}`))
    .join(" / ");

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(
              all
                ? "settings.experimental.confirm.deleteAllTitle"
                : "settings.experimental.confirm.deleteTitle",
            )}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {dependents.length > 0
              ? t("settings.experimental.confirm.deleteWithDependents", { features })
              : t("settings.experimental.confirm.deleteBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>{t("common.action.cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {t("settings.experimental.models.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
