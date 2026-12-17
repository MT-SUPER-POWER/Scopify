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

export function createMotionCoverService(options: MotionCoverOptions): MotionCoverService {
  const { cacheHost, getBackendOrigin, getSource, backendFetch, log } = options;
  const prepareAppleMusic = createAppleMusicResolver({
    cacheHost,
    fetchImpl: options.netFetch,
    itunesIntervalMs: options.itunesIntervalMs,
  });
  let active:
    { task: Lookup; result: Promise<MotionCoverResolveResult>; done: Promise<void> } | undefined;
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

  function resolve(query: MotionCoverTrackQuery): Promise<MotionCoverResolveResult> {
    if (disposed) return Promise.resolve(EMPTY);
    const source = getSource();
    if (source === "off" || !query.title.trim() || !query.artists.length) {
      active?.task.controller.abort();
      return Promise.resolve(EMPTY);
    }

    const trackKey = buildTrackKey(query);
    if (
      active?.task.trackKey === trackKey &&
      active.task.source === source &&
      !active.task.controller.signal.aborted
    ) {
      return active.result;
    }

    active?.task.controller.abort();
    const task: Lookup = { trackKey, source, controller: new AbortController() };
    const result = run(task, query);
    const done = result.then(async () => {
      if (task.background) await task.background;
      if (active?.task === task) active = undefined;
    });
    active = { task, result, done };
    return result;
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
      await active?.done;
    },
  };
}
