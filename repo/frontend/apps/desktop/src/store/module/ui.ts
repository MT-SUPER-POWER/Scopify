import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { UiStore } from "@/types/core/ui";

export const useUiStore = create<UiStore>()(
  persist(
    (set) => ({
      isPlayerBarHidden: false,
      setIsPlayerBarHidden: (hidden) => set({ isPlayerBarHidden: hidden }),
      isSearchOpen: false,
      isAudioRecognitionOpen: false,
      isCollapsed: false,
      isLyricsOpen: false,
      isCenterLyricsOpen: false,
      isNowPlayingPanelOpen: true,
      nowPlayingPanelTab: "overview",
      nowPlayingMv: null,
      isQueueOpen: false,
      isShortcutHelpOpen: false,
      isFullscreen: false,

      setIsSearchOpen: (open) => set({ isSearchOpen: open }),
      setIsAudioRecognitionOpen: (open) => set({ isAudioRecognitionOpen: open }),
      setIsLyricsOpen: (open) => {
        set(() => ({ isLyricsOpen: open }));
      },
      toggleLyrics: () => set((state) => ({ isLyricsOpen: !state.isLyricsOpen })),
      setIsCenterLyricsOpen: (open) => set({ isCenterLyricsOpen: open }),
      toggleCenterLyrics: () => set((state) => ({ isCenterLyricsOpen: !state.isCenterLyricsOpen })),
      setIsCollapsed: (collapsed) => set({ isCollapsed: collapsed }),
      toggleSidebar: () => set((state) => ({ isCollapsed: !state.isCollapsed })),
      // 收起面板时一并退出队列视图，否则折叠条会因队列仍为打开状态而立刻重新展开
      setIsNowPlayingPanelOpen: (open) =>
        set(
          open
            ? { isNowPlayingPanelOpen: true }
            : { isNowPlayingPanelOpen: false, isQueueOpen: false },
        ),
      toggleNowPlayingPanel: () =>
        set((state) =>
          state.isNowPlayingPanelOpen
            ? { isNowPlayingPanelOpen: false, isQueueOpen: false }
            : { isNowPlayingPanelOpen: true },
        ),
      setNowPlayingMv: (selection) => set({ nowPlayingMv: selection }),
      setNowPlayingPanelTab: (tab) => set({ nowPlayingPanelTab: tab, isQueueOpen: false }),
      setIsQueueOpen: (open) => set({ isQueueOpen: open }),
      toggleQueue: () => set((state) => ({ isQueueOpen: !state.isQueueOpen })),
      setIsShortcutHelpOpen: (open) => set({ isShortcutHelpOpen: open }),
      setIsFullscreen: (fullscreen) => set({ isFullscreen: fullscreen }),
    }),
    {
      name: "ui-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        isCollapsed: state.isCollapsed,
        isNowPlayingPanelOpen: state.isNowPlayingPanelOpen,
        nowPlayingPanelTab: state.nowPlayingPanelTab,
      }),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...(persistedState as Partial<UiStore>),
        isLyricsOpen: false,
        isCenterLyricsOpen: false,
      }),
    },
  ),
);
