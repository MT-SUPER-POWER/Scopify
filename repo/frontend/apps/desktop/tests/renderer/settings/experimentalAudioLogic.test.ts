import { describe, expect, it } from "vitest";

import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";

import {
  ALL_MODEL_IDS,
  formatMiB,
  summarizeAutoMixEnhancers,
  summarizeInstalledModels,
} from "@/lib/settings/experimentalAudioLogic";

const BYTES: Record<AiModelId, number> = {
  onnx_runtime: 10566937,
  beat_this: 190911682,
  skey: 324536,
  mdx_vocal: 66762490,
};

const entry = (patch: Partial<AiModelEntrySnapshot> & Pick<AiModelEntrySnapshot, "id">) =>
  ({
    file: `${patch.id}.onnx`,
    state: "missing",
    bytes: BYTES[patch.id],
    downloadedBytes: 0,
    totalBytes: 0,
    mirrorHost: null,
    lastError: null,
    filePath: null,
    url: "",
    ...patch,
  }) satisfies AiModelEntrySnapshot;

const snapshot = (...entries: AiModelEntrySnapshot[]): AiModelsSnapshot => ({
  directory: "",
  entries,
});

describe("experimentalAudioLogic", () => {
  it("formats exact sizes in MiB", () => {
    expect(formatMiB(190911682)).toBe("182.1 MiB");
    expect(formatMiB(324536)).toBe("0.3 MiB");
    expect(formatMiB(66762490)).toBe("63.7 MiB");
  });

  it("summarizes installed models across the 4 ONNX entries", () => {
    expect(ALL_MODEL_IDS).toEqual(["onnx_runtime", "beat_this", "skey", "mdx_vocal"]);
    expect(summarizeInstalledModels(null)).toEqual({
      readyCount: 0,
      totalCount: 4,
      totalBytes: 0,
    });
    const snap = snapshot(
      entry({ id: "onnx_runtime", state: "ready" }),
      entry({ id: "skey", state: "ready" }),
      entry({ id: "beat_this" }),
      entry({ id: "mdx_vocal" }),
    );
    expect(summarizeInstalledModels(snap)).toEqual({
      readyCount: 2,
      totalCount: 4,
      totalBytes: 10566937 + 324536,
    });
  });

  it("summarizes AutoMix enhancer readiness separately from runtime", () => {
    expect(summarizeAutoMixEnhancers(null)).toEqual({
      readyCount: 0,
      totalCount: 3,
      runtimeReady: false,
    });
    const snap = snapshot(
      entry({ id: "onnx_runtime", state: "ready" }),
      entry({ id: "beat_this", state: "ready" }),
      entry({ id: "skey", state: "ready" }),
      entry({ id: "mdx_vocal" }),
    );
    expect(summarizeAutoMixEnhancers(snap)).toEqual({
      readyCount: 2,
      totalCount: 3,
      runtimeReady: true,
    });
  });
});
