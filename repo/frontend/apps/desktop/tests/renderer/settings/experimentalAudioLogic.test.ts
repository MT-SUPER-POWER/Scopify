import { describe, expect, it } from "vitest";

import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";

import {
  AI_MODEL_GROUPS,
  ALL_MODEL_IDS,
  formatMiB,
  getAiModelGroupSelectionState,
  getAiModelGroupSummary,
  summarizeAutoMixEnhancers,
  summarizeInstalledModels,
  summarizeSelectedAiModels,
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

  it("groups models into runtime and automix sections", () => {
    expect(AI_MODEL_GROUPS).toEqual([
      { id: "runtime", modelIds: ["onnx_runtime"] },
      { id: "automix", modelIds: ["beat_this", "skey", "mdx_vocal"] },
    ]);
  });

  it("computes group summary and excludes busy/unsupported models from selection", () => {
    const snap = snapshot(
      entry({ id: "onnx_runtime", state: "ready", supported: true }),
      entry({ id: "beat_this", state: "downloading", supported: true }),
      entry({ id: "skey", state: "error", supported: true }),
      entry({ id: "mdx_vocal", state: "missing", supported: true }),
    );

    expect(getAiModelGroupSummary("automix", snap)).toEqual({
      readyCount: 0,
      totalCount: 3,
      installedBytes: 0,
      totalBytes: BYTES.beat_this + BYTES.skey + BYTES.mdx_vocal,
      downloadableIds: ["skey", "mdx_vocal"],
      deletableIds: ["skey"],
      selectableIds: ["skey", "mdx_vocal"],
      busy: true,
    });

    const unsupportedSnap = snapshot(
      entry({ id: "onnx_runtime", state: "missing", supported: false }),
    );
    expect(getAiModelGroupSummary("runtime", unsupportedSnap)).toEqual({
      readyCount: 0,
      totalCount: 1,
      installedBytes: 0,
      totalBytes: BYTES.onnx_runtime,
      downloadableIds: [],
      deletableIds: [],
      selectableIds: [],
      busy: false,
    });
    expect(
      getAiModelGroupSelectionState("runtime", new Set(["onnx_runtime"]), unsupportedSnap),
    ).toEqual({
      checked: false,
      indeterminate: false,
    });
  });

  it("computes tri-state group selection accurately", () => {
    const snap = snapshot(
      entry({ id: "onnx_runtime", state: "ready" }),
      entry({ id: "beat_this", state: "missing" }),
      entry({ id: "skey", state: "verifying" }),
      entry({ id: "mdx_vocal", state: "ready" }),
    );

    expect(getAiModelGroupSelectionState("automix", new Set(), snap)).toEqual({
      checked: false,
      indeterminate: false,
    });
    expect(getAiModelGroupSelectionState("automix", new Set(["beat_this"]), snap)).toEqual({
      checked: false,
      indeterminate: true,
    });
    expect(
      getAiModelGroupSelectionState("automix", new Set(["beat_this", "mdx_vocal"]), snap),
    ).toEqual({
      checked: true,
      indeterminate: false,
    });
  });

  it("summarizes selected models for batch download and delete", () => {
    const snap = snapshot(
      entry({ id: "onnx_runtime", state: "ready" }),
      entry({ id: "beat_this", state: "downloading" }),
      entry({ id: "skey", state: "error" }),
      entry({ id: "mdx_vocal", state: "missing" }),
    );

    expect(
      summarizeSelectedAiModels(new Set(["onnx_runtime", "beat_this", "skey", "mdx_vocal"]), snap),
    ).toEqual({
      count: 3,
      totalBytes: BYTES.onnx_runtime + BYTES.skey + BYTES.mdx_vocal,
      downloadableIds: ["skey", "mdx_vocal"],
      deletableIds: ["onnx_runtime", "skey"],
      deletableBytes: BYTES.onnx_runtime + BYTES.skey,
    });
  });
});
