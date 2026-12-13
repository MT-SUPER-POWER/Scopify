import { describe, expect, it } from "bun:test";

import { createMonthOption, formatMinutesText } from "@/lib/listeningReport/dateHelpers";
import { buildListeningReportNarrative } from "@/lib/listeningReport/reportNarrative";
import { getListeningReportSummary } from "@/lib/listeningReport/reportSummary";

describe("listening report localization", () => {
  it("formats a missing week range using the selected month exactly once", () => {
    const summary = getListeningReportSummary(null, "week");
    for (const locale of ["zh-CN", "zh-TW", "en-US"] as const) {
      const month = createMonthOption(2026, 12, false, locale);
      const narrative = buildListeningReportNarrative(summary, month, locale);
      expect(narrative.dateLabel).toBe(locale === "en-US" ? "December 2026" : "2026年12月");
    }
  });

  it("keeps the selected period stable when switching languages", () => {
    const month = createMonthOption(2026, 2, false, "zh-CN");
    const english = createMonthOption(2026, 2, false, "en-US");
    expect(english.endTime).toBe(month.endTime);
    expect(english.key).toBe(month.key);
    expect(english.label).toBe("Feb 2026");
    expect(formatMinutesText(143, "en-US")).toBe("2 hr 23 min");
  });

  it("uses the English singular for a single listening day in every period", () => {
    const month = createMonthOption(2026, 12, false, "en-US");
    for (const period of ["week", "month", "year"] as const) {
      const summary = { ...getListeningReportSummary(null, period), activeDays: 1 };
      expect(buildListeningReportNarrative(summary, month, "en-US").subtitle).toContain("one day");
    }
  });
});
