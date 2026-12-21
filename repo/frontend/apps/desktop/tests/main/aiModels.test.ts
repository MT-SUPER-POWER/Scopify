import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  net: { fetch: vi.fn(async (url: string) => new Response(`fetched:${url}`)) },
  protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
}));

import type { AiModelDescriptor } from "@shared/contract/aiModels";
import {
  AI_MODEL_HF_MIRRORS,
  AI_MODEL_MANIFEST,
  LEGACY_WGSL_MODEL_FILES,
  ONNX_RUNTIME_DIGESTS,
  ONNX_RUNTIME_MIRRORS,
  findAiModelByFile,
  getOnnxRuntimeArchiveSpec,
  mirrorUrls,
} from "@main/service/aiModels/manifest";
import { createAiModelsProtocolHandler } from "@main/service/aiModels/protocol";
import { createAiModelsService, extractSelectedZipEntries } from "@main/service/aiModels/service";

const payloadA = Buffer.from("scopify-onnx-model-a".repeat(1200));
const payloadB = Buffer.from("scopify-mel-filterbank".repeat(400));
const payloadSkey = Buffer.from("scopify-skey-onnx".repeat(200));
const payloadLib = Buffer.from("scopify-onnxruntime-dylib".repeat(500));
const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");

function crc32(buffer: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildTestZip(
  entries: { name: string; data: Buffer; deflate?: boolean; symlink?: boolean }[],
): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const method = entry.deflate ? 8 : 0;
    const compressed = entry.deflate ? deflateRawSync(entry.data) : entry.data;
    const entryCrc = crc32(entry.data);
    const externalAttrs = entry.symlink ? (0o120777 << 16) >>> 0 : (0o100644 << 16) >>> 0;

    const lfh = Buffer.alloc(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(entryCrc, 14);
    lfh.writeUInt32LE(compressed.length, 18);
    lfh.writeUInt32LE(entry.data.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBuf.copy(lfh, 30);

    const cdh = Buffer.alloc(46 + nameBuf.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE((3 << 8) | 20, 4); // Unix creator
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(entryCrc, 16);
    cdh.writeUInt32LE(compressed.length, 20);
    cdh.writeUInt32LE(entry.data.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(externalAttrs, 38);
    cdh.writeUInt32LE(offset, 42);
    nameBuf.copy(cdh, 46);

    localParts.push(lfh, compressed);
    cdParts.push(cdh);
    offset += lfh.length + compressed.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

const runtimeZip = buildTestZip([
  { name: "runtime/libonnxruntime.dylib", data: payloadLib, deflate: true },
  { name: "runtime/automix-worker", data: Buffer.from("skip-external-worker"), deflate: false },
]);

const testManifest: AiModelDescriptor[] = [
  {
    id: "onnx_runtime",
    file: "automix-runtime-darwin-arm64.zip",
    bytes: runtimeZip.length,
    sha256: sha(runtimeZip),
    files: [],
    archive: {
      file: "automix-runtime-darwin-arm64.zip",
      bytes: runtimeZip.length,
      sha256: sha(runtimeZip),
      expectedFiles: ["libonnxruntime.dylib"],
    },
    url: "scopify-models://models/libonnxruntime.dylib",
    supported: true,
  },
  {
    id: "beat_this",
    file: "beat_this.onnx",
    bytes: payloadA.length + payloadB.length,
    sha256: sha(payloadA),
    files: [
      { file: "beat_this.onnx", bytes: payloadA.length, sha256: sha(payloadA) },
      { file: "mel-filterbank.bin", bytes: payloadB.length, sha256: sha(payloadB) },
    ],
    url: "scopify-models://models/beat_this.onnx",
    supported: true,
  },
  {
    id: "skey",
    file: "skey.onnx",
    bytes: payloadSkey.length,
    sha256: sha(payloadSkey),
    files: [{ file: "skey.onnx", bytes: payloadSkey.length, sha256: sha(payloadSkey) }],
    url: "scopify-models://models/skey.onnx",
    supported: true,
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

function makeService(fetchImpl: typeof fetch, extra: Record<string, unknown> = {}) {
  return createAiModelsService({
    getDirectory: () => dir,
    manifest: testManifest,
    fetch: fetchImpl,
    getMirrors: (file) => [`https://a.example/${file}`, `https://b.example/${file}`],
    progressIntervalMs: 0,
    ...extra,
  });
}

describe("manifest", () => {
  it("locks verified HyPlayer ONNX repos, sizes, and SHA-256 digests", () => {
    expect(AI_MODEL_MANIFEST.map((m) => m.id)).toEqual([
      "onnx_runtime",
      "beat_this",
      "skey",
      "mdx_vocal",
    ]);

    const beatThis = AI_MODEL_MANIFEST.find((m) => m.id === "beat_this")!;
    expect(beatThis.files).toEqual([
      {
        file: "beat_this.onnx",
        bytes: 190649026,
        sha256: "1337dc6c21257ed6b803418efc320df42b5d8eb296ef16648ef60457cd4b9e55",
        hfRepo: "musetric/beat-this-onnx",
        hfPath: "beat_this.onnx",
      },
      {
        file: "mel-filterbank.bin",
        bytes: 262656,
        sha256: "1ee975d96f44ccf2c3bfe37825c1c1f0b089f5703c7a12a84b1f0a3bce004533",
        hfRepo: "musetric/beat-this-onnx",
        hfPath: "mel-filterbank.bin",
      },
    ]);
    expect(beatThis.bytes).toBe(190911682);

    const skey = AI_MODEL_MANIFEST.find((m) => m.id === "skey")!;
    expect(skey.files[0]).toEqual({
      file: "skey.onnx",
      bytes: 324536,
      sha256: "50bac66d5b02868afad07a0b159f08495cc3f5d8492654587e828ed4686412b1",
      hfRepo: "aaatmy/skey-onnx",
      hfPath: "skey.onnx",
    });

    const mdx = AI_MODEL_MANIFEST.find((m) => m.id === "mdx_vocal")!;
    expect(mdx.files[0]).toEqual({
      file: "UVR-MDX-NET-Voc_FT.onnx",
      bytes: 66762490,
      sha256: "534b2070fcc7df514b13ef660dc8cbb328679c2374d04354a5c42bb14ecce111",
      hfRepo: "Blane187/all_public_uvr_models",
      hfPath: "UVR-MDX-NET-Voc_FT.onnx",
    });

    expect(AI_MODEL_HF_MIRRORS).toHaveLength(2);
    expect(mirrorUrls("beat_this.onnx")).toEqual([
      "https://hf-mirror.com/musetric/beat-this-onnx/resolve/main/beat_this.onnx",
      "https://huggingface.co/musetric/beat-this-onnx/resolve/main/beat_this.onnx",
    ]);
    expect(mirrorUrls("mel-filterbank.bin")[0]).toBe(
      "https://hf-mirror.com/musetric/beat-this-onnx/resolve/main/mel-filterbank.bin",
    );
    expect(findAiModelByFile("mel-filterbank.bin")?.id).toBe("beat_this");
    expect(findAiModelByFile("htdemucs-wgsl.bin")).toBeUndefined();
  });

  it("locks all 6 platform ONNX Runtime archive digests and release mirrors", () => {
    expect(Object.keys(ONNX_RUNTIME_DIGESTS).sort()).toEqual([
      "darwin-arm64",
      "darwin-x64",
      "linux-arm64",
      "linux-x64",
      "win32-arm64",
      "win32-x64",
    ]);
    expect(ONNX_RUNTIME_DIGESTS["darwin-arm64"]).toEqual([
      10566937,
      "2d8109e818bbd8ee0faed50fdcb9b87879ff734788ee23b59f64cbfd781da83f",
    ]);
    expect(ONNX_RUNTIME_DIGESTS["win32-x64"]).toEqual([
      16765101,
      "fc9625b39e00389d8836490727fa975b110ded46bd4536fd99cb7276968d5e4a",
    ]);
    expect(ONNX_RUNTIME_MIRRORS).toEqual([
      "https://gh-proxy.com/https://github.com/SPlayer-Dev/SPlayer-Next/releases/download/AutoMix/{file}",
      "https://ghfast.top/https://github.com/SPlayer-Dev/SPlayer-Next/releases/download/AutoMix/{file}",
      "https://github.com/SPlayer-Dev/SPlayer-Next/releases/download/AutoMix/{file}",
    ]);
    expect(getOnnxRuntimeArchiveSpec("win32", "x64", "10.0.22631")?.expectedFiles).toEqual([
      "onnxruntime.dll",
      "DirectML.dll",
      "onnxruntime_providers_shared.dll",
    ]);
    expect(getOnnxRuntimeArchiveSpec("darwin", "arm64", "22.4.0")).toBeNull();
    expect(getOnnxRuntimeArchiveSpec("darwin", "arm64", "23.0.0")?.expectedFiles).toEqual([
      "libonnxruntime.dylib",
    ]);
    expect(getOnnxRuntimeArchiveSpec("linux", "x64", "6.8.0")?.expectedFiles).toEqual([
      "libonnxruntime.so",
    ]);
  });
});

describe("download & multi-file verification", () => {
  it("downloads multi-file beat_this atomically with aggregated progress and per-file SHA-256", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url === "https://a.example/beat_this.onnx") return new Response(null, { status: 500 });
      if (url.endsWith("/beat_this.onnx")) {
        return new Response(chunked(payloadA), {
          headers: { "content-length": String(payloadA.length) },
        });
      }
      return new Response(chunked(payloadB), {
        headers: { "content-length": String(payloadB.length) },
      });
    });

    const service = makeService(fetchImpl as unknown as typeof fetch);
    const seenDownloaded: number[] = [];
    service.onChanged((s) => {
      const entry = s.entries.find((e) => e.id === "beat_this")!;
      seenDownloaded.push(entry.downloadedBytes);
    });

    const result = await service.download("beat_this");
    expect(result.ok).toBe(true);
    expect(result.entry.state).toBe("ready");
    expect(result.entry.downloadedBytes).toBe(payloadA.length + payloadB.length);
    expect(result.entry.filePath).toBe(join(dir, "beat_this.onnx"));
    expect(service.getModelPaths("beat_this")?.files).toEqual({
      "beat_this.onnx": join(dir, "beat_this.onnx"),
      "mel-filterbank.bin": join(dir, "mel-filterbank.bin"),
    });
    expect(Math.max(...seenDownloaded)).toBe(payloadA.length + payloadB.length);
    expect((await readdir(dir)).sort()).toEqual(["beat_this.onnx", "mel-filterbank.bin"]);
  });

  it("dedupes concurrent downloads", async () => {
    const fetchImpl = vi.fn(async () => new Response(chunked(payloadSkey)));
    const service = makeService(fetchImpl as unknown as typeof fetch);
    const [a, b] = await Promise.all([service.download("skey"), service.download("skey")]);
    expect(a.ok && b.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects corrupt secondary file and leaves no partial model files", async () => {
    const badB = Buffer.from(payloadB);
    badB[0] ^= 0xff;
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith("/beat_this.onnx")) return new Response(chunked(payloadA));
      return new Response(chunked(badB));
    });
    const service = makeService(fetchImpl as unknown as typeof fetch);
    const result = await service.download("beat_this");
    expect(result.ok).toBe(false);
    expect(result.entry.state).toBe("error");
    expect(result.error).toContain("Checksum mismatch");
    expect(await readdir(dir)).toEqual([]);
  });

  it("downloads and safely extracts onnx_runtime ZIP without keeping the zip or external worker", async () => {
    const fetchImpl = vi.fn(async () => new Response(chunked(runtimeZip)));
    const service = makeService(fetchImpl as unknown as typeof fetch);
    const result = await service.download("onnx_runtime");
    expect(result.ok).toBe(true);
    expect(result.entry.state).toBe("ready");
    expect(await readdir(dir)).toEqual(["libonnxruntime.dylib"]);
    expect(await readFile(join(dir, "libonnxruntime.dylib"))).toEqual(payloadLib);
    expect(service.getModelPaths("onnx_runtime")?.files).toEqual({
      "libonnxruntime.dylib": join(dir, "libonnxruntime.dylib"),
    });
  });

  it("rejects cancel cleanly and cleans tmp files", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      let sent = false;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (!sent) {
            sent = true;
            controller.enqueue(new Uint8Array(payloadSkey.subarray(0, 64)));
            return;
          }
          return new Promise<void>((_, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          });
        },
      });
      return new Response(body);
    });
    const service = makeService(fetchImpl as unknown as typeof fetch);
    const pending = service.download("skey");
    await vi.waitFor(() =>
      expect(
        service.getSnapshot().entries.find((e) => e.id === "skey")?.downloadedBytes,
      ).toBeGreaterThan(0),
    );
    service.cancel("skey");
    const result = await pending;
    expect(result.ok).toBe(false);
    expect(result.entry.state).toBe("missing");
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("safe ZIP extraction", () => {
  it("rejects path traversal, absolute paths, and symlink entries", async () => {
    const traversalZip = buildTestZip([{ name: "../libonnxruntime.dylib", data: payloadLib }]);
    const traversalPath = join(dir, "traversal.zip");
    await writeFile(traversalPath, traversalZip);
    await expect(
      extractSelectedZipEntries(traversalPath, dir, ["libonnxruntime.dylib"]),
    ).rejects.toThrow("Unsafe ZIP entry path rejected");

    const absZip = buildTestZip([{ name: "/etc/libonnxruntime.dylib", data: payloadLib }]);
    const absPath = join(dir, "abs.zip");
    await writeFile(absPath, absZip);
    await expect(extractSelectedZipEntries(absPath, dir, ["libonnxruntime.dylib"])).rejects.toThrow(
      "Unsafe ZIP entry path rejected",
    );

    const symlinkZip = buildTestZip([
      { name: "libonnxruntime.dylib", data: payloadLib, symlink: true },
    ]);
    const symlinkPath = join(dir, "symlink.zip");
    await writeFile(symlinkPath, symlinkZip);
    await expect(
      extractSelectedZipEntries(symlinkPath, dir, ["libonnxruntime.dylib"]),
    ).rejects.toThrow("ZIP symlinks are not allowed");

    expect((await readdir(dir)).sort()).toEqual(["abs.zip", "symlink.zip", "traversal.zip"]);
  });
});

