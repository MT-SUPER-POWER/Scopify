import { expect, test, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import type { ShortcutActionContext, ShortcutCommandId } from "@/types/shortcuts/model";

let playback = { durationMs: 10000, volume: 98 };
let sampledPosition = 9800;
const projection = { getSnapshot: () => playback, samplePositionMs: () => sampledPosition };
const commands = {
  toggle: vi.fn(() => {}),
  toggleLike: vi.fn(() => {}),
  previous: vi.fn(() => {}),
  next: vi.fn(() => {}),
  seek: vi.fn((_position: number) => {}),
  setVolume: vi.fn((volume: number) => {
    playback = { ...playback, volume };
  }),
};
const router = { push: vi.fn((_path: string, _options: unknown) => {}) };
const navigate = vi.fn((_path: string) => {});
const focusSearch = vi.fn(() => {});
const ui = {
  isLyricsOpen: false,
  isSearchOpen: false,
  isShortcutHelpOpen: false,
  setIsLyricsOpen(value: boolean) {
    this.isLyricsOpen = value;
  },
  setIsSearchOpen(value: boolean) {
    this.isSearchOpen = value;
  },
  setIsShortcutHelpOpen(value: boolean) {
    this.isShortcutHelpOpen = value;
  },
  toggleLyrics() {
    this.isLyricsOpen = !this.isLyricsOpen;
  },
  toggleSidebar: vi.fn(() => {}),
  toggleQueue: vi.fn(() => {}),
  toggleNowPlayingPanel: vi.fn(() => {}),
  setIsNowPlayingPanelOpen: vi.fn(() => {}),
  setNowPlayingPanelTab: vi.fn(() => {}),
};
const scratchpad = {
  workspaceOpen: false,
  openWorkspace: vi.fn(() => {}),
  closeWorkspace: vi.fn(() => {}),
};
const folia = {
  stagePanelOpen: false,
  setStagePanelOpen(value: boolean) {
    this.stagePanelOpen = value;
  },
  toggleStagePanel() {
    this.stagePanelOpen = !this.stagePanelOpen;
  },
  toggleVisualSettings: vi.fn(() => {}),
  toggleThemeLibrary: vi.fn(() => {}),
};
const search = {
  query: "",
  setQuery(value: string) {
    this.query = value;
  },
};
const lattice = { active: false, controller: null as { open(): void; close(): void } | null };
const desktop = {
  capabilities: new Set(["dynamic-island"]),
  dynamicIsland: { toggle: vi.fn(() => {}) },
  window: { reload: vi.fn(() => {}) },
};

vi.doMock("@/lib/router/navigation", () => ({ useRouter: () => router }));
vi.doMock("@/hooks/player/usePlaybackCommands", () => ({ usePlaybackCommands: () => commands }));
vi.doMock("@/hooks/player/usePlaybackProjection", () => ({
  usePlaybackProjectionStore: () => projection,
}));
vi.doMock("@/store/module/ui", () => ({ useUiStore: { getState: () => ui } }));
vi.doMock("@/store/module/foliaSettings", () => ({
  useFoliaSettingsStore: { getState: () => folia },
}));
vi.doMock("@/store/module/search", () => ({ useSearchStore: { getState: () => search } }));
vi.doMock("@/store/module/player", () => ({
  usePlayerStore: { getState: () => ({ currentTrack: null }) },
}));
vi.doMock("@/store/module/updates", () => ({
  useUpdatesStore: { getState: () => ({ open() {} }) },
}));
vi.doMock("@/store/module/audioEqualizer", () => ({
  useAudioEqualizerStore: { getState: () => ({}) },
}));
vi.doMock("@/store/module/audioOutput", () => ({
  useAudioOutputStore: { getState: () => ({}) },
}));
vi.doMock("@/store/module/desktopSubtitleControl", () => ({
  useDesktopSubtitleControl: { getState: () => ({}) },
}));
vi.doMock("@/store/module/lattice", () => ({
  useLatticeView: { getState: () => lattice },
  useLatticePreferences: { getState: () => ({}) },
}));
vi.doMock("@/lib/runtime", () => ({ runtime: desktop }));
vi.doMock("@/store/module/scratchpad", () => ({
  useScratchpadStore: { getState: () => scratchpad },
  collectTracksToScratchpad: vi.fn(() => ({ added: 0, skipped: 0, addedKeys: [] })),
}));
vi.doMock("@/store/module/i18n", () => ({
  useI18nStore: { getState: () => ({ locale: "zh-CN" }) },
}));
vi.doMock("@/lib/shortcuts/fullscreen", () => ({ toggleApplicationFullscreen() {} }));
vi.doMock("@/lib/shortcuts/developerTools", () => ({ toggleApplicationDeveloperTools() {} }));

const { useShortcutActionContext } = await import("@/hooks/shortcuts/useShortcutActionContext");
const { useShortcutCommands } = await import("@/hooks/shortcuts/useShortcutCommands");

function Harness({
  onRender,
}: {
  onRender: (context: ShortcutActionContext, execute: (id: ShortcutCommandId) => void) => void;
}) {
  onRender(
    useShortcutActionContext({ navigateTo: navigate, focusPlaylistSearch: focusSearch }),
    useShortcutCommands({ navigateTo: navigate, focusPlaylistSearch: focusSearch }),
  );
  return null;
}

test("action context reads live state and preserves command behavior", () => {
  let context!: ShortcutActionContext;
  let execute!: (id: ShortcutCommandId) => void;
  renderToString(
    createElement(Harness, {
      onRender: (nextContext, nextExecute) => {
        context = nextContext;
        execute = nextExecute;
      },
    }),
  );
  execute("increase-volume");
  expect(commands.setVolume).toHaveBeenLastCalledWith(100);
  playback = { ...playback, volume: 2 };
  execute("decrease-volume");
  expect(commands.setVolume).toHaveBeenLastCalledWith(0);
  playback = { ...playback, volume: 73 };
  execute("toggle-mute");
  expect(playback.volume).toBe(0);
  execute("toggle-mute");
  expect(playback.volume).toBe(73);

  execute("seek-forward-5s");
  expect(commands.seek).toHaveBeenLastCalledWith(10000);
  sampledPosition = 100;
  execute("seek-backward-1s");
  expect(commands.seek).toHaveBeenLastCalledWith(0);
  playback = { ...playback, durationMs: 0 };
  execute("seek-forward-5s");
  expect(commands.seek).toHaveBeenLastCalledWith(5100);

  execute("toggle-stage-settings");
  expect(ui.isLyricsOpen).toBe(true);
  expect(folia.stagePanelOpen).toBe(true);
  execute("toggle-stage-settings");
  expect(folia.stagePanelOpen).toBe(false);
  execute("navigate-home");
  expect(ui.isLyricsOpen).toBe(false);
  expect(navigate).toHaveBeenLastCalledWith("/");
  execute("open-shortcut-settings");
  expect(navigate).toHaveBeenLastCalledWith("/setting");
  expect(router.push).not.toHaveBeenCalled();
  execute("focus-playlist-search");
  expect(focusSearch).toHaveBeenCalledTimes(1);

  execute("open-command-palette");
  expect(search.query).toBe("> ");
  expect(ui.isSearchOpen).toBe(true);
  execute("open-command-palette");
  expect(search.query).toBe("");
  expect(ui.isSearchOpen).toBe(false);

  execute("toggle-dynamic-island");
  expect(desktop.dynamicIsland.toggle).toHaveBeenCalledTimes(1);

  execute("reload-window");
  expect(desktop.window.reload).toHaveBeenCalledTimes(1);

  const open = vi.fn(() => {});
  lattice.controller = { open, close() {} };
  execute("playlist-view-lattice");
  expect(open).toHaveBeenCalledTimes(1);
  lattice.active = true;
  execute("playlist-view-lattice");
  expect(open).toHaveBeenCalledTimes(1);
  expect(context.playback).toBeDefined();
});
