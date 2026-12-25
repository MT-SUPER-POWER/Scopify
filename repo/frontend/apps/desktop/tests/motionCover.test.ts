import { createHash } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { ipcMain, net, session, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { registerMotionCoverIpc } from "@main/ipc/motionCover";
import type { SqliteDb } from "@main/service/cache/db";
import {
  createMotionCoverService,
  type MotionCoverCacheHost,
  type MotionCoverFetch,
} from "@main/service/motionCover";
import {
  createItunesQueue,
  extractExtXMapUri,
  pickBestCandidate,
  pickBestVariant,
} from "@main/service/motionCover/appleMusic";
import {
  buildAlbumKey,
  buildCollectionKey,
  buildTrackKey,
  createMotionCoverMapCache,
} from "@main/service/motionCover/mapCache";
import type { MotionCoverSource, MotionCoverTrackQuery } from "@shared/contract/motionCover";

vi.mock("electron", () => ({
  ipcMain: { handle: vi.fn() },
  net: { fetch: vi.fn() },
  session: { defaultSession: { fetch: vi.fn() } },
}));

const track: MotionCoverTrackQuery = {
  provider: "netease",
  id: 123,
  title: "发如雪",
  artists: ["周杰伦"],
  album: "十一月的萧邦",
  durationMs: 240_000,
};
const candidate = {
  trackName: "髮如雪（Live）",
  artistName: "周杰倫",
  collectionName: "十一月的蕭邦 [Explicit]",
  collectionId: 42,
  trackTimeMillis: 241_000,
};
const masterUrl = "https://cdn.example/art/master.m3u8";
const variantUrl = "https://cdn.example/art/768/playlist.m3u8";
const videoUrl = "https://cdn.example/art/video.mp4";
const hash = createHash("sha1").update(masterUrl).digest("hex").slice(0, 20);
const localUrl = `scopify-cache://motion-covers/${hash}.mp4`;
const ncmUrl = "https://ncm.example/cover.mp4";
const none = { source: null, url: null };
const amResult = { source: "am", url: localUrl };
const ncmResult = { source: "ncm", url: ncmUrl };
const day = 86_400_000;
const master = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=9000,RESOLUTION=768x768,CODECS="hvc1"
hevc.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=8000,RESOLUTION=720x1440,CODECS="avc1.42E01E"
720.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=7000,RESOLUTION=1080x1080,CODECS="avc1.640028"
1080.m3u8
#EXT-X-STREAM-INF:AVERAGE-BANDWIDTH=2500,BANDWIDTH=3000,RESOLUTION=1024x768,CODECS="avc1"
low.m3u8
#EXT-X-STREAM-INF:AVERAGE-BANDWIDTH=2000,BANDWIDTH=4000,RESOLUTION=768x1024,CODECS="mp4a.40.2,avc1.640028"
768/playlist.m3u8`;
const variant = '#EXTM3U\n#EXT-X-MAP:BYTERANGE="123@0",URI="../video.mp4"\n#EXTINF:4';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function memoryDb(): SqliteDb {
  const db = new DatabaseSync(":memory:");
  onTestFinished(() => db.close());
  return {
    exec: (sql) => db.exec(sql),
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        get: (...args) => stmt.get(...(args as SQLInputValue[])),
        all: (...args) => stmt.all(...(args as SQLInputValue[])),
        run(...args) {
          const result = stmt.run(...(args as SQLInputValue[]));
          return { ...result, changes: Number(result.changes) };
        },
      };
    },
    transaction: (fn) => fn(),
    close: () => db.close(),
  };
}

function mockHost() {
  const files = new Map<string, { filename: string; sizeBytes: number; filePath: string }>();
  return {
    getDb: vi.fn<MotionCoverCacheHost["getDb"]>().mockReturnValue(memoryDb()),
    registerCategory: vi.fn<MotionCoverCacheHost["registerCategory"]>(),
    toCacheUrl: (bucket, filename) => `scopify-cache://${bucket}/${filename}`,
    blobs: {
      get: vi.fn<MotionCoverCacheHost["blobs"]["get"]>(
        async (_bucket, key) => files.get(key) ?? null,
      ),
      putFromStream: vi.fn<MotionCoverCacheHost["blobs"]["putFromStream"]>(
        async ({ blobKey, filename, stream }) => {
          if (!(stream instanceof ReadableStream)) throw new Error("Expected a web stream");
          const sizeBytes = (await new Response(stream).arrayBuffer()).byteLength;
          const file = { filename, sizeBytes, filePath: `/cache/${filename}` };
          files.set(blobKey, file);
          return file;
        },
      ),
      invalidateByFilename: vi.fn<MotionCoverCacheHost["blobs"]["invalidateByFilename"]>(
        async (_bucket, filename) => {
          files.delete(filename.replace(/\.mp4$/, ""));
        },
      ),
    },
  } satisfies MotionCoverCacheHost;
}

