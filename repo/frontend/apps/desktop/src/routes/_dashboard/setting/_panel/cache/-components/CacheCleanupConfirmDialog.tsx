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
import { formatCacheSize } from "@/lib/cache/presentation";
import { useTranslation } from "react-i18next";

import type { CacheCleanupConfirmDialogProps } from "@/types/cache/components";

export function CacheCleanupConfirmDialog({
  kindLabel,
  isClearing,
  onClose,
  onConfirm,
  open,
  selection,
}: CacheCleanupConfirmDialogProps) {
  const { t } = useTranslation();

  return (
    <AcrylicAlertDialog
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && !isClearing && onClose()}
    >
      <AcrylicAlertDialogContent>
        <AcrylicAlertDialogHeader>
          <AcrylicAlertDialogTitle>
            {kindLabel
              ? t("settings.cache.cleanup.confirm.kindTitle", { kind: kindLabel })
              : t("settings.cache.cleanup.confirm.title")}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription>
            {t("settings.cache.cleanup.confirm.description", {
              count: selection.entryCount,
              size: formatCacheSize(selection.sizeBytes),
            })}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>
        <AcrylicAlertDialogFooter>
          <AcrylicAlertDialogCancel disabled={isClearing}>
            {t("settings.confirm.cancel")}
          </AcrylicAlertDialogCancel>
          <AcrylicAlertDialogAction
            variant="destructive"
            disabled={isClearing}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isClearing
              ? t("settings.cache.cleanup.confirm.clearing")
              : t("settings.cache.cleanup.confirm.action")}
          </AcrylicAlertDialogAction>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
