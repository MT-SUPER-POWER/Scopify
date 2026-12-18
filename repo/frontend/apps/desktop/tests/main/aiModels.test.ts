import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  net: { fetch: vi.fn(async (url: string) => new Response(`fetched:${url}`)) },
  protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
}));

import type { AiModelDescriptor } from "@shared/contract/aiModels";
import { AI_MODEL_MANIFEST, AI_MODEL_MIRRORS, mirrorUrls } from "@main/service/aiModels/manifest";
import { createAiModelsProtocolHandler } from "@main/service/aiModels/protocol";
import { createAiModelsService } from "@main/service/aiModels/service";

const payload = Buffer.from("scopify-model-payload".repeat(1000));
const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");
const manifest: AiModelDescriptor[] = [
  {
    id: "htdemucs",
    file: "htdemucs-wgsl.bin",
    bytes: payload.length,
    sha256: sha(payload),
    url: "scopify-models://models/htdemucs-wgsl.bin",
  },
  {
    id: "beat_this",
    file: "beat_this-wgsl.bin",
    bytes: payload.length,
    sha256: sha(payload),
    url: "scopify-models://models/beat_this-wgsl.bin",
  },
];

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "ai-models-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function chunked(data: Buffer, size = 4096) {
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= data.length) return controller.close();
      controller.enqueue(new Uint8Array(data.subarray(offset, offset + size)));
      offset += size;
    },
  });
}

const okFetch = () =>
  vi.fn(
    async () =>
      new Response(chunked(payload), { headers: { "content-length": String(payload.length) } }),
  );

function make(fetchImpl: typeof fetch, extra: Record<string, unknown> = {}) {
  return createAiModelsService({
    getDirectory: () => dir,
    manifest,
    fetch: fetchImpl,
    getMirrors: (file) => [`https://a.example/${file}`, `https://b.example/${file}`],
    progressIntervalMs: 0,
    ...extra,
  });
}

describe("manifest", () => {
  it("matches the shared contract", () => {
    expect(AI_MODEL_MANIFEST.map((m) => [m.id, m.file, m.bytes, m.url])).toEqual([
      ["htdemucs", "htdemucs-wgsl.bin", 91838176, "scopify-models://models/htdemucs-wgsl.bin"],
      ["beat_this", "beat_this-wgsl.bin", 41102271, "scopify-models://models/beat_this-wgsl.bin"],
    ]);
    expect(AI_MODEL_MIRRORS).toHaveLength(4);
    expect(mirrorUrls("x.bin")[1]).toBe(
      "https://hf-mirror.com/HUAI4236/folia-models/resolve/main/x.bin",
    );
  });
});

describe("download", () => {
  it("downloads atomically, verifies and falls back across mirrors", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockImplementation(okFetch());
    const service = make(fetchImpl as unknown as typeof fetch);
    const snapshots: string[] = [];
    service.onChanged((s) => snapshots.push(s.entries[0].state));
    const result = await service.download("htdemucs");
    expect(result.ok).toBe(true);
    expect(result.entry.state).toBe("ready");
    expect(result.entry.filePath).toBe(join(dir, "htdemucs-wgsl.bin"));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(snapshots).toContain("downloading");
    expect((await readdir(dir)).sort()).toEqual(["htdemucs-wgsl.bin"]);
  });

  it("dedupes concurrent downloads", async () => {
    const fetchImpl = okFetch();
    const service = make(fetchImpl as unknown as typeof fetch);
    const [a, b] = await Promise.all([service.download("htdemucs"), service.download("htdemucs")]);
    expect(a.ok && b.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects corrupt downloads on every mirror and leaves no files", async () => {
    const bad = Buffer.from(payload);
    bad[0] ^= 0xff;
    const fetchImpl = vi.fn(async () => new Response(chunked(bad)));
    const service = make(fetchImpl as unknown as typeof fetch);
    const result = await service.download("htdemucs");
    expect(result.ok).toBe(false);
    expect(result.entry.state).toBe("error");
    expect(result.error).toContain("Checksum mismatch");
    expect(await readdir(dir)).toEqual([]);
  });

  it("cancel aborts and cleans the tmp file", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      let sent = false;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (!sent) {
            sent = true;
            controller.enqueue(new Uint8Array(payload.subarray(0, 100)));
            return;
          }
          return new Promise<void>((_, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          });
        },
      });
      return new Response(body);
    });
    const service = make(fetchImpl as unknown as typeof fetch);
    const pending = service.download("htdemucs");
    await vi.waitFor(() =>
      expect(service.getSnapshot().entries[0].downloadedBytes).toBeGreaterThan(0),
    );
    service.cancel("htdemucs");
    const result = await pending;
    expect(result.ok).toBe(false);
    expect(result.entry.state).toBe("missing");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("scan and delete", () => {
  it("rescan accepts manually dropped files and flags corrupt ones", async () => {
    const service = make(okFetch() as unknown as typeof fetch);
    expect((await service.scan()).entries.map((e) => e.state)).toEqual(["missing", "missing"]);
    await writeFile(join(dir, "htdemucs-wgsl.bin"), payload);
    await writeFile(join(dir, "beat_this-wgsl.bin"), Buffer.alloc(payload.length));
    await writeFile(join(dir, "beat_this-wgsl.bin.stale.tmp"), "x");
    const snap = await service.scan();
    expect(snap.entries[0].state).toBe("ready");
    expect(snap.entries[1].state).toBe("error");
    expect(await readdir(dir)).not.toContain("beat_this-wgsl.bin.stale.tmp");
  });

  it("deletes one and all", async () => {
    const service = make(okFetch() as unknown as typeof fetch);
    await writeFile(join(dir, "htdemucs-wgsl.bin"), payload);
    await writeFile(join(dir, "beat_this-wgsl.bin"), payload);
    await service.scan();
    const one = await service.remove("htdemucs");
    expect(one.entries.map((e) => e.state)).toEqual(["missing", "ready"]);
    const all = await service.removeAll();
    expect(all.entries.every((e) => e.state === "missing")).toBe(true);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("protocol", () => {
  const handler = createAiModelsProtocolHandler(() => dir);
  const call = (url: string) => handler(new Request(url));

  it("serves manifest files only", async () => {
    await writeFile(join(dir, "htdemucs-wgsl.bin"), payload);
    expect((await call("scopify-models://models/htdemucs-wgsl.bin")).status).toBe(200);
    expect((await call("scopify-models://models/beat_this-wgsl.bin")).status).toBe(404);
    expect((await call("scopify-models://models/other.bin")).status).toBe(403);
    expect((await call("scopify-models://models/../x")).status).toBe(403);
    expect((await call("scopify-models://cache/htdemucs-wgsl.bin")).status).toBe(403);
  });

  it("refuses symlinks", async () => {
    const outside = join(dir, "outside.bin");
    await writeFile(outside, payload);
    await mkdir(join(dir, "sub"), { recursive: true });
    await symlink(outside, join(dir, "beat_this-wgsl.bin"));
    expect((await call("scopify-models://models/beat_this-wgsl.bin")).status).toBe(403);
  });
});
