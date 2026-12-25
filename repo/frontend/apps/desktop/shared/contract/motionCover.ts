export type MotionCoverSource = "off" | "ncm" | "am" | "amFirst";

export interface MotionCoverTrackQuery {
  provider: "netease" | "qq" | string;
  id: string | number;
  title: string;
  artists: string[];
  album?: string | null;
  durationMs?: number | null;
  /** 为下一首预热：不得打断正在播放曲目的查询与后台下载 */
  prefetch?: boolean;
}

export interface MotionCoverResolveResult {
  url: string | null;
  source: "ncm" | "am" | null;
}
