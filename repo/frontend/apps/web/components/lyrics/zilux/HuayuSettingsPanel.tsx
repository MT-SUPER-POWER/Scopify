"use client";

import React, { useRef } from "react";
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
  DEFAULT_HUAYU_TUNING,
  HUAYU_AVATAR_SHAPES,
  HUAYU_BACKDROPS,
  HUAYU_ENTERS,
  HUAYU_EXITS,
  HUAYU_SHAPES,
  HUAYU_SIDE_MODES,
  HUAYU_STYLES,
} from "@/lib/lyrics/zilux/huayuTuning";
import type {
  HuayuAvatarShape,
  HuayuBackdrop,
  HuayuBubbleStyle,
  HuayuEnter,
  HuayuExit,
  HuayuShape,
  HuayuSideMode,
  HuayuTuning,
} from "@/types/lyrics/zilux/huayu";

export const HUAYU_STYLE_LABEL_KEYS: Record<HuayuBubbleStyle, TranslationKey> = {
  auto: "folia.options.huayuStyleAuto",
  jelly: "folia.options.huayuStyleJelly",
  cream: "folia.options.huayuStyleCream",
  ink: "folia.options.huayuStyleInk",
};

const HUAYU_BACKDROP_LABEL_KEYS: Record<HuayuBackdrop, TranslationKey> = {
  cover: "folia.options.huayuBgCover",
  off: "folia.options.huayuBgOff",
};

const HUAYU_SIDE_LABEL_KEYS: Record<HuayuSideMode, TranslationKey> = {
  random: "folia.options.huayuSideRandom",
  alternate: "folia.options.huayuSideAlternate",
  left: "folia.options.huayuSideLeft",
  right: "folia.options.huayuSideRight",
};

const HUAYU_ENTER_LABEL_KEYS: Record<HuayuEnter, TranslationKey> = {
  auto: "folia.options.huayuEnterAuto",
  hop: "folia.options.huayuEnterHop",
  stretch: "folia.options.huayuEnterStretch",
  swing: "folia.options.huayuEnterSwing",
};

const HUAYU_EXIT_LABEL_KEYS: Record<HuayuExit, TranslationKey> = {
  gentle: "folia.options.huayuExitGentle",
  snappy: "folia.options.huayuExitSnappy",
};

const HUAYU_AVATAR_SHAPE_LABEL_KEYS: Record<HuayuAvatarShape, TranslationKey> = {
  circle: "folia.options.huayuAvatarCircle",
  squircle: "folia.options.huayuAvatarSquircle",
};

const HUAYU_SHAPE_LABEL_KEYS: Record<HuayuShape, TranslationKey> = {
  bubble: "folia.options.huayuShapeBubble",
  pill: "folia.options.huayuShapePill",
  card: "folia.options.huayuShapeCard",
  underline: "folia.options.huayuShapeUnderline",
  rail: "folia.options.huayuShapeRail",
  elbow: "folia.options.huayuShapeElbow",
  orbit: "folia.options.huayuShapeOrbit",
  route: "folia.options.huayuShapeRoute",
  brackets: "folia.options.huayuShapeBrackets",
  wave: "folia.options.huayuShapeWave",
  ticket: "folia.options.huayuShapeTicket",
  receipt: "folia.options.huayuShapeReceipt",
  ribbon: "folia.options.huayuShapeRibbon",
  tab: "folia.options.huayuShapeTab",
  stack: "folia.options.huayuShapeStack",
  circuit: "folia.options.huayuShapeCircuit",
  comet: "folia.options.huayuShapeComet",
  needle: "folia.options.huayuShapeNeedle",
  stitch: "folia.options.huayuShapeStitch",
  staff: "folia.options.huayuShapeStaff",
  ruler: "folia.options.huayuShapeRuler",
  braid: "folia.options.huayuShapeBraid",
  morse: "folia.options.huayuShapeMorse",
  postage: "folia.options.huayuShapePostage",
  bookmark: "folia.options.huayuShapeBookmark",
  film: "folia.options.huayuShapeFilm",
  scroll: "folia.options.huayuShapeScroll",
  cloud: "folia.options.huayuShapeCloud",
  folder: "folia.options.huayuShapeFolder",
  awning: "folia.options.huayuShapeAwning",
};

