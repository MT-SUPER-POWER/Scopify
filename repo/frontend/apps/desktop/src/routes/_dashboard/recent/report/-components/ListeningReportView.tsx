import { IconCalendarMonth } from "@tabler/icons-react";
import dynamic from "@/lib/dynamic";
import { useSearchParams } from "@/lib/router/navigation";
import { useEffect, useMemo, useState } from "react";

import { NetworkRetryState } from "@/components/shared/NetworkRetryState";
import {
  useListeningReportQuery,
  useListeningSongRankQuery,
  useTodayListeningSongsQuery,
} from "@/hooks/listeningReport/useListeningReportQuery";
import { toAppLocale } from "@/lib/i18n";
import { buildListeningReportFooterSummary } from "@/lib/listeningReport/reportNarrative";
import {
  createMonthOption,
  getAvailableMonths,
  getAvailableWeeks,
} from "@/lib/listeningReport/dateHelpers";
import { useTranslation } from "react-i18next";

import type { ListeningReportPeriod } from "@/types/listeningReport/api";

import { ListeningReportGrandFinaleBanner } from "./ListeningReportGrandFinaleBanner";
import { ListeningReportHeader } from "./ListeningReportHeader";
import { ListeningReportRecordWall } from "./ListeningReportRecordWall";
import { ListeningReportStoryHero } from "./ListeningReportStoryHero";
import { ListeningReportTasteDistribution } from "./ListeningReportTasteDistribution";
import { ListeningReportTodayFeed } from "./ListeningReportTodayFeed";
import { ListeningReportTopArtists } from "./ListeningReportTopArtists";
import { ListeningReportTopSongs } from "./ListeningReportTopSongs";
import type { MonthOption, WeekOption } from "@/types/listeningReport/calendar";

const ListeningReportActivityChart = dynamic(
  () =>
    import("./ListeningReportActivityChart").then((module) => module.ListeningReportActivityChart),
  {
    loading: () => (
      <div className="mx-auto h-80 w-full max-w-360 animate-pulse bg-surface-raised/40" />
    ),
  },
);

const REPORT_PERIODS: readonly ListeningReportPeriod[] = ["week", "month", "year"];

