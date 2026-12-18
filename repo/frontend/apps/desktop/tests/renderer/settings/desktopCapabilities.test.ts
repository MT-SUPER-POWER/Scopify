import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { getDesktopBridgeCapabilities, type DesktopHostConfig } from "@shared/contract";
import { createElectronRuntime, type ScopifyDesktopBridge } from "@/lib/runtime/adapters/electron";

vi.doMock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.doMock("@/components/settings/McpSettingsSection", () => ({ McpSettingsSection: () => null }));
vi.doMock("@/components/settings/AppUpdaterSection", () => ({ AppUpdaterSection: () => null }));

test.each(["darwin", "win32"])("desktop controls and shortcuts on %s", async (platform) => {
  vi.resetModules();
  const bridge: Pick<ScopifyDesktopBridge, "capabilities"> = {
    capabilities: getDesktopBridgeCapabilities(platform),
  };
  const runtime = createElectronRuntime(bridge as ScopifyDesktopBridge);
  vi.doMock("@/lib/runtime", () => ({ runtime }));
  vi.doMock("@/hooks/desktopWallpaper/useDesktopIconVisibility", () => ({
    useDesktopIconVisibility: () => ({
      state: runtime.capabilities.has("desktop-icons") ? { supported: true, visible: true } : null,
    }),
  }));
  const { DesktopSettingsTab } = await import("@/components/settings/DesktopSettingsTab");
  const html = renderToStaticMarkup(
    createElement(DesktopSettingsTab, {
      config: {
        logging: { level: "info", keepDays: 7, maxSizeMB: 10 },
        discord: { enabled: false, applicationId: "" },
      } as DesktopHostConfig,
      discordStatus: null,
      isTestingDiscord: false,
      mcpStatusRefreshKey: 0,
      onChange() {},
      async onTestDiscord() {},
    }),
  );
  expect(html).toContain("settings.desktopLyrics.enabled.label");
  expect(html).toContain("settings.desktopLyrics.preventSleepOnPlayback.label");
  for (const key of [
    "settings.desktopLyrics.hideDesktopIcons.label",
    "dynamicIsland.title",
    "taskbarLyric.title",
  ]) {
    expect(html.includes(key)).toBe(platform === "win32");
  }

  const { getCommandDefinition } = await import("@/constants/shortcuts");
  expect(getCommandDefinition("toggle-desktop-subtitle")).toBeDefined();
  for (const id of ["toggle-dynamic-island", "toggle-taskbar-lyric"]) {
    expect(Boolean(getCommandDefinition(id))).toBe(platform === "win32");
  }
});
