import { describe, expect, it } from "vitest";

import type { AiModelEntrySnapshot, AiModelsSnapshot } from "@shared/contract/aiModels";

import {
  computeDownloadProgress,
  computeMissingModels,
  EXPERIMENT_MODELS,
  formatMiB,
  resolveDependentExperiments,
  summarizeInstalledModels,
} from "@/lib/settings/experimentalAudioLogic";

const entry = (patch: Partial<AiModelEntrySnapshot> & Pick<AiModelEntrySnapshot, "id">) =>
  ({
    file: `${patch.id}.bin`,
    state: "missing",
    bytes: patch.id === "htdemucs" ? 91838176 : 41102271,
    downloadedBytes: 0,
    totalBytes: 0,
    mirrorHost: null,
    lastError: null,
    filePath: null,
    url: "",
    ...patch,
  }) satisfies AiModelEntrySnapshot;

const snapshot = (...entries: AiModelEntrySnapshot[]): AiModelsSnapshot => ({
  directory: "/models",
  entries,
});

describe("computeMissingModels", () => {
  it("lists only models that are not ready", () => {
    const snap = snapshot(entry({ id: "htdemucs", state: "ready" }), entry({ id: "beat_this" }));
    expect(computeMissingModels(snap, EXPERIMENT_MODELS.automix)).toEqual([
      { id: "beat_this", bytes: 41102271 },
    ]);
    expect(computeMissingModels(snap, EXPERIMENT_MODELS.stemMixer)).toEqual([]);
  });

  it("treats downloading and error as missing and falls back to manifest sizes without a snapshot", () => {
    expect(computeMissingModels(null, ["htdemucs", "beat_this"])).toEqual([
      { id: "htdemucs", bytes: 91838176 },
      { id: "beat_this", bytes: 41102271 },
    ]);
    const snap = snapshot(entry({ id: "htdemucs", state: "error" }));
    expect(computeMissingModels(snap, ["htdemucs"])).toHaveLength(1);
  });
});

describe("resolveDependentExperiments", () => {
  const flags = { stemMixer: true, automix: true };
  it("beat_this only affects automix", () => {
    expect(resolveDependentExperiments(["beat_this"], flags)).toEqual(["automix"]);
  });
  it("htdemucs affects both enabled experiments, skipping disabled ones", () => {
    expect(resolveDependentExperiments(["htdemucs"], flags)).toEqual(["stemMixer", "automix"]);
    expect(resolveDependentExperiments(["htdemucs"], { stemMixer: false, automix: true })).toEqual([
      "automix",
    ]);
  });
});

describe("computeDownloadProgress / formatMiB", () => {
  it("combines downloaded bytes across the required models", () => {
    const snap = snapshot(
      entry({ id: "htdemucs", state: "ready" }),
      entry({
        id: "beat_this",
        state: "downloading",
        downloadedBytes: 20551135,
        totalBytes: 41102271,
      }),
    );
    const progress = computeDownloadProgress(snap, ["htdemucs", "beat_this"]);
    expect(progress).toBeGreaterThan(0.7);
    expect(computeDownloadProgress(null, ["htdemucs"])).toBeNull();
  });

  it("formats exact sizes in MiB", () => {
    expect(formatMiB(91838176)).toBe("87.6 MiB");
    expect(formatMiB(41102271)).toBe("39.2 MiB");
  });

  it("summarizes installed models", () => {
    expect(summarizeInstalledModels(null)).toEqual({
      readyCount: 0,
      totalCount: 2,
      totalBytes: 0,
    });
    const snap = snapshot(entry({ id: "htdemucs", state: "ready" }), entry({ id: "beat_this" }));
    expect(summarizeInstalledModels(snap)).toEqual({
      readyCount: 1,
      totalCount: 2,
      totalBytes: 91838176,
    });
  });
});
