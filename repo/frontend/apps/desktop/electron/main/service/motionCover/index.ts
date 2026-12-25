import type {
  MotionCoverResolveResult,
  MotionCoverSource,
  MotionCoverTrackQuery,
} from "@shared/contract/motionCover";
import { createAppleMusicResolver } from "./appleMusic";
import { buildTrackKey, type MotionCoverCacheHost } from "./mapCache";
import { resolveNeteaseCover } from "./netease";

export type { MotionCoverCacheHost } from "./mapCache";
export type MotionCoverFetch = (url: string, init: RequestInit) => Promise<Response>;

interface MotionCoverOptions {
  cacheHost: MotionCoverCacheHost;
  getBackendOrigin: () => string | null | undefined;
  getSource: () => MotionCoverSource;
  netFetch?: MotionCoverFetch;
  backendFetch?: MotionCoverFetch;
  itunesIntervalMs?: number;
  log?: (message: string, error: unknown) => void;
}

export interface MotionCoverService {
  resolve(query: MotionCoverTrackQuery): Promise<MotionCoverResolveResult>;
  invalidate(url: string): Promise<void>;
  dispose(): Promise<void>;
}

interface Lookup {
  trackKey: string;
  source: MotionCoverSource;
  controller: AbortController;
  background?: Promise<string | null>;
}

const EMPTY: MotionCoverResolveResult = { url: null, source: null };

interface Slot {
  task: Lookup;
  result: Promise<MotionCoverResolveResult>;
  done: Promise<void>;
}

export function createMotionCoverService(options: MotionCoverOptions): MotionCoverService {
  const { cacheHost, getBackendOrigin, getSource, backendFetch, log } = options;
  const prepareAppleMusic = createAppleMusicResolver({
    cacheHost,
    fetchImpl: options.netFetch,
    itunesIntervalMs: options.itunesIntervalMs,
  });
  let active: Slot | undefined;
  // 下一首的预热单独占一格，避免打断正在播放曲目的查询与后台下载。
  let prefetched: Slot | undefined;
  let disposed = false;

  async function run(
    task: Lookup,
    query: MotionCoverTrackQuery,
  ): Promise<MotionCoverResolveResult> {
    const { signal } = task.controller;
    const ncm = () => resolveNeteaseCover(query, getBackendOrigin, signal, backendFetch);
    if (task.source === "ncm") {
      const url = await ncm();
      return url ? { url, source: "ncm" } : EMPTY;
    }

    function onAppleError(error: unknown) {
      if (!signal.aborted) log?.("Apple Music motion cover lookup failed", error);
      return null;
    }

    const am = await prepareAppleMusic(query, task.trackKey, signal).catch(onAppleError);
    if (signal.aborted) return EMPTY;
    if (am?.localUrl) return { url: am.localUrl, source: "am" };

    const download = am ? am.resolve().catch(onAppleError) : Promise.resolve(null);
    if (task.source === "amFirst") {
      const url = await ncm();
      if (url) {
        // 本次播放的结果到此确定。后台下载仍归当前曲目所有，切歌时可以立即中止。
        task.background = download;
        return { url, source: "ncm" };
      }
    }
    const url = await download;
    return url && !signal.aborted ? { url, source: "am" } : EMPTY;
  }

  /** 同一曲目与来源且未取消的槽位可直接复用 */
  function matches(slot: Slot | undefined, trackKey: string, source: MotionCoverSource) {
    return (
      slot !== undefined &&
      slot.task.trackKey === trackKey &&
      slot.task.source === source &&
      !slot.task.controller.signal.aborted
    );
  }

  function start(query: MotionCoverTrackQuery, trackKey: string, source: MotionCoverSource): Slot {
    const task: Lookup = { trackKey, source, controller: new AbortController() };
    const result = run(task, query);
    const done = result.then(async () => {
      if (task.background) await task.background;
      if (active?.task === task) active = undefined;
      if (prefetched?.task === task) prefetched = undefined;
    });
    return { task, result, done };
  }

  function resolve(query: MotionCoverTrackQuery): Promise<MotionCoverResolveResult> {
    if (disposed) return Promise.resolve(EMPTY);
    const source = getSource();
    if (source === "off" || !query.title.trim() || !query.artists.length) {
      if (source === "off") prefetched?.task.controller.abort();
      if (!query.prefetch) active?.task.controller.abort();
      return Promise.resolve(EMPTY);
    }

    const trackKey = buildTrackKey(query);
    if (matches(active, trackKey, source)) return active!.result;

    if (query.prefetch) {
      if (matches(prefetched, trackKey, source)) return prefetched!.result;
      prefetched?.task.controller.abort();
      prefetched = start(query, trackKey, source);
      return prefetched.result;
    }

    active?.task.controller.abort();
    if (matches(prefetched, trackKey, source)) {
      // 预热的下一首已轮到播放，沿用它进行中的查询和下载。
      active = prefetched;
      prefetched = undefined;
      return active!.result;
    }
    active = start(query, trackKey, source);
    return active.result;
  }

  return {
    resolve,
    async invalidate(url) {
      const match = /^scopify-cache:\/\/motion-covers\/([\w-][\w.-]*\.mp4)(?:[?#].*)?$/i.exec(url);
      if (match) await cacheHost.blobs.invalidateByFilename("motion-covers", match[1]);
    },
    async dispose() {
      disposed = true;
      active?.task.controller.abort();
      prefetched?.task.controller.abort();
      await Promise.all([active?.done, prefetched?.done]);
    },
  };
}
