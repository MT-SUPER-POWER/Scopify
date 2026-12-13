import { translate, type TranslationKey } from "@/lib/i18n";
import { formatMinutesText, getLocalizedMonthName } from "@/lib/listeningReport/dateHelpers";
import type { ListeningReportPeriod } from "@/types/listeningReport/api";
import type { ListeningReportSummary } from "@/types/listeningReport/model";
import type {
  ListeningReportDominantTimeOfDay,
  ListeningReportFooterSummary,
  ListeningReportNarrative,
} from "@/types/listeningReport/narrative";
import type { AppLocale } from "@/types/settings/config";
import type { MonthOption } from "@/types/listeningReport/calendar";

const TIME_OF_DAY_COPY_KEYS: Record<
  string,
  { labelKey: TranslationKey; sentenceKey: TranslationKey }
> = {
  afternoon: {
    labelKey: "library.listeningReport.narrative.timeOfDay.afternoon.label",
    sentenceKey: "library.listeningReport.narrative.timeOfDay.afternoon.sentence",
  },
  deep_night: {
    labelKey: "library.listeningReport.narrative.timeOfDay.deep_night.label",
    sentenceKey: "library.listeningReport.narrative.timeOfDay.deep_night.sentence",
  },
  early_morning: {
    labelKey: "library.listeningReport.narrative.timeOfDay.early_morning.label",
    sentenceKey: "library.listeningReport.narrative.timeOfDay.early_morning.sentence",
  },
  morning: {
    labelKey: "library.listeningReport.narrative.timeOfDay.morning.label",
    sentenceKey: "library.listeningReport.narrative.timeOfDay.morning.sentence",
  },
  night: {
    labelKey: "library.listeningReport.narrative.timeOfDay.night.label",
    sentenceKey: "library.listeningReport.narrative.timeOfDay.night.sentence",
  },
  noon: {
    labelKey: "library.listeningReport.narrative.timeOfDay.noon.label",
    sentenceKey: "library.listeningReport.narrative.timeOfDay.noon.sentence",
  },
};

const TIME_OF_DAY_ORDER: Record<string, number> = {
  early_morning: 0,
  morning: 1,
  noon: 2,
  afternoon: 3,
  night: 4,
  deep_night: 5,
};

function cleanText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

function isMonth(month: number | null | undefined): month is number {
  return typeof month === "number" && Number.isInteger(month) && month >= 1 && month <= 12;
}

function isYear(year: number | null | undefined): year is number {
  return typeof year === "number" && Number.isInteger(year) && year > 0;
}

function isPositiveInteger(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function getReportPeriod(
  summary: ListeningReportSummary | null | undefined,
): ListeningReportPeriod {
  return summary?.period ?? "month";
}

function getReportDate(
  summary: ListeningReportSummary | null | undefined,
  fallbackMonth: MonthOption,
) {
  return {
    month: isMonth(summary?.reportMonth) ? summary.reportMonth : fallbackMonth.month,
    year: isYear(summary?.reportYear) ? summary.reportYear : fallbackMonth.year,
  };
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function normalizeTimestamp(timestamp: number | null | undefined): number | null {
  if (!isPositiveInteger(timestamp)) return null;

  // The endpoint currently uses milliseconds. Accept seconds too so older
  // cached report payloads do not render as 1970 dates.
  return timestamp < 100_000_000_000 ? timestamp * 1_000 : timestamp;
}

function getDateParts(timestamp: number | null | undefined) {
  const normalizedTimestamp = normalizeTimestamp(timestamp);
  if (normalizedTimestamp === null) return null;

  const date = new Date(normalizedTimestamp);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "numeric",
    timeZone: "Asia/Shanghai",
    year: "numeric",
  }).formatToParts(date);

  const numericPart = (type: "year" | "month" | "day") =>
    Number(parts.find((part) => part.type === type)?.value);
  const year = numericPart("year");
  const month = numericPart("month");
  const day = numericPart("day");

  return isYear(year) && isMonth(month) && isPositiveInteger(day) ? { day, month, year } : null;
}

