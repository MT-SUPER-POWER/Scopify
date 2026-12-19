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
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent
        className="gap-6 rounded-2xl border-border/80 bg-surface-overlay p-7 shadow-floating sm:max-w-md"
        overlayClassName="backdrop-blur-sm"
      >
        <AlertDialogHeader className="gap-2">
          <AlertDialogTitle className="text-lg font-semibold tracking-tight text-foreground">
            {t(
              all
                ? "settings.experimental.confirm.deleteAllTitle"
                : "settings.experimental.confirm.deleteTitle",
            )}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
            {dependents.length > 0
              ? t("settings.experimental.confirm.deleteWithDependents", { features })
              : t("settings.experimental.confirm.deleteBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2.5 sm:gap-3">
          <AlertDialogCancel className="px-5" onClick={onCancel}>
            {t("common.action.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction className="px-5" variant="destructive" onClick={onConfirm}>
            {t("settings.experimental.models.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
