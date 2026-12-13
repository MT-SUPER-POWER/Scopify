import type { DesktopPlaybackWallpaperPreferences } from "@shared/contract";

export function shouldUseDesktopPlaybackWallpaperSystemFallback(
  preferences: DesktopPlaybackWallpaperPreferences,
) {
  return (
    preferences.enabled && preferences.layers.background && preferences.systemWallpaperFallback
  );
}
