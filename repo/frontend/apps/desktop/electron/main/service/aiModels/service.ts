import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { chmod, lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative } from "node:path";
import { inflateRawSync } from "node:zlib";
import type {
  AiModelArchiveSpec,
  AiModelDeleteResult,
  AiModelDescriptor,
  AiModelDownloadResult,
  AiModelEntrySnapshot,
  AiModelFileSpec,
  AiModelId,
  AiModelsSnapshot,
} from "@shared/contract/aiModels";
import {
  AI_MODEL_MANIFEST,
  LEGACY_WGSL_MODEL_FILES,
  getAiModelDescriptor,
  mirrorUrls,
} from "./manifest";

export interface AiModelsServiceOptions {
  getDirectory(): string;
  manifest?: readonly AiModelDescriptor[];
  /** Overrides the mirror list; each item is a final URL builder for a model file or archive. */
  getMirrors?(file: string): string[];
  fetch?: typeof fetch;
  openPath?(path: string): Promise<string>;
  log?(message: string, error?: unknown): void;
  progressIntervalMs?: number;
  connectTimeoutMs?: number;
}

export interface AiModelsService {
  getSnapshot(): AiModelsSnapshot;
  /** Returns absolute paths for a ready model's component/extracted files, or null if not ready. */
  getModelPaths(id: AiModelId): { directory: string; files: Record<string, string> } | null;
  scan(): Promise<AiModelsSnapshot>;
  download(id: AiModelId): Promise<AiModelDownloadResult>;
  cancel(id: AiModelId): void;
  remove(id: AiModelId): Promise<AiModelDeleteResult>;
  removeAll(): Promise<AiModelDeleteResult>;
  openDirectory(): Promise<boolean>;
  onChanged(listener: (snapshot: AiModelsSnapshot) => void): () => void;
  dispose(): Promise<void>;
}

interface MutableEntry extends AiModelEntrySnapshot {}

const CANCELLED = "cancelled";
const MAX_ZIP_ENTRY_BYTES = 128 * 1024 * 1024;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_CD_SIG = 0x02014b50;
const ZIP_LFH_SIG = 0x04034b50;
const POSIX_FILE_TYPE_MASK = 0o170000;
const POSIX_SYMLINK = 0o120000;
const POSIX_DIR = 0o040000;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c = CRC32_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return sanitizeErrorText(raw);
}