function serializedPage(sections: unknown[]) {
  const data = JSON.stringify([{ data: { sections } }]);
  return new Response(
    `<script type="application/json" id="serialized-server-data">\n${data}\n</script>`,
  );
}

function wrappedAlbumPage(video: string | null = masterUrl) {
  const item = video ? { videoArtwork: { dictionary: { motionDetailSquare: { video } } } } : {};
  const sections = [{ id: "album-detail-header-section - 42", items: [item] }];
  const data = JSON.stringify({ data: [{ intent: {}, data: { sections } }], userTokenHash: "x" });
  return new Response(
    `<script type="application/json" id="serialized-server-data">\n${data}\n</script>`,
  );
}

function albumPage(video: string | null = masterUrl) {
  const item = video ? { videoArtwork: { dictionary: { motionDetailSquare: { video } } } } : {};
  return serializedPage([{ id: "other" }, { id: "album-detail-header-42", items: [item] }]);
}

function videoResponse() {
  return new Response("0000ftyp", { headers: { "content-type": "video/mp4" } });
}

function mockApple(overrides: Partial<Record<"search" | "page" | "video", MotionCoverFetch>> = {}) {
  return vi.fn<MotionCoverFetch>(async (url, init) => {
    if (url.startsWith("https://itunes.apple.com/search?")) {
      return overrides.search?.(url, init) ?? Response.json({ results: [candidate] });
    }
    if (url.startsWith("https://music.apple.com/")) {
      return overrides.page?.(url, init) ?? albumPage();
    }
    if (url === masterUrl) return new Response(master);
    if (url === variantUrl) return new Response(variant);
    if (url === videoUrl) return overrides.video?.(url, init) ?? videoResponse();
    throw new Error(`Unexpected request ${url}`);
  });
}

function setup(source: MotionCoverSource = "am", netFetch = mockApple()) {
  const backendFetch = vi.fn<MotionCoverFetch>(async () =>
    Response.json({ code: 200, data: { videoPlayUrl: ncmUrl } }),
  );
  const host = mockHost();
  const log = vi.fn();
  const service = createMotionCoverService({
    cacheHost: host,
    getSource: () => source,
    getBackendOrigin: () => "http://localhost:3000",
    itunesIntervalMs: 0,
    netFetch,
    backendFetch,
    log,
  });
  const category = host.registerCategory.mock.calls[0][0];
  return { service, host, netFetch, backendFetch, category, log };
}

