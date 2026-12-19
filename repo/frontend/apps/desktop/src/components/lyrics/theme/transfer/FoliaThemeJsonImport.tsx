import { FileInput, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";

import { FoliaThemeJsonImportPreview } from "@/components/lyrics/theme/transfer/FoliaThemeJsonImportPreview";
import type { FoliaThemeJsonImportProps } from "@/types/lyrics/components";

export function FoliaThemeJsonImport({
  colors,
  currentThemeName,
  fileInputRef,
  importMode,
  isDragOver,
  json,
  onDragLeave,
  onDragOver,
  onDrop,
  onFileSelect,
  onImport,
  onImportModeChange,
  onJsonChange,
  themeName,
  validation,
}: FoliaThemeJsonImportProps) {
  const { t } = useTranslation();
  const isReady = validation === "valid";

  return (
    <section className="space-y-3 rounded-xl border border-[var(--st-line)] bg-[var(--st-card)] p-4">
      <span className="text-xs font-semibold text-[color:var(--st-t2)]">
        {t("folia.options.import")}
      </span>

      <div
        onDragLeave={onDragLeave}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative cursor-pointer overflow-hidden rounded-lg border-2 border-dashed p-2 transition ${
          isDragOver
            ? "border-[var(--st-accent)] bg-[var(--st-fill2)]"
            : "border-[var(--st-line2)] bg-[var(--st-pv)] hover:border-[var(--st-t3)]"
        }`}
      >
        <textarea
          aria-label={String(t("folia.options.pasteJsonOrDropFile"))}
          value={json}
          onChange={(event) => onJsonChange(event.target.value)}
          onClick={(event) => event.stopPropagation()}
          placeholder={String(t("folia.options.pasteJsonOrDropFile"))}
          className="min-h-28 w-full resize-none bg-transparent p-1 font-mono text-[11px] leading-relaxed text-[color:var(--st-t1)] outline-none placeholder:text-[color:var(--st-t3)]"
          spellCheck={false}
        />
        {json ? null : (
          <Upload
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute right-3 bottom-3 text-[color:var(--st-t3)]"
          />
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={onFileSelect}
          className="hidden"
        />
      </div>

      <FoliaThemeJsonImportPreview
        colors={colors}
        currentThemeName={currentThemeName}
        importMode={importMode}
        onImportModeChange={onImportModeChange}
        themeName={themeName}
        validation={validation}
      />

      <button
        type="button"
        onClick={onImport}
        disabled={!isReady}
        className="st-t-fast inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--st-accent)] px-3 py-2.5 text-xs font-medium text-[color:var(--st-on-accent)] transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:bg-[var(--st-fill)] disabled:text-[color:var(--st-t3)]"
      >
        <FileInput size={14} />
        {t("folia.options.importThemeJson")}
      </button>
    </section>
  );
}
