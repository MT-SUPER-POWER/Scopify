import { createHash } from "node:crypto";
import { net } from "electron";
import type { MotionCoverTrackQuery } from "@shared/contract/motionCover";
import type { MotionCoverFetch } from "./index";
import {
  buildAlbumKey,
  buildCollectionKey,
  createMotionCoverMapCache,
  normalizeMusicText,
  type MotionCoverCacheHost,
} from "./mapCache";

const STOREFRONTS = ["hk", "tw", "us"] as const;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

interface ItunesTrack {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  collectionId?: string | number;
  trackTimeMillis?: number;
}

interface AlbumSection {
  id?: string;
  items?: {
    videoArtwork?: { dictionary?: { motionDetailSquare?: { video?: unknown } } };
  }[];
}

interface AppleMusicOptions {
  cacheHost: MotionCoverCacheHost;
  fetchImpl?: MotionCoverFetch;
  itunesIntervalMs?: number;
}

function waitForSlot(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

/** 以实际发起时间限流，排队和等待期间的取消都不预占下一个时间点。 */
export function createItunesQueue(intervalMs = 3000) {
  let tail = Promise.resolve();
  let nextStart = 0;
  return function enqueue<T>(signal: AbortSignal, request: () => Promise<T>): Promise<T> {
    const result = tail.then(async () => {
      signal.throwIfAborted();
      const wait = Math.ceil(nextStart - performance.now());
      if (wait > 0) await waitForSlot(wait, signal);
      signal.throwIfAborted();
      nextStart = performance.now() + intervalMs;
      return request();
    });
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}

function artistNames(name: string): string[] {
  const parts = name.split(/[,，、&＆/;；]|\b(?:feat|ft)\.?\s+|\s+(?:and|x)\s+/iu);
  if (parts.length > 1) parts.push(name);
  return parts.map(normalizeMusicText).filter(Boolean);
}

export function pickBestCandidate(query: MotionCoverTrackQuery, results: ItunesTrack[]) {
  const title = normalizeMusicText(query.title);
  const artists = new Set(query.artists.flatMap(artistNames));
  const album = normalizeMusicText(query.album ?? "");
  if (!title || !artists.size) return null;

  let best: { collectionId: string | number; album: string } | null = null;
  let bestScore = 0;
  for (const item of results) {
    if (
      !item ||
      typeof item.trackName !== "string" ||
      typeof item.artistName !== "string" ||
      !item.collectionId ||
      !/^[1-9]\d*$/.test(String(item.collectionId))
    ) {
      continue;
    }
    const candidateTitle = normalizeMusicText(item.trackName);
    if (!candidateTitle || !artistNames(item.artistName).some((name) => artists.has(name))) {
      continue;
    }

    // 歌手必须有交集。仅部分歌名匹配时，另需时长或专辑佐证。
    let score = 30;
    if (candidateTitle === title) score += 55;
    else if (candidateTitle.includes(title) || title.includes(candidateTitle)) score += 30;
    else continue;

    const name = typeof item.collectionName === "string" ? item.collectionName : "";
    if (album && normalizeMusicText(name) === album) score += 15;
    if (query.durationMs != null && typeof item.trackTimeMillis === "number") {
      const difference = Math.abs(query.durationMs - item.trackTimeMillis);
      if (difference > 30_000) continue;
      if (difference <= 10_000) score += 10;
    }
    if (score >= 70 && score > bestScore) {
      bestScore = score;
      best = { collectionId: item.collectionId, album: name };
    }
  }
  return best;
}

function mediaUrl(uri: string, base?: string): string {
  const url = new URL(uri, base);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("Invalid motion cover URL");
  return url.href;
}

function parseAlbumPage(html: string): string | null {
  const json = html.match(
    /<script\b[^>]*\sid\s*=\s*["']serialized-server-data["'][^>]*>([\s\S]*?)<\/script\s*>/i,
  )?.[1];
  if (!json) throw new Error("Missing Apple Music serialized data");

  const parsed = JSON.parse(json) as unknown;
  // 页面数据曾是顶层数组，现在包在 `{ data: [...] }` 对象里，两种都要接受。
  const entries: { data?: { sections?: AlbumSection[] } }[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { data?: unknown }).data)
      ? (parsed as { data: { data?: { sections?: AlbumSection[] } }[] }).data
      : [];
  const sections = entries.flatMap((entry) =>
    Array.isArray(entry?.data?.sections) ? entry.data.sections : [],
  );
  const header = sections.find((section) => section?.id?.startsWith("album-detail-header"));
  const item = Array.isArray(header?.items) ? header.items[0] : undefined;
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new Error("Invalid Apple Music album header");
  }

  const video = item.videoArtwork?.dictionary?.motionDetailSquare?.video;
  if (video == null) return null;
  if (typeof video !== "string" || !video.trim()) throw new Error("Invalid Apple Music artwork");
  return mediaUrl(video);
}

// HLS 属性里的 CODECS 和 URI 可以含逗号，BANDWIDTH 与 AVERAGE-BANDWIDTH 也需精确区分。
function playlistAttributes(line: string) {
  const attributes = new Map<string, string>();
  const values = line.slice(line.indexOf(":") + 1);
  for (const match of values.matchAll(/(?:^|,)\s*([\w-]+)\s*=\s*(?:"([^"]*)"|([^,]*))/g)) {
    attributes.set(match[1], (match[2] ?? match[3]).trim());
  }
  return attributes;
}

export function pickBestVariant(masterPlaylistText: string, masterUrl: string): string {
  const variants: { uri: string; size: number; bandwidth: number }[] = [];
  let attributes: Map<string, string> | undefined;
  for (const raw of masterPlaylistText.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#EXT-X-STREAM-INF:")) {
      attributes = playlistAttributes(line);
      continue;
    }
    if (!attributes || !line || line.startsWith("#")) continue;
    const codecs = attributes.get("CODECS");
    const resolution = attributes.get("RESOLUTION")?.match(/^(\d+)x(\d+)$/i);
    const bandwidth = Number(attributes.get("BANDWIDTH") ?? 0);
    attributes = undefined;
    if (!codecs || !/(?:^|,)\s*avc1(?:[.,]|$)/i.test(codecs) || !resolution) continue;
    const size = Math.min(Number(resolution[1]), Number(resolution[2]));
    if (size > 0) variants.push({ uri: line, size, bandwidth });
  }
  variants.sort((a, b) => {
    if (a.size === b.size) return b.bandwidth - a.bandwidth;
    if (a.size < 768 && b.size < 768) return b.size - a.size;
    if (a.size < 768) return 1;
    if (b.size < 768) return -1;
    return a.size - b.size;
  });
  if (!variants.length) throw new Error("Missing AVC1 motion cover variant");
  return mediaUrl(variants[0].uri, masterUrl);
}