describe("Apple Music playlists", () => {
  it("compares short edges, then peak bandwidth, and ignores HEVC", () => {
    expect(pickBestVariant(master.replaceAll("\n", "\r\n"), masterUrl)).toBe(variantUrl);
  });

  it("takes the largest sub-768 AVC1 variant, preferring higher bandwidth on ties", () => {
    const text = `#EXT-X-STREAM-INF:RESOLUTION=600x700,BANDWIDTH=800,CODECS="avc1"
small
#EXT-X-STREAM-INF:RESOLUTION=720x720,BANDWIDTH=700,CODECS="avc1"
best
#EXT-X-STREAM-INF:RESOLUTION=720x1080,BANDWIDTH=500,CODECS="avc1"
lower`;
    expect(pickBestVariant(text, masterUrl)).toBe("https://cdn.example/art/best");
    expect(() => pickBestVariant(master.replaceAll("avc1", "hvc1"), masterUrl)).toThrow();
  });

  it("resolves EXT-X-MAP URIs relative to the variant and preserves quoted commas", () => {
    expect(extractExtXMapUri(variant, variantUrl)).toBe(videoUrl);
    expect(extractExtXMapUri('#EXT-X-MAP:URI="/a.mp4?k=1,2",BYTERANGE="4@0"', variantUrl)).toBe(
      "https://cdn.example/a.mp4?k=1,2",
    );
    expect(() => extractExtXMapUri("#EXTM3U", variantUrl)).toThrow();
  });
});

