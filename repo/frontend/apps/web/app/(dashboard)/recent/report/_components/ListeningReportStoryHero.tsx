"use client";

import { IconPhoto, IconPlayerPlayFilled } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useReportSongPlayback } from "@/hooks/listeningReport/useReportSongPlayback";
import { useMediaQuery } from "@/hooks/ui/useMediaQuery";
import { toAppLocale } from "@/lib/i18n";
import {
  buildListeningReportNarrative,
  extractHeroCovers,
} from "@/lib/listeningReport/reportNarrative";
import type { ListeningReportStoryHeroProps } from "@/types/listeningReport/components";

import { ListeningReportHeader } from "./ListeningReportHeader";
import { ListeningReportHonor } from "./ListeningReportHonor";
import { ListeningReportHeroPosterMural } from "./ListeningReportHeroPosterMural";
import { ListeningReportPosterModal } from "./ListeningReportPosterModal";

export function ListeningReportStoryHero({
  isRefetching,
  onPeriodChange,
  onRefresh,
  onSelectMonth,
  onSelectWeek,
  period,
  selectedMonth,
  selectedMonthKey,
  selectedWeek: _selectedWeek,
  selectedWeekKey,
  summary,
}: ListeningReportStoryHeroProps) {
  const { t, i18n } = useTranslation();
  const locale = toAppLocale(i18n.language);
  const [isPosterOpen, setIsPosterOpen] = useState(false);
  const { playSong, playingSongId } = useReportSongPlayback();
  const showCoverCollage = useMediaQuery("(min-width: 640px)");
  const narrative = useMemo(
    () => buildListeningReportNarrative(summary, selectedMonth, locale),
    [locale, selectedMonth, summary],
  );

  const covers = useMemo(() => extractHeroCovers(summary), [summary]);
  const featuredSongId = summary.topSong?.songId;
  const isPlayingFeaturedSong = featuredSongId !== undefined && playingSongId === featuredSongId;
  const headlineLines = narrative.headline.split("\n");
  const reportYear = summary.reportYear ?? selectedMonth.year;
  const reportMonth = summary.reportMonth ?? selectedMonth.month;
  const attendanceTarget =
    period === "month" ? new Date(reportYear, reportMonth, 0).getDate() : null;

  const rawMinutes = summary.playDurationMinutes ?? 0;
  const hours = Math.floor(rawMinutes / 60);
  const remainingMinutes = rawMinutes % 60;

  return (
    <section
      aria-labelledby="listening-report-story-title"
      className="group/hero relative isolate flex h-screen min-h-screen w-full flex-col justify-center overflow-hidden bg-surface"
      data-testid="listening-report-story-hero"
    >
      {/* 唱片封套质感纹理：仅在深色模式下以克制的透明度呈现，浅色模式隐藏以确保白底通透无脏斑 */}
      <img
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 hidden size-full object-cover opacity-35 select-none dark:block"
        decoding="async"
        loading="eager"
        src="/images/listening-report/album-sleeve-texture.png"
      />

      {/* 浅色模式专属环境光：柔和高雅的微光氛围 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_75%_50%_at_12%_15%,var(--color-brand)/4%,transparent_75%)] select-none dark:hidden"
      />

      {showCoverCollage && covers.length > 0 ? (
        <ListeningReportHeroPosterMural covers={covers} />
      ) : null}

      <div className="absolute inset-0 z-15 bg-linear-to-r from-surface via-surface/90 to-transparent sm:w-[62%] lg:w-[52%]" />
      <div className="absolute inset-x-0 bottom-0 z-15 h-32 bg-linear-to-t from-surface to-transparent" />

      <div className="absolute inset-x-0 top-20 z-20 mx-auto w-full max-w-360 px-5 sm:px-8 lg:px-12">
        <ListeningReportHonor
          activeDays={summary.activeDays}
          attendanceTarget={attendanceTarget}
          fallbackLabel={narrative.achievementLabel}
        />
      </div>

      <div className="relative z-20 mx-auto flex w-full max-w-360 flex-col justify-center px-5 py-6 sm:px-8 sm:pt-8 lg:px-12">
        <div className="max-w-xl lg:max-w-2xl">
          <div className="mb-5 lg:mb-6">
            <ListeningReportHeader
              isRefetching={isRefetching}
              onPeriodChange={onPeriodChange}
              onRefresh={onRefresh}
              onSelectMonth={onSelectMonth}
              onSelectWeek={onSelectWeek}
              period={period}
              selectedMonthKey={selectedMonthKey}
              selectedWeekKey={selectedWeekKey}
            />
          </div>

          <div>
            <h1
              id="listening-report-story-title"
              className="leading-1.1 text-3xl font-black tracking-tight text-content sm:text-4xl lg:text-5xl xl:text-6xl"
            >
              {headlineLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-content-muted lg:mt-4 lg:text-base">
              {narrative.subtitle}
            </p>
          </div>

          <p className="mt-5 flex flex-wrap items-baseline gap-x-2 text-content lg:mt-7 lg:gap-x-3">
            {hours > 0 ? (
              <>
                <span className="text-4xl font-black tracking-tight text-brand lg:text-6xl">
                  {hours}
                </span>
                <span className="text-sm font-black tracking-tight text-content lg:text-2xl">
                  {t("library.listeningReport.unit.hours")}
                </span>
              </>
            ) : null}
            <span className="text-4xl font-black tracking-tight text-content lg:text-6xl">
              {remainingMinutes || (hours === 0 ? 0 : 0)}
            </span>
            <span className="text-sm font-black tracking-tight text-content lg:text-2xl">
              {t("library.listeningReport.unit.minutes")}
            </span>
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-8">
            <button
              type="button"
              onClick={() => featuredSongId && void playSong(featuredSongId)}
              disabled={!featuredSongId || isPlayingFeaturedSong}
              className="active:scale-0.98 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-black whitespace-nowrap text-brand-foreground shadow-brand transition-transform hover:scale-102 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconPlayerPlayFilled className="size-4" />
              <span>
                {isPlayingFeaturedSong
                  ? t("library.listeningReport.hero.preparingTrack")
                  : period === "month"
                    ? t("library.listeningReport.hero.playMonthTrack")
                    : period === "week"
                      ? t("library.listeningReport.hero.playWeekTrack")
                      : t("library.listeningReport.hero.playYearTrack")}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsPosterOpen(true)}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border/80 bg-surface-elevated/60 px-6 text-sm font-bold whitespace-nowrap text-content backdrop-blur-md transition-all hover:scale-102 hover:border-brand/40 hover:bg-surface-elevated active:scale-98"
            >
              <IconPhoto className="size-4" stroke={2} />
              <span>{t("library.listeningReport.hero.generatePoster")}</span>
            </button>
          </div>
        </div>
      </div>

      <ListeningReportPosterModal
        isOpen={isPosterOpen}
        onClose={() => setIsPosterOpen(false)}
        selectedMonth={selectedMonth}
        summary={summary}
      />
    </section>
  );
}
