import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  BACKGROUND_PRESETS,
  DEFAULT_BACKGROUND,
  DEFAULT_LYRICS_PREVIEW,
  DEFAULT_THEME_SCHEDULE,
} from "@/constants/appearance";
import {
  applyBackgroundTheme,
  isValidThemeSchedule,
  upgradeDefaultThemeSchedule,
} from "@/lib/settings/appearance";
import { isThemeNameValid } from "@/lib/settings/themeNames";
import { normalizeBackgroundTheme } from "@/lib/settings/backgroundThemeVariants";
import { updateSubtitleSettings } from "@/lib/settings/updateSubtitleSettings";
import type { AppearanceStore } from "@/types/appearance/model";

export const useAppearanceStore = create<AppearanceStore>()(
  persist(
    (set, get) => ({
      background: DEFAULT_BACKGROUND,
      mediaHeaderLayout: "classic",
      setMediaHeaderLayout: (mediaHeaderLayout) => set({ mediaHeaderLayout }),
      lyricsPreview: DEFAULT_LYRICS_PREVIEW,
      themes: [],
      dailyThemeIds: BACKGROUND_PRESETS.map(({ id }) => id),
      schedule: DEFAULT_THEME_SCHEDULE,
      applyTheme: (id) =>
        set((state) => ({ background: applyBackgroundTheme(state.background, id, state.themes) })),
      saveTheme: (theme) =>
        set((state) => {
          if (!isThemeNameValid(theme, state.themes)) return {};
          const saved = { ...theme, name: theme.name.trim() };
          const themes = state.themes.some(({ id }) => id === theme.id)
            ? state.themes.map((item) => (item.id === theme.id ? saved : item))
            : [...state.themes, saved];
          return { themes, background: applyBackgroundTheme(state.background, theme.id, themes) };
        }),
      deleteTheme: (id) => get().deleteThemes([id]),
      deleteThemes: (ids) =>
        set((state) => {
          const removed = new Set<string>(
            state.themes.filter((theme) => ids.includes(theme.id)).map((theme) => theme.id),
          );
          const isRemoved = (id: string) => removed.has(id);
          const dailyThemeIds = state.dailyThemeIds.filter((themeId) => !isRemoved(themeId));
          return {
            themes: state.themes.filter((theme) => !removed.has(theme.id)),
            background: isRemoved(state.background.preset)
              ? { ...DEFAULT_BACKGROUND, rotation: state.background.rotation }
              : state.background,
            dailyThemeIds: dailyThemeIds.length ? dailyThemeIds : [DEFAULT_BACKGROUND.preset],
            schedule: state.schedule.map((slot) =>
              isRemoved(slot.themeId) ? { ...slot, themeId: DEFAULT_BACKGROUND.preset } : slot,
            ),
          };
        }),
      setDailyThemes: (ids) =>
        set((state) =>
          ids.length
            ? { dailyThemeIds: ids, background: { ...state.background, rotation: "daily" } }
            : {},
        ),
      setSchedule: (slots) =>
        set((state) =>
          isValidThemeSchedule(slots)
            ? { schedule: slots, background: { ...state.background, rotation: "schedule" } }
            : {},
        ),
      updateBackground: (patch) =>
        set((state) => ({ background: { ...state.background, ...patch } })),
      updateLyricsPreview: (patch) =>
        set((state) => ({ lyricsPreview: updateSubtitleSettings(state.lyricsPreview, patch) })),
      resetBackground: () => set({ background: { ...DEFAULT_BACKGROUND } }),
      resetLyricsPreview: () => set({ lyricsPreview: { ...DEFAULT_LYRICS_PREVIEW } }),
    }),
    {
      name: "scopify-appearance",
      version: 7,
      storage: createJSONStorage(() => localStorage),
      partialize: ({
        background,
        mediaHeaderLayout,
        lyricsPreview,
        themes,
        dailyThemeIds,
        schedule,
      }) => ({
        background,
        mediaHeaderLayout,
        lyricsPreview,
        themes,
        dailyThemeIds,
        schedule,
      }),
      migrate: (persisted, version) => {
        const previous = persisted as Partial<AppearanceStore>;
        const background = { ...DEFAULT_BACKGROUND, ...previous.background };
        const usesPreviousDefault =
          version < 5 &&
          background.preset === "silver" &&
          background.rotation === "fixed" &&
          background.intensity === DEFAULT_BACKGROUND.intensity &&
          background.height === DEFAULT_BACKGROUND.height &&
          background.customTop === "#A3C9E6" &&
          background.customBottom === "#625976";
        const theme = {
          id: "user:migrated" as const,
          name: "Custom 01",
          top: background.customTop,
          bottom: background.customBottom,
          intensity: background.intensity,
          height: background.height,
        };
        return {
          mediaHeaderLayout: previous.mediaHeaderLayout ?? "classic",
          background:
            background.preset === "custom"
              ? { ...background, preset: theme.id }
              : usesPreviousDefault
                ? { ...DEFAULT_BACKGROUND }
                : background,
          lyricsPreview: { ...DEFAULT_LYRICS_PREVIEW, ...previous.lyricsPreview },
          themes: (version < 2 ? [theme] : (previous.themes ?? [])).map((item) =>
            normalizeBackgroundTheme(item),
          ),
          dailyThemeIds: previous.dailyThemeIds ?? BACKGROUND_PRESETS.map(({ id }) => id),
          schedule: upgradeDefaultThemeSchedule(previous.schedule),
        };
      },
    },
  ),
);