describe("iTunes matching and mapping cache", () => {
  it("matches traditional metadata and prioritizes album, artist and duration evidence", () => {
    const best = pickBestCandidate(track, [
      { ...candidate, artistName: "其他人", collectionId: 1 },
      { ...candidate, trackTimeMillis: 270_001, collectionId: 2 },
      { ...candidate, collectionName: "精选", collectionId: 3 },
      { ...candidate, trackTimeMillis: 260_000, collectionId: 4 },
      { ...candidate, artistName: "某人 & 周杰倫", trackTimeMillis: 250_000 },
    ]);
    expect(best).toEqual({ collectionId: 42, album: candidate.collectionName });
    expect(pickBestCandidate(track, [{ ...candidate, trackName: "夜曲" }])).toBeNull();
    expect(pickBestCandidate(track, [{ ...candidate, trackName: "发如雪演唱会" }])).toBeTruthy();
    expect(pickBestCandidate(track, [{ ...candidate, trackTimeMillis: 270_001 }])).toBeNull();
  });

  it("shares keys across providers and separates durations and storefronts", () => {
    expect(buildTrackKey(track)).toMatch(/^track:[a-f0-9]{40}$/);
    const qq = {
      ...track,
      title: "髮如雪 (伴奏)",
      artists: ["周杰倫"],
      provider: "qq",
      id: "xx",
      durationMs: 241_000,
    };
    expect(buildTrackKey(qq)).toBe(buildTrackKey(track));
    expect(buildTrackKey({ ...track, durationMs: 290_000 })).not.toBe(buildTrackKey(track));
    expect(buildAlbumKey(" ＡＢＣ！ [Explicit]", "周杰倫")).toBe("album:abc|周杰伦");
    expect(buildAlbumKey(" ", "周杰伦")).toBeNull();
    expect(buildCollectionKey("tw", 42)).toBe("collection:tw:42");
    expect(buildCollectionKey("hk", "42")).toBe("collection:hk:42");
  });

  it("keeps the original 7/30-day expiry on aliases and follows root switches", () => {
    const host = mockHost();
    const cache = createMotionCoverMapCache(host);
    const category = host.registerCategory.mock.calls[0][0];
    expect(category).toMatchObject({
      id: "motion-cover-map",
      kind: "db",
      location: "motion_cover_map",
    });
    const now = vi.spyOn(Date, "now").mockReturnValue(0);
    const hit = { videoUrl: masterUrl, storefront: "hk" };
    const miss = { videoUrl: null, storefront: "tw" };
    cache.set(["album:中文|歌手"], hit);
    cache.set(["collection:tw:2"], miss);
    expect(category.stats()).toEqual({
      entryCount: 2,
      sizeBytes: Buffer.byteLength(`album:中文|歌手${masterUrl}hkcollection:tw:2tw`),
    });
    now.mockReturnValue(7 * day - 1);
    expect(cache.get("collection:tw:2", ["track:b"])).toEqual(miss);
    now.mockReturnValue(7 * day);
    expect(cache.get("track:b")).toBeUndefined();
    expect(cache.get("collection:tw:2")).toBeUndefined();
    now.mockReturnValue(30 * day - 1);
    expect(cache.get("album:中文|歌手", ["track:a"])).toEqual(hit);
    now.mockReturnValue(30 * day);
    expect(cache.get("track:a")).toBeUndefined();
    expect(cache.get("album:中文|歌手")).toBeUndefined();
    host.getDb.mockReturnValue(memoryDb());
    expect(category.stats()).toEqual({ entryCount: 0, sizeBytes: 0 });
    cache.set(["track:c"], hit);
    expect(cache.get("track:c")).toEqual(hit);
    category.clear();
    expect(cache.get("track:c")).toBeUndefined();
  });

  it("reuses all three mappings without sharing a mismatched album", async () => {
    const { service, netFetch, host, category } = setup();
    expect(await service.resolve(track)).toEqual(amResult);
    expect(category.stats().entryCount).toBe(3);
    const [url, init] = netFetch.mock.calls[1];
    expect(url).toBe("https://music.apple.com/hk/album/x/42");
    expect(init.headers).toMatchObject({ "User-Agent": expect.stringContaining("Mozilla") });
    netFetch.mockClear();
    expect(await service.resolve({ ...track, album: null })).toEqual(amResult);
    expect(await service.resolve({ ...track, title: "夜曲" })).toEqual(amResult);
    expect(netFetch).not.toHaveBeenCalled();
    const other = { ...track, title: "发如雪演唱会", album: "精选" };
    expect(await service.resolve(other)).toEqual(amResult);
    expect(netFetch).toHaveBeenCalledTimes(1);
    expect(netFetch.mock.calls[0][0]).toContain("itunes.apple.com");
    expect(await service.resolve({ ...other, title: "发如雪现场" })).toEqual(amResult);
    expect(netFetch).toHaveBeenCalledTimes(2);
    expect(host.blobs.putFromStream).toHaveBeenCalledTimes(1);
  });

  it("tries hk, tw, us in order and caches a confirmed missing video", async () => {
    const search = vi.fn<MotionCoverFetch>(async (url) => {
      const params = new URL(url).searchParams;
      return Response.json({ results: params.get("country") === "us" ? [candidate] : [] });
    });
    const { service, netFetch, category } = setup(
      "am",
      mockApple({ search, page: async () => albumPage(null) }),
    );
    expect(await service.resolve(track)).toEqual(none);
    expect(search.mock.calls.map(([url]) => new URL(url).searchParams.get("country"))).toEqual([
      "hk",
      "tw",
      "us",
    ]);
    expect(Object.fromEntries(new URL(search.mock.calls[0][0]).searchParams)).toMatchObject({
      term: "发如雪 周杰伦",
      entity: "song",
      limit: "10",
    });
    expect(netFetch.mock.calls[3][0]).toBe("https://music.apple.com/us/album/x/42");
    expect(category.stats().entryCount).toBe(3);
    netFetch.mockClear();
    expect(await service.resolve(track)).toEqual(none);
    expect(await service.resolve({ ...track, title: "夜曲" })).toEqual(none);
    expect(netFetch).not.toHaveBeenCalled();
  });

  it("does not cache a failed search or inconclusive matches", async () => {
    const search = vi
      .fn<MotionCoverFetch>(async () => Response.json({ results: [] }))
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    const { service, category, log } = setup("am", mockApple({ search }));
    expect(await service.resolve(track)).toEqual(none);
    expect(await service.resolve(track)).toEqual(none);
    expect(search).toHaveBeenCalledTimes(4);
    expect(log).toHaveBeenCalledOnce();
    expect(category.stats().entryCount).toBe(0);
  });

  it.each([
    ["offline", () => Promise.reject(new Error("offline"))],
    ["HTTP error", async () => new Response("", { status: 429 })],
    ["no script", async () => new Response("<html>blocked</html>")],
    ["invalid JSON", async () => new Response('<script id="serialized-server-data">{</script>')],
    ["no header", async () => serializedPage([])],
    ["no item", async () => serializedPage([{ id: "album-detail-header" }])],
    ["invalid artwork URL", async () => albumPage("file:///wrong")],
  ] as const)("does not persist a miss after %s", async (_name, failure) => {
    const page = vi.fn<MotionCoverFetch>(async () => albumPage()).mockImplementationOnce(failure);
    const { service, category, log } = setup("am", mockApple({ page }));
    expect(await service.resolve(track)).toEqual(none);
    expect(log).toHaveBeenCalledOnce();
    expect(category.stats().entryCount).toBe(0);
    expect(await service.resolve(track)).toEqual(amResult);
  });
});

