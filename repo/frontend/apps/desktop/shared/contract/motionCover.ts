export type MotionCoverSource = "off" | "ncm" | "am" | "amFirst";

export interface MotionCoverTrackQuery {
  provider: "netease" | "qq" | string;
  id: string | number;
  title: string;
  artists: string[];
  album?: string | null;
  durationMs?: number | null;
}

export interface MotionCoverResolveResult {
  url: string | null;
  source: "ncm" | "am" | null;
}
