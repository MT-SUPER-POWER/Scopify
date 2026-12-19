import { Clipboard, Download } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { FoliaThemeJsonExportProps } from "@/types/lyrics/components";

export function FoliaThemeJsonExport({ json, onCopy, onDownload }: FoliaThemeJsonExportProps) {
  const { t } = useTranslation();

  return (
    <section className="space-y-3 border-b border-[var(--st-line)] pb-5">
      <h3 className="border-b border-[var(--st-line2)] pb-2 text-xs font-semibold text-[color:var(--st-t2)]">
        {t("folia.options.export")}
      </h3>

      <div className="st-scroll max-h-36 overflow-y-auto rounded-lg border border-[var(--st-line)] bg-[var(--st-pv)] p-2.5 text-[color:var(--st-t2)]">
        <pre className="font-mono text-[10px] leading-relaxed break-all whitespace-pre-wrap">
          {json}
        </pre>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="st-t-fast inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--st-line2)] px-3 py-2 text-xs font-medium text-[color:var(--st-t1)] transition-colors hover:bg-[var(--st-fill)]"
        >
          <Clipboard size={13} />
          {t("folia.options.copyThemeJson")}
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="st-t-fast inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--st-accent)] px-3 py-2 text-xs font-medium text-[color:var(--st-on-accent)] transition-[filter] hover:brightness-110"
        >
          <Download size={13} />
          {t("folia.options.downloadThemeJson")}
        </button>
      </div>
    </section>
  );
}