describe("motion cover source selection", () => {
  it("returns NCM while AM downloads, then uses the local MP4 next time", async () => {
    const video = Promise.withResolvers<Response>();
    const { service, netFetch, backendFetch, host } = setup(
      "amFirst",
      mockApple({ video: () => video.promise }),
    );
    const first = service.resolve(track);
    expect(service.resolve(track)).toBe(first);
    const playing = await first;
    expect(playing).toEqual(ncmResult);
    await vi.waitFor(() => expect(netFetch).toHaveBeenCalledTimes(5));
    expect(host.blobs.putFromStream).not.toHaveBeenCalled();
    expect(service.resolve(track)).toBe(first);
    video.resolve(videoResponse());
    await vi.waitFor(() => expect(host.blobs.putFromStream).toHaveBeenCalledOnce());
    expect(host.blobs.putFromStream).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "motion-covers",
        blobKey: hash,
        filename: `${hash}.mp4`,
        contentType: "video/mp4",
        maxBytes: 20 * 1024 * 1024,
        validateAudioOrVideoHead: true,
        signal: expect.any(AbortSignal),
        stream: expect.any(ReadableStream),
      }),
    );
    expect(playing).toEqual(ncmResult);
    expect(await service.resolve(track)).toEqual(amResult);
    expect(host.blobs.get).toHaveBeenLastCalledWith("motion-covers", hash);
    expect(backendFetch).toHaveBeenCalledOnce();
    expect(netFetch).toHaveBeenCalledTimes(5);
  });

  it("waits for AM if NCM cannot return a video and skips NCM for other providers", async () => {
    const { service, backendFetch } = setup("amFirst");
    backendFetch.mockResolvedValueOnce(Response.json({ code: 301, data: { playUrl: ncmUrl } }));
    expect(await service.resolve(track)).toEqual(amResult);
    expect(backendFetch).toHaveBeenCalledWith("http://localhost:3000/song/dynamic/cover?id=123", {
      credentials: "include",
      signal: expect.any(AbortSignal),
    });
    await service.invalidate(localUrl);
    expect(await service.resolve({ ...track, provider: "qq" })).toEqual(amResult);
    expect(backendFetch).toHaveBeenCalledOnce();
  });

  it("rejects oversized files and retries without another iTunes lookup", async () => {
    const video = vi
      .fn<MotionCoverFetch>()
      .mockResolvedValueOnce(new Response("too big", { headers: { "content-length": "20971521" } }))
      .mockResolvedValueOnce(videoResponse());
    const { service, netFetch, host } = setup("am", mockApple({ video }));
    expect(await service.resolve(track)).toEqual(none);
    expect(host.blobs.putFromStream).not.toHaveBeenCalled();
    netFetch.mockClear();
    expect(await service.resolve(track)).toEqual(amResult);
    expect(netFetch.mock.calls.map(([url]) => url)).toEqual([masterUrl, variantUrl, videoUrl]);
  });

  it("invalidates only files in the motion-covers bucket and accepts versioned URLs", async () => {
    const { service, host } = setup();
    for (const url of [
      ncmUrl,
      "scopify-cache://songs/other.mp4",
      "scopify-cache://motion-covers/../other.mp4",
      "scopify-cache://motion-covers/%2e%2e%2fother.mp4",
      "scopify-cache://motion-covers/cache.db",
    ]) {
      await service.invalidate(url);
    }
    expect(host.blobs.invalidateByFilename).not.toHaveBeenCalled();
    await service.invalidate(`${localUrl}?v=2`);
    expect(host.blobs.invalidateByFilename).toHaveBeenCalledWith("motion-covers", `${hash}.mp4`);
  });

  it("checks NCM URLs in priority order using the default Electron session", async () => {
    let origin: string | null = null;
    const service = createMotionCoverService({
      cacheHost: mockHost(),
      getSource: () => "ncm",
      getBackendOrigin: () => origin,
    });
    const fetch = vi.mocked(session.defaultSession.fetch);
    expect(await service.resolve(track)).toEqual(none);
    origin = "http://localhost:3000";
    expect(await service.resolve({ ...track, provider: "qq" })).toEqual(none);
    expect(fetch).not.toHaveBeenCalled();
    for (const data of [
      { videoPlayUrl: ncmUrl, dynamicCoverVideoUrl: videoUrl, playUrl: masterUrl },
      { videoPlayUrl: "file:///wrong", dynamicCoverVideoUrl: ` ${ncmUrl} `, playUrl: videoUrl },
      { videoPlayUrl: "  ", dynamicCoverVideoUrl: "invalid", playUrl: ncmUrl },
    ]) {
      fetch.mockResolvedValueOnce(Response.json({ code: 200, data }));
      expect(await service.resolve(track)).toEqual(ncmResult);
    }
    fetch.mockRejectedValueOnce(new Error("offline"));
    expect(await service.resolve(track)).toEqual(none);
    expect(net.fetch).not.toHaveBeenCalled();
  });

  it("does no work when disabled or missing metadata", async () => {
    const off = setup("off");
    const enabled = setup("amFirst");
    expect(await off.service.resolve(track)).toEqual(none);
    expect(await enabled.service.resolve({ ...track, title: "  " })).toEqual(none);
    expect(await enabled.service.resolve({ ...track, artists: [] })).toEqual(none);
    for (const { netFetch, backendFetch } of [off, enabled]) {
      expect(netFetch).not.toHaveBeenCalled();
      expect(backendFetch).not.toHaveBeenCalled();
    }
  });
});