function formatDate(
  parts: { day: number; month: number; year: number },
  includeYear: boolean,
  locale: AppLocale,
): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: locale === "en-US" ? "short" : "numeric",
    timeZone: "UTC",
    ...(includeYear ? { year: "numeric" } : {}),
  }).format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day)));
}

function getWeekDateLabel(
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale,
): string | null {
  const start = getDateParts(summary?.startTime);
  const end = getDateParts(summary?.endTime);

  if (start && end) {
    const includeStartYear = start.year !== end.year;
    return `${formatDate(start, includeStartYear, locale)} — ${formatDate(end, true, locale)}`;
  }
  if (start) return formatDate(start, true, locale);
  if (end) return formatDate(end, true, locale);

  return null;
}

function getDateLabel(
  period: ListeningReportPeriod,
  summary: ListeningReportSummary | null | undefined,
  fallbackMonth: MonthOption,
  locale: AppLocale,
): string {
  const { month, year } = getReportDate(summary, fallbackMonth);

  if (period === "year") return translate(locale, "library.listeningReport.yearLabel", { year });
  if (period === "week") {
    const range = getWeekDateLabel(summary, locale);
    if (range) return range;
  }
  return translate(locale, "library.listeningReport.monthYearLabel", {
    month: locale === "en-US" ? getLocalizedMonthName(month, locale) : month,
    year,
  });
}

function getDominantTimeOfDay(
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale,
): ListeningReportDominantTimeOfDay {
  const candidates = (summary?.timeOfDayDistributions ?? [])
    .filter(
      (item) =>
        typeof item.durationMinutes === "number" &&
        Number.isFinite(item.durationMinutes) &&
        item.durationMinutes > 0,
    )
    .sort((a, b) => {
      const durationDifference = b.durationMinutes - a.durationMinutes;
      if (durationDifference !== 0) return durationDifference;
      return (
        (TIME_OF_DAY_ORDER[a.period] ?? Number.MAX_SAFE_INTEGER) -
        (TIME_OF_DAY_ORDER[b.period] ?? Number.MAX_SAFE_INTEGER)
      );
    });
  const dominant = candidates[0];
  if (!dominant) {
    return {
      label: translate(locale, "library.listeningReport.narrative.timeOfDay.fallback.label"),
      period: null,
      sentence: translate(locale, "library.listeningReport.narrative.timeOfDay.fallback.sentence"),
    };
  }

  const copyKeys = TIME_OF_DAY_COPY_KEYS[dominant.period];
  if (!copyKeys) {
    return {
      label: translate(locale, "library.listeningReport.narrative.timeOfDay.unknown.label"),
      period: dominant.period,
      sentence: translate(locale, "library.listeningReport.narrative.timeOfDay.unknown.sentence"),
    };
  }

  return {
    label: translate(locale, copyKeys.labelKey),
    period: dominant.period,
    sentence: translate(locale, copyKeys.sentenceKey),
  };
}

function getDurationMinutes(summary: ListeningReportSummary | null | undefined): number | null {
  const minutes = summary?.playDurationMinutes;
  return typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 0
    ? Math.round(minutes)
    : null;
}

/** Formats an API duration into a concise localized duration label. */
export function formatListeningReportDuration(
  minutes: number | null | undefined,
  locale: AppLocale = "zh-CN",
): string {
  return formatMinutesText(minutes, locale);
}

function getDurationLabel(
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale,
): string {
  const durationMinutes = getDurationMinutes(summary);
  if (durationMinutes !== null && durationMinutes > 0) {
    return formatListeningReportDuration(durationMinutes, locale);
  }
  return (
    cleanText(summary?.durationText) ??
    translate(locale, "library.listeningReport.duration.minutesOnly", { minutes: 0 })
  );
}

function getMonthSubtitle(
  summary: ListeningReportSummary | null | undefined,
  year: number,
  month: number,
  locale: AppLocale,
): string {
  const activeDays = summary?.activeDays;
  const daysInMonth = getDaysInMonth(year, month);
  if (isPositiveInteger(activeDays) && activeDays >= daysInMonth) {
    return translate(locale, "library.listeningReport.narrative.subtitle.monthFull", {
      days: daysInMonth,
    });
  }
  if (isPositiveInteger(activeDays)) {
    return translate(locale, "library.listeningReport.narrative.subtitle.monthActive", {
      days: activeDays,
    });
  }
  return translate(locale, "library.listeningReport.narrative.subtitle.monthDefault");
}