export function ListeningReportView() {
  const { t, i18n } = useTranslation();
  const locale = toAppLocale(i18n.language);
  const requestedPeriod = useSearchParams().get("period");
  const [period, setPeriod] = useState<ListeningReportPeriod>(
    () => REPORT_PERIODS.find((value) => value === requestedPeriod) ?? "month",
  );
  const availableMonths = useMemo(() => getAvailableMonths(12, locale), [locale]);
  const availableWeeks = useMemo(() => getAvailableWeeks(16, locale), [locale]);

  const [selectedMonth, setSelectedMonth] = useState<MonthOption>(() => {
    const currentMonth = getAvailableMonths(1, locale)[0];
    if (!currentMonth) throw new Error("Unable to create the current listening-report month");
    return currentMonth;
  });

  const [selectedWeek, setSelectedWeek] = useState<WeekOption>(() => {
    const currentWeek = getAvailableWeeks(1, locale)[0];
    if (!currentWeek) throw new Error("Unable to create the current listening-report week");
    return currentWeek;
  });

  const localizedSelectedMonth = useMemo(
    () =>
      availableMonths.find((month) => month.key === selectedMonth.key) ??
      createMonthOption(selectedMonth.year, selectedMonth.month, selectedMonth.isCurrent, locale),
    [availableMonths, locale, selectedMonth],
  );

  const localizedSelectedWeek = useMemo(
    () => availableWeeks.find((week) => week.key === selectedWeek.key) ?? selectedWeek,
    [availableWeeks, selectedWeek],
  );

  const endTime =
    period === "month"
      ? selectedMonth.endTime
      : period === "week"
        ? selectedWeek.endTime
        : undefined;
  const supportsSongRank = period !== "year";

  const reportQuery = useListeningReportQuery(period, endTime);
  const songRankQuery = useListeningSongRankQuery(
    period === "year" ? "month" : period,
    endTime,
    supportsSongRank,
  );
  const todaySongsQuery = useTodayListeningSongsQuery();
  const summary = reportQuery.data;
  const isRefetching = reportQuery.isRefetching || songRankQuery.isRefetching;

  const footerSummary = useMemo(
    () => buildListeningReportFooterSummary(summary, localizedSelectedMonth, locale),
    [locale, localizedSelectedMonth, summary],
  );

  useEffect(() => {
    const reportYear = summary?.reportYear;
    const reportMonth = summary?.reportMonth;
    if (period !== "month" || !reportYear || !reportMonth) return;

    setSelectedMonth((previousMonth) => {
      if (previousMonth.year === reportYear && previousMonth.month === reportMonth) {
        return previousMonth;
      }

      const availableMonth = availableMonths.find(
        (month) => month.year === reportYear && month.month === reportMonth,
      );
      if (availableMonth) return availableMonth;

      return createMonthOption(reportYear, reportMonth, false, locale);
    });
  }, [availableMonths, locale, period, summary?.reportMonth, summary?.reportYear]);

  const handleRefresh = () => {
    void reportQuery.refetch();
    if (supportsSongRank) void songRankQuery.refetch();
    if (period === "week" || selectedMonth.isCurrent) void todaySongsQuery.refetch();
  };

  const isMonthDataMatching = useMemo(() => {
    if (period !== "month" || !summary?.reportMonth) return true;
    return summary.reportMonth === selectedMonth.month;
  }, [period, selectedMonth.month, summary?.reportMonth]);

  const hasContent = Boolean(
    summary &&
    isMonthDataMatching &&
    (summary.activeDays !== null ||
      summary.durationText !== null ||
      summary.playDurationMinutes !== null ||
      summary.songCount !== null ||
      summary.topSong !== null ||
      summary.topArtist !== null ||
      summary.topStyle !== null ||
      summary.dailyActivity.length > 0 ||
      summary.timeOfDayDistributions.length > 0 ||
      (supportsSongRank && songRankQuery.data && songRankQuery.data.length > 0)),
  );

  return reportQuery.isError ? (
    <div className="flex h-screen w-full items-center justify-center px-5 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-3xl rounded-3xl border border-border/80 bg-surface-overlay/80 p-8 shadow-panel">
        <NetworkRetryState
          title={t("network.offline.title")}
          subtitle={t("network.offline.subtitle")}
          actionLabel={t("network.action.refresh")}
          isRetrying={reportQuery.isRefetching}
          onRetry={handleRefresh}
        />
      </div>
    </div>
  ) : reportQuery.isLoading ? (
    <div className="flex h-screen w-full animate-pulse items-center justify-center px-5 sm:px-8 lg:px-12">
      <div className="mx-auto grid min-h-120 w-full max-w-360 gap-8 lg:grid-cols-2">
        <div className="flex flex-col justify-center gap-5">
          <div className="h-9 w-72 rounded-full bg-surface-elevated" />
          <div className="h-28 max-w-xl rounded-2xl bg-surface-elevated" />
          <div className="h-12 w-72 rounded-xl bg-surface-elevated" />
          <div className="h-11 w-80 rounded-full bg-surface-elevated" />
        </div>
        <div className="hidden rounded-3xl bg-surface-raised lg:block" />
      </div>
    </div>
  ) : summary && hasContent ? (
    <div>
      {/* 首屏满高 Hero 区域 */}
      <ListeningReportStoryHero
        isRefetching={isRefetching}
        onPeriodChange={setPeriod}
        onRefresh={handleRefresh}
        onSelectMonth={setSelectedMonth}
        onSelectWeek={setSelectedWeek}
        period={period}
        selectedMonth={localizedSelectedMonth}
        selectedMonthKey={localizedSelectedMonth.key}
        selectedWeek={localizedSelectedWeek}
        selectedWeekKey={localizedSelectedWeek.key}
        summary={summary}
      />

      {/* 下方数据分区 */}
      <ListeningReportTopSongs
        rankList={supportsSongRank ? songRankQuery.data : undefined}
        summary={summary}
      />
      <ListeningReportActivityChart summary={summary} />
      <ListeningReportTopArtists summary={summary} />
      <ListeningReportTasteDistribution summary={summary} />
      <ListeningReportRecordWall selectedMonth={localizedSelectedMonth} summary={summary} />

      {/* 今日实时收听轨迹（作为报告与当下连接的延续章节） */}
      {(period === "week" || (period === "month" && selectedMonth.isCurrent)) &&
      todaySongsQuery.data &&
      todaySongsQuery.data.length > 0 ? (
        <ListeningReportTodayFeed songs={todaySongsQuery.data} />
      ) : null}

      {/* 底部仪式感尾声总结（Grand Finale Outro） */}
      <ListeningReportGrandFinaleBanner footerSummary={footerSummary} />
    </div>
  ) : (
    <div className="flex h-screen w-full flex-col justify-center px-5 sm:px-8 lg:px-12">
      <div className="mx-auto mb-8 flex w-full max-w-360 justify-start">
        <ListeningReportHeader
          isRefetching={isRefetching}
          onPeriodChange={setPeriod}
          onRefresh={handleRefresh}
          onSelectMonth={setSelectedMonth}
          onSelectWeek={setSelectedWeek}
          period={period}
          selectedMonthKey={selectedMonth.key}
          selectedWeekKey={selectedWeek.key}
        />
      </div>

      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center text-center">
        <IconCalendarMonth className="size-10 text-brand" stroke={1.35} />
        <h2 className="mt-5 text-xl font-black text-content">
          {period === "month"
            ? t("library.listeningReport.empty.monthTitle", { month: localizedSelectedMonth.label })
            : period === "week"
              ? t("library.listeningReport.empty.weekTitle", { week: localizedSelectedWeek.label })
              : t("library.listeningReport.empty")}
        </h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-content-muted">
          {period === "month"
            ? t("library.listeningReport.empty.monthDescription")
            : period === "week"
              ? t("library.listeningReport.empty.weekDescription")
              : t("library.listeningReport.empty.yearDescription")}
        </p>
      </div>
    </div>
  );
}
