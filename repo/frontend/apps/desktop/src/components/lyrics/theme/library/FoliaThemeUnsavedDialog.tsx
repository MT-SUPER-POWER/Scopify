import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useKitReducedMotion } from "@scopify/ui/scopify/components/folia-panel/motion";
import { panelTokens } from "@scopify/ui/scopify/components/folia-panel/tokens";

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
import type { FoliaThemeUnsavedDialogProps } from "@/types/lyrics/components";

export function FoliaThemeUnsavedDialog({
  onCancel,
  onDiscard,
  onSave,
  open,
  isDaylight,
}: FoliaThemeUnsavedDialogProps) {
  const { t } = useTranslation();
  const reduced = useKitReducedMotion();
  const palette = {
    primaryColor: isDaylight ? "#171b27" : "#f0f0f3",
    accentColor: isDaylight ? "#2454e8" : "#90adff",
  };
  const style = {
    ...panelTokens(isDaylight, palette, reduced),
    "--scopify-acrylic-surface": "var(--pn-glass)",
    "--scopify-acrylic-shadow": "var(--pn-shadow)",
    "--scopify-acrylic-foreground": "var(--st-t1)",
    "--scopify-acrylic-muted-foreground": "var(--st-t2)",
    colorScheme: isDaylight ? "light" : "dark",
  } as CSSProperties;

  return (
    <AcrylicAlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && onCancel()}>
      <AcrylicAlertDialogContent
        className="z-190"
        overlayClassName="z-190"
        overlayStyle={{
          backgroundColor: isDaylight ? "rgba(24, 18, 12, 0.24)" : "rgba(0, 0, 0, 0.36)",
        }}
        style={style}
      >
        <AcrylicAlertDialogHeader>
          <AcrylicAlertDialogTitle className="text-[color:var(--st-t1)]">
            {t("folia.options.themeUnsavedTitle")}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription className="text-[color:var(--st-t2)]">
            {t("folia.options.themeUnsavedDescription")}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>
        <AcrylicAlertDialogFooter>
          <AcrylicAlertDialogCancel
            onClick={onCancel}
            className="border-[var(--st-line2)] bg-transparent text-[color:var(--st-t2)] hover:bg-[var(--st-fill)] hover:text-[color:var(--st-t1)]"
          >
            {t("folia.ui.cancel")}
          </AcrylicAlertDialogCancel>
          <AcrylicAlertDialogAction
            variant="outline"
            onClick={onDiscard}
            className="border-[var(--st-line2)] bg-[var(--st-fill)] text-[color:var(--st-t1)] hover:bg-[var(--st-fill2)]"
          >
            {t("folia.options.themeDiscardChanges")}
          </AcrylicAlertDialogAction>
          <AcrylicAlertDialogAction
            onClick={onSave}
            className="bg-[var(--st-accent)] text-[color:var(--st-on-accent)] hover:bg-[var(--st-accent)] hover:brightness-110"
          >
            {t("folia.options.themeSaveChanges")}
          </AcrylicAlertDialogAction>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
