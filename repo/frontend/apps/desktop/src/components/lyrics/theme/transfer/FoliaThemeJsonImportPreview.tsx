import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { FoliaThemeColors } from "@/types/lyrics/folia/stage";
import type { FoliaThemeJsonImportPreviewProps } from "@/types/lyrics/components";

const COLOR_FIELDS = [
  ["backgroundColor", "folia.options.aiThemeQuickEditBackground"],
  ["primaryColor", "folia.options.aiThemeQuickEditPrimary"],
  ["accentColor", "folia.options.aiThemeQuickEditAccent"],
  ["secondaryColor", "folia.options.aiThemeQuickEditSecondary"],
] as const satisfies readonly [keyof FoliaThemeColors, string][];

export function FoliaThemeJsonImportPreview({
  colors,
  currentThemeName,
  importMode,
  onImportModeChange,
  themeName,
  validation,
}: FoliaThemeJsonImportPreviewProps) {
  const { t } = useTranslation();
  const isReady = validation === "valid";

  return (
    <div className="space-y-3">
      {isReady && themeName ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--st-line2)] bg-[var(--st-fill)] px-2.5 py-2 text-xs text-[color:var(--st-t1)]">
          <CheckCircle2 size={14} className="shrink-0 text-[color:var(--st-accent)]" />
          <span className="min-w-0 truncate">
            {t("folia.options.importThemeName")}: {themeName}
          </span>
        </div>
      ) : null}

      {validation === "invalid" ? (
        <div
          className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs"
          style={{
            backgroundColor: "rgba(244, 63, 94, 0.08)",
            borderColor: "rgba(244, 63, 94, 0.26)",
            color: "#f43f5e",
          }}
        >
          <AlertCircle size={14} className="shrink-0" />
          {t("folia.options.invalidJsonFormat")}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {COLOR_FIELDS.map(([key, label]) => {
          const isAccent = key === "accentColor";
          return (
            <div
              key={key}
              className={`flex min-w-0 items-center gap-2 rounded-lg border p-2.5 ${
                isAccent
                  ? "border-[var(--st-line2)] bg-[var(--st-fill)]"
                  : "border-[var(--st-line)] bg-[var(--st-pv)]"
              }`}
            >
              <i
                aria-hidden="true"
                className="size-7 shrink-0 rounded-md border border-[var(--st-line2)]"
                style={{ backgroundColor: colors[key] }}
              />
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-[color:var(--st-t1)]">
                  {t(label)}
                </span>
                <span className="block truncate font-mono text-[10px] text-[color:var(--st-t2)]">
                  {colors[key].toUpperCase()}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      {isReady ? (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--st-fill)] p-1">
          {(["new", "overwrite"] as const).map((mode) => {
            const active = importMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onImportModeChange(mode)}
                className={`min-h-8 rounded-md px-2 text-[11px] font-medium transition ${
                  active
                    ? "bg-[var(--st-raise)] text-[color:var(--st-t1)] shadow-xs"
                    : "text-[color:var(--st-t2)] hover:text-[color:var(--st-t1)]"
                }`}
              >
                {mode === "new"
                  ? t("folia.options.importAsNew")
                  : t("folia.options.importOverwrite", { name: currentThemeName })}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
