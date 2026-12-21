import { createHash } from "node:crypto";
import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

import type { CacheHost } from "@main/service/cache/host";
import { resolveCacheProtocolFilePath } from "@main/service/cache/protocol";

const SONGS_BUCKET = "songs";
const DEFAULT_MAX_SONG_BYTES = 256 * 1024 * 1024;

const MIME_EXTENSIONS: Record<string, string> = {
  "audio/aac": "aac",
  "audio/flac": "flac",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "webm",
  "audio/x-flac": "flac",
  "audio/x-m4a": "m4a",
  "audio/x-wav": "wav",
};

const SAFE_EXTENSIONS = new Set(["aac", "flac", "m4a", "mp3", "ogg", "opus", "wav", "webm"]);

export type PreloadFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface PreloadCacheOptions {
  cacheHost: CacheHost;
  fetchImpl?: PreloadFetch;
  maxBytes?: number;
}

export interface PreloadCacheRequest {
  blobKey: string;
  headers?: Record<string, string>;
  maxBytes?: number;
  pin?: boolean;
  signal?: AbortSignal;
  url: string;
}

export interface PreloadCacheEntry {
  blobKey: string;
  cacheUrl: string;
  cached: boolean;
  filePath: string;
  filename: string;
  mime: string | null;
  release?: () => void;
  sizeBytes: number;
}

interface FetchConsumer {
  aborted: boolean;
  pin: boolean;
  release?: () => void;
}

interface InFlightFetch {
  consumers: Set<FetchConsumer>;
  controller: AbortController;
  promise: Promise<Omit<PreloadCacheEntry, "cached" | "release">>;
  unsubscribe: (() => void)[];
}

function normalizeExtension(url: string, contentType?: string | null): string {
  const mime = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  if (mime && MIME_EXTENSIONS[mime]) return MIME_EXTENSIONS[mime];
  try {
    const pathname = new URL(url).pathname;
    const dotIndex = pathname.lastIndexOf(".");
    if (dotIndex !== -1) {
      const ext = pathname.slice(dotIndex + 1).toLowerCase();
      if (SAFE_EXTENSIONS.has(ext)) return ext;
    }
  } catch {
    // Fall back to a neutral safe extension.
  }
  return "audio";
}

function toBlobFilename(blobKey: string, url: string, contentType?: string | null): string {
  const digest = createHash("sha1").update(blobKey).digest("hex").slice(0, 24);
  const ext = normalizeExtension(url, contentType);
  return `${digest}.${ext}`;
}

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error) return reason;
  return new DOMException("Preload cancelled", "AbortError");
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError(signal.reason));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError(signal.reason));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function isHttpUrl(rawUrl: string): boolean {
  return rawUrl.startsWith("http://") || rawUrl.startsWith("https://");
}

/**
 * Manages local audio preloading into `CacheHost`'s `"songs"` bucket.
 *
 * All downloads flow through `cacheHost.blobs.putFromStream(...)` so they inherit `.part`
 * atomic writes, MIME/header validation, LRU eviction and startup orphan cleanup.
 * Active leases are reference-counted so concurrent callers never prematurely unpin a file
 * still held by `prepareNext`, analysis or active playback.
 */
