import { randomUUID } from "node:crypto";
import { createWriteStream, lstatSync, mkdirSync } from "node:fs";
import { lstat, mkdir, readdir, rename, rm } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import type {
  CacheFileBucket,
  CacheInspectItem,
  CacheKindSummary,
  CacheListItemsResult,
} from "@shared/contract";
import type { SqliteDb } from "./db";

export const CACHE_FILE_BUCKETS = ["motion-covers", "songs", "covers"] as const;
const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;

export function isCacheFileBucket(value: string): value is CacheFileBucket {
  return CACHE_FILE_BUCKETS.some((bucket) => bucket === value);
}

function bucketDir(rootDir: string, bucket: CacheFileBucket) {
  if (!isCacheFileBucket(bucket)) throw new Error("Invalid cache bucket");
  return resolve(rootDir, bucket);
}

// 协议与文件读写共用同一套规则。文件桶是平铺的，不允许子目录、盘符或 NTFS 数据流。
export function resolveCacheFile(rootDir: string, bucket: CacheFileBucket, filename: string) {
  const dir = bucketDir(rootDir, bucket);
  const filePath = resolve(dir, filename);
  if (
    !filePath.startsWith(dir + sep) ||
    !filename.trim() ||
    /[\\/:]|[. ]$|\.part$/i.test(filename) ||
    filename.includes("\0") ||
    /^cache\.db(?:$|-)/i.test(filename) ||
    /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(filename)
  ) {
    throw new Error("Invalid cache filename");
  }
  return filePath;
}

interface BlobCacheStoreOptions {
  rootDir: string;
  db: SqliteDb;
  getMaxSizeMB: (bucket: CacheFileBucket) => number;
  now?: () => number;
  maxConcurrent?: number;
  log?: (message: string, error: unknown) => void;
}

export interface PutBlobOptions {
  bucket: CacheFileBucket;
  blobKey: string;
  filename: string;
  stream: NodeJS.ReadableStream | ReadableStream<Uint8Array>;
  contentType?: string | null;
  maxBytes?: number;
  signal?: AbortSignal;
  validateAudioOrVideoHead?: boolean;
}

interface BlobFile {
  filename: string;
  filePath: string;
  sizeBytes: number;
}

interface BlobRow {
  filename: string;
  size_bytes: number;
  mime: string | null;
  last_used_at: number;
}

interface Download {
  bucket: CacheFileBucket;
  stream: PutBlobOptions["stream"];
  controller: AbortController;
  promise: Promise<BlobFile>;
  consumers: number;
  unsubscribe: (() => void)[];
}

function discardStream(stream: PutBlobOptions["stream"]) {
  if ("cancel" in stream) void stream.cancel().catch(() => {});
  else if (stream instanceof Readable) stream.destroy();
}

function subscribe(job: Download, signal?: AbortSignal) {
  job.consumers++;
  if (!signal) return;
  const cancel = () => {
    if (--job.consumers === 0) job.controller.abort(signal.reason);
  };
  signal.addEventListener("abort", cancel, { once: true });
  job.unsubscribe.push(() => signal.removeEventListener("abort", cancel));
}

function createDownloadQueue(maxConcurrent: number) {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) throw new RangeError("maxConcurrent");
  const waiting = new Set<() => void>();
  let active = 0;

  function acquire(signal: AbortSignal) {
    return new Promise<void>((start, reject) => {
      const enter = () => {
        waiting.delete(enter);
        signal.removeEventListener("abort", cancel);
        active++;
        start();
      };
      const cancel = () => {
        waiting.delete(enter);
        reject(signal.reason);
      };
      if (signal.aborted) cancel();
      else if (active < maxConcurrent) enter();
      else {
        waiting.add(enter);
        signal.addEventListener("abort", cancel, { once: true });
      }
    });
  }

  return {
    acquire,
    release() {
      active--;
      waiting.values().next().value?.();
    },
  };
}

