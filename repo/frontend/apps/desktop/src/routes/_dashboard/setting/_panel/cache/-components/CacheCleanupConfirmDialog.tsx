import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@scopify/ui/shadcn/components/alert-dialog";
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
    <AlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && !isClearing && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {kindLabel
              ? t("settings.cache.cleanup.confirm.kindTitle", { kind: kindLabel })
              : t("settings.cache.cleanup.confirm.title")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("settings.cache.cleanup.confirm.description", {
              count: selection.entryCount,
              size: formatCacheSize(selection.sizeBytes),
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isClearing}>
            {t("settings.confirm.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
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
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
