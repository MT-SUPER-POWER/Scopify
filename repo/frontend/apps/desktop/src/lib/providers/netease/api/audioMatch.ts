import request from "@/lib/providers/netease/client";
import type { NeteaseAudioMatchResponse } from "@/types/providers/netease/audioMatchApi";

/**
 * 调用网易云 `/audio/match` 声纹识曲接口。
 */
export function matchAudioFingerprint(audioFP: string, duration: number, signal?: AbortSignal) {
  return request.post<NeteaseAudioMatchResponse>("/audio/match", { audioFP, duration }, { signal });
}