const LOOK_GROUP: SettingsGroupDef = {
  id: "vis-huayu-look",
  titleKey: "folia.options.huayuGroupLook",
};

const LAYOUT_GROUP: SettingsGroupDef = {
  id: "vis-huayu-layout",
  titleKey: "folia.options.huayuGroupLayout",
};

const AVATAR_GROUP: SettingsGroupDef = {
  id: "vis-huayu-avatar",
  titleKey: "folia.options.huayuGroupAvatar",
};

const MOTION_GROUP: SettingsGroupDef = {
  id: "vis-huayu-motion",
  titleKey: "folia.options.huayuGroupMotion",
};

const countFormat = (value: number) => `${Math.round(value)}`;
const msFormat = (value: number) => `${Math.round(value)}ms`;
const degFormat = (value: number) => `${value.toFixed(1)}°`;
const intPercent = (value: number) => `${Math.round(value)}%`;

async function fileToAvatarDataUrl(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = objectUrl;
    });
    if (!img) return null;
    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const png = canvas.toDataURL("image/png");
    if (png.length <= 450_000) return png;
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const HuayuSettingsPanel: React.FC<VisualizerSettingsPanelProps> = ({
  t,
  isDaylight,
  theme,
  controlCardBg,
  rangeInputClass,
  huayuTuning,
  onHuayuTuningChange,
  onSliderPointerDown,
  onSliderCommit,
}) => {
  const resolved = huayuTuning ?? DEFAULT_HUAYU_TUNING;
  const onChange = (patch: Partial<HuayuTuning>) => onHuayuTuningChange?.(patch);
  const drag = { onDragStart: onSliderPointerDown, onDragEnd: onSliderCommit };
  const leftFileRef = useRef<HTMLInputElement | null>(null);
  const rightFileRef = useRef<HTMLInputElement | null>(null);

  const togglePoolShape = (shape: HuayuShape) => {
    const current = new Set(resolved.shapePool);
    if (current.has(shape)) {
      current.delete(shape);
    } else {
      current.add(shape);
    }
    onChange({ shapePool: HUAYU_SHAPES.filter((id) => current.has(id)) });
  };

  const handleAvatarUpload = async (side: "left" | "right", file: File | undefined) => {
    if (!file) return;
    const dataUrl = await fileToAvatarDataUrl(file);
    if (!dataUrl) return;
    if (side === "left") onChange({ avatarLeftImage: dataUrl });
    else onChange({ avatarRightImage: dataUrl });
  };

  return (
    <PanelFrame
      title={t("folia.ui.visualizerHuayu")}
      t={t}
      isDaylight={isDaylight}
      theme={theme}
      controlCardBg={controlCardBg}
      rangeInputClass={rangeInputClass}
    >
      <Group def={LOOK_GROUP}>
        <Row label={t("folia.options.huayuBgMode")}>
          <Segmented
            value={resolved.bgMode}
            options={HUAYU_BACKDROPS.map((bgMode) => ({
              value: bgMode,
              label: t(HUAYU_BACKDROP_LABEL_KEYS[bgMode]),
            }))}
            onChange={(bgMode) => onChange({ bgMode })}
          />
        </Row>
        <Row label={t("folia.options.huayuBubbleStyle")}>
          <Segmented
            value={resolved.bubbleStyle}
            options={HUAYU_STYLES.map((style) => ({
              value: style,
              label: t(HUAYU_STYLE_LABEL_KEYS[style]),
            }))}
            onChange={(bubbleStyle) => onChange({ bubbleStyle })}
          />
        </Row>
        <ToggleRow
          label={t("folia.options.huayuRandomShapes")}
          checked={resolved.randomShapes}
          onChange={(randomShapes) => onChange({ randomShapes })}
        />
        {resolved.randomShapes ? (
          <>
            <SliderRow
              {...drag}
              sub
              label={t("folia.options.huayuShapeChance")}
              value={resolved.shapeChance}
              min={0}
              max={100}
              step={5}
              format={intPercent}
              onChange={(shapeChance) => onChange({ shapeChance })}
            />
            <Row sub label={t("folia.options.huayuShapePool")}>
              <div className="flex flex-wrap gap-1.5">
                {HUAYU_SHAPES.map((shape) => {
                  const active = resolved.shapePool.includes(shape);
                  return (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => togglePoolShape(shape)}
                      className="rounded-full border px-2.5 py-1 text-xs transition-all"
                      style={{
                        color: theme.primaryColor,
                        borderColor: active
                          ? theme.accentColor
                          : colorWithAlpha(theme.secondaryColor, isDaylight ? 0.18 : 0.14),
                        backgroundColor: active
                          ? colorWithAlpha(theme.accentColor, isDaylight ? 0.1 : 0.18)
                          : colorWithAlpha(theme.backgroundColor, isDaylight ? 0.24 : 0.34),
                      }}
                    >
                      {t(HUAYU_SHAPE_LABEL_KEYS[shape])}
                    </button>
                  );
                })}
              </div>
            </Row>
          </>
        ) : (
          <Row label={t("folia.options.huayuShape")}>
            <div className="flex flex-wrap gap-1.5">
              {HUAYU_SHAPES.map((shape) => {
                const active = resolved.shape === shape;
                return (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => onChange({ shape })}
                    className="rounded-full border px-2.5 py-1 text-xs transition-all"
                    style={{
                      color: theme.primaryColor,
                      borderColor: active
                        ? theme.accentColor
                        : colorWithAlpha(theme.secondaryColor, isDaylight ? 0.18 : 0.14),
                      backgroundColor: active
                        ? colorWithAlpha(theme.accentColor, isDaylight ? 0.1 : 0.18)
                        : colorWithAlpha(theme.backgroundColor, isDaylight ? 0.24 : 0.34),
                    }}
                  >
                    {t(HUAYU_SHAPE_LABEL_KEYS[shape])}
                  </button>
                );
              })}
            </div>
          </Row>
        )}
        <SliderRow
          {...drag}
          label={t("folia.options.huayuBubbleAlpha")}
          value={resolved.bubbleAlpha}
          min={0.25}
          max={1}
          step={0.05}
          format={percent}
          onChange={(bubbleAlpha) => onChange({ bubbleAlpha })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuUnlitOpacity")}
          value={resolved.unlitOpacity}
          min={0.1}
          max={0.75}
          step={0.05}
          format={percent}
          onChange={(unlitOpacity) => onChange({ unlitOpacity })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuGlow")}
          value={resolved.glow}
          min={0}
          max={2}
          step={0.05}
          format={percent}
          onChange={(glow) => onChange({ glow })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuTilt")}
          value={resolved.tilt}
          min={0}
          max={2}
          step={0.05}
          format={times}
          onChange={(tilt) => onChange({ tilt })}
        />
        <ToggleRow
          label={t("folia.options.huayuChatWindow")}
          checked={resolved.chatWindow}
          onChange={(chatWindow) => onChange({ chatWindow })}
        />
        <ToggleRow
          label={t("folia.options.huayuShowTranslation")}
          checked={resolved.showTranslation}
          onChange={(showTranslation) => onChange({ showTranslation })}
        />
        <ToggleRow
          label={t("folia.options.huayuShowTicks")}
          checked={resolved.showTicks}
          onChange={(showTicks) => onChange({ showTicks })}
        />
        <ToggleRow
          label={t("folia.options.huayuShowTime")}
          checked={resolved.showTime}
          onChange={(showTime) => onChange({ showTime })}
        />
      </Group>

      <Group def={LAYOUT_GROUP}>
        <Row label={t("folia.options.huayuSideMode")}>
          <Segmented
            value={resolved.sideMode}
            options={HUAYU_SIDE_MODES.map((sideMode) => ({
              value: sideMode,
              label: t(HUAYU_SIDE_LABEL_KEYS[sideMode]),
            }))}
            onChange={(sideMode) => onChange({ sideMode })}
          />
        </Row>
        <SliderRow
          {...drag}
          label={t("folia.options.huayuFontScale")}
          value={resolved.fontScale}
          min={0.7}
          max={1.7}
          step={0.05}
          format={times}
          onChange={(fontScale) => onChange({ fontScale })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuVisibleCount")}
          value={resolved.visibleCount}
          min={3}
          max={14}
          step={1}
          format={countFormat}
          onChange={(visibleCount) => onChange({ visibleCount })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuBaseRatio")}
          value={resolved.baseRatio}
          min={0.45}
          max={0.92}
          step={0.01}
          format={percent}
          onChange={(baseRatio) => onChange({ baseRatio })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuWidthRatio")}
          value={resolved.widthRatio}
          min={0.3}
          max={0.82}
          step={0.02}
          format={percent}
          onChange={(widthRatio) => onChange({ widthRatio })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuRadius")}
          value={resolved.radius}
          min={0.15}
          max={1.3}
          step={0.05}
          format={times}
          onChange={(radius) => onChange({ radius })}
        />
        <ToggleRow
          label={t("folia.options.huayuSplitWords")}
          checked={resolved.splitWords}
          onChange={(splitWords) => onChange({ splitWords })}
        />
        <SliderRow
          {...drag}
          sub
          disabled={!resolved.splitWords}
          label={t("folia.options.huayuSplitChars")}
          value={resolved.splitChars}
          min={4}
          max={20}
          step={1}
          format={countFormat}
          onChange={(splitChars) => onChange({ splitChars })}
        />
        <SliderRow
          {...drag}
          sub
          disabled={!resolved.splitWords}
          label={t("folia.options.huayuSplitChance")}
          value={resolved.splitChance}
          min={0}
          max={1}
          step={0.05}
          format={percent}
          onChange={(splitChance) => onChange({ splitChance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuQuoteChance")}
          value={resolved.quoteChance}
          min={0}
          max={1}
          step={0.02}
          format={percent}
          onChange={(quoteChance) => onChange({ quoteChance })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuRevokeChance")}
          value={resolved.revokeChance}
          min={0}
          max={1}
          step={0.02}
          format={percent}
          onChange={(revokeChance) => onChange({ revokeChance })}
        />
      </Group>

      <Group def={AVATAR_GROUP}>
        <ToggleRow
          label={t("folia.options.huayuShowAvatar")}
          checked={resolved.showAvatar}
          onChange={(showAvatar) => onChange({ showAvatar })}
        />
        <Row label={t("folia.options.huayuAvatarShape")} disabled={!resolved.showAvatar}>
          <Segmented
            value={resolved.avatarShape}
            options={HUAYU_AVATAR_SHAPES.map((avatarShape) => ({
              value: avatarShape,
              label: t(HUAYU_AVATAR_SHAPE_LABEL_KEYS[avatarShape]),
            }))}
            onChange={(avatarShape) => onChange({ avatarShape })}
          />
        </Row>
        <Row label={t("folia.options.huayuAvatarLeft")} disabled={!resolved.showAvatar}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={2}
              value={resolved.avatarLeftText}
              onChange={(event) =>
                onChange({
                  avatarLeftText:
                    Array.from(event.target.value.trim()).slice(0, 2).join("") || "话",
                })
              }
              className="w-16 rounded-full border px-3 py-1.5 text-center text-sm outline-none"
              style={{
                color: theme.primaryColor,
                borderColor: colorWithAlpha(theme.secondaryColor, 0.22),
                backgroundColor: colorWithAlpha(theme.backgroundColor, 0.28),
              }}
            />
            <button
              type="button"
              onClick={() => leftFileRef.current?.click()}
              className="rounded-full border px-3 py-1.5 text-xs transition-opacity hover:opacity-100"
              style={{
                color: theme.primaryColor,
                borderColor: colorWithAlpha(theme.secondaryColor, 0.22),
                backgroundColor: colorWithAlpha(theme.backgroundColor, 0.24),
              }}
            >
              {t("folia.options.huayuAvatarUpload")}
            </button>
            {resolved.avatarLeftImage ? (
              <button
                type="button"
                onClick={() => onChange({ avatarLeftImage: "" })}
                className="rounded-full border px-3 py-1.5 text-xs opacity-75 hover:opacity-100"
                style={{
                  color: theme.primaryColor,
                  borderColor: colorWithAlpha(theme.secondaryColor, 0.22),
                }}
              >
                {t("folia.options.huayuAvatarClear")}
              </button>
            ) : null}
            <input
              ref={leftFileRef}
              type="file"
              accept=".png,.jpg,.jpeg,.gif,.webp,.svg,image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void handleAvatarUpload("left", file);
              }}
            />
          </div>
        </Row>
        <Row label={t("folia.options.huayuAvatarRight")} disabled={!resolved.showAvatar}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={2}
              value={resolved.avatarRightText}
              onChange={(event) =>
                onChange({
                  avatarRightText:
                    Array.from(event.target.value.trim()).slice(0, 2).join("") || "语",
                })
              }
              className="w-16 rounded-full border px-3 py-1.5 text-center text-sm outline-none"
              style={{
                color: theme.primaryColor,
                borderColor: colorWithAlpha(theme.secondaryColor, 0.22),
                backgroundColor: colorWithAlpha(theme.backgroundColor, 0.28),
              }}
            />
            <button
              type="button"
              onClick={() => rightFileRef.current?.click()}
              className="rounded-full border px-3 py-1.5 text-xs transition-opacity hover:opacity-100"
              style={{
                color: theme.primaryColor,
                borderColor: colorWithAlpha(theme.secondaryColor, 0.22),
                backgroundColor: colorWithAlpha(theme.backgroundColor, 0.24),
              }}
            >
              {t("folia.options.huayuAvatarUpload")}
            </button>
            {resolved.avatarRightImage ? (
              <button
                type="button"
                onClick={() => onChange({ avatarRightImage: "" })}
                className="rounded-full border px-3 py-1.5 text-xs opacity-75 hover:opacity-100"
                style={{
                  color: theme.primaryColor,
                  borderColor: colorWithAlpha(theme.secondaryColor, 0.22),
                }}
              >
                {t("folia.options.huayuAvatarClear")}
              </button>
            ) : null}
            <input
              ref={rightFileRef}
              type="file"
              accept=".png,.jpg,.jpeg,.gif,.webp,.svg,image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void handleAvatarUpload("right", file);
              }}
            />
          </div>
        </Row>
      </Group>

      <Group def={MOTION_GROUP}>
        <Row label={t("folia.options.huayuEnter")}>
          <Segmented
            value={resolved.enter}
            options={HUAYU_ENTERS.map((enter) => ({
              value: enter,
              label: t(HUAYU_ENTER_LABEL_KEYS[enter]),
            }))}
            onChange={(enter) => onChange({ enter })}
          />
        </Row>
        <Row label={t("folia.options.huayuExit")}>
          <Segmented
            value={resolved.exit}
            options={HUAYU_EXITS.map((exit) => ({
              value: exit,
              label: t(HUAYU_EXIT_LABEL_KEYS[exit]),
            }))}
            onChange={(exit) => onChange({ exit })}
          />
        </Row>
        <ToggleRow
          label={t("folia.options.huayuShowTyping")}
          checked={resolved.showTyping}
          onChange={(showTyping) => onChange({ showTyping })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuCameraStrength")}
          value={resolved.cameraStrength}
          min={0}
          max={1}
          step={0.05}
          format={percent}
          onChange={(cameraStrength) => onChange({ cameraStrength })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuCameraZoom")}
          value={resolved.cameraZoom}
          min={0}
          max={1}
          step={0.05}
          format={percent}
          onChange={(cameraZoom) => onChange({ cameraZoom })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuCameraZoomSpeed")}
          value={resolved.cameraZoomSpeed}
          min={0.15}
          max={3}
          step={0.05}
          format={times}
          onChange={(cameraZoomSpeed) => onChange({ cameraZoomSpeed })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuEnterMs")}
          value={resolved.enterMs}
          min={100}
          max={700}
          step={10}
          format={msFormat}
          onChange={(enterMs) => onChange({ enterMs })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuEnterElastic")}
          value={resolved.enterElastic}
          min={0}
          max={2}
          step={0.05}
          format={times}
          onChange={(enterElastic) => onChange({ enterElastic })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuSwayAngle")}
          value={resolved.swayAngle}
          min={0}
          max={12}
          step={0.5}
          format={degFormat}
          onChange={(swayAngle) => onChange({ swayAngle })}
        />
        <SliderRow
          {...drag}
          label={t("folia.options.huayuRiseSpeed")}
          value={resolved.riseSpeed}
          min={4}
          max={28}
          step={0.5}
          format={countFormat}
          onChange={(riseSpeed) => onChange({ riseSpeed })}
        />
      </Group>
    </PanelFrame>
  );
};

export default HuayuSettingsPanel;