function getWeekSubtitle(
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale,
): string {
  const activeDays = summary?.activeDays;
  if (isPositiveInteger(activeDays) && activeDays >= 7) {
    return translate(locale, "library.listeningReport.narrative.subtitle.weekFull");
  }
  if (isPositiveInteger(activeDays)) {
    return translate(locale, "library.listeningReport.narrative.subtitle.weekActive", {
      days: activeDays,
    });
  }
  return translate(locale, "library.listeningReport.narrative.subtitle.weekDefault");
}

function getYearSubtitle(
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale,
): string {
  const activeDays = summary?.activeDays;
  if (isPositiveInteger(activeDays) && activeDays >= 365) {
    return translate(locale, "library.listeningReport.narrative.subtitle.yearFull", {
      days: activeDays,
    });
  }
  if (isPositiveInteger(activeDays)) {
    return translate(locale, "library.listeningReport.narrative.subtitle.yearActive", {
      days: activeDays,
    });
  }
  return translate(locale, "library.listeningReport.narrative.subtitle.yearDefault");
}

function getAchievementLabel(
  period: ListeningReportPeriod,
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale,
): string {
  const apiAchievement = cleanText(summary?.title);
  if (apiAchievement) return apiAchievement;

  if (period === "week") {
    return translate(locale, "library.listeningReport.narrative.achievement.week");
  }
  if (period === "year") {
    return translate(locale, "library.listeningReport.narrative.achievement.year");
  }
  return translate(locale, "library.listeningReport.narrative.achievement.month");
}

/**
 * Builds a deterministic, UI-agnostic narrative from a listening-report
 * summary. It deliberately avoids the current date so historical reports stay
 * stable when they are revisited later.
 */
export function buildListeningReportNarrative(
  summary: ListeningReportSummary | null | undefined,
  fallbackMonth: MonthOption,
  locale: AppLocale = "zh-CN",
): ListeningReportNarrative {
  const period = getReportPeriod(summary);
  const { month, year } = getReportDate(summary, fallbackMonth);
  const monthName = getLocalizedMonthName(month, locale);
  const singleDay =
    summary?.activeDays === 1
      ? translate(locale, "library.listeningReport.narrative.subtitle.singleDay")
      : undefined;

  if (period === "week") {
    return {
      achievementLabel: getAchievementLabel(period, summary, locale),
      dateLabel: getDateLabel(period, summary, fallbackMonth, locale),
      dominantTimeOfDay: getDominantTimeOfDay(summary, locale),
      durationLabel: getDurationLabel(summary, locale),
      eyebrow: translate(locale, "library.listeningReport.narrative.eyebrow.week"),
      headline: translate(locale, "library.listeningReport.narrative.headline.week"),
      subtitle: singleDay ?? getWeekSubtitle(summary, locale),
    };
  }

  if (period === "year") {
    return {
      achievementLabel: getAchievementLabel(period, summary, locale),
      dateLabel: getDateLabel(period, summary, fallbackMonth, locale),
      dominantTimeOfDay: getDominantTimeOfDay(summary, locale),
      durationLabel: getDurationLabel(summary, locale),
      eyebrow: translate(locale, "library.listeningReport.narrative.eyebrow.year", { year }),
      headline: translate(locale, "library.listeningReport.narrative.headline.year"),
      subtitle: singleDay ?? getYearSubtitle(summary, locale),
    };
  }

  return {
    achievementLabel: getAchievementLabel(period, summary, locale),
    dateLabel: getDateLabel(period, summary, fallbackMonth, locale),
    dominantTimeOfDay: getDominantTimeOfDay(summary, locale),
    durationLabel: getDurationLabel(summary, locale),
    eyebrow: translate(locale, "library.listeningReport.narrative.eyebrow.month", {
      month: monthName,
      year,
    }),
    headline: translate(locale, "library.listeningReport.narrative.headline.month", {
      month: monthName,
    }),
    subtitle: singleDay ?? getMonthSubtitle(summary, year, month, locale),
  };
}

