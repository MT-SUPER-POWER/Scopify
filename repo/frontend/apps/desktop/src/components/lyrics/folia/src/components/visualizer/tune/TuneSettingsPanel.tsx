import React, { useLayoutEffect, useRef } from "react";
import { DEFAULT_TUNE_TUNING } from "@/lib/lyrics/tuneTuning";
import {
  TUNE_CHARACTERS,
  TUNE_SCENE_CHOICES,
  type TuneCharacter,
  type TuneSceneChoice,
} from "@/types/lyrics/folia/tune";
import type { VisualizerSettingsPanelProps } from "../definition";
import {
  Group,
  PanelFrame,
  PictureGrid,
  Row,
  Segmented,
  ToggleRow,
  type SettingsGroupDef,
} from "../panelRows";
import { paintActor } from "./actor";
import { REST } from "./mood";

// Each tile shows the resting pose cut from the 48 × 48 actor sheet, without a Pixi instance per tile. The crops
// share the tile's 16 : 10 shape: one for the small original, one fitting every persona with its ears and halo.
const CROPS = { original: [12, 24, 24, 15], persona: [4, 14, 40, 25] } as const;
const FONT_URL = "https://github.com/TakWolf/fusion-pixel-font";
const SCENE_GROUP: SettingsGroupDef = {
  id: "vis-tune-scene",
  titleKey: "folia.options.tuneScene",
};
const CHARACTER_GROUP: SettingsGroupDef = {
  id: "vis-tune-character",
  titleKey: "folia.options.tuneCharacter",
};

const SCENE_LABEL_KEYS = {
  auto: "folia.options.tuneScene_auto",
  flight: "folia.options.tuneScene_flight",
  hills: "folia.options.tuneScene_hills",
  room: "folia.options.tuneScene_room",
  snow: "folia.options.tuneScene_snow",
} as const;

const CHARACTER_LABEL_KEYS = {
  original: "folia.options.tuneName_original",
  chatgpt: "folia.options.tuneName_chatgpt",
  claude: "folia.options.tuneName_claude",
  deepseek: "folia.options.tuneName_deepseek",
  gemini: "folia.options.tuneName_gemini",
  folia: "folia.options.tuneName_folia",
  kimi: "folia.options.tuneName_kimi",
  glm: "folia.options.tuneName_glm",
} as const;

function Portrait({ character }: { character: TuneCharacter }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [x, y, w, h] = CROPS[character === "original" ? "original" : "persona"];
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const sheet = document.createElement("canvas");
    sheet.width = 48;
    sheet.height = 48;
    const art = sheet.getContext("2d");
    if (!art) return;
    paintActor(
      art,
      {
        act: "look",
        t: 1,
        time: 0,
        dir: 0,
        gait: 0,
        scene: 1,
        world: 0,
        x: 0,
        y: 0,
        cam: 0,
        left: 0,
        spot: 0,
        pose: REST,
        trick: null,
      },
      0.5,
      character,
    );
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(sheet, x, y, w, h, 0, 0, ctx.canvas.width, ctx.canvas.height);
  }, [character, x, y, w, h]);
  return (
    <canvas
      ref={canvas}
      width={160}
      height={100}
      className="absolute inset-0 m-auto h-full w-full object-contain [image-rendering:pixelated]"
    />
  );
}

export default function TuneSettingsPanel({
  t,
  isDaylight,
  theme,
  controlCardBg,
  rangeInputClass,
  tuneTuning = DEFAULT_TUNE_TUNING,
  onTuneTuningChange,
}: VisualizerSettingsPanelProps) {
  const picture = React.useCallback(
    (character: TuneCharacter) => <Portrait character={character} />,
    [],
  );
  return (
    <PanelFrame
      title={t("folia.ui.visualizerTune")}
      t={t}
      isDaylight={isDaylight}
      theme={theme}
      controlCardBg={controlCardBg}
      rangeInputClass={rangeInputClass}
    >
      <Group def={SCENE_GROUP}>
        <Row label={t("folia.options.tuneScene")} note={t("folia.options.tuneSceneHint")}>
          <Segmented<TuneSceneChoice>
            value={tuneTuning.scene}
            options={TUNE_SCENE_CHOICES.map((value) => ({
              value,
              label: t(SCENE_LABEL_KEYS[value]),
            }))}
            onChange={(scene) => onTuneTuningChange?.({ scene })}
          />
        </Row>
        <ToggleRow
          label={t("folia.options.tuneKeywordColors")}
          note={t("folia.options.tuneKeywordColorsHint")}
          checked={tuneTuning.keywordColors}
          onChange={(keywordColors) => onTuneTuningChange?.({ keywordColors })}
        />
      </Group>
      <Group
        def={CHARACTER_GROUP}
        foot={
          <>
            {t("folia.options.tuneFontCredit")}{" "}
            <a
              href={FONT_URL}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 opacity-80 transition-opacity hover:opacity-100"
            >
              {t("folia.options.tuneFontCreditLink")}
            </a>
          </>
        }
      >
        <Row
          below={
            <PictureGrid<TuneCharacter>
              className="-mx-4"
              value={tuneTuning.character}
              label={t("folia.options.tuneCharacter")}
              columns={4}
              options={TUNE_CHARACTERS.map((value) => ({
                value,
                label: t(CHARACTER_LABEL_KEYS[value]),
              }))}
              picture={picture}
              onChange={(character) => onTuneTuningChange?.({ character })}
            />
          }
        />
      </Group>
    </PanelFrame>
  );
}
