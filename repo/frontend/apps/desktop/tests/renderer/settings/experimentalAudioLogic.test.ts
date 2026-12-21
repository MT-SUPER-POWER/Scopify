import { describe, expect, it } from "vitest";

import type { AiModelEntrySnapshot, AiModelsSnapshot } from "@shared/contract/aiModels";

import { formatMiB, summarizeInstalledModels } from "@/lib/settings/experimentalAudioLogic";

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

describe("experimentalAudioLogic", () => {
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
