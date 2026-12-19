import { afterEach, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_PLAYBACK_PROGRESS_REFRESH_RATE } from "@/constants/performance";
import { useCommandWorkspaceQuickSettings } from "@/hooks/commandWorkspace/useCommandWorkspaceQuickSettings";
import { searchCommands } from "@/lib/commandWorkspace/commandSearch";
import { i18n } from "@/lib/i18n";
import { useAppearanceStore } from "@/store/module/appearance";
import { useI18nStore } from "@/store/module/i18n";
import { usePerformanceStore } from "@/store/module/performance";
import type { CommandWorkspaceSettingsItem } from "@/types/commandWorkspace/model";

function readCommands() {
  let commands: CommandWorkspaceSettingsItem[] = [];
  function Probe() {
    commands = useCommandWorkspaceQuickSettings();
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return commands;
}

afterEach(() => {
  useAppearanceStore.getState().setMediaHeaderLayout("classic");
  useI18nStore.getState().setLocale("zh-CN");
  usePerformanceStore.getState().setProgressRefreshRate(DEFAULT_PLAYBACK_PROGRESS_REFRESH_RATE);
});

test("header commands match cover aliases and update the shared playlist and album layout", () => {
  const commands = readCommands();
  const search = (query: string) =>
    searchCommands(commands, (item) => item, query).map((hit) => hit.item);

  expect(search("头图")).toMatchObject([
    { label: "歌单与专辑头图 · 经典分栏", active: true },
    { label: "歌单与专辑头图 · 一体式大图", active: false },
  ]);
  search("封面 一体化")[0].action();
  expect(useAppearanceStore.getState().mediaHeaderLayout).toBe("immersive");
  search("单独")[0].action();
  expect(useAppearanceStore.getState().mediaHeaderLayout).toBe("classic");
});

test("language commands update the settings store and active translation together", () => {
  const commands = readCommands();
  const english = commands.find((item) => item.id === "setting:language:en-US");
  expect(english).toBeDefined();
  english?.action();
  expect(useI18nStore.getState().locale).toBe("en-US");
  expect(i18n.language).toBe("en-US");

  commands.find((item) => item.id === "setting:language:zh-TW")?.action();
  expect(useI18nStore.getState().locale).toBe("zh-TW");
  expect(i18n.language).toBe("zh-TW");
});

test("progress commands change the shared playback preference and can restore display sync", () => {
  const commands = readCommands();
  commands.find((item) => item.id === "setting:progress:30")?.action();
  expect(usePerformanceStore.getState().progressRefreshRate).toBe("30");
  commands.find((item) => item.id === "setting:progress:60")?.action();
  expect(usePerformanceStore.getState().progressRefreshRate).toBe("60");
  commands.find((item) => item.id === "setting:progress:display")?.action();
  expect(usePerformanceStore.getState().progressRefreshRate).toBe("display");
});
