import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { lstat, mkdir, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import type {
  AiModelDeleteResult,
  AiModelDescriptor,
  AiModelDownloadResult,
  AiModelEntrySnapshot,
  AiModelId,
  AiModelsSnapshot,
} from "@shared/contract/aiModels";
import { AI_MODEL_MANIFEST, getAiModelDescriptor, mirrorUrls } from "./manifest";

export interface AiModelsServiceOptions {
  getDirectory(): string;
  manifest?: readonly AiModelDescriptor[];
  /** Overrides the mirror list; each item is a final URL builder for a model file. */
  getMirrors?(file: string): string[];
  fetch?: typeof fetch;
  openPath?(path: string): Promise<string>;
  log?(message: string, error?: unknown): void;
  progressIntervalMs?: number;
  connectTimeoutMs?: number;
}

export interface AiModelsService {
  getSnapshot(): AiModelsSnapshot;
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

async function hashFile(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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
    manifest.map((item) => [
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
      },
    ]),
  );

  const describe = (id: AiModelId) =>
    manifest.find((item) => item.id === id) ?? getAiModelDescriptor(id);
  const dir = () => options.getDirectory();
  const filePathOf = (id: AiModelId) => join(dir(), describe(id).file);

  function snapshot(): AiModelsSnapshot {
    return { directory: dir(), entries: manifest.map((item) => ({ ...entries.get(item.id)! })) };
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

  async function cleanTemporary(id: AiModelId) {
    const file = describe(id).file;
    let names: string[];
    try {
      names = await readdir(dir());
    } catch {
      return;
    }
    await Promise.all(
      names
        .filter((name) => name.startsWith(`${file}.`) && name.endsWith(".tmp"))
        .map((name) => rm(join(dir(), name), { force: true })),
    );
  }

  async function verifyExisting(id: AiModelId) {
    const descriptor = describe(id);
    const path = filePathOf(id);
    let size: number;
    try {
      const info = await lstat(path);
      if (!info.isFile()) throw new Error("not a file");
      size = info.size;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        reset(id);
      } else {
        reset(id, { state: "error", lastError: message(error) });
      }
      return;
    }
    if (size !== descriptor.bytes) {
      reset(id, {
        state: "error",
        lastError: `Unexpected size ${size}, expected ${descriptor.bytes}`,
      });
      return;
    }
    patch(id, { state: "verifying", lastError: null, filePath: null });
    emit();
    try {
      const digest = await hashFile(path);
      if (digest !== descriptor.sha256) {
        reset(id, { state: "error", lastError: "Checksum mismatch" });
      } else {
        reset(id, { state: "ready", downloadedBytes: descriptor.bytes, filePath: path });
      }
    } catch (error) {
      reset(id, { state: "error", lastError: message(error) });
    }
  }

  async function scan(): Promise<AiModelsSnapshot> {
    await mkdir(dir(), { recursive: true }).catch(() => {});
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
    signal: AbortSignal,
  ): Promise<void> {
    const descriptor = describe(id);
    const connect = new AbortController();
    const timer = setTimeout(() => connect.abort(), connectTimeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(url, { signal: AbortSignal.any([signal, connect.signal]) });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const headerLength = Number(response.headers.get("content-length"));
    patch(id, {
      totalBytes:
        Number.isFinite(headerLength) && headerLength > 0 ? headerLength : descriptor.bytes,
    });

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
        if (received > descriptor.bytes) throw new Error("Download larger than expected");
        hash.update(value);
        if (!out.write(value)) {
          await Promise.race([new Promise<void>((resolve) => out.once("drain", resolve)), failed]);
        }
        patch(id, { downloadedBytes: received });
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
    if (received !== descriptor.bytes) {
      throw new Error(`Unexpected size ${received}, expected ${descriptor.bytes}`);
    }
    if (hash.digest("hex") !== descriptor.sha256) throw new Error("Checksum mismatch");
  }

  async function runDownload(
    id: AiModelId,
    controller: AbortController,
  ): Promise<AiModelDownloadResult> {
    const descriptor = describe(id);
    const signal = controller.signal;
    await mkdir(dir(), { recursive: true });
    const errors: string[] = [];
    for (const url of getMirrors(descriptor.file)) {
      if (signal.aborted) break;
      const host = new URL(url).hostname;
      const temporary = join(dir(), `${descriptor.file}.${randomUUID()}.tmp`);
      patch(id, {
        state: "downloading",
        downloadedBytes: 0,
        mirrorHost: host,
        lastError: null,
        filePath: null,
      });
      emit();
      try {
        await streamToFile(id, url, temporary, signal);
        if (signal.aborted) throw new Error(CANCELLED);
        await rename(temporary, filePathOf(id));
        reset(id, { state: "ready", downloadedBytes: descriptor.bytes, filePath: filePathOf(id) });
        emit();
        return { ok: true, entry: { ...entries.get(id)! } };
      } catch (error) {
        await rm(temporary, { force: true });
        if (signal.aborted) break;
        errors.push(`${host}: ${message(error)}`);
        log(`[ai-models] mirror ${host} failed for ${descriptor.file}`, error);
      }
    }
    const cancelled = signal.aborted;
    const error = cancelled ? CANCELLED : errors.join("; ") || "No mirror available";
    reset(id, cancelled ? {} : { state: "error", lastError: error });
    emit();
    return { ok: false, entry: { ...entries.get(id)! }, error };
  }

  function download(id: AiModelId): Promise<AiModelDownloadResult> {
    const running = inflight.get(id);
    if (running) return running.promise;
    if (disposed)
      return Promise.resolve({ ok: false, entry: { ...entries.get(id)! }, error: CANCELLED });
    const controller = new AbortController();
    const promise = (async () => {
      await verifying.get(id);
      if (entries.get(id)!.state === "ready") return { ok: true, entry: { ...entries.get(id)! } };
      return runDownload(id, controller);
    })()
      .catch((error): AiModelDownloadResult => {
        reset(id, { state: "error", lastError: message(error) });
        emit();
        return { ok: false, entry: { ...entries.get(id)! }, error: message(error) };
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
    await rm(filePathOf(id), { force: true });
    await cleanTemporary(id);
    reset(id);
  }

  return {
    getSnapshot: snapshot,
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
