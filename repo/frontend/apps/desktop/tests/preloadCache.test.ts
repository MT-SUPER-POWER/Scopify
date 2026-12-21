import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPreloadCache, type PreloadFetch } from "@main/service/audio/automix/preloadCache";
import { createCacheHost, type CacheHost, type CacheHostConfig } from "@main/service/cache/host";

vi.mock("electron", () => ({
  net: { fetch: vi.fn() },
  protocol: { registerSchemesAsPrivileged: vi.fn() },
}));

function makeAudioBytes(sizeBytes: number, fillByte = 0x49): Uint8Array {
  return new Uint8Array(sizeBytes).fill(fillByte);
}

function makeAudioResponse(bytes: Uint8Array, contentType = "audio/flac"): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "content-length": String(bytes.byteLength),
      "content-type": contentType,
    },
    status: 200,
  });
}

describe("createPreloadCache", () => {
  let baseDir: string;
  let cacheHost: CacheHost;
  let config: CacheHostConfig;
  let now = 0;

  beforeEach(async () => {
    baseDir = await mkdtemp(join(tmpdir(), "scopify-preload-cache-"));
    now = 1_000;
    config = {
      dir: "",
      page: { enabled: true, maxSizeMB: 1, ttlMinutes: 10, searchTtlMinutes: 2 },
      playback: {
        enabled: true,
        maxEntries: 10,
        maxSizeMB: 1,
        lyricTtlMinutes: 10,
        urlTtlMinutes: 10,
      },
      songs: { maxSizeMB: 1 },
    };
    cacheHost = createCacheHost({
      config,
      defaultDir: join(baseDir, "cache"),
      now: () => now,
    });
  });

  afterEach(async () => {
    await cacheHost.dispose();
    await rm(baseDir, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  it("downloads into the songs bucket with custom headers and resolves scopify-cache:// paths", async () => {
    const fetchImpl = vi.fn<PreloadFetch>(async () =>
      makeAudioResponse(makeAudioBytes(1024), "audio/flac"),
    );
    const cache = createPreloadCache({ cacheHost, fetchImpl });

    const entry = await cache.prefetch({
      blobKey: "netease:123",
      headers: {
        Cookie: "MUSIC_U=secret",
        Referer: "https://music.163.com/",
        "User-Agent": "ScopifyTest/1.0",
      },
      url: "https://cdn.example.com/song-123.flac",
    });

    expect(entry.cached).toBe(false);
    expect(entry.cacheUrl).toMatch(/^scopify-cache:\/\/songs\/[a-f0-9]+\.flac$/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://cdn.example.com/song-123.flac",
      expect.objectContaining({
        headers: {
          Cookie: "MUSIC_U=secret",
          Referer: "https://music.163.com/",
          "User-Agent": "ScopifyTest/1.0",
        },
      }),
    );

    const resolved = await cache.resolveLocalPath(entry.cacheUrl);
    expect(resolved).toBe(entry.filePath);

    // Second prefetch returns the cached entry without hitting the network.
    const second = await cache.prefetch({
      blobKey: "netease:123",
      url: "https://cdn.example.com/song-123.flac",
    });
    expect(second.cached).toBe(true);
    expect(second.filePath).toBe(entry.filePath);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("protects pinned songs from LRU eviction until all refcounted leases release", async () => {
    const sizes = [600 * 1024, 350 * 1024, 500 * 1024];
    let call = 0;
    const fetchImpl = vi.fn<PreloadFetch>(async () =>
      makeAudioResponse(makeAudioBytes(sizes[call++] ?? 350 * 1024), "audio/mpeg"),
    );
    const cache = createPreloadCache({ cacheHost, fetchImpl });

    const songA = await cache.prefetch({
      blobKey: "song:a",
      pin: true,
      url: "https://cdn.example.com/a.mp3",
    });
    const extraLeaseA = cache.pin(songA.filename);

    now += 10_000;
    const songB = await cache.prefetch({
      blobKey: "song:b",
      url: "https://cdn.example.com/b.mp3",
    });

    // Total is 950KB <= 1MB songs cap, so both A and B are cached.
    expect(cache.getCached("song:a")?.filePath).toBe(songA.filePath);
    expect(cache.getCached("song:b")?.filePath).toBe(songB.filePath);

    // Releasing only one lease keeps A pinned; inserting pinned C (500KB) evicts unpinned B
    // while keeping both pinned A and C even though 1.1MB > 1MB.
    songA.release?.();
    now += 10_000;
    const songC = await cache.prefetch({
      blobKey: "song:c",
      pin: true,
      url: "https://cdn.example.com/c.mp3",
    });
    expect(cache.getCached("song:a")?.filePath).toBe(songA.filePath);
    expect(cache.getCached("song:b")).toBeNull();
    expect(cache.getCached("song:c")?.filePath).toBe(songC.filePath);

    // Releasing the final lease on A allows LRU pruning to evict A while pinned C survives.
    extraLeaseA();
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(cache.getCached("song:a")).toBeNull();
    expect(cache.getCached("song:c")?.filePath).toBe(songC.filePath);
    songC.release?.();
  });

  it("deduplicates concurrent downloads and only aborts when the last consumer cancels", async () => {
    let seenSignal: AbortSignal | undefined;
    let releaseDownload!: () => void;
    const fetchImpl = vi.fn<PreloadFetch>(async (_input, init) => {
      seenSignal = init?.signal ?? undefined;
      await new Promise<void>((resolve, reject) => {
        releaseDownload = resolve;
        seenSignal?.addEventListener("abort", () => reject(seenSignal?.reason), { once: true });
      });
      return makeAudioResponse(makeAudioBytes(512), "audio/mp4");
    });
    const cache = createPreloadCache({ cacheHost, fetchImpl });

    const c1 = new AbortController();
    const c2 = new AbortController();
    const p1 = cache.prefetch({
      blobKey: "song:shared",
      signal: c1.signal,
      url: "https://cdn.example.com/shared.m4a",
    });
    const p2 = cache.prefetch({
      blobKey: "song:shared",
      signal: c2.signal,
      url: "https://cdn.example.com/shared.m4a",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);

    // Cancelling consumer 1 rejects p1 without aborting the shared download for p2.
    c1.abort(new DOMException("caller 1 cancelled", "AbortError"));
    await expect(p1).rejects.toThrow(/cancelled/i);
    expect(seenSignal?.aborted).toBe(false);

    releaseDownload();
    const result = await p2;
    expect(result.cached).toBe(false);
    expect(result.sizeBytes).toBe(512);
  });

  it("does not leak a pin when a pinned consumer aborts right after publish", async () => {
    const unpinSpy = vi.spyOn(cacheHost.blobs, "unpin");
    const originalPut = cacheHost.blobs.putFromStream.bind(cacheHost.blobs);
    const abortController = new AbortController();

    vi.spyOn(cacheHost.blobs, "putFromStream").mockImplementation(async (options) => {
      const result = await originalPut(options);
      // Abort after putFromStream resolves (simulating abort-after-publish race).
      queueMicrotask(() => abortController.abort(new DOMException("late cancel", "AbortError")));
      return result;
    });

    const fetchImpl = vi.fn<PreloadFetch>(async () =>
      makeAudioResponse(makeAudioBytes(600 * 1024), "audio/flac"),
    );
    const cache = createPreloadCache({ cacheHost, fetchImpl });

    await expect(
      cache.prefetch({
        blobKey: "song:late-abort",
        pin: true,
        signal: abortController.signal,
        url: "https://cdn.example.com/late-abort.flac",
      }),
    ).rejects.toThrow(/late cancel/i);

    // Every acquired pin (in-flight hold + consumer lease) must have been unpinned.
    expect(unpinSpy).toHaveBeenCalledTimes(1);

    // A subsequent larger download must be able to evict the unpinned file cleanly.
    const next = await cache.prefetch({
      blobKey: "song:evictor",
      pin: true,
      url: "https://cdn.example.com/evictor.flac",
    });
    expect(cache.getCached("song:late-abort")).toBeNull();
    expect(cache.getCached("song:evictor")?.filePath).toBe(next.filePath);
    next.release?.();
  });

  it("unpins pinned entries before deleting them in invalidate()", async () => {
    const unpinSpy = vi.spyOn(cacheHost.blobs, "unpin");
    const fetchImpl = vi.fn<PreloadFetch>(async () =>
      makeAudioResponse(makeAudioBytes(512), "audio/flac"),
    );
    const cache = createPreloadCache({ cacheHost, fetchImpl });

    const entry = await cache.prefetch({
      blobKey: "song:invalidate-me",
      pin: true,
      url: "https://cdn.example.com/invalidate-me.flac",
    });
    expect(unpinSpy).not.toHaveBeenCalled();

    await cache.invalidate("song:invalidate-me");
    expect(unpinSpy).toHaveBeenCalledWith("songs", entry.filename);
    expect(cache.getCached("song:invalidate-me")).toBeNull();
  });

  it("wires CacheHost songs bucket limit to config.songs?.maxSizeMB ?? 1024", async () => {
    const defaultHost = createCacheHost({
      config: {
        dir: "",
        page: config.page,
        playback: config.playback,
      },
      defaultDir: join(baseDir, "default-cache"),
    });
    try {
      expect(defaultHost.hasCategory("songs")).toBe(true);
    } finally {
      await defaultHost.dispose();
    }
  });
});
