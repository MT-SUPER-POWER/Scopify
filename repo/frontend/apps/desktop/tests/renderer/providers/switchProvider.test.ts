import { expect, test, vi } from "vitest";

import type { MusicProvider } from "@scopify/music-domain/identity";
import type { ProviderSwitchSteps } from "@/types/music/provider";

vi.doMock("@/lib/query/persister", () => ({ queryPersister: {} }));
vi.doMock("@/store/module/player", () => ({ usePlayerStore: {} }));
vi.doMock("@/store/module/provider", () => ({ useActiveProviderStore: {} }));

const { switchProvider } = await import("@/lib/providers/switchProvider");

function recordingSteps(active: MusicProvider) {
  const calls: string[] = [];
  const steps: ProviderSwitchSteps = {
    getActiveProvider: () => active,
    stopPlayback: () => calls.push("stopPlayback"),
    clearCaches: async () => {
      await Promise.resolve();
      calls.push("clearCaches");
    },
    goHome: () => calls.push("goHome"),
    setActiveProvider: (provider) => calls.push(`setActiveProvider:${provider}`),
  };
  return { calls, steps };
}

test("stops playback, clears caches and routes home before changing the platform", async () => {
  const { calls, steps } = recordingSteps("netease");

  expect(await switchProvider("qq", steps)).toBe(true);
  expect(calls).toEqual(["stopPlayback", "clearCaches", "goHome", "setActiveProvider:qq"]);
});

test("only routes home when the platform is already active", async () => {
  const { calls, steps } = recordingSteps("qq");

  expect(await switchProvider("qq", steps)).toBe(false);
  expect(calls).toEqual(["goHome"]);
});
