// Dialog for creating, editing, and deleting saved custom frosted ambient glow presets.
import { Button } from "@scopify/ui/shadcn/components/button";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AcrylicDialog,
  AcrylicDialogContent,
  AcrylicDialogDescription,
  AcrylicDialogFooter,
  AcrylicDialogHeader,
  AcrylicDialogTitle,
} from "@/components/shared/AcrylicDialog";
import { ACRYLIC_CUSTOM_SWATCHES } from "@/constants/acrylicUi";
import { shiftHexHue } from "@/lib/settings/acrylicGlow";
import { cn } from "@/lib/utils";
import type {
  AcrylicCustomPreset,
  AcrylicCustomPresetId,
  AcrylicLightStyle,
} from "@/types/settings/acrylicUi";

interface AcrylicCustomPresetDialogProps {
  open: boolean;
  editing: AcrylicCustomPreset | null;
  lightStyle: AcrylicLightStyle;
  isLight: boolean;
  existingCount: number;
  onClose: () => void;
  onSave: (preset: AcrylicCustomPreset) => void;
  onDelete?: (id: AcrylicCustomPresetId) => void;
}

function getPreviewBackground(
  style: AcrylicLightStyle,
  primary: string,
  secondary: string,
  isLight: boolean,
): string {
  const base = isLight ? "#ece9e5" : "#0e1015";
  switch (style) {
    case "mesh":
      return `radial-gradient(circle at 20% 24%, ${primary}, transparent 60%), radial-gradient(circle at 82% 20%, ${secondary}, transparent 60%), radial-gradient(circle at 75% 84%, ${primary}cc, transparent 62%), ${base}`;
    case "aurora":
      return `linear-gradient(125deg, ${base} 10%, ${primary}dd 38%, ${secondary}cc 62%, ${base} 92%)`;
    case "wash":
      return `linear-gradient(135deg, ${primary}aa 0%, ${secondary}99 100%)`;
    case "rim":
      return `radial-gradient(ellipse 56% 52% at 50% 50%, ${base} 36%, ${primary}cc 76%, ${secondary} 100%)`;
    case "spotlight":
      return `radial-gradient(ellipse 76% 78% at 50% -10%, ${primary}, ${secondary}55 48%, ${base} 85%)`;
    case "corners":
      return `radial-gradient(circle at 92% 10%, ${primary}, transparent 52%), radial-gradient(circle at 8% 92%, ${secondary}, transparent 52%), ${base}`;
  }
}

export function AcrylicCustomPresetDialog({
  open,
  editing,
  lightStyle,
  isLight,
  existingCount,
  onClose,
  onSave,
  onDelete,
}: AcrylicCustomPresetDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [primary, setPrimary] = useState("#38bdf8");
  const [secondary, setSecondary] = useState(() => shiftHexHue("#38bdf8", 44));
  const [secondaryTouched, setSecondaryTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setPrimary(editing.primary);
      setSecondary(editing.secondary);
      setSecondaryTouched(true);
    } else {
      const nextPrimary = ACRYLIC_CUSTOM_SWATCHES[existingCount % ACRYLIC_CUSTOM_SWATCHES.length];
      setName("");
      setPrimary(nextPrimary);
      setSecondary(shiftHexHue(nextPrimary, 44));
      setSecondaryTouched(false);
    }
  }, [open, editing, existingCount]);

  const handlePrimaryChange = (hex: string) => {
    setPrimary(hex);
    if (!secondaryTouched) {
      setSecondary(shiftHexHue(hex, 44));
    }
  };

  const handleSecondaryChange = (hex: string) => {
    setSecondary(hex);
    setSecondaryTouched(true);
  };

  const handleSave = () => {
    const trimmed = name.trim();
    const fallbackName = t("settings.experimental.acrylicUi.customPreset.defaultName", {
      number: existingCount + 1,
    });
    const preset: AcrylicCustomPreset = {
      id: editing?.id ?? (`custom:${crypto.randomUUID()}` as AcrylicCustomPresetId),
      name: trimmed || fallbackName,
      primary,
      secondary,
    };
    onSave(preset);
    onClose();
  };

  return (
    <AcrylicDialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <AcrylicDialogContent className="sm:max-w-md">
        <AcrylicDialogHeader>
          <AcrylicDialogTitle>
            {t(
              editing
                ? "settings.experimental.acrylicUi.customPreset.editTitle"
                : "settings.experimental.acrylicUi.customPreset.createTitle",
            )}
          </AcrylicDialogTitle>
          <AcrylicDialogDescription>
            {t("settings.experimental.acrylicUi.customPreset.description")}
          </AcrylicDialogDescription>
        </AcrylicDialogHeader>

        <div className="space-y-5">
          <div
            className="h-24 w-full rounded-xl"
            style={{ background: getPreviewBackground(lightStyle, primary, secondary, isLight) }}
          />

          <label className="block space-y-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("settings.experimental.acrylicUi.customPreset.nameLabel")}
            </span>
            <input
              type="text"
              value={name}
              maxLength={24}
              placeholder={t("settings.experimental.acrylicUi.customPreset.defaultName", {
                number: existingCount + 1,
              })}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm text-foreground outline-none placeholder:text-content-subtle focus:border-ring focus:ring-1 focus:ring-ring"
            />
          </label>

          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-muted-foreground">
              {t("settings.experimental.acrylicUi.customPreset.primaryLabel")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                aria-label={t("settings.experimental.acrylicUi.customPreset.primaryLabel")}
                value={primary}
                onChange={(event) => handlePrimaryChange(event.target.value)}
                className="h-8 w-10 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
              />
              {ACRYLIC_CUSTOM_SWATCHES.map((hex) => (
                <button
                  key={`p-${hex}`}
                  type="button"
                  aria-label={hex}
                  onClick={() => handlePrimaryChange(hex)}
                  className={cn(
                    "size-5.5 cursor-pointer rounded-full transition-transform hover:scale-110",
                    primary.toLowerCase() === hex.toLowerCase() &&
                      "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-muted-foreground">
              {t("settings.experimental.acrylicUi.customPreset.secondaryLabel")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                aria-label={t("settings.experimental.acrylicUi.customPreset.secondaryLabel")}
                value={secondary}
                onChange={(event) => handleSecondaryChange(event.target.value)}
                className="h-8 w-10 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
              />
              {ACRYLIC_CUSTOM_SWATCHES.map((hex) => (
                <button
                  key={`s-${hex}`}
                  type="button"
                  aria-label={hex}
                  onClick={() => handleSecondaryChange(hex)}
                  className={cn(
                    "size-5.5 cursor-pointer rounded-full transition-transform hover:scale-110",
                    secondary.toLowerCase() === hex.toLowerCase() &&
                      "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <AcrylicDialogFooter className="gap-2 sm:justify-between">
          {editing && onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="text-danger hover:bg-danger/10 hover:text-danger"
              onClick={() => {
                onDelete(editing.id);
                onClose();
              }}
            >
              <Trash2 className="size-4" />
              {t("settings.experimental.acrylicUi.customPreset.delete")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("settings.experimental.acrylicUi.customPreset.cancel")}
            </Button>
            <Button type="button" onClick={handleSave}>
              {t("settings.experimental.acrylicUi.customPreset.save")}
            </Button>
          </div>
        </AcrylicDialogFooter>
      </AcrylicDialogContent>
    </AcrylicDialog>
  );
}
