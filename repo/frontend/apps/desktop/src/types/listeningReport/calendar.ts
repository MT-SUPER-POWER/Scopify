export interface WeekOption {
  endTime?: number;
  isCurrent: boolean;
  key: string;
  label: string;
  subLabel?: string;
  weekIndex: number;
}

export interface MonthOption {
  endTime?: number;
  isCurrent: boolean;
  key: string;
  label: string;
  month: number;
  year: number;
}

export interface MonthCalendarDay {
  dayNumber: number;
  durationMinutes: number;
  fullDate: string;
  hasListened: boolean;
  isToday: boolean;
}

export interface MonthHeatmapDay extends MonthCalendarDay {
  level: 0 | 1 | 2 | 3 | 4;
  weekday: number; // 0 for Sun, 1 for Mon ... 6 for Sat
}

export interface MonthHeatmapWeek {
  days: (MonthHeatmapDay | null)[]; // 7 items (Mon to Sun)
  weekIndex: number;
}
