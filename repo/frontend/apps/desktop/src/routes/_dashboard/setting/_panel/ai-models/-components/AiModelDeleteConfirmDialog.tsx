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
import type { AiModelDeleteConfirmDialogProps } from "@/types/settings/components";

export function AiModelDeleteConfirmDialog({
  open,
  title,
  description,
  isDeleting,
  onConfirm,
  onCancel,
}: AiModelDeleteConfirmDialogProps) {
  const { t } = useTranslation();

  return (
    <AcrylicAlertDialog
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && !isDeleting && onCancel()}
    >
      <AcrylicAlertDialogContent>
        <AcrylicAlertDialogHeader>
          <AcrylicAlertDialogTitle>{title}</AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription>{description}</AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>
        <AcrylicAlertDialogFooter>
          <AcrylicAlertDialogCancel disabled={isDeleting} onClick={onCancel}>
            {t("common.action.cancel")}
          </AcrylicAlertDialogCancel>
          <AcrylicAlertDialogAction
            variant="destructive"
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isDeleting
              ? t("settings.experimental.confirm.deleting")
              : t("settings.experimental.models.delete")}
          </AcrylicAlertDialogAction>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
