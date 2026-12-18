import { motionValue } from "framer-motion";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import classic from "@/components/lyrics/folia/src/components/visualizer/classic/Visualizer";
import partita from "@/components/lyrics/folia/src/components/visualizer/partita/VisualizerPartita";
import still from "@/components/lyrics/folia/src/components/visualizer/still/VisualizerStill";
import tilt from "@/components/lyrics/folia/src/components/visualizer/tilt/VisualizerTilt";
import { FoliaPresentationSurface } from "@/components/lyrics/stage/FoliaPresentationSurface";
import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import type { FoliaPresentationSurfaceProps } from "@/types/lyrics/folia/stage";
import { useLyricStageStore } from "@/store/module/lyrics";

// The node renderer has no canvas. Use Tilt's own estimated widths.
vi.mock("@chenglou/pretext", () => ({
  prepareWithSegments: vi.fn(),
  layoutWithLines: () => ({ lines: [] }),
}));
vi.mock("@/hooks/lyrics/useSongChorus", () => ({ useSongChorus: () => ({}) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/lyrics/folia/src/components/visualizer/registry", () => ({
  getVisualizerRegistryEntry: (mode: keyof typeof modes) => ({
    render: (props: VisualizerSharedProps) => createElement(modes[mode], props),
  }),
}));

const modes = { classic, partita, still, tilt };

function stage(mode: keyof typeof modes): FoliaPresentationSurfaceProps {
  const energy = motionValue(0);
  const theme = {
    name: "test",
    backgroundColor: "#000000",
    primaryColor: "#ffffff",
    secondaryColor: "#999999",
    accentColor: "#3377ff",
    fontStyle: "sans",
    animationIntensity: "normal",
  } as const;
  return {
    appearance: {
      assets: {
        clearMonetBackgroundImage: vi.fn(),
        clearMonetPortraitImage: vi.fn(),
        isLoadingMonetBackgroundImage: false,
        isLoadingMonetPortraitImage: false,
        lyricsCustomFont: null,
        monetBackgroundImage: null,
        monetPortraitImage: null,
        uploadLyricsFont: vi.fn(),
        uploadMonetBackgroundImage: vi.fn(),
        uploadMonetPortraitImage: vi.fn(),
      },
      isDaylight: false,
      settings: { ...useLyricStageStore.getState(), mode },
      subtitleTheme: theme,
      theme,
    },
    bridge: {
      audioBands: { bass: energy, lowMid: energy, mid: energy, vocal: energy, treble: energy },
      audioPower: energy,
      currentLineIndex: -1,
      currentTime: motionValue(27),
      durationSeconds: 145,
      isPlaying: false,
      lines: [],
      lyricCurrentTime: motionValue(26),
      lyrics: null,
    },
    layers: { background: false, lyrics: true },
    track: { id: 1, title: "晴云", artistNames: [], durationMs: 145000 },
  };
}

function render(props: FoliaPresentationSurfaceProps) {
  return renderToStaticMarkup(createElement(FoliaPresentationSurface, props));
}

const testedModes = ["classic", "partita", "still", "tilt"] as const;

it.each(testedModes)("renders the title as lyrics in %s", (mode) => {
  const props = stage(mode);
  const html = render(props);
  expect(html).toMatch(/晴.*云/u);
  expect(html).not.toContain("folia.ui.waitingForMusic");
  expect(props.bridge.lines).toEqual([]);
});

it("renders a confirmed instrumental without turning the title into source lyrics", () => {
  const props = stage("still");
  props.bridge.lyrics = { lines: [], isWordByWord: false };
  props.bridge.isPlaying = true;
  expect(render(props)).toContain("晴云");
  expect(props.bridge.lyrics.lines).toEqual([]);
});

it("keeps lyric gaps clear and only waits when no track is selected", () => {
  const props = stage("classic");
  props.bridge.lines = [{ fullText: "下一句", words: [], startTime: 30, endTime: 32 }];
  const html = render(props);
  expect(html).not.toContain("晴");
  expect(html).not.toContain("folia.ui.waitingForMusic");
  expect(render({ ...stage("classic"), track: null })).toContain("folia.ui.waitingForMusic");
});