export function extractExtXMapUri(variantPlaylistText: string, variantUrl: string): string {
  for (const raw of variantPlaylistText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith("#EXT-X-MAP:")) continue;
    const uri = playlistAttributes(line).get("URI");
    if (uri) return mediaUrl(uri, variantUrl);
  }
  throw new Error("Missing motion cover EXT-X-MAP URI");
}

function blobKeyFor(masterUrl: string) {
  return createHash("sha1").update(masterUrl).digest("hex").slice(0, 20);
}

export function createAppleMusicResolver({
  cacheHost,
  fetchImpl = (url, init) => net.fetch(url, init),
  itunesIntervalMs,
}: AppleMusicOptions) {
  const cache = createMotionCoverMapCache(cacheHost);
  const enqueue = createItunesQueue(itunesIntervalMs);

  async function request(url: string, signal: AbortSignal, headers?: HeadersInit) {
    signal.throwIfAborted();
    const response = await fetchImpl(url, { signal, headers });
    if (!response.ok || signal.aborted) {
      await response.body?.cancel();
      signal.throwIfAborted();
      throw new Error(`Motion cover HTTP ${response.status}`);
    }
    return response;
  }

  async function findMasterUrl(
    query: MotionCoverTrackQuery,
    trackKey: string,
    albumKey: string | null,
    signal: AbortSignal,
  ) {
    for (const storefront of STOREFRONTS) {
      const params = new URLSearchParams({
        term: `${query.title} ${query.artists[0]}`,
        entity: "song",
        limit: "10",
        country: storefront,
      });
      const results = await enqueue(signal, async () => {
        const response = await request(`https://itunes.apple.com/search?${params}`, signal);
        const body = (await response.json()) as { results?: ItunesTrack[] };
        if (!Array.isArray(body?.results)) throw new Error("Invalid iTunes search response");
        return body.results;
      });
      signal.throwIfAborted();
      const best = pickBestCandidate(query, results);
      if (!best) continue;

      const collectionKey = buildCollectionKey(storefront, best.collectionId);
      const aliases = [trackKey];
      if (albumKey && normalizeMusicText(best.album) === normalizeMusicText(query.album ?? "")) {
        aliases.push(albumKey);
      }
      const known = cache.get(collectionKey, aliases);
      if (known) return known.videoUrl;

      const page = await request(
        `https://music.apple.com/${storefront}/album/x/${best.collectionId}`,
        signal,
        { "User-Agent": USER_AGENT },
      );
      const videoUrl = parseAlbumPage(await page.text());
      signal.throwIfAborted();
      cache.set([collectionKey, ...aliases], { videoUrl, storefront });
      return videoUrl;
    }
    // 检索没有可信候选时，尚未确认专辑是否有动封，不写负缓存。
    return null;
  }

  async function getLocalUrl(masterUrl: string) {
    const blob = await cacheHost.blobs.get("motion-covers", blobKeyFor(masterUrl));
    return blob ? cacheHost.toCacheUrl("motion-covers", blob.filename) : null;
  }

  async function download(masterUrl: string, signal: AbortSignal) {
    const master = await request(masterUrl, signal);
    const variantUrl = pickBestVariant(await master.text(), masterUrl);
    const variant = await request(variantUrl, signal);
    const videoUrl = extractExtXMapUri(await variant.text(), variantUrl);
    const video = await request(videoUrl, signal);
    if (!video.body || Number(video.headers.get("content-length")) > MAX_VIDEO_BYTES) {
      await video.body?.cancel();
      throw new Error("Missing or oversized motion cover video");
    }

    const blobKey = blobKeyFor(masterUrl);
    const blob = await cacheHost.blobs.putFromStream({
      bucket: "motion-covers",
      blobKey,
      filename: `${blobKey}.mp4`,
      stream: video.body,
      contentType: video.headers.get("content-type"),
      maxBytes: MAX_VIDEO_BYTES,
      signal,
      validateAudioOrVideoHead: true,
    });
    signal.throwIfAborted();
    return cacheHost.toCacheUrl("motion-covers", blob.filename);
  }

  /** 先只查本地。调度层在确认未命中后才需要并行启动网易云与 AM 网络请求。 */
  return async function prepare(
    query: MotionCoverTrackQuery,
    trackKey: string,
    signal: AbortSignal,
  ) {
    const albumKey = buildAlbumKey(query.album ?? "", query.artists[0]);
    const mapping = cache.get(trackKey) ?? (albumKey ? cache.get(albumKey, [trackKey]) : undefined);
    const localUrl = mapping?.videoUrl ? await getLocalUrl(mapping.videoUrl) : null;
    signal.throwIfAborted();
    return {
      localUrl,
      async resolve() {
        if (mapping) return mapping.videoUrl ? download(mapping.videoUrl, signal) : null;
        const masterUrl = await findMasterUrl(query, trackKey, albumKey, signal);
        if (!masterUrl) return null;
        return (await getLocalUrl(masterUrl)) ?? download(masterUrl, signal);
      },
    };
  };
}
