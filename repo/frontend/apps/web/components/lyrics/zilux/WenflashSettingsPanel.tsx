"use client";

import React from "react";
import type { TranslationKey } from "@/lib/i18n";
import type { VisualizerSettingsPanelProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import { colorWithAlpha } from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import {
  Group,
  PanelFrame,
  percent,
  Row,
  Segmented,
  SliderRow,
  times,
  ToggleRow,
  type SettingsGroupDef,
} from "@/components/lyrics/folia/src/components/visualizer/panelRows";
import {
  DEFAULT_WENFLASH_TUNING,
  WENFLASH_ARRANGEMENTS,
  WENFLASH_BACKDROP_MODES,
  WENFLASH_ENTRY_STYLES,
  WENFLASH_GRAPHIC_SHAPES,
  WENFLASH_LINE_DIRECTIONS,
  WENFLASH_LINE_DIRECTION_MODES,
  WENFLASH_LINE_PLACEMENTS,
  WENFLASH_ORDERS,
  WENFLASH_TEXT_COLOR_MODES,
} from "@/lib/lyrics/zilux/wenflash/wenflashConfig";
import type {
  WenflashArrangement,
  WenflashBackdropMode,
  WenflashEntryStyle,
  WenflashGraphicShape,
  WenflashLineDirection,
  WenflashLineDirectionMode,
  WenflashLinePlacement,
  WenflashLyrics,
  WenflashOrder,
  WenflashTextColorMode,
  WenflashTuning,
} from "@/types/lyrics/zilux/wenflash";

export const WENFLASH_ARRANGEMENT_LABEL_KEYS: Record<WenflashArrangement, TranslationKey> = {
  horizontal: "folia.options.wenflashArrangementHorizontal",
  vertical: "folia.options.wenflashArrangementVertical",
  mixed: "folia.options.wenflashArrangementMixed",
  graphic: "folia.options.wenflashArrangementGraphic",
};

export const WENFLASH_TEXT_COLOR_LABEL_KEYS: Record<WenflashTextColorMode, TranslationKey> = {
  cover: "folia.options.wenflashTextCover",
  custom: "folia.options.wenflashTextCustom",
  complement: "folia.options.wenflashTextComplement",
  invert: "folia.options.wenflashTextInvert",
};

const WENFLASH_BACKDROP_LABEL_KEYS: Record<WenflashBackdropMode, TranslationKey> = {
  cover: "folia.options.wenflashBackdropCover",
  custom: "folia.options.wenflashBackdropCustom",
  black: "folia.options.wenflashBackdropBlack",
  white: "folia.options.wenflashBackdropWhite",
};

const WENFLASH_LYRICS_MODES: readonly WenflashLyrics[] = ["whole", "split", "mixed"];
const WENFLASH_LYRICS_LABEL_KEYS: Record<WenflashLyrics, TranslationKey> = {
  whole: "folia.options.wenflashLyricsWhole",
  split: "folia.options.wenflashLyricsSplit",
  mixed: "folia.options.wenflashLyricsMixed",
};

const WENFLASH_ORDER_LABEL_KEYS: Record<WenflashOrder, TranslationKey> = {
  time: "folia.options.wenflashOrderTime",
  random: "folia.options.wenflashOrderRandom",
  "all-random": "folia.options.wenflashOrderAllRandom",
};

const WENFLASH_SHAPE_LABEL_KEYS: Record<WenflashGraphicShape, TranslationKey> = {
  ring: "folia.options.wenflashShapeRing",
  wave: "folia.options.wenflashShapeWave",
  burst: "folia.options.wenflashShapeBurst",
};

const WENFLASH_PLACEMENT_LABEL_KEYS: Record<WenflashLinePlacement, TranslationKey> = {
  follow: "folia.options.wenflashPlacementFollow",
  direction: "folia.options.wenflashPlacementDirection",
  random: "folia.options.wenflashPlacementRandom",
};

const WENFLASH_DIRECTION_LABEL_KEYS: Record<WenflashLineDirection, TranslationKey> = {
  south: "folia.options.wenflashDirSouth",
  southeast: "folia.options.wenflashDirSoutheast",
  east: "folia.options.wenflashDirEast",
  northeast: "folia.options.wenflashDirNortheast",
  north: "folia.options.wenflashDirNorth",
  northwest: "folia.options.wenflashDirNorthwest",
  west: "folia.options.wenflashDirWest",
  southwest: "folia.options.wenflashDirSouthwest",
};

const WENFLASH_DIRECTION_MODE_LABEL_KEYS: Record<WenflashLineDirectionMode, TranslationKey> = {
  fixed: "folia.options.wenflashDirModeFixed",
  rotate: "folia.options.wenflashDirModeRotate",
  random: "folia.options.wenflashDirModeRandom",
};

const WENFLASH_ENTRY_LABEL_KEYS: Record<WenflashEntryStyle, TranslationKey> = {
  wenflash: "folia.options.wenflashEntryWenflash",
  overlap: "folia.options.wenflashEntryOverlap",
  both: "folia.options.wenflashEntryBoth",
};

const LOOK_GROUP: SettingsGroupDef = {
  id: "vis-wenflash-look",
  titleKey: "folia.options.wenflashGroupLook",
};
const LAYOUT_GROUP: SettingsGroupDef = {
  id: "vis-wenflash-layout",
  titleKey: "folia.options.wenflashGroupLayout",
};
const FLASH_GROUP: SettingsGroupDef = {
  id: "vis-wenflash-flash",
  titleKey: "folia.options.wenflashGroupFlash",
};
const DECOR_GROUP: SettingsGroupDef = {
  id: "vis-wenflash-decor",
  titleKey: "folia.options.wenflashGroupDecor",
};
const CAMERA_GROUP: SettingsGroupDef = {
  id: "vis-wenflash-camera",
  titleKey: "folia.options.wenflashGroupCamera",
};

const wholePercent = (value: number) => `${Math.round(value)}%`;
const seconds = (value: number) => `${value.toFixed(2)}s`;
const degrees = (value: number) => `${Math.round(value)}°`;
const countUnit = (value: number) => `${Math.round(value)}`;
const pxUnit = (value: number) => `${Math.round(value)}px`;
const fpsUnit = (value: number) => (value <= 0 ? "60+" : `${Math.round(value)} fps`);

const WenflashSettingsPanel: React.FC<VisualizerSettingsPanelProps> = ({
  t,
  isDaylight,
  theme,
  controlCardBg,
  rangeInputClass,
  wenflashTuning,
  onWenflashTuningChange,
  onSliderPointerDown,
  onSliderCommit,
}) => {
  const resolved = wenflashTuning ?? DEFAULT_WENFLASH_TUNING;
  const onChange = (patch: Partial<WenflashTuning>) => onWenflashTuningChange?.(patch);
  const drag = { onDragStart: onSliderPointerDown, onDragEnd: onSliderCommit };

  const lyricsMode: WenflashLyrics = resolved.mixedLyrics
    ? "mixed"
    : resolved.splitLyrics
      ? "split"
      : "whole";

  return (
    <PanelFrame
      title={t("folia.ui.visualizerWenflash")}
      t={t}
      isDaylight={isDaylight}
      theme={theme}
      controlCardBg={controlCardBg}
      rangeInputClass={rangeInputClass}
    >
      <Group def={LOOK_GROUP}>
        <Row label={t("folia.options.wenflashBackdropMode")}>
          <Segmented
            value={resolved.backdropMode}
            options={WENFLASH_BACKDROP_MODES.map((mode) => ({
              value: mode,
              label: t(WENFLASH_BACKDROP_LABEL_KEYS[mode]),
            }))}
            onChange={(backdropMode) => onChange({ backdropMode })}
          />
        </Row>
        {resolved.backdropMode === "custom" ? (
          <Row label={t("folia.options.wenflashBackdropColor")} sub>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={resolved.backdropColor}
                onChange={(event) => onChange({ backdropColor: event.target.value })}
                className="h-8 w-12 cursor-pointer rounded-lg border bg-transparent p-0.5"
                style={{
                  borderColor: colorWithAlpha(theme.secondaryColor, isDaylight ? 0.24 : 0.2),
                }}
              />
              <span
                className="font-mono text-xs opacity-75"
                style={{ color: "var(--text-secondary)" }}
              >
                {resolved.backdropColor}
              </span>
            </div>
          </Row>
        ) : null}
        <Row label={t("folia.options.wenflashTextColorMode")}>
          <Segmented
            value={resolved.textColorMode}
            options={WENFLASH_TEXT_COLOR_MODES.map((mode) => ({
              value: mode,
              label: t(WENFLASH_TEXT_COLOR_LABEL_KEYS[mode]),
            }))}
            onChange={(textColorMode) => onChange({ textColorMode })}
          />
        </Row>
        {resolved.textColorMode === "custom" ? (
          <Row label={t("folia.options.wenflashTextColor")} sub>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={resolved.textColor}
                onChange={(event) => onChange({ textColor: event.target.value })}
                className="h-8 w-12 cursor-pointer rounded-lg border bg-transparent p-0.5"
                style={{
                  borderColor: colorWithAlpha(theme.secondaryColor, isDaylight ? 0.24 : 0.2),
                }}
              />
              <span
                className="font-mono text-xs opacity-75"
                style={{ color: "var(--text-secondary)" }}
              >
                {resolved.textColor}
              </span>
            </div>
          </Row>
        ) : null}
        {resolved.textColorMode === "invert" ? (
          <ToggleRow
            label={t("folia.options.wenflashInvertFlash")}
            checked={resolved.invertFlash}
            sub
            onChange={(invertFlash) => onChange({ invertFlash })}
          />
        ) : (
          <SliderRow
            {...drag}
            label={t("folia.options.wenflashTextColorChance")}
            value={resolved.textColorChance}
            min={0}
            max={100}
            step={1}
            format={wholePercent}
            onChange={(textColorChance) => onChange({ textColorChance })}
          />
        )}
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashGlowStrength")}
          value={resolved.glowStrength}
          min={0}
          max={200}
          step={2}
          format={wholePercent}
          onChange={(glowStrength) => onChange({ glowStrength })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashGlowRadius")}
          value={resolved.glowRadius}
          min={20}
          max={300}
          step={5}
          format={wholePercent}
          onChange={(glowRadius) => onChange({ glowRadius })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashGlowChance")}
          value={resolved.glowChance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(glowChance) => onChange({ glowChance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashGrain")}
          value={resolved.grain}
          min={0}
          max={1}
          step={0.05}
          format={percent}
          onChange={(grain) => onChange({ grain })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashVignette")}
          value={resolved.vignette}
          min={0}
          max={2}
          step={0.05}
          format={percent}
          onChange={(vignette) => onChange({ vignette })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashLensDistortion")}
          value={resolved.lensDistortion}
          min={0}
          max={2}
          step={0.05}
          format={times}
          onChange={(lensDistortion) => onChange({ lensDistortion })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashRgbShift")}
          value={resolved.rgbShift}
          min={0}
          max={1}
          step={0.05}
          format={percent}
          onChange={(rgbShift) => onChange({ rgbShift })}
        />
      </Group>

      <Group def={LAYOUT_GROUP}>
        <Row label={t("folia.options.wenflashLyricsLayout")}>
          <Segmented
            value={lyricsMode}
            options={WENFLASH_LYRICS_MODES.map((mode) => ({
              value: mode,
              label: t(WENFLASH_LYRICS_LABEL_KEYS[mode]),
            }))}
            onChange={(mode) =>
              onChange({
                mixedLyrics: mode === "mixed",
                splitLyrics: mode !== "whole",
              })
            }
          />
        </Row>
        {lyricsMode !== "whole" ? (
          <SliderRow
            {...drag}
            label={t("folia.options.wenflashPhraseSize")}
            value={resolved.phraseSize}
            min={1}
            max={8}
            step={1}
            format={countUnit}
            sub
            onChange={(phraseSize) => onChange({ phraseSize })}
          />
        ) : null}
        <Row label={t("folia.options.wenflashOrder")}>
          <Segmented
            value={resolved.order}
            options={WENFLASH_ORDERS.map((order) => ({
              value: order,
              label: t(WENFLASH_ORDER_LABEL_KEYS[order]),
            }))}
            onChange={(order) => onChange({ order })}
          />
        </Row>
        <Row label={t("folia.options.wenflashArrangement")}>
          <Segmented
            value={resolved.arrangement}
            options={WENFLASH_ARRANGEMENTS.map((arrangement) => ({
              value: arrangement,
              label: t(WENFLASH_ARRANGEMENT_LABEL_KEYS[arrangement]),
            }))}
            onChange={(arrangement) => onChange({ arrangement })}
          />
        </Row>
        {resolved.arrangement === "graphic" ? (
          <Row label={t("folia.options.wenflashGraphicShape")} sub>
            <Segmented
              value={resolved.graphicShape}
              options={WENFLASH_GRAPHIC_SHAPES.map((shape) => ({
                value: shape,
                label: t(WENFLASH_SHAPE_LABEL_KEYS[shape]),
              }))}
              onChange={(graphicShape) => onChange({ graphicShape })}
            />
          </Row>
        ) : (
          <>
            <Row label={t("folia.options.wenflashLinePlacement")}>
              <Segmented
                value={resolved.linePlacement}
                options={WENFLASH_LINE_PLACEMENTS.map((placement) => ({
                  value: placement,
                  label: t(WENFLASH_PLACEMENT_LABEL_KEYS[placement]),
                }))}
                onChange={(linePlacement) => onChange({ linePlacement })}
              />
            </Row>
            {resolved.linePlacement === "direction" ? (
              <>
                <Row label={t("folia.options.wenflashLineDirection")} sub>
                  <Segmented
                    value={resolved.lineDirection}
                    options={WENFLASH_LINE_DIRECTIONS.map((dir) => ({
                      value: dir,
                      label: t(WENFLASH_DIRECTION_LABEL_KEYS[dir]),
                    }))}
                    onChange={(lineDirection) => onChange({ lineDirection })}
                  />
                </Row>
                <Row label={t("folia.options.wenflashLineDirectionMode")} sub>
                  <Segmented
                    value={resolved.lineDirectionMode}
                    options={WENFLASH_LINE_DIRECTION_MODES.map((mode) => ({
                      value: mode,
                      label: t(WENFLASH_DIRECTION_MODE_LABEL_KEYS[mode]),
                    }))}
                    onChange={(lineDirectionMode) => onChange({ lineDirectionMode })}
                  />
                </Row>
              </>
            ) : null}
          </>
        )}
      </Group>

      <Group def={FLASH_GROUP}>
        <Row label={t("folia.options.wenflashEntryStyle")}>
          <Segmented
            value={resolved.entryStyle}
            options={WENFLASH_ENTRY_STYLES.map((entryStyle) => ({
              value: entryStyle,
              label: t(WENFLASH_ENTRY_LABEL_KEYS[entryStyle]),
            }))}
            onChange={(entryStyle) => onChange({ entryStyle })}
          />
        </Row>
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashChance")}
          value={resolved.chance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(chance) => onChange({ chance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashFlashCount")}
          value={resolved.flashCount}
          min={1}
          max={8}
          step={1}
          format={countUnit}
          onChange={(flashCount) => onChange({ flashCount })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashFlashWindow")}
          value={resolved.flashWindow}
          min={0.1}
          max={1.2}
          step={0.02}
          format={seconds}
          onChange={(flashWindow) => onChange({ flashWindow })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashSolidChance")}
          value={resolved.solidChance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(solidChance) => onChange({ solidChance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashOutlineChance")}
          value={resolved.outlineChance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(outlineChance) => onChange({ outlineChance })}
        />
        <ToggleRow
          label={t("folia.options.wenflashHollowLinger")}
          checked={resolved.hollowLinger}
          onChange={(hollowLinger) => onChange({ hollowLinger })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashLineBlockChance")}
          value={resolved.lineBlockChance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(lineBlockChance) => onChange({ lineBlockChance })}
        />
        <ToggleRow
          label={t("folia.options.wenflashStretch")}
          checked={resolved.stretch}
          onChange={(stretch) => onChange({ stretch })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashPostZoomChance")}
          value={resolved.postZoomChance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(postZoomChance) => onChange({ postZoomChance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashExitSeconds")}
          value={resolved.exitSeconds}
          min={0}
          max={5}
          step={0.05}
          format={seconds}
          onChange={(exitSeconds) => onChange({ exitSeconds })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashBlurDelay")}
          value={resolved.blurDelay}
          min={0}
          max={8}
          step={0.1}
          format={seconds}
          onChange={(blurDelay) => onChange({ blurDelay })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashBlurAmount")}
          value={resolved.blurAmount}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(blurAmount) => onChange({ blurAmount })}
        />
      </Group>

      <Group def={DECOR_GROUP}>
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashDecorIntensity")}
          value={resolved.decorIntensity}
          min={0}
          max={100}
          step={2}
          format={wholePercent}
          onChange={(decorIntensity) => onChange({ decorIntensity })}
        />
        <ToggleRow
          label={t("folia.options.wenflashMarquee")}
          checked={resolved.marquee}
          onChange={(marquee) => onChange({ marquee })}
        />
        <ToggleRow
          label={t("folia.options.wenflashBottomLine")}
          checked={resolved.bottomLine}
          onChange={(bottomLine) => onChange({ bottomLine })}
        />
        <ToggleRow
          label={t("folia.options.wenflashKineticDecor")}
          checked={resolved.kineticDecor}
          onChange={(kineticDecor) => onChange({ kineticDecor })}
        />
        <ToggleRow
          label={t("folia.options.wenflashGlyphDecor")}
          checked={resolved.glyphDecor}
          onChange={(glyphDecor) => onChange({ glyphDecor })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashGhostLayers")}
          value={resolved.ghostLayers}
          min={0}
          max={4}
          step={1}
          format={countUnit}
          onChange={(ghostLayers) => onChange({ ghostLayers })}
        />
      </Group>

      <Group def={CAMERA_GROUP}>
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashLetterboxPercent")}
          value={resolved.letterboxPercent}
          min={0}
          max={30}
          step={1}
          format={wholePercent}
          onChange={(letterboxPercent) => onChange({ letterboxPercent })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashLineRotation")}
          value={resolved.lineRotation}
          min={0}
          max={360}
          step={2}
          format={degrees}
          onChange={(lineRotation) => onChange({ lineRotation })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashCameraRotation")}
          value={resolved.cameraRotation}
          min={0}
          max={100}
          step={2}
          format={wholePercent}
          onChange={(cameraRotation) => onChange({ cameraRotation })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashCameraOverlap")}
          value={resolved.cameraOverlap}
          min={0}
          max={2}
          step={0.05}
          format={seconds}
          onChange={(cameraOverlap) => onChange({ cameraOverlap })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashCameraSteps")}
          value={resolved.cameraSteps}
          min={0}
          max={24}
          step={1}
          format={countUnit}
          onChange={(cameraSteps) => onChange({ cameraSteps })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashRenderFps")}
          value={resolved.renderFps}
          min={0}
          max={30}
          step={1}
          format={fpsUnit}
          onChange={(renderFps) => onChange({ renderFps })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashShakeChance")}
          value={resolved.shakeChance}
          min={0}
          max={100}
          step={1}
          format={wholePercent}
          onChange={(shakeChance) => onChange({ shakeChance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.wenflashShakePx")}
          value={resolved.shakePx}
          min={0}
          max={320}
          step={2}
          format={pxUnit}
          onChange={(shakePx) => onChange({ shakePx })}
        />
      </Group>
    </PanelFrame>
  );
};

export default WenflashSettingsPanel;