function generatePersonalizedOutroNarrative(
  period: ListeningReportPeriod,
  summary: ListeningReportSummary | null | undefined,
  dateInfo: { month: number; monthName: string; year: number },
  locale: AppLocale,
): { quote: string; subQuote: string } {
  const topSongName = summary?.topSong?.title?.trim();
  const topArtistName =
    summary?.topArtist?.title?.trim() || summary?.topArtistsList[0]?.artistName?.trim();
  const topGenre =
    summary?.topStyle?.genreName?.trim() || summary?.topStylesList[0]?.genreName?.trim();
  const timeOfDay = getDominantTimeOfDay(summary, locale);
  const timeLabel =
    timeOfDay.label ||
    translate(locale, "library.listeningReport.narrative.timeOfDay.fallback.label");
  const timePeriod = timeOfDay.period;
  const isNight = timePeriod === "night" || timePeriod === "deep_night";
  const isMorning = timePeriod === "morning" || timePeriod === "early_morning";
  const isAfternoon = timePeriod === "afternoon" || timePeriod === "noon";
  const activeDays = summary?.activeDays ?? 0;

  // 1. Week
  if (period === "week") {
    const quote = translate(locale, "library.listeningReport.narrative.outro.weekQuote");

    if (topSongName && topArtistName) {
      if (isNight) {
        return {
          quote,
          subQuote: translate(
            locale,
            "library.listeningReport.narrative.outro.weekSongArtistNight",
            { artist: topArtistName, song: topSongName },
          ),
        };
      }
      if (isMorning) {
        return {
          quote,
          subQuote: translate(
            locale,
            "library.listeningReport.narrative.outro.weekSongArtistMorning",
            { artist: topArtistName, song: topSongName },
          ),
        };
      }
      if (isAfternoon) {
        return {
          quote,
          subQuote: translate(
            locale,
            "library.listeningReport.narrative.outro.weekSongArtistAfternoon",
            { artist: topArtistName, song: topSongName },
          ),
        };
      }
      return {
        quote,
        subQuote: translate(
          locale,
          "library.listeningReport.narrative.outro.weekSongArtistDefault",
          { artist: topArtistName, song: topSongName },
        ),
      };
    }

    if (topArtistName && topGenre) {
      if (isNight) {
        return {
          quote,
          subQuote: translate(
            locale,
            "library.listeningReport.narrative.outro.weekArtistGenreNight",
            { artist: topArtistName, genre: topGenre },
          ),
        };
      }
      return {
        quote,
        subQuote: translate(
          locale,
          "library.listeningReport.narrative.outro.weekArtistGenreDefault",
          { artist: topArtistName, genre: topGenre, timeLabel },
        ),
      };
    }

    if (topGenre) {
      if (isNight) {
        return {
          quote,
          subQuote: translate(locale, "library.listeningReport.narrative.outro.weekGenreNight", {
            genre: topGenre,
          }),
        };
      }
      return {
        quote,
        subQuote: translate(locale, "library.listeningReport.narrative.outro.weekGenreDefault", {
          genre: topGenre,
          timeLabel,
        }),
      };
    }

    if (activeDays >= 7) {
      return {
        quote,
        subQuote: translate(locale, "library.listeningReport.narrative.outro.weekFullAttendance"),
      };
    }

    return {
      quote,
      subQuote: translate(locale, "library.listeningReport.narrative.outro.weekDefault", {
        timeLabel,
      }),
    };
  }

  // 2. Month
  if (period === "month") {
    const quote = translate(locale, "library.listeningReport.narrative.outro.monthQuote");
    const { monthName } = dateInfo;

    if (topArtistName && topSongName) {
      return {
        quote,
        subQuote: translate(locale, "library.listeningReport.narrative.outro.monthArtistSong", {
          artist: topArtistName,
          month: monthName,
          song: topSongName,
        }),
      };
    }

    if (topArtistName && topGenre) {
      return {
        quote,
        subQuote: translate(locale, "library.listeningReport.narrative.outro.monthArtistGenre", {
          artist: topArtistName,
          genre: topGenre,
          month: monthName,
        }),
      };
    }

    if (topGenre) {
      return {
        quote,
        subQuote: translate(locale, "library.listeningReport.narrative.outro.monthGenre", {
          genre: topGenre,
          month: monthName,
          timeLabel,
        }),
      };
    }

    return {
      quote,
      subQuote: translate(locale, "library.listeningReport.narrative.outro.monthDefault", {
        month: monthName,
      }),
    };
  }

  // 3. Year
  const quote = translate(locale, "library.listeningReport.narrative.outro.yearQuote");
  if (topArtistName && topSongName) {
    return {
      quote,
      subQuote: translate(locale, "library.listeningReport.narrative.outro.yearArtistSong", {
        artist: topArtistName,
        song: topSongName,
      }),
    };
  }

  if (topGenre) {
    return {
      quote,
      subQuote: translate(locale, "library.listeningReport.narrative.outro.yearGenre", {
        genre: topGenre,
        year: dateInfo.year,
      }),
    };
  }

  return {
    quote,
    subQuote: translate(locale, "library.listeningReport.narrative.outro.yearDefault", {
      year: dateInfo.year,
    }),
  };
}

