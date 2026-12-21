/**
 * Optional lightweight ONNX model catalog for HyPlayer-style AutoMix (P2.5).
 *
 * Provenance & licenses:
 * - `beat_this` (MIT, CPJKU/beat_this; ONNX export: musetric/beat-this-onnx)
 * - `skey` (MIT, deezer/skey; ONNX export: aaatmy/skey-onnx)
 * - `mdx_vocal` (MIT, Anjok07/ultimatevocalremovergui; mirror: Blane187/all_public_uvr_models)
 *   Extracts vocal activity timeline curve ONLY — never outputs live audio stems.
 * - Model sizes & SHA-256 digests verified against HyPlayer `ModelCatalog.cs`.
 * - `onnx_runtime` dynamic library bundle digests & Release mirrors sourced from
 *   SPlayer-Dev/SPlayer-Next `electron/main/services/automix/assets.ts` (AGPL-3.0).
 * - Scopify host integration is licensed under AGPL-3.0.
 */

import { release } from "node:os";
import type {
  AiModelArchiveSpec,
  AiModelDescriptor,
  AiModelFileSpec,
  AiModelId,
} from "@shared/contract/aiModels";

export const AI_MODELS_SCHEME = "scopify-models";

/** HuggingFace mirror templates (domestic mirror first, official fallback). */
export const AI_MODEL_HF_MIRRORS = [
  "https://hf-mirror.com/{repo}/resolve/main/{path}",
  "https://huggingface.co/{repo}/resolve/main/{path}",
] as const;

/** SPlayer-Next AutoMix Release mirror prefixes (verified by SHA-256). */
export const ONNX_RUNTIME_MIRRORS = ["https://gh-proxy.com/", "https://ghfast.top/", ""].map(
  (prefix) =>
    `${prefix}https://github.com/SPlayer-Dev/SPlayer-Next/releases/download/AutoMix/{file}`,
);

/** Legacy Folia WGSL files removed automatically on scan() / removeAll(). */
export const LEGACY_WGSL_MODEL_FILES = ["htdemucs-wgsl.bin", "beat_this-wgsl.bin"] as const;

/** Verified per-platform ONNX Runtime release bundle digests from SPlayer-Next `assets.ts`. */
export const ONNX_RUNTIME_DIGESTS: Readonly<Record<string, readonly [number, string]>> = {
  "darwin-arm64": [10566937, "2d8109e818bbd8ee0faed50fdcb9b87879ff734788ee23b59f64cbfd781da83f"],
  "darwin-x64": [12350443, "352d9cf8edfe1a45958687a54075d6c255a47a7bfd9308505fbd9435c8879925"],
  "linux-arm64": [7777694, "634f093d3710b4e4a1a0267b292795a3c12f7ffc4bad74122dc899ccc629a202"],
  "linux-x64": [8893654, "4337c285937c1f8628a22ffa7a5f5b6e406924d34f232eb842982e24d3d7dd7c"],
  "win32-arm64": [16552290, "9aa718d6964c4f95b9861662e25d2656b886fc5eb081589d6c58e5cf49bdcd51"],
  "win32-x64": [16765101, "fc9625b39e00389d8836490727fa975b110ded46bd4536fd99cb7276968d5e4a"],
};

export function getOnnxRuntimeLibraryFiles(
  platform: NodeJS.Platform = process.platform,
): readonly string[] {
  if (platform === "win32") {
    return ["onnxruntime.dll", "DirectML.dll", "onnxruntime_providers_shared.dll"];
  }
  if (platform === "darwin") {
    return ["libonnxruntime.dylib"];
  }
  return ["libonnxruntime.so"];
}

export function getOnnxRuntimePrimaryLibrary(platform: NodeJS.Platform = process.platform): string {
  return getOnnxRuntimeLibraryFiles(platform)[0];
}

export function isSupportedMacRuntime(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
  osRelease: string = release(),
): boolean {
  if (platform !== "darwin") return true;
  const [majorRaw, minorRaw] = osRelease.split(".");
  const osMajor = Number(majorRaw);
  const osMinor = Number(minorRaw);
  if (!Number.isFinite(osMajor) || !Number.isFinite(osMinor)) return false;
  return arch === "arm64" ? osMajor >= 23 : osMajor > 22 || (osMajor === 22 && osMinor >= 5);
}

