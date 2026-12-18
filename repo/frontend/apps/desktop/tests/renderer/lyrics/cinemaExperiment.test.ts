import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("@/store/module/cinemaScene");
  vi.doUnmock("react-i18next");
  vi.unstubAllGlobals();
  vi.resetModules();
});

function stubCinemaStorage(previous?: Record<string, unknown>) {
  const data = new Map<string, string>();
  if (previous) {
    data.set("scopify-cinema-scene", JSON.stringify({ state: previous, version: 0 }));
  }
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    },
  });
}

test("a legacy cinema session cannot opt into the experiment", async () => {
  stubCinemaStorage({ enabled: true, quality: "high", seatId: "R3-4" });
  const { useCinemaSceneStore: store } = await import("@/store/module/cinemaScene");
  expect(store.getState()).toMatchObject({
    experimentEnabled: false,
    enabled: false,
    quality: "high",
    seatId: "R3-4",
  });
  store.getState().updatePreferences({ enabled: true });
  expect(store.getState().enabled).toBe(false);
});

test("opt-in unlocks the control, disabling exits cinema and retains preferences", async () => {
  stubCinemaStorage();
  const { useCinemaSceneStore: store } = await import("@/store/module/cinemaScene");
  const { updatePreferences } = store.getState();
  expect(store.getState().experimentEnabled).toBe(false);
  updatePreferences({ experimentEnabled: true });
  expect(store.getState().enabled).toBe(false);
  updatePreferences({ enabled: true, quality: "low", seatId: "R4-2" });

  vi.resetModules();
  const { useCinemaSceneStore: restored } = await import("@/store/module/cinemaScene");
  expect(restored.getState()).toMatchObject({ experimentEnabled: true, enabled: true });
  restored.getState().updatePreferences({ experimentEnabled: false });
  expect(restored.getState()).toMatchObject({
    experimentEnabled: false,
    enabled: false,
    quality: "low",
    seatId: "R4-2",
  });
  restored.getState().updatePreferences({ experimentEnabled: true });
  expect(restored.getState().enabled).toBe(false);
});

test("the stage panel only shows the Cinema switch after opt-in", async () => {
  const preferences = { experimentEnabled: false, enabled: false };
  vi.doMock("@/store/module/cinemaScene", () => ({ useCinemaSceneStore: () => preferences }));
  vi.doMock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
  const { CinemaSceneSettings } = await import("@/components/lyrics/scenes/CinemaSceneSettings");
  const render = () => renderToStaticMarkup(createElement(CinemaSceneSettings));
  expect(render()).toBe("");
  preferences.experimentEnabled = true;
  const panel = render();
  expect(panel).toContain("folia.scene.cinema");
  expect(panel).toContain('aria-checked="false"');
  expect(panel).not.toContain("folia.scene.quality");
});