export function createPreloadCache(options: PreloadCacheOptions) {
  const { cacheHost, maxBytes: defaultMaxBytes = DEFAULT_MAX_SONG_BYTES } = options;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const inFlight = new Map<string, InFlightFetch>();
  const leaseCounts = new Map<string, number>();

  function createRelease(filename: string): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const current = leaseCounts.get(filename) ?? 0;
      if (current <= 1) {
        leaseCounts.delete(filename);
        cacheHost.blobs.unpin(SONGS_BUCKET, filename);
      } else {
        leaseCounts.set(filename, current - 1);
      }
    };
  }

  function acquireLease(filename: string): () => void {
    const count = leaseCounts.get(filename) ?? 0;
    if (count === 0) {
      cacheHost.blobs.pin(SONGS_BUCKET, filename);
    }
    leaseCounts.set(filename, count + 1);
    return createRelease(filename);
  }

  function releaseAllLeases(): void {
    for (const filename of leaseCounts.keys()) {
      cacheHost.blobs.unpin(SONGS_BUCKET, filename);
    }
    leaseCounts.clear();
  }

  function getCached(blobKey: string): Omit<PreloadCacheEntry, "release"> | null {
    const hit = cacheHost.blobs.get(SONGS_BUCKET, blobKey);
    if (!hit) return null;
    return {
      blobKey,
      cacheUrl: cacheHost.toCacheUrl(SONGS_BUCKET, hit.filename),
      cached: true,
      filePath: hit.filePath,
      filename: hit.filename,
      mime: hit.mime,
      sizeBytes: hit.sizeBytes,
    };
  }

  async function resolveLocalPath(source: string): Promise<string | null> {
    const trimmed = source.trim();
    if (!trimmed || trimmed.includes("\0")) return null;
    if (isAbsolute(trimmed)) return trimmed;
    if (trimmed.startsWith("file://")) {
      try {
        return fileURLToPath(trimmed);
      } catch {
        return null;
      }
    }
    if (trimmed.startsWith("scopify-cache://")) {
      return resolveCacheProtocolFilePath(trimmed, () => cacheHost.getRootDir());
    }
    const cached = getCached(trimmed);
    return cached?.filePath ?? null;
  }

  function subscribeConsumer(
    job: InFlightFetch,
    pin: boolean,
    signal?: AbortSignal,
  ): FetchConsumer {
    const consumer: FetchConsumer = { aborted: false, pin };
    job.consumers.add(consumer);
    if (!signal) return consumer;
    const onAbort = () => {
      if (consumer.aborted) return;
      consumer.aborted = true;
      // Release immediately if downloadToBucket already granted a lease before the caller resumed.
      if (consumer.release) {
        const release = consumer.release;
        consumer.release = undefined;
        release();
      }
      if ([...job.consumers].every((entry) => entry.aborted)) {
        job.controller.abort(signal.reason);
      }
    };
    signal.addEventListener("abort", onAbort, { once: true });
    job.unsubscribe.push(() => signal.removeEventListener("abort", onAbort));
    return consumer;
  }

  async function downloadToBucket(
    request: PreloadCacheRequest,
    job: InFlightFetch,
  ): Promise<Omit<PreloadCacheEntry, "cached" | "release">> {
    const { controller } = job;
    const maxBytes = request.maxBytes ?? defaultMaxBytes;
    if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
      throw new RangeError("Invalid preload maxBytes");
    }
    controller.signal.throwIfAborted();

    const response = await fetchImpl(request.url, {
      ...(request.headers ? { headers: request.headers } : {}),
      signal: controller.signal,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new Error(`Preload request failed with status ${response.status}`);
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        await response.body?.cancel().catch(() => {});
        throw new Error("Preload response exceeds maxBytes");
      }
    }

    if (!response.body) {
      throw new Error("Preload response has no body stream");
    }

    const contentType = response.headers.get("content-type");
    const filename = toBlobFilename(request.blobKey, request.url, contentType);
    // Hold a temporary pin while streaming/publishing so LRU pruning inside putFromStream
    // cannot immediately evict a newly downloaded file before pinned callers receive it.
    const releaseHold = acquireLease(filename);
    try {
      const stored = await cacheHost.blobs.putFromStream({
        blobKey: request.blobKey,
        bucket: SONGS_BUCKET,
        contentType,
        filename,
        maxBytes,
        signal: controller.signal,
        stream: response.body,
        validateAudioOrVideoHead: true,
      });

      // Grant individual leases only to still-active pinned consumers before releasing the hold.
      for (const consumer of job.consumers) {
        if (consumer.pin && !consumer.aborted) {
          consumer.release = acquireLease(stored.filename);
        }
      }
      releaseHold();

      return {
        blobKey: request.blobKey,
        cacheUrl: cacheHost.toCacheUrl(SONGS_BUCKET, stored.filename),
        filePath: stored.filePath,
        filename: stored.filename,
        mime: contentType?.split(";", 1)[0]?.trim() || null,
        sizeBytes: stored.sizeBytes,
      };
    } catch (error) {
      releaseHold();
      throw error;
    }
  }

  async function prefetch(request: PreloadCacheRequest): Promise<PreloadCacheEntry> {
    if (!request.blobKey.trim()) {
      throw new Error("Preload blobKey must be non-empty");
    }
    if (!isHttpUrl(request.url)) {
      throw new Error("Preload URL must use http or https");
    }
    if (request.signal?.aborted) {
      throw createAbortError(request.signal.reason);
    }

    const cached = getCached(request.blobKey);
    if (cached) {
      const release = request.pin ? acquireLease(cached.filename) : undefined;
      return { ...cached, ...(release ? { release } : {}) };
    }

    let job = inFlight.get(request.blobKey);
    if (!job) {
      const controller = new AbortController();
      const created: InFlightFetch = {
        consumers: new Set(),
        controller,
        promise: Promise.resolve(null as unknown as Omit<PreloadCacheEntry, "cached" | "release">),
        unsubscribe: [],
      };
      created.promise = downloadToBucket(request, created).finally(() => {
        for (const unsubscribe of created.unsubscribe) unsubscribe();
        if (inFlight.get(request.blobKey) === created) {
          inFlight.delete(request.blobKey);
        }
      });
      inFlight.set(request.blobKey, created);
      job = created;
    }

    const shouldPin = Boolean(request.pin);
    const consumer = subscribeConsumer(job, shouldPin, request.signal);
    const stored = await raceWithAbort(job.promise, request.signal);
    if (consumer.aborted || request.signal?.aborted) {
      consumer.aborted = true;
      if (consumer.release) {
        const release = consumer.release;
        consumer.release = undefined;
        release();
      }
      throw createAbortError(request.signal?.reason);
    }
    const release = consumer.release;
    consumer.release = undefined;
    return {
      ...stored,
      cached: false,
      ...(release ? { release } : {}),
    };
  }

  async function invalidate(blobKey: string): Promise<void> {
    const existing = cacheHost.blobs.get(SONGS_BUCKET, blobKey);
    if (!existing) return;
    if (leaseCounts.delete(existing.filename)) {
      cacheHost.blobs.unpin(SONGS_BUCKET, existing.filename);
    }
    await cacheHost.blobs.invalidateByFilename(SONGS_BUCKET, existing.filename);
  }

  function dispose(): void {
    for (const job of inFlight.values()) {
      job.controller.abort(createAbortError("Preload cache disposed"));
    }
    inFlight.clear();
    releaseAllLeases();
  }

  return {
    dispose,
    getCached,
    invalidate,
    pin: acquireLease,
    prefetch,
    resolveLocalPath,
    unpin(filename: string) {
      const current = leaseCounts.get(filename) ?? 0;
      if (current <= 0) return;
      if (current === 1) {
        leaseCounts.delete(filename);
        cacheHost.blobs.unpin(SONGS_BUCKET, filename);
      } else {
        leaseCounts.set(filename, current - 1);
      }
    },
  };
}

export type PreloadCache = ReturnType<typeof createPreloadCache>;