describe("Apple Music page shapes", () => {
  it("reads the object-wrapped serialized data", async () => {
    const found = setup("am", mockApple({ page: async () => wrappedAlbumPage() }));
    expect(await found.service.resolve(track)).toEqual(amResult);
    expect(found.log).not.toHaveBeenCalled();

    const missing = setup("am", mockApple({ page: async () => wrappedAlbumPage(null) }));
    expect(await missing.service.resolve(track)).toEqual(none);
    expect(missing.log).not.toHaveBeenCalled();
    expect(missing.category.stats().entryCount).toBe(3);
  });
});

describe("motion cover prefetch", () => {
  it("does not abort the playing track's lookup", async () => {
    const started = Promise.withResolvers<AbortSignal>();
    const video = Promise.withResolvers<Response>();
    const { service } = setup(
      "am",
      mockApple({
        video: (_url, init) => {
          started.resolve(init.signal as AbortSignal);
          return video.promise;
        },
      }),
    );
    const playing = service.resolve(track);
    const signal = await started.promise;

    const next = { ...track, title: "夜曲", album: "另一张", prefetch: true };
    expect(await service.resolve(next)).toEqual(none);
    expect(signal.aborted).toBe(false);

    video.resolve(videoResponse());
    expect(await playing).toEqual(amResult);
  });

  it("hands an in-flight prefetch to the track once it starts playing", async () => {
    const video = Promise.withResolvers<Response>();
    const { service, netFetch } = setup("am", mockApple({ video: () => video.promise }));
    const other = { ...track, title: "发如雪演唱会", album: "精选" };

    const prefetching = service.resolve({ ...other, prefetch: true });
    await vi.waitFor(() =>
      expect(netFetch.mock.calls.some(([url]) => url === videoUrl)).toBe(true),
    );
    expect(service.resolve(other)).toBe(prefetching);

    video.resolve(videoResponse());
    expect(await prefetching).toEqual(amResult);
  });
});
describe("motion cover cancellation", () => {
  it("drops aborted queued requests without consuming an interval", async () => {
    vi.useFakeTimers();
    const enqueue = createItunesQueue();
    const first = Promise.withResolvers<void>();
    const controller = new AbortController();
    const skipped = vi.fn(async () => {});
    const last = vi.fn(async () => {});
    const signal = new AbortController().signal;
    const pending = enqueue(signal, () => first.promise);
    const cancelled = enqueue(controller.signal, skipped);
    const done = enqueue(signal, last);
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    first.resolve();
    await pending;
    await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    expect(skipped).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2499);
    expect(last).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(last).toHaveBeenCalledOnce();
    await done;
  });

  it("aborts immediately on track changes during a request or a rate-limit wait", async () => {
    vi.useFakeTimers();
    const fetch = vi.mocked(net.fetch);
    fetch.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), {
            once: true,
          });
        }),
    );
    fetch.mockResolvedValueOnce(Response.json({ results: [candidate] }));
    fetch.mockResolvedValueOnce(albumPage(null));
    const service = createMotionCoverService({
      cacheHost: mockHost(),
      getSource: () => "am",
      getBackendOrigin: () => null,
    });
    const first = service.resolve({ ...track, title: "夜曲" });
    await vi.advanceTimersByTimeAsync(0);
    const previous = fetch.mock.calls[0][1]?.signal;
    expect(previous?.aborted).toBe(false);
    const second = service.resolve({ ...track, title: "枫" });
    expect(previous?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(250);
    const third = service.resolve(track);
    await vi.advanceTimersByTimeAsync(2749);
    expect(fetch).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(await Promise.all([first, second, third])).toEqual([none, none, none]);
  });

  it("cancels background AM downloads on disposal after returning NCM", async () => {
    const started = Promise.withResolvers<AbortSignal>();
    const video: MotionCoverFetch = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        if (!signal) throw new Error("Missing signal");
        started.resolve(signal);
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    const { service, host, log } = setup("amFirst", mockApple({ video }));
    expect(await service.resolve(track)).toEqual(ncmResult);
    const signal = await started.promise;
    const done = service.dispose();
    expect(signal.aborted).toBe(true);
    await done;
    expect(host.blobs.putFromStream).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});