async function writePart(options: PutBlobOptions, part: string, signal: AbortSignal) {
  const { stream, maxBytes = DEFAULT_MAX_BYTES, validateAudioOrVideoHead = true } = options;
  const source =
    "getReader" in stream ? Readable.fromWeb(stream as unknown as NodeWebStream) : stream;
  let sizeBytes = 0;
  let checkHead = validateAudioOrVideoHead;
  const validate = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      if (sizeBytes + chunk.length > maxBytes) {
        callback(new Error("Cache blob exceeds maxBytes"));
        return;
      }
      // 按字节检查，首块不足 4 字节时继续检查下一块。
      for (let i = 0; checkHead && i < chunk.length && sizeBytes + i < 4; i++) {
        const byte = chunk[i];
        if (byte === 0x3c || byte === 0x7b || byte === 0x5b) {
          callback(new Error("Invalid media header"));
          return;
        }
        checkHead = byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d;
      }
      sizeBytes += chunk.length;
      callback(null, chunk);
    },
  });
  await pipeline(source, validate, createWriteStream(part, { flags: "wx" }), { signal });
  if (!sizeBytes) throw new Error("Empty cache blob");
  return sizeBytes;
}

export function createBlobCacheStore({
  rootDir,
  db,
  getMaxSizeMB,
  now = Date.now,
  maxConcurrent = 2,
  log,
}: BlobCacheStoreOptions) {
  for (const bucket of CACHE_FILE_BUCKETS) {
    const dir = bucketDir(rootDir, bucket);
    mkdirSync(dir, { recursive: true });
    if (!lstatSync(dir).isDirectory()) throw new Error("Unsafe cache bucket directory");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS media_blobs (
      bucket TEXT NOT NULL,
      blob_key TEXT NOT NULL,
      filename TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      mime TEXT,
      cached_at INTEGER NOT NULL,
      last_used_at INTEGER NOT NULL,
      PRIMARY KEY (bucket, blob_key),
      UNIQUE (bucket, filename)
    );
    CREATE INDEX IF NOT EXISTS idx_media_blobs_lru ON media_blobs(bucket, last_used_at ASC);
  `);

  const lookup = db.prepare(`
    SELECT filename, size_bytes, mime, last_used_at
    FROM media_blobs WHERE bucket = ? AND blob_key = ?
  `);
  const owner = db.prepare("SELECT blob_key FROM media_blobs WHERE bucket = ? AND filename = ?");
  const touch = db.prepare(
    "UPDATE media_blobs SET last_used_at = ? WHERE bucket = ? AND blob_key = ?",
  );
  const upsert = db.prepare(`
    INSERT INTO media_blobs (bucket, blob_key, filename, size_bytes, mime, cached_at, last_used_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(bucket, blob_key) DO UPDATE SET
      filename = excluded.filename, size_bytes = excluded.size_bytes, mime = excluded.mime,
      cached_at = excluded.cached_at, last_used_at = excluded.last_used_at
  `);
  const remove = db.prepare("DELETE FROM media_blobs WHERE bucket = ? AND filename = ?");
  const removeBucket = db.prepare("DELETE FROM media_blobs WHERE bucket = ?");
  const filenames = db.prepare("SELECT filename FROM media_blobs WHERE bucket = ?");
  const oldest = db.prepare(`
    SELECT filename, size_bytes FROM media_blobs WHERE bucket = ?
    ORDER BY last_used_at ASC, rowid LIMIT 128 OFFSET ?
  `);
  const totals = db.prepare(`
    SELECT COUNT(*) AS entryCount, COALESCE(SUM(size_bytes), 0) AS sizeBytes
    FROM media_blobs WHERE bucket = ?
  `);
  const listRows = db.prepare(`
    SELECT filename, size_bytes, mime, cached_at, last_used_at
    FROM media_blobs
    WHERE bucket = ?
    ORDER BY size_bytes DESC, last_used_at DESC, filename ASC
    LIMIT ? OFFSET ?
  `);

  const inFlight = new Map<string, Download>();
  const pinnedFilenames = new Set<string>();
  const activeParts = new Set<string>();
  const queue = createDownloadQueue(maxConcurrent);
  const clearing = new Set<CacheFileBucket>();
  let aborting = false;

  // 流并发写 .part，最终文件和索引的变更串行提交，孤儿扫描不会误删刚 rename 的文件。
  let pending = Promise.resolve();
  function serialize(action: () => Promise<void>) {
    const task = pending.then(action);
    pending = task.catch(() => {});
    return task;
  }

  function getPath(bucket: CacheFileBucket, filename: string) {
    return resolveCacheFile(rootDir, bucket, filename);
  }

  async function ensureBucketDirectory(bucket: CacheFileBucket) {
    const dir = bucketDir(rootDir, bucket);
    await mkdir(dir, { recursive: true });
    if (!(await lstat(dir)).isDirectory()) throw new Error("Unsafe cache bucket directory");
    return dir;
  }

  function stats(bucket: CacheFileBucket) {
    const { entryCount, sizeBytes } = totals.get(bucket) as CacheKindSummary;
    return { entryCount, sizeBytes, dir: bucketDir(rootDir, bucket) };
  }

  function list(bucket: CacheFileBucket, offset: number, limit: number): CacheListItemsResult {
    const { entryCount: totalCount } = totals.get(bucket) as CacheKindSummary;
    const rows = listRows.all(bucket, limit, offset) as {
      filename: string;
      size_bytes: number;
      mime: string | null;
      cached_at: number;
      last_used_at: number;
    }[];
    const items: CacheInspectItem[] = rows.map((row) => ({
      key: row.filename,
      sizeBytes: row.size_bytes,
      createdAt: row.cached_at,
      lastAccessedAt: row.last_used_at,
      meta: row.mime ?? undefined,
      revealable: true,
    }));
    return {
      categoryId: bucket,
      items,
      totalCount,
      hasMore: offset + items.length < totalCount,
    };
  }

  function get(bucket: CacheFileBucket, blobKey: string) {
    const row = lookup.get(bucket, blobKey) as BlobRow | undefined;
    if (!row) return null;
    const filePath = getPath(bucket, row.filename);
    if (!lstatSync(filePath, { throwIfNoEntry: false })?.isFile()) {
      remove.run(bucket, row.filename);
      return null;
    }
    const timestamp = now();
    if (timestamp - row.last_used_at >= 60_000) touch.run(timestamp, bucket, blobKey);
    return { filename: row.filename, filePath, sizeBytes: row.size_bytes, mime: row.mime };
  }

  async function deleteFile(bucket: CacheFileBucket, filename: string) {
    const filePath = getPath(bucket, filename);
    await rm(filePath, { force: true });
    remove.run(bucket, filename);
    pinnedFilenames.delete(filePath);
  }

  async function prune(bucket: CacheFileBucket) {
    const maxBytes = getMaxSizeMB(bucket) * 1024 * 1024;
    let { sizeBytes } = stats(bucket);
    let skipped = 0;
    while (sizeBytes > maxBytes) {
      const batch = oldest.all(bucket, skipped) as Pick<BlobRow, "filename" | "size_bytes">[];
      if (!batch.length) break;
      for (const row of batch) {
        if (pinnedFilenames.has(getPath(bucket, row.filename))) {
          skipped++;
          continue;
        }
        await deleteFile(bucket, row.filename);
        sizeBytes -= row.size_bytes;
        if (sizeBytes <= maxBytes) return;
      }
    }
  }

  async function publish(
    options: PutBlobOptions,
    part: string,
    file: BlobFile,
    signal: AbortSignal,
  ) {
    const { bucket, blobKey, contentType } = options;
    const { filePath, filename, sizeBytes } = file;
    signal.throwIfAborted();
    const existing = owner.get(bucket, filename) as { blob_key: string } | undefined;
    if (existing && existing.blob_key !== blobKey) throw new Error("Cache filename already in use");
    const previous = lookup.get(bucket, blobKey) as BlobRow | undefined;
    await rename(part, filePath);
    try {
      signal.throwIfAborted();
      const timestamp = now();
      upsert.run(bucket, blobKey, filename, sizeBytes, contentType ?? null, timestamp, timestamp);
    } catch (error) {
      await deleteFile(bucket, filename);
      throw error;
    }
    if (previous && previous.filename !== filename) {
      const oldPath = getPath(bucket, previous.filename);
      if (!pinnedFilenames.has(oldPath)) await rm(oldPath, { force: true });
    }
    await prune(bucket);
  }

  async function download(options: PutBlobOptions, controller: AbortController): Promise<BlobFile> {
    const { bucket, filename, stream, contentType, maxBytes = DEFAULT_MAX_BYTES } = options;
    const { signal } = controller;
    // 排队时 pipeline 还未接管流错误，提前接收上游失败并立即释放排队位置。
    const nodeStream = "getReader" in stream ? undefined : stream;
    const onError = (error: Error) => controller.abort(error);
    nodeStream?.once("error", onError);
    let acquired = false;
    let writing = false;
    try {
      const filePath = getPath(bucket, filename);
      const mime = contentType?.split(";", 1)[0].trim().toLowerCase();
      if (mime && /^(?:text\/html|(?:application|text)\/(?:.*\+)?(?:json|xml))$/.test(mime)) {
        throw new Error("Invalid media MIME type");
      }
      if (!Number.isFinite(maxBytes) || maxBytes <= 0) throw new RangeError("Invalid maxBytes");
      await queue.acquire(signal);
      acquired = true;
      signal.throwIfAborted();
      await ensureBucketDirectory(bucket);
      signal.throwIfAborted();
      const part = `${filePath}.${randomUUID()}.part`;
      activeParts.add(part);
      try {
        nodeStream?.removeListener("error", onError);
        writing = true;
        const sizeBytes = await writePart(options, part, signal);
        const file = { filename, filePath, sizeBytes };
        await serialize(() => publish(options, part, file, signal));
        return file;
      } finally {
        activeParts.delete(part);
        await rm(part, { force: true });
      }
    } finally {
      if (!writing) {
        nodeStream?.removeListener("error", onError);
        discardStream(stream);
      }
      if (acquired) queue.release();
    }
  }

  // 保持非 async，重复调用方拿到同一个 Promise。最后一个订阅者取消才中止共享下载。
  function putFromStream(options: PutBlobOptions): Promise<BlobFile> {
    const { bucket, blobKey, stream, signal } = options;
    const key = `${bucket}:${blobKey}`;
    const current = inFlight.get(key);
    if (aborting || clearing.has(bucket) || signal?.aborted) {
      if (stream !== current?.stream) discardStream(stream);
      return Promise.reject(signal?.reason ?? new DOMException("Cache clearing", "AbortError"));
    }
    if (current) {
      if (stream !== current.stream) discardStream(stream);
      subscribe(current, signal);
      return current.promise;
    }
    const controller = new AbortController();
    const job: Download = {
      bucket,
      stream,
      controller,
      consumers: 0,
      unsubscribe: [],
      promise: download(options, controller).finally(() => {
        for (const unsubscribe of job.unsubscribe) unsubscribe();
        inFlight.delete(key);
      }),
    };
    inFlight.set(key, job);
    subscribe(job, signal);
    return job.promise;
  }

  async function abortDownloads(bucket?: CacheFileBucket) {
    const jobs = [...inFlight.values()].filter((job) => !bucket || job.bucket === bucket);
    for (const job of jobs) job.controller.abort();
    await Promise.allSettled(jobs.map((job) => job.promise));
  }

  async function clearBucket(bucket: CacheFileBucket) {
    const dir = bucketDir(rootDir, bucket);
    clearing.add(bucket);
    try {
      await abortDownloads(bucket);
      await serialize(async () => {
        await rm(dir, { recursive: true, force: true });
        removeBucket.run(bucket);
        for (const filePath of pinnedFilenames) {
          if (filePath.startsWith(dir + sep)) pinnedFilenames.delete(filePath);
        }
        await mkdir(dir, { recursive: true });
      });
    } finally {
      clearing.delete(bucket);
    }
  }

  async function cleanupBucket(bucket: CacheFileBucket) {
    const dir = await ensureBucketDirectory(bucket);
    const rows = filenames.all(bucket) as { filename: string }[];
    const missing = new Set(rows.map((row) => row.filename));
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const filePath = join(dir, entry.name);
      if (activeParts.has(filePath) || entry.isDirectory()) continue;
      if (entry.isFile() && !entry.name.endsWith(".part") && missing.delete(entry.name)) continue;
      if (!pinnedFilenames.has(filePath)) await rm(filePath, { force: true });
    }
    if (missing.size) {
      db.transaction(() => {
        for (const filename of missing) remove.run(bucket, filename);
      });
    }
  }

  return {
    get,
    getPath,
    putFromStream,
    list,
    stats,
    pin(bucket: CacheFileBucket, filename: string) {
      pinnedFilenames.add(getPath(bucket, filename));
    },
    unpin(bucket: CacheFileBucket, filename: string) {
      if (!pinnedFilenames.delete(getPath(bucket, filename))) return;
      void serialize(() => prune(bucket)).catch((error) => log?.("Cache eviction failed", error));
    },
    invalidateByFilename(bucket: CacheFileBucket, filename: string) {
      return serialize(async () => {
        await ensureBucketDirectory(bucket);
        await deleteFile(bucket, filename);
      });
    },
    clearBucket,
    cleanupOrphans() {
      return serialize(async () => {
        for (const bucket of CACHE_FILE_BUCKETS) await cleanupBucket(bucket);
      });
    },
    async abortAll() {
      aborting = true;
      try {
        await abortDownloads();
        await pending;
      } finally {
        aborting = false;
      }
    },
  };
}

export type BlobCacheStore = ReturnType<typeof createBlobCacheStore>;
