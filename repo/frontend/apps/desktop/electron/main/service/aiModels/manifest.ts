import type { AiModelDescriptor, AiModelId } from "@shared/contract/aiModels";

export const AI_MODELS_SCHEME = "scopify-models";

export const AI_MODEL_MIRRORS = [
  "https://github.com/chthollyphile/folia-major/releases/download/models-v1/{file}",
  "https://hf-mirror.com/HUAI4236/folia-models/resolve/main/{file}",
  "https://huggingface.co/HUAI4236/folia-models/resolve/main/{file}",
  "https://github.com/AZURE-HUAI/folia-models/releases/download/weights-v1/{file}",
] as const;

function descriptor(id: AiModelId, file: string, bytes: number, sha256: string): AiModelDescriptor {
  return { id, file, bytes, sha256, url: `${AI_MODELS_SCHEME}://models/${file}` };
}

export const AI_MODEL_MANIFEST: readonly AiModelDescriptor[] = [
  descriptor(
    "htdemucs",
    "htdemucs-wgsl.bin",
    91838176,
    "27d5331a74a4e23b18172b3d59d0378e698fd79bc0d0fed3316da77e3a37d8d1",
  ),
  descriptor(
    "beat_this",
    "beat_this-wgsl.bin",
    41102271,
    "6365ae5ba2e42922772da01fbfd0bde8dd20b7362a679018e78a5f251fe8a967",
  ),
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
  return AI_MODEL_MANIFEST.find((item) => item.file === file);
}

export function mirrorUrls(file: string): string[] {
  return AI_MODEL_MIRRORS.map((template) => template.replace("{file}", file));
}
