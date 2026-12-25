import { describe, expect, test } from "vitest";

import { createDesktopPlaybackWallpaperService } from "../electron/main/service/desktop/wallpaper/service";
import type { DesktopPlaybackWallpaperDriver } from "../types/service/desktop/wallpaper/service";
import { DEFAULT_DESKTOP_PLAYBACK_WALLPAPER_PREFERENCES } from "@shared/contract";
import type { DesktopPlaybackWallpaperPreferences } from "@shared/contract";

function createHarness() {
  const order: string[] = [];
  let release: (() => void) | null = null;
  const driver: DesktopPlaybackWallpaperDriver = {
    reconcile: (preferences) =>
      new Promise((resolve) => {
        order.push(`reconcile:${preferences.enabled ? "on" : "off"}`);
        release = () => {
          order.push("reconciled");
          resolve(preferences.enabled ? { displayId: "1", state: "running" } : null);
        };
      }),
  };
  let saved: DesktopPlaybackWallpaperPreferences = {
    ...DEFAULT_DESKTOP_PLAYBACK_WALLPAPER_PREFERENCES,
    layers: { ...DEFAULT_DESKTOP_PLAYBACK_WALLPAPER_PREFERENCES.layers },
  };
  const service = createDesktopPlaybackWallpaperService({
    driver,
    preferences: {
      load: () => saved,
      save: (next) => {
        saved = next;
      },
    },
  });
  service.subscribe((model) => order.push(`notify:${model.preferences.enabled ? "on" : "off"}`));
  order.length = 0;
  return { order, release: () => release?.(), service };
}

describe("desktop playback wallpaper service notification order", () => {
  test("entering wallpaper notifies the renderer before the driver settles", async () => {
    const { order, release, service } = createHarness();

    const entering = service.configure({ enabled: true });
    expect(order.slice(0, 2)).toEqual(["notify:on", "reconcile:on"]);

    release();
    await entering;
    expect(order.indexOf("notify:on")).toBeLessThan(order.indexOf("reconciled"));
  });

  test("leaving wallpaper waits for the window to be restored before notifying", async () => {
    const { order, release, service } = createHarness();
    const entering = service.configure({ enabled: true });
    release();
    await entering;
    order.length = 0;

    const leaving = service.configure({ enabled: false });
    expect(order).toEqual(["reconcile:off"]);

    release();
    await leaving;
    expect(order).toEqual(["reconcile:off", "reconciled", "notify:off"]);
  });
});
