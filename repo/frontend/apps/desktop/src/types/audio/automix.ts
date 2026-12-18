// The lyric line shape automix reads: timing and text only, so the planner does not depend on the lyric renderer.
export interface AutomixLyricLine {
  fullText: string;
  startTime: number;
  endTime: number;
  words: Array<{ text?: string; startTime: number; endTime: number }>;
}