describe("scan, legacy WGSL cleanup, and delete", () => {
  it("removes obsolete legacy WGSL files and stale tmp files on scan()", async () => {
    for (const legacy of LEGACY_WGSL_MODEL_FILES) {
      await writeFile(join(dir, legacy), "legacy-wgsl");
      await writeFile(join(dir, `${legacy}.stale.tmp`), "tmp");
    }
    await writeFile(join(dir, "skey.onnx"), payloadSkey);
    await writeFile(join(dir, "beat_this.onnx"), payloadA);
    // Missing mel-filterbank.bin should flag beat_this as incomplete error.

    const service = makeService(vi.fn() as unknown as typeof fetch);
    const snap = await service.scan();

    expect(snap.entries.find((e) => e.id === "skey")?.state).toBe("ready");
    expect(snap.entries.find((e) => e.id === "beat_this")?.state).toBe("error");
    expect(snap.entries.find((e) => e.id === "onnx_runtime")?.state).toBe("missing");
    const files = await readdir(dir);
    expect(files).not.toContain("htdemucs-wgsl.bin");
    expect(files).not.toContain("beat_this-wgsl.bin");
    expect(files).not.toContain("htdemucs-wgsl.bin.stale.tmp");
  });

  it("deletes one and all including legacy WGSL cleanup", async () => {
    await writeFile(join(dir, "skey.onnx"), payloadSkey);
    await writeFile(join(dir, "beat_this.onnx"), payloadA);
    await writeFile(join(dir, "mel-filterbank.bin"), payloadB);
    await writeFile(join(dir, "libonnxruntime.dylib"), payloadLib);
    await writeFile(join(dir, "htdemucs-wgsl.bin"), "legacy");

    const service = makeService(vi.fn() as unknown as typeof fetch);
    await service.scan();
    const one = await service.remove("beat_this");
    expect(one.entries.find((e) => e.id === "beat_this")?.state).toBe("missing");
    expect(one.entries.find((e) => e.id === "skey")?.state).toBe("ready");
    expect(one.entries.find((e) => e.id === "onnx_runtime")?.state).toBe("ready");

    const all = await service.removeAll();
    expect(all.entries.every((e) => e.state === "missing")).toBe(true);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("protocol", () => {
  const handler = createAiModelsProtocolHandler(() => dir);
  const call = (url: string) => handler(new Request(url));

  it("serves manifest model files only and refuses legacy/traversal/symlinks", async () => {
    await writeFile(join(dir, "skey.onnx"), payloadSkey);
    await writeFile(join(dir, "htdemucs-wgsl.bin"), "legacy");
    expect((await call("scopify-models://models/skey.onnx")).status).toBe(200);
    expect((await call("scopify-models://models/beat_this.onnx")).status).toBe(404);
    expect((await call("scopify-models://models/htdemucs-wgsl.bin")).status).toBe(403);
    expect((await call("scopify-models://models/../x")).status).toBe(403);
    expect((await call("scopify-models://cache/skey.onnx")).status).toBe(403);

    const outside = join(dir, "outside.onnx");
    await writeFile(outside, payloadSkey);
    await mkdir(join(dir, "sub"), { recursive: true });
    await symlink(outside, join(dir, "beat_this.onnx"));
    expect((await call("scopify-models://models/beat_this.onnx")).status).toBe(403);
  });
});