it("only accepts well-formed IPC messages from the main renderer", async () => {
  const window = { isDestroyed: () => false, webContents: { id: 7 } } as BrowserWindow;
  const main = { sender: { id: 7 } } as IpcMainInvokeEvent;
  const other = { sender: { id: 8 } } as IpcMainInvokeEvent;
  const service = {
    resolve: vi.fn().mockResolvedValue(amResult),
    invalidate: vi.fn(),
    dispose: vi.fn(),
  };
  registerMotionCoverIpc(window, service);
  const handlers = vi.mocked(ipcMain.handle).mock.calls;
  const [[resolveName, resolve], [invalidateName, invalidate]] = handlers;
  expect(resolveName).toBe("motion-cover:resolve");
  expect(invalidateName).toBe("motion-cover:invalidate");
  expect(await resolve(other, track)).toEqual(none);
  for (const input of [
    null,
    { ...track, artists: [1] },
    { ...track, durationMs: NaN },
    { ...track, id: {} },
    { ...track, prefetch: "yes" },
  ]) {
    expect(await resolve(main, input)).toEqual(none);
  }
  await invalidate(other, localUrl);
  await invalidate(main, 42);
  expect(service.resolve).not.toHaveBeenCalled();
  expect(service.invalidate).not.toHaveBeenCalled();
  expect(await resolve(main, track)).toEqual(amResult);
  await invalidate(main, localUrl);
  expect(service.resolve).toHaveBeenCalledWith(track);
  expect(service.invalidate).toHaveBeenCalledWith(localUrl);
});