export function getOnnxRuntimeArchiveSpec(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
  osRelease: string = release(),
): AiModelArchiveSpec | null {
  const key = `${platform}-${arch}`;
  const digest = ONNX_RUNTIME_DIGESTS[key];
  if (!digest || !isSupportedMacRuntime(platform, arch, osRelease)) {
    return null;
  }
  return {
    file: `automix-runtime-${key}.zip`,
    bytes: digest[0],
    sha256: digest[1],
    expectedFiles: getOnnxRuntimeLibraryFiles(platform),
  };
}

function modelDescriptor(
  id: Exclude<AiModelId, "onnx_runtime">,
  files: readonly AiModelFileSpec[],
): AiModelDescriptor {
  const primary = files[0];
  const totalBytes = files.reduce((sum, item) => sum + item.bytes, 0);
  return {
    id,
    file: primary.file,
    bytes: totalBytes,
    sha256: primary.sha256,
    files,
    url: `${AI_MODELS_SCHEME}://models/${primary.file}`,
    supported: true,
  };
}

function createOnnxRuntimeDescriptor(): AiModelDescriptor {
  const archive = getOnnxRuntimeArchiveSpec();
  const primaryLib = getOnnxRuntimePrimaryLibrary();
  return {
    id: "onnx_runtime",
    file: archive?.file ?? primaryLib,
    bytes: archive?.bytes ?? ONNX_RUNTIME_DIGESTS["darwin-arm64"][0],
    sha256: archive?.sha256 ?? "",
    files: [],
    ...(archive ? { archive } : {}),
    url: `${AI_MODELS_SCHEME}://models/${primaryLib}`,
    supported: archive !== null,
  };
}

export const AI_MODEL_MANIFEST: readonly AiModelDescriptor[] = [
  createOnnxRuntimeDescriptor(),
  modelDescriptor("beat_this", [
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
  ]),
  modelDescriptor("skey", [
    {
      file: "skey.onnx",
      bytes: 324536,
      sha256: "50bac66d5b02868afad07a0b159f08495cc3f5d8492654587e828ed4686412b1",
      hfRepo: "aaatmy/skey-onnx",
      hfPath: "skey.onnx",
    },
  ]),
  modelDescriptor("mdx_vocal", [
    {
      file: "UVR-MDX-NET-Voc_FT.onnx",
      bytes: 66762490,
      sha256: "534b2070fcc7df514b13ef660dc8cbb328679c2374d04354a5c42bb14ecce111",
      hfRepo: "Blane187/all_public_uvr_models",
      hfPath: "UVR-MDX-NET-Voc_FT.onnx",
    },
  ]),
];

export function isAiModelId(value: unknown): value is AiModelId {
  return AI_MODEL_MANIFEST.some((item) => item.id === value);
}

export function getAiModelDescriptor(id: AiModelId): AiModelDescriptor {
  const found = AI_MODEL_MANIFEST.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown AI model: ${id}`);
  return found;
}

export function findAiModelByFile(file: string): AiModelDescriptor | undefined {
  return AI_MODEL_MANIFEST.find((item) => item.files.some((entry) => entry.file === file));
}

export function getHfMirrorUrls(repo: string, remotePath: string): string[] {
  return AI_MODEL_HF_MIRRORS.map((template) =>
    template.replace("{repo}", repo).replace("{path}", remotePath),
  );
}

export function getArchiveMirrorUrls(archiveFile: string): string[] {
  return ONNX_RUNTIME_MIRRORS.map((template) => template.replace("{file}", archiveFile));
}

/** Resolves ordered mirror URLs for a model component file or release archive filename. */
export function mirrorUrls(file: string): string[] {
  for (const descriptor of AI_MODEL_MANIFEST) {
    if (descriptor.archive?.file === file) {
      return getArchiveMirrorUrls(file);
    }
    const spec = descriptor.files.find((entry) => entry.file === file);
    if (spec?.hfRepo && spec.hfPath) {
      return getHfMirrorUrls(spec.hfRepo, spec.hfPath);
    }
  }
  return [];
}
