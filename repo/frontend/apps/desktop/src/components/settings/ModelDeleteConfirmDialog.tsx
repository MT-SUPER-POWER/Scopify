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
import type { AudioExperiment } from "@/lib/settings/experimentalAudioLogic";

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
    <AcrylicAlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AcrylicAlertDialogContent
        className="gap-6 rounded-2xl p-7 sm:max-w-md"
        overlayClassName="backdrop-blur-sm"
      >
        <AcrylicAlertDialogHeader className="gap-2">
          <AcrylicAlertDialogTitle className="text-lg font-semibold tracking-tight">
            {t(
              all
                ? "settings.experimental.confirm.deleteAllTitle"
                : "settings.experimental.confirm.deleteTitle",
            )}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription className="text-sm leading-relaxed">
            {dependents.length > 0
              ? t("settings.experimental.confirm.deleteWithDependents", { features })
              : t("settings.experimental.confirm.deleteBody")}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>
        <AcrylicAlertDialogFooter className="gap-2.5 sm:gap-3">
          <AcrylicAlertDialogCancel className="px-5" onClick={onCancel}>
            {t("common.action.cancel")}
          </AcrylicAlertDialogCancel>
          <AcrylicAlertDialogAction className="px-5" variant="destructive" onClick={onConfirm}>
            {t("settings.experimental.models.delete")}
          </AcrylicAlertDialogAction>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
