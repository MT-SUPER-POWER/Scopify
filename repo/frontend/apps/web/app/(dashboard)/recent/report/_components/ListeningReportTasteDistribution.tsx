"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { ListeningReportTasteDistributionProps } from "@/types/listeningReport/components";

export function ListeningReportTasteDistribution({
  summary,
}: ListeningReportTasteDistributionProps) {
  const { t } = useTranslation();
  const eras = useMemo(
    () =>
      [...summary.topErasList].sort((a, b) =>
        a.era.localeCompare(b.era, undefined, { numeric: true }),
      ),
    [summary.topErasList],
  );
  const maxEraCount = Math.max(...eras.map((era) => era.songCount), 1);
  const hasTaste =
    summary.topStylesList.length > 0 ||
    summary.topLanguagesList.length > 0 ||
    eras.length > 0 ||
    summary.topStyle !== null;

  if (!hasTaste) return null;

  return (
    <section
      aria-labelledby="listening-report-taste-title"
      className="mx-auto w-full max-w-360 px-5 sm:px-8 lg:px-12"
    >
      <div className="pt-10 sm:pt-14">
        <div>
          <h2
            id="listening-report-taste-title"
            className="text-3xl font-black tracking-[-0.035em] text-content sm:text-4xl"
          >
            {t("library.listeningReport.taste.title")}
          </h2>
          <p className="mt-2 text-sm text-content-muted">
            {summary.topStyle?.genreName
              ? t("library.listeningReport.taste.favoriteStyle", {
                  genre: summary.topStyle.genreName,
                })
              : t("library.listeningReport.taste.subtitle")}
          </p>
        </div>

        <div className="my-8 grid gap-8 md:grid-cols-3 lg:gap-12">
          {/* 1. 曲风倾向 */}
          <div>
            <h3 className="text-xs font-bold tracking-wider text-content-muted uppercase">
              {t("library.listeningReport.taste.genres")}
            </h3>
            <div className="mt-4 space-y-4">
              {summary.topStylesList.slice(0, 4).map((style) => (
                <div key={style.genreId} className="flex items-center gap-3 text-xs">
                  <span className="w-12 shrink-0 font-bold text-content">{style.genreName}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${Math.max(style.percentage, 3)}%` }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right font-semibold text-content-muted tabular-nums">
                    {style.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. 语言习惯 */}
          <div>
            <h3 className="text-xs font-bold tracking-wider text-content-muted uppercase">
              {t("library.listeningReport.taste.languages")}
            </h3>
            <div className="mt-4 space-y-4">
              {summary.topLanguagesList.slice(0, 4).map((lang) => (
                <div key={lang.language} className="flex items-center gap-3 text-xs">
                  <span className="w-12 shrink-0 font-bold text-content">{lang.language}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${Math.max(lang.percentage, 3)}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-right font-semibold text-content-muted tabular-nums">
                    {lang.songCount > 0
                      ? t("library.listeningReport.taste.languageWithCount", {
                          count: lang.songCount,
                          percentage: lang.percentage,
                        })
                      : `${lang.percentage}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 3. 年代跨度 */}
          <div>
            <h3 className="text-xs font-bold tracking-wider text-content-muted uppercase">
              {t("library.listeningReport.taste.eras")}
            </h3>
            <div className="mt-4 space-y-4">
              {eras.slice(0, 4).map((era) => (
                <div key={era.era} className="flex items-center gap-3 text-xs">
                  <span className="w-12 shrink-0 font-bold text-content">{era.era}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{
                        width: `${Math.max((era.songCount / maxEraCount) * 100, 3)}%`,
                      }}
                    />
                  </div>
                  <span className="shrink-0 text-right font-semibold text-content-muted tabular-nums">
                    {t("library.listeningReport.taste.songCount", { count: era.songCount })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