export function buildListeningReportFooterSummary(
  summary: ListeningReportSummary | null | undefined,
  fallbackMonth: MonthOption,
  locale: AppLocale = "zh-CN",
): ListeningReportFooterSummary {
  const period = getReportPeriod(summary);
  const { month, year } = getReportDate(summary, fallbackMonth);
  const monthName = getLocalizedMonthName(month, locale);

  const { quote, subQuote } = generatePersonalizedOutroNarrative(
    period,
    summary,
    {
      month,
      monthName,
      year,
    },
    locale,
  );

  let brandingText = "";
  if (period === "week") {
    brandingText = translate(locale, "library.listeningReport.narrative.branding.week", { year });
  } else if (period === "year") {
    brandingText = translate(locale, "library.listeningReport.narrative.branding.year", { year });
  } else {
    brandingText = translate(locale, "library.listeningReport.narrative.branding.month", {
      month: locale === "en-US" ? monthName : month,
      year,
    });
  }

  const coverUrl = summary?.topSong?.imageUrl || summary?.wallpaperUrls[0] || null;

  return {
    brandingText,
    coverUrl,
    quote,
    subQuote,
  };
}

export function buildTopSongSentiment(
  summary: ListeningReportSummary | null | undefined,
  locale: AppLocale = "zh-CN",
): string {
  const dominantTime = getDominantTimeOfDay(summary, locale);
  if (dominantTime.period === "night" || dominantTime.period === "deep_night") {
    return translate(locale, "library.listeningReport.narrative.sentiment.night");
  }
  if (dominantTime.period === "early_morning" || dominantTime.period === "morning") {
    return translate(locale, "library.listeningReport.narrative.sentiment.morning");
  }
  return translate(locale, "library.listeningReport.narrative.sentiment.default");
}

export function extractHeroCovers(summary: ListeningReportSummary | null | undefined): string[] {
  if (!summary) return [];
  const candidates = [
    summary.topSong?.imageUrl,
    ...summary.wallpaperUrls,
    ...summary.topSongsList.map((s) => s.coverUrl),
    summary.topArtist?.imageUrl,
    ...summary.topArtistsList.map((a) => a.avatarUrl),
  ].filter((url): url is string => Boolean(url));

  const seen = new Set<string>();
  const uniqueCovers: string[] = [];

  for (const candidate of candidates) {
    const identity = candidate.replace(/^https?:\/\/[^/]+/, "").split("?")[0] ?? candidate;
    if (seen.has(identity)) continue;
    seen.add(identity);
    uniqueCovers.push(candidate);
  }

  if (uniqueCovers.length > 0 && uniqueCovers.length < 12) {
    const base = [...uniqueCovers];
    while (uniqueCovers.length < 12) {
      for (const item of base) {
        uniqueCovers.push(item);
        if (uniqueCovers.length >= 12) break;
      }
    }
  }

  return uniqueCovers;
}
