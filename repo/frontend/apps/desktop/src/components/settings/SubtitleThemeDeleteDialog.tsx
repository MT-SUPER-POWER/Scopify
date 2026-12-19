import { Button } from "@scopify/ui/shadcn/components/button";
import {
  AcrylicDialog,
  AcrylicDialogContent,
  AcrylicDialogHeader,
  AcrylicDialogTitle,
  AcrylicDialogDescription,
  AcrylicDialogFooter,
} from "@/components/shared/AcrylicDialog";
import { useTranslation } from "react-i18next";

import type { SubtitleThemeDeleteProps } from "@/types/lyrics/subtitlePreview";

export function SubtitleThemeDeleteDialog({
  themes,
  onClose,
  onConfirm,
}: SubtitleThemeDeleteProps) {
  const { t } = useTranslation();
  return (
    <AcrylicDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AcrylicDialogContent>
        <AcrylicDialogHeader>
          <AcrylicDialogTitle>{t("subtitleSystem.delete")}</AcrylicDialogTitle>
          <AcrylicDialogDescription>{t("subtitleSystem.deleteHint")}</AcrylicDialogDescription>
        </AcrylicDialogHeader>
        <ul className="max-h-48 space-y-2 overflow-y-auto">
          {themes.map((theme) => (
            <li key={theme.id} className="break-all">
              {theme.name}
            </li>
          ))}
        </ul>
        <AcrylicDialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("appearance.theme.cancel")}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {t("subtitleSystem.delete")} ({themes.length})
          </Button>
        </AcrylicDialogFooter>
      </AcrylicDialogContent>
    </AcrylicDialog>
  );
}
