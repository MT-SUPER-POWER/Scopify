import { useCallback, useEffect, useState } from "react";

import type {
  DesktopPlaybackWallpaperModel,
  DesktopPlaybackWallpaperPreferencesUpdate,
} from "@shared/contract";

import { runtime } from "@/lib/runtime";
import type { DesktopPlaybackWallpaperControllerState } from "@/types/desktop/playbackWallpaper";

export function useDesktopPlaybackWallpaperController(): DesktopPlaybackWallpaperControllerState {
  const [model, setModel] = useState<DesktopPlaybackWallpaperModel | null>(null);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    let disposed = false;
    const unsubscribe = runtime.desktopPlaybackWallpaper.onModelChanged((nextModel) => {
      if (!disposed) setModel(nextModel);
    });
    void runtime.desktopPlaybackWallpaper.getModel().then((nextModel) => {
      if (!disposed) setModel(nextModel);
    });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);

  const configure = useCallback(async (update: DesktopPlaybackWallpaperPreferencesUpdate) => {
    setIsPending(true);
    try {
      const nextModel = await runtime.desktopPlaybackWallpaper.configure(update);
      setModel(nextModel);
      return nextModel;
    } finally {
      setIsPending(false);
    }
  }, []);

  const retry = useCallback(async () => {
    setIsPending(true);
    try {
      const nextModel = await runtime.desktopPlaybackWallpaper.retry();
      setModel(nextModel);
      return nextModel;
    } finally {
      setIsPending(false);
    }
  }, []);

  return {
    closeController: () => runtime.desktopPlaybackWallpaper.closeController(),
    configure,
    isControllerOpen: () => runtime.desktopPlaybackWallpaper.isControllerOpen(),
    isPending,
    model,
    retry,
    setLayout: (layout) => runtime.desktopPlaybackWallpaper.setControllerLayout(layout),
    showController: async () => {
      const result = await runtime.desktopPlaybackWallpaper.showController();
      return result.opened;
    },
    toggleController: () => runtime.desktopPlaybackWallpaper.toggleController(),
  };
}