/** Strips full URLs and absolute local filesystem paths from error strings exposed to UI. */
function sanitizeErrorText(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/file:\/\/[^\s"'<>]+/gi, "[path]")
    .replace(/[A-Za-z]:\\[^\s"'<>]+/g, "[path]")
    .replace(/(^|[\s"'(:])(?:\/[A-Za-z0-9._-]+){2,}/g, "$1[path]");
}

function isUnsafeZipEntryName(name: string): boolean {
  if (!name || name.includes("\0") || name.includes("\\")) return true;
  if (name.startsWith("/") || /^[A-Za-z]:/.test(name)) return true;
  const segments = name.split("/");
  return segments.some((seg) => seg === "..");
}

function isSafeFlatFileName(name: string): boolean {
  if (!name || name.includes("\0") || name.includes("/") || name.includes("\\")) return false;
  return name !== "." && name !== "..";
}

interface ParsedZipEntry {
  name: string;
  method: number;
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  isDir: boolean;
}

/**
 * Pure-Node ZIP extractor supporting STORE (0) and DEFLATE (8) using built-in `node:zlib`.
 * Strictly rejects path traversal (`..`), absolute paths, backslashes, symlinks, encrypted
 * entries, CRC mismatches, and oversized entries before writing any file to disk.
 */
export async function extractSelectedZipEntries(
  zipPath: string,
  targetDir: string,
  expectedFiles: readonly string[],
  executableFiles: readonly string[] = [],
): Promise<string[]> {
  for (const name of expectedFiles) {
    if (!isSafeFlatFileName(name)) {
      throw new Error(`Invalid expected archive filename: ${name}`);
    }
  }
  const buffer = await readFile(zipPath);
  if (buffer.length < 22) {
    throw new Error("Archive is truncated");
  }

  const maxSearch = Math.min(buffer.length - 22, 65_535);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= buffer.length - 22 - maxSearch; i--) {
    if (buffer.readUInt32LE(i) === ZIP_EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid ZIP archive: missing end of central directory");
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (cdOffset + cdSize > buffer.length) {
    throw new Error("Invalid ZIP archive: central directory out of bounds");
  }

  const entries: ParsedZipEntry[] = [];
  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== ZIP_CD_SIG) {
      throw new Error("Invalid ZIP archive: corrupt central directory header");
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    if (flags & 0x01) {
      throw new Error("Encrypted ZIP entries are not supported");
    }
    const method = buffer.readUInt16LE(cursor + 10);
    const entryCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const externalAttrs = buffer.readUInt32LE(cursor + 38);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const nameEnd = cursor + 46 + fileNameLen;
    const nextCursor = nameEnd + extraLen + commentLen;
    if (nextCursor > buffer.length) {
      throw new Error("Invalid ZIP archive: entry metadata out of bounds");
    }

    const name = buffer.subarray(cursor + 46, nameEnd).toString("utf8");
    const fileType = (externalAttrs >>> 16) & POSIX_FILE_TYPE_MASK;
    if (fileType === POSIX_SYMLINK) {
      throw new Error("ZIP symlinks are not allowed");
    }
    if (isUnsafeZipEntryName(name)) {
      throw new Error("Unsafe ZIP entry path rejected");
    }
    const isDir = fileType === POSIX_DIR || name.endsWith("/");
    entries.push({
      name,
      method,
      crc32: entryCrc,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      isDir,
    });
    cursor = nextCursor;
  }

  const wanted = new Set(expectedFiles);
  const execSet = new Set(executableFiles);
  const matched = new Map<string, ParsedZipEntry>();
  for (const entry of entries) {
    if (entry.isDir) continue;
    const base = basename(entry.name);
    if (wanted.has(base)) {
      if (matched.has(base)) {
        throw new Error(`Duplicate archive entry for ${base}`);
      }
      matched.set(base, entry);
    }
  }

  const missing = expectedFiles.filter((file) => !matched.has(file));
  if (missing.length > 0) {
    throw new Error(`Archive missing required files: ${missing.join(", ")}`);
  }

  await mkdir(targetDir, { recursive: true });
  const staged: { temp: string; dest: string; base: string }[] = [];
  try {
    for (const base of expectedFiles) {
      const entry = matched.get(base)!;
      if (entry.uncompressedSize > MAX_ZIP_ENTRY_BYTES) {
        throw new Error(`Archive entry too large: ${base}`);
      }
      if (entry.localHeaderOffset + 30 > buffer.length) {
        throw new Error(`Corrupt local header for ${base}`);
      }
      if (buffer.readUInt32LE(entry.localHeaderOffset) !== ZIP_LFH_SIG) {
        throw new Error(`Invalid local header signature for ${base}`);
      }
      const localNameLen = buffer.readUInt16LE(entry.localHeaderOffset + 26);
      const localExtraLen = buffer.readUInt16LE(entry.localHeaderOffset + 28);
      const dataStart = entry.localHeaderOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = dataStart + entry.compressedSize;
      if (dataEnd > buffer.length) {
        throw new Error(`Truncated archive data for ${base}`);
      }

      const compressed = buffer.subarray(dataStart, dataEnd);
      let decoded: Buffer;
      if (entry.method === 0) {
        decoded = Buffer.from(compressed);
      } else if (entry.method === 8) {
        decoded = inflateRawSync(compressed, { maxOutputLength: MAX_ZIP_ENTRY_BYTES });
      } else {
        throw new Error(`Unsupported ZIP compression method ${entry.method}`);
      }
      if (decoded.length !== entry.uncompressedSize) {
        throw new Error(`Size mismatch while extracting ${base}`);
      }
      if (crc32(decoded) !== entry.crc32) {
        throw new Error(`CRC mismatch while extracting ${base}`);
      }

      const dest = join(targetDir, base);
      const rel = relative(targetDir, dest);
      if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
        throw new Error(`Extraction path escapes target directory: ${base}`);
      }

      const temp = join(targetDir, `${base}.${randomUUID()}.tmp`);
      await writeFile(temp, decoded);
      if (execSet.has(base) && process.platform !== "win32") {
        await chmod(temp, 0o755);
      }
      staged.push({ temp, dest, base });
    }

    const extractedPaths: string[] = [];
    for (const item of staged) {
      await rename(item.temp, item.dest);
      extractedPaths.push(item.dest);
    }
    return extractedPaths;
  } catch (error) {
    await Promise.all(staged.map((item) => rm(item.temp, { force: true }).catch(() => {})));
    throw error;
  }
}

export function createAiModelsService(options: AiModelsServiceOptions): AiModelsService {
  const manifest = options.manifest ?? AI_MODEL_MANIFEST;
  const fetchImpl = options.fetch ?? fetch;
  const getMirrors = options.getMirrors ?? mirrorUrls;
  const progressIntervalMs = options.progressIntervalMs ?? 250;
  const connectTimeoutMs = options.connectTimeoutMs ?? 30_000;
  const log = options.log ?? (() => {});
  const listeners = new Set<(snapshot: AiModelsSnapshot) => void>();
  const inflight = new Map<
    AiModelId,
    { promise: Promise<AiModelDownloadResult>; controller: AbortController }
  >();
  const verifying = new Map<AiModelId, Promise<void>>();
  let disposed = false;

  const entries = new Map<AiModelId, MutableEntry>(
    manifest.map((item) => {
      const fileCount = item.archive ? item.archive.expectedFiles.length : item.files.length;
      const files = item.archive
        ? item.archive.expectedFiles.map((file) => ({ file }))
        : item.files.map(({ file, bytes }) => ({ file, bytes }));
      return [
        item.id,
        {
          id: item.id,
          file: item.file,
          state: "missing",
          bytes: item.bytes,
          downloadedBytes: 0,
          totalBytes: item.bytes,
          mirrorHost: null,
          lastError: null,
          filePath: null,
          url: item.url,
          fileCount,
          files,
          supported: item.supported ?? true,
        },
      ];
    }),
  );

  const describe = (id: AiModelId) =>
    manifest.find((item) => item.id === id) ?? getAiModelDescriptor(id);
  const dir = () => options.getDirectory();

  function allManagedNames(descriptor: AiModelDescriptor): readonly string[] {
    if (descriptor.archive) {
      return descriptor.archive.expectedFiles;
    }
    return descriptor.files.map((item) => item.file);
  }

  function primaryFilePathOf(descriptor: AiModelDescriptor): string | null {
    const names = allManagedNames(descriptor);
    return names.length > 0 ? join(dir(), names[0]) : null;
  }

  function snapshot(): AiModelsSnapshot {
    return { directory: dir(), entries: manifest.map((item) => ({ ...entries.get(item.id)! })) };
  }

  function getModelPaths(
    id: AiModelId,
  ): { directory: string; files: Record<string, string> } | null {
    const entry = entries.get(id);
    if (!entry || entry.state !== "ready") return null;
    const descriptor = describe(id);
    const baseDir = dir();
    const files: Record<string, string> = {};
    for (const name of allManagedNames(descriptor)) {
      files[name] = join(baseDir, name);
    }
    return { directory: baseDir, files };
  }

  function emit() {
    const current = snapshot();
    for (const listener of listeners) {
      try {
        listener(current);
      } catch (error) {
        log("[ai-models] listener failed", error);
      }
    }
  }

  function patch(id: AiModelId, next: Partial<MutableEntry>) {
    Object.assign(entries.get(id)!, next);
  }

  function reset(id: AiModelId, next: Partial<MutableEntry> = {}) {
    patch(id, {
      state: "missing",
      downloadedBytes: 0,
      mirrorHost: null,
      lastError: null,
      filePath: null,
      ...next,
    });
  }

  async function cleanLegacyWgslFiles() {
    let names: string[];
    try {
      names = await readdir(dir());
    } catch {
      return;
    }
    const legacyTargets = names.filter((name) =>
      LEGACY_WGSL_MODEL_FILES.some(
        (legacy) => name === legacy || (name.startsWith(`${legacy}.`) && name.endsWith(".tmp")),
      ),
    );
    await Promise.all(legacyTargets.map((name) => rm(join(dir(), name), { force: true })));
  }

  async function cleanTemporary(id: AiModelId) {
    const descriptor = describe(id);
    const prefixes = new Set<string>(allManagedNames(descriptor));
    if (descriptor.archive) prefixes.add(descriptor.archive.file);
    let names: string[];
    try {
      names = await readdir(dir());
    } catch {
      return;
    }
    await Promise.all(
      names
        .filter(
          (name) =>
            name.endsWith(".tmp") && [...prefixes].some((prefix) => name.startsWith(`${prefix}.`)),
        )
        .map((name) => rm(join(dir(), name), { force: true })),
    );
  }

  async function verifyArchiveExisting(descriptor: AiModelDescriptor, archive: AiModelArchiveSpec) {
    let presentCount = 0;
    for (const name of archive.expectedFiles) {
      const targetPath = join(dir(), name);
      try {
        const info = await lstat(targetPath);
        if (!info.isFile() || info.size <= 0) {
          reset(descriptor.id, { state: "error", lastError: `Invalid runtime file: ${name}` });
          return;
        }
        presentCount += 1;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          continue;
        }
        reset(descriptor.id, { state: "error", lastError: errorMessage(error) });
        return;
      }
    }

    if (presentCount === 0) {
      reset(descriptor.id);
      return;
    }
    if (presentCount < archive.expectedFiles.length) {
      reset(descriptor.id, {
        state: "error",
        lastError: "Runtime bundle is incomplete",
      });
      return;
    }

    reset(descriptor.id, {
      state: "ready",
      downloadedBytes: descriptor.bytes,
      totalBytes: descriptor.bytes,
      filePath: primaryFilePathOf(descriptor),
    });
  }

  async function verifyFilesExisting(descriptor: AiModelDescriptor) {
    const present: { spec: AiModelFileSpec; path: string }[] = [];
    let missingCount = 0;

    for (const spec of descriptor.files) {
      const targetPath = join(dir(), spec.file);
      let size: number;
      try {
        const info = await lstat(targetPath);
        if (!info.isFile()) {
          reset(descriptor.id, { state: "error", lastError: `Not a regular file: ${spec.file}` });
          return;
        }
        size = info.size;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          missingCount += 1;
          continue;
        }
        reset(descriptor.id, { state: "error", lastError: errorMessage(error) });
        return;
      }

      if (size !== spec.bytes) {
        reset(descriptor.id, {
          state: "error",
          lastError: `Unexpected size for ${spec.file}: ${size}, expected ${spec.bytes}`,
        });
        return;
      }
      present.push({ spec, path: targetPath });
    }

    if (present.length === 0) {
      reset(descriptor.id);
      return;
    }
    if (missingCount > 0) {
      reset(descriptor.id, {
        state: "error",
        lastError: "Model files are incomplete",
      });
      return;
    }

    patch(descriptor.id, { state: "verifying", lastError: null, filePath: null });
    emit();
    try {
      for (const item of present) {
        const digest = await hashFile(item.path);
        if (digest !== item.spec.sha256) {
          reset(descriptor.id, {
            state: "error",
            lastError: `Checksum mismatch for ${item.spec.file}`,
          });
          return;
        }
      }
      reset(descriptor.id, {
        state: "ready",
        downloadedBytes: descriptor.bytes,
        totalBytes: descriptor.bytes,
        filePath: primaryFilePathOf(descriptor),
      });
    } catch (error) {
      reset(descriptor.id, { state: "error", lastError: errorMessage(error) });
    }
  }

  async function verifyExisting(id: AiModelId) {
    const descriptor = describe(id);
    if (descriptor.supported === false) {
      reset(id, { state: "missing", supported: false });
      return;
    }
    if (descriptor.archive) {
      await verifyArchiveExisting(descriptor, descriptor.archive);
    } else {
      await verifyFilesExisting(descriptor);
    }
  }

  async function scan(): Promise<AiModelsSnapshot> {
    await mkdir(dir(), { recursive: true }).catch(() => {});
    await cleanLegacyWgslFiles();
    await Promise.all(
      manifest
        .filter((item) => !inflight.has(item.id))
        .map(async (item) => {
          const existing = verifying.get(item.id);
          if (existing) return existing;
          const run = (async () => {
            await cleanTemporary(item.id);
            await verifyExisting(item.id);
          })().finally(() => verifying.delete(item.id));
          verifying.set(item.id, run);
          return run;
        }),
    );
    emit();
    return snapshot();
  }

  async function streamToFile(
    id: AiModelId,
    url: string,
    temporary: string,
    expectedBytes: number,
    expectedSha256: string,
    baseDownloadedBytes: number,
    totalBytes: number,
    signal: AbortSignal,
  ): Promise<void> {
    const connect = new AbortController();
    const timer = setTimeout(() => connect.abort(), connectTimeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(url, { signal: AbortSignal.any([signal, connect.signal]) });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    patch(id, { totalBytes });

    const hash = createHash("sha256");
    const out = createWriteStream(temporary);
    const failed = new Promise<never>((_, reject) => out.once("error", reject));
    failed.catch(() => {});
    let received = 0;
    let lastEmit = 0;
    const reader = response.body.getReader();
    try {
      for (;;) {
        const { done, value } = await Promise.race([reader.read(), failed]);
        if (done) break;
        if (signal.aborted) throw new Error(CANCELLED);
        received += value.byteLength;
        if (received > expectedBytes) throw new Error("Download larger than expected");
        hash.update(value);
        if (!out.write(value)) {
          await Promise.race([new Promise<void>((resolve) => out.once("drain", resolve)), failed]);
        }
        patch(id, { downloadedBytes: baseDownloadedBytes + received });
        const now = Date.now();
        if (now - lastEmit >= progressIntervalMs) {
          lastEmit = now;
          emit();
        }
      }
      await Promise.race([
        new Promise<void>((resolve, reject) =>
          out.end((error?: Error | null) => (error ? reject(error) : resolve())),
        ),
        failed,
      ]);
    } catch (error) {
      reader.cancel().catch(() => {});
      out.destroy();
      throw error;
    }
    if (received !== expectedBytes) {
      throw new Error(`Unexpected size ${received}, expected ${expectedBytes}`);
    }
    if (hash.digest("hex") !== expectedSha256) throw new Error("Checksum mismatch");
  }

  async function downloadArchive(
    descriptor: AiModelDescriptor,
    archive: AiModelArchiveSpec,
    signal: AbortSignal,
  ): Promise<AiModelDownloadResult> {
    const errors: string[] = [];
    for (const url of getMirrors(archive.file)) {
      if (signal.aborted) break;
      const host = new URL(url).hostname;
      const temporary = join(dir(), `${archive.file}.${randomUUID()}.tmp`);
      patch(descriptor.id, {
        state: "downloading",
        downloadedBytes: 0,
        totalBytes: archive.bytes,
        mirrorHost: host,
        lastError: null,
        filePath: null,
      });
      emit();
      try {
        await streamToFile(
          descriptor.id,
          url,
          temporary,
          archive.bytes,
          archive.sha256,
          0,
          archive.bytes,
          signal,
        );
        if (signal.aborted) throw new Error(CANCELLED);
        patch(descriptor.id, { state: "verifying" });
        emit();
        await extractSelectedZipEntries(
          temporary,
          dir(),
          archive.expectedFiles,
          archive.executableFiles,
        );
        reset(descriptor.id, {
          state: "ready",
          downloadedBytes: descriptor.bytes,
          totalBytes: descriptor.bytes,
          filePath: primaryFilePathOf(descriptor),
        });
        emit();
        return { ok: true, entry: { ...entries.get(descriptor.id)! } };
      } catch (error) {
        if (signal.aborted) break;
        errors.push(`${host}: ${errorMessage(error)}`);
        log(`[ai-models] mirror ${host} failed for ${archive.file}`, error);
      } finally {
        await rm(temporary, { force: true }).catch(() => {});
      }
    }
    const cancelled = signal.aborted;
    const error = cancelled ? CANCELLED : errors.join("; ") || "No mirror available";
    reset(descriptor.id, cancelled ? {} : { state: "error", lastError: error });
    emit();
    return { ok: false, entry: { ...entries.get(descriptor.id)! }, error };
  }

  async function downloadSingleFileWithMirrors(
    id: AiModelId,
    spec: AiModelFileSpec,
    baseDownloadedBytes: number,
    totalBytes: number,
    signal: AbortSignal,
  ): Promise<string> {
    const errors: string[] = [];
    for (const url of getMirrors(spec.file)) {
      if (signal.aborted) throw new Error(CANCELLED);
      const host = new URL(url).hostname;
      const temporary = join(dir(), `${spec.file}.${randomUUID()}.tmp`);
      patch(id, {
        state: "downloading",
        downloadedBytes: baseDownloadedBytes,
        totalBytes,
        mirrorHost: host,
        lastError: null,
        filePath: null,
      });
      emit();
      try {
        await streamToFile(
          id,
          url,
          temporary,
          spec.bytes,
          spec.sha256,
          baseDownloadedBytes,
          totalBytes,
          signal,
        );
        if (signal.aborted) throw new Error(CANCELLED);
        return temporary;
      } catch (error) {
        await rm(temporary, { force: true }).catch(() => {});
        if (signal.aborted) throw new Error(CANCELLED);
        errors.push(`${host}: ${errorMessage(error)}`);
        log(`[ai-models] mirror ${host} failed for ${spec.file}`, error);
      }
    }
    throw new Error(errors.join("; ") || `No mirror available for ${spec.file}`);
  }

  async function downloadMultiFile(
    descriptor: AiModelDescriptor,
    signal: AbortSignal,
  ): Promise<AiModelDownloadResult> {
    const staged: { temp: string; dest: string }[] = [];
    let completedBytes = 0;
    try {
      for (const spec of descriptor.files) {
        if (signal.aborted) throw new Error(CANCELLED);
        const temp = await downloadSingleFileWithMirrors(
          descriptor.id,
          spec,
          completedBytes,
          descriptor.bytes,
          signal,
        );
        staged.push({ temp, dest: join(dir(), spec.file) });
        completedBytes += spec.bytes;
      }
      if (signal.aborted) throw new Error(CANCELLED);
      for (const item of staged) {
        await rename(item.temp, item.dest);
      }
      reset(descriptor.id, {
        state: "ready",
        downloadedBytes: descriptor.bytes,
        totalBytes: descriptor.bytes,
        filePath: primaryFilePathOf(descriptor),
      });
      emit();
      return { ok: true, entry: { ...entries.get(descriptor.id)! } };
    } catch (error) {
      await Promise.all(staged.map((item) => rm(item.temp, { force: true }).catch(() => {})));
      const cancelled = signal.aborted;
      const errText = cancelled ? CANCELLED : errorMessage(error);
      reset(descriptor.id, cancelled ? {} : { state: "error", lastError: errText });
      emit();
      return { ok: false, entry: { ...entries.get(descriptor.id)! }, error: errText };
    }
  }

  async function runDownload(
    id: AiModelId,
    controller: AbortController,
  ): Promise<AiModelDownloadResult> {
    const descriptor = describe(id);
    if (descriptor.supported === false) {
      const error = "Unsupported on this platform";
      reset(id, { state: "error", lastError: error, supported: false });
      emit();
      return { ok: false, entry: { ...entries.get(id)! }, error };
    }
    await mkdir(dir(), { recursive: true });
    if (descriptor.archive) {
      return downloadArchive(descriptor, descriptor.archive, controller.signal);
    }
    return downloadMultiFile(descriptor, controller.signal);
  }

  function download(id: AiModelId): Promise<AiModelDownloadResult> {
    const running = inflight.get(id);
    if (running) return running.promise;
    if (disposed) {
      return Promise.resolve({ ok: false, entry: { ...entries.get(id)! }, error: CANCELLED });
    }
    const controller = new AbortController();
    const promise = (async () => {
      await verifying.get(id);
      if (entries.get(id)!.state === "ready") return { ok: true, entry: { ...entries.get(id)! } };
      return runDownload(id, controller);
    })()
      .catch((error): AiModelDownloadResult => {
        const errText = errorMessage(error);
        reset(id, { state: "error", lastError: errText });
        emit();
        return { ok: false, entry: { ...entries.get(id)! }, error: errText };
      })
      .finally(() => inflight.delete(id));
    inflight.set(id, { promise, controller });
    return promise;
  }

  async function abortAndWait(id: AiModelId) {
    const running = inflight.get(id);
    if (!running) return;
    running.controller.abort();
    await running.promise;
  }

  async function removeOne(id: AiModelId) {
    await abortAndWait(id);
    await verifying.get(id);
    const descriptor = describe(id);
    await Promise.all(
      allManagedNames(descriptor).map((name) => rm(join(dir(), name), { force: true })),
    );
    await cleanTemporary(id);
    reset(id);
  }

  return {
    getSnapshot: snapshot,
    getModelPaths,
    scan,
    download,
    cancel(id) {
      inflight.get(id)?.controller.abort();
    },
    async remove(id) {
      await removeOne(id);
      emit();
      return { ok: true, entries: snapshot().entries };
    },
    async removeAll() {
      await Promise.all(manifest.map((item) => removeOne(item.id)));
      await cleanLegacyWgslFiles();
      emit();
      return { ok: true, entries: snapshot().entries };
    },
    async openDirectory() {
      await mkdir(dir(), { recursive: true });
      if (!options.openPath) return false;
      return (await options.openPath(dir())) === "";
    },
    onChanged(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async dispose() {
      disposed = true;
      listeners.clear();
      await Promise.all([...inflight.keys()].map(abortAndWait));
    },
  };
}
