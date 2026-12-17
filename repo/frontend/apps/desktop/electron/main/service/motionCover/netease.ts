import { session } from "electron";
import type { MotionCoverTrackQuery } from "@shared/contract/motionCover";
import type { MotionCoverFetch } from "./index";

const VIDEO_URL_KEYS = ["videoPlayUrl", "dynamicCoverVideoUrl", "playUrl"] as const;

export async function resolveNeteaseCover(
  query: MotionCoverTrackQuery,
  getBackendOrigin: () => string | null | undefined,
  signal: AbortSignal,
  fetchBackend: MotionCoverFetch = (url, init) => session.defaultSession.fetch(url, init),
): Promise<string | null> {
  if (query.provider !== "netease" || signal.aborted) return null;
  try {
    const origin = getBackendOrigin();
    if (!origin) return null;
    const url = new URL("/song/dynamic/cover", origin);
    url.searchParams.set("id", String(query.id));

    const response = await fetchBackend(url.href, { credentials: "include", signal });
    if (!response.ok) return null;
    const body = (await response.json()) as { code?: number; data?: Record<string, unknown> };
    if (body?.code !== 200 || signal.aborted) return null;
    for (const key of VIDEO_URL_KEYS) {
      const value = body.data?.[key];
      if (typeof value !== "string") continue;
      const videoUrl = value.trim();
      if (/^https?:\/\//i.test(videoUrl) && URL.canParse(videoUrl)) return videoUrl;
    }
  } catch {
    // 登录态失效、后端未就绪或切歌取消时，由调度层决定是否等待 Apple Music。
  }
  return null;
}
