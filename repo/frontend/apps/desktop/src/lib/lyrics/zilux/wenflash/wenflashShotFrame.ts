import type { Theme } from "@/components/lyrics/folia/src/types";
import {
  resolveTemperaBreathWeight,
  resolveTemperaCameraBreath,
  resolveTemperaCameraFrame,
} from "./wenflashCamera";
import {
  wenflashBlockAlpha,
  wenflashBlockPadding,
  wenflashBlurAmount,
  wenflashBlurDelay,
  wenflashBottomLine,
  wenflashBottomLineBrake,
  wenflashBottomLineChance,
  wenflashBottomLineFade,
  wenflashBottomLineGlow,
  wenflashBottomLineLength,
  wenflashBottomLineOffset,
  wenflashBottomLineRun,
  wenflashBottomLineSpeed,
  wenflashBottomLineWidth,
  wenflashDecorIntensity,
  wenflashEntryBlurAmount,
  wenflashEntryBlurChance,
  wenflashEntryBlurDuration,
  wenflashEntryChance,
  wenflashEntryDelay,
  wenflashEntrySize,
  wenflashEntryStyle,
  wenflashEntryTime,
  wenflashEntryZoom,
  wenflashExitSeconds,
  wenflashFlashCount,
  wenflashFlashDark,
  wenflashFlashDim,
  wenflashFlashWindow,
  wenflashGhostAlpha,
  wenflashGhostLayers,
  wenflashGhostOffset,
  wenflashGlowColorMode,
  wenflashGlowColors,
  wenflashGlowFlowScale,
  wenflashGlowFlowSpeed,
  wenflashGlowPlain,
  wenflashGlowRadius,
  wenflashGlowStrength,
  wenflashGlyphDecor,
  wenflashGlyphDecorChance,
  wenflashGlyphDecorSize,
  wenflashGlyphDecorSpeed,
  wenflashGlyphDecorStyle,
  wenflashHollowLinger,
  wenflashHollowLingerChance,
  wenflashHollowLingerDuration,
  wenflashInvertEveryMax,
  wenflashInvertEveryMin,
  wenflashInvertFlash,
  wenflashInvertFlashCount,
  wenflashInvertFlashDark,
  wenflashInvertFlashWindow,
  wenflashInvertKeyword,
  wenflashKineticChance,
  wenflashKineticDecor,
  wenflashKineticDensity,
  wenflashKineticSpeed,
  wenflashLineBlockAlpha,
  wenflashLineBlockChance,
  wenflashLineBlockPadding,
  wenflashLineBlockSweep,
  wenflashMarquee,
  wenflashMarqueeBrake,
  wenflashMarqueeChance,
  wenflashMarqueeDuration,
  wenflashMarqueeEntryDelay,
  wenflashMarqueeEntryFade,
  wenflashMarqueeEntryScale,
  wenflashMarqueeGlow,
  wenflashMarqueeLength,
  wenflashMarqueePadding,
  wenflashMarqueeRun,
  wenflashMarqueeWidth,
  wenflashOutlineChance,
  wenflashOutlineWidth,
  wenflashPhraseArtBrake,
  wenflashPhraseArtRun,
  wenflashPostZoomChance,
  wenflashPostZoomDuration,
  wenflashPostZoomScale,
  wenflashPostZoomSteps,
  wenflashPostZoomWaveChance,
  wenflashRevision,
  wenflashSolidChance,
  wenflashStretchAmount,
  wenflashStretchDuration,
  wenflashStretchSteps,
  wenflashTextColorMode,
} from "./wenflashConfig";
import { resolveTemperaEnterFrame } from "./wenflashEnterStyles";
import { pickWenflashLineStyle } from "./wenflashLineStyles";
import {
  clamp01,
  easeTemperaEnter,
  easeTemperaInOut,
  resolveShotPacedDuration,
  resolveTemperaGlyphMotion,
} from "./wenflashMotion";
import { wenflashEasedCycles } from "./wenflashPhase";
import { updatePhraseArt } from "./wenflashPhraseArt";
import { drawPhraseScore } from "./wenflashPhraseScore";
import { hashTemperaSeed, temperaHash01 } from "./wenflashRandom";
import type { TemperaShotView } from "@/types/lyrics/zilux/wenflashRuntime";
import type { WenflashRuntimeTuning } from "@/types/lyrics/zilux/wenflashProgram";

export const resolveAnimationScale = (theme: Theme) =>
  theme.animationIntensity === "calm" ? 0.65 : theme.animationIntensity === "chaotic" ? 1.35 : 1;

const resolveShotHandoff = (view: TemperaShotView) =>
  resolveShotPacedDuration(view.shot.endTime - view.shot.startTime, 0.3, 0.4, 1.1);

export const heldExitSeconds = () => Math.max(wenflashExitSeconds(), 1.1 * 1.2);

export const resolveTemperaShotExit = (view: TemperaShotView, time: number) => {
  const held = view.shot.holdUntil !== undefined;
  const duration = held ? wenflashExitSeconds() : resolveShotHandoff(view);
  const start = view.shot.holdUntil ?? view.shot.endTime;
  if (duration <= 1e-6) return time < start ? 0 : 1;
  return clamp01((time - start) / duration);
};

/** 仅在当前分镜的文字层内按播放时间反色。 */
export function isWenflashTextInverted(
  shot: Pick<TemperaShotView["shot"], "id" | "slices" | "startTime">,
  keywordAt: number | null,
  time: number,
): boolean {
  if (wenflashTextColorMode() !== "invert" || !wenflashInvertFlash()) return false;
  const flashSeed = hashTemperaSeed(shot.id);
  const duration = wenflashInvertFlashWindow();
  const min = wenflashInvertEveryMin();
  const max = Math.max(min, wenflashInvertEveryMax());
  const interval = min + Math.floor(temperaHash01(flashSeed, 0, 811) * (max - min + 1));
  const line = shot.slices[0]?.lineIndex ?? 0;
  const lineFirst = (shot.slices[0]?.segmentStart ?? 0) === 0;
  const randomDue = lineFirst && line >= 0 && line % Math.max(1, interval) === 0;
  const scheduledAt = randomDue ? shot.startTime : null;
  const at = wenflashInvertKeyword() ? (keywordAt ?? scheduledAt) : scheduledAt;
  if (at === null || time < at || time >= at + duration) return false;
  const phase = ((time - at) / duration) * wenflashInvertFlashCount();
  return phase % 1 >= wenflashInvertFlashDark();
}

/** 按绝对播放时间驱动文闪分镜的逐字姿态、色块、镂空、发光与几何装饰 */
export const updateTemperaShot = (
  view: TemperaShotView,
  time: number,
  width: number,
  height: number,
  tuning: WenflashRuntimeTuning,
  theme: Theme,
) => {
  if (view.textInvertFilter) {
    view.textInvertFilter.enabled = isWenflashTextInverted(view.shot, view.invertKeywordAt, time);
  }
  const duration = Math.max(view.shot.endTime - view.shot.startTime, 0.001);
  const rawProgress = (time - view.shot.startTime) / duration;
  const animationScale = resolveAnimationScale(theme);
  const motion = tuning.glyphMotion * animationScale;
  const frame = resolveTemperaCameraFrame(
    view.shot,
    view.shot.holdUntil === undefined ? rawProgress : Math.min(1, rawProgress),
  );

  const breathWeight = resolveTemperaBreathWeight(time, view.revealDoneTime);
  if (breathWeight > 0 && view.shot.cameraMotion !== "rotation") {
    const breathPhase = ((hashTemperaSeed(view.shot.id) % 1024) / 1024) * Math.PI * 2;
    const breath = resolveTemperaCameraBreath(time, breathPhase);
    frame.x += breath.x * breathWeight;
    frame.y += breath.y * breathWeight;
    frame.rotation += breath.rotation * breathWeight;
    frame.scale += breath.scale * breathWeight;
  }

  const handoff = resolveShotHandoff(view);
  const enter = easeTemperaEnter(clamp01((time - view.shot.startTime) / (handoff * 0.8)));
  const exitProgress = resolveTemperaShotExit(view, time);
  const exit = easeTemperaInOut(exitProgress);
  const held = view.shot.holdUntil !== undefined;

  view.frameX = 0;
  view.frameY = 0;
  view.container.position.set(view.baseX, view.baseY);
  view.container.alpha = held ? 1 : 1 - exit;
  view.frameScale = 1;
  view.container.scale.set(1);
  view.container.rotation = 0;

  const blurFrom = view.revealDoneTime + wenflashBlurDelay();
  const blurProgress = clamp01((time - blurFrom) / 1.1);
  const blurEase = blurProgress * blurProgress * (3 - 2 * blurProgress);
  const lineBlur = blurEase * wenflashBlurAmount();

  const flashSeed = hashTemperaSeed(view.shot.id);
  const flashOnEntry = temperaHash01(flashSeed, 0, 853) < wenflashEntryChance();
  const flashCount = wenflashFlashCount();
  const flashWindow = wenflashFlashWindow();
  const flashDark = wenflashFlashDark();
  const flashDim = wenflashFlashDim();
  const solidChance = wenflashSolidChance();
  const outlineChance = wenflashOutlineChance();
  const blockPadding = wenflashBlockPadding();
  const blockAlpha = wenflashBlockAlpha();
  const outlineWidth = wenflashOutlineWidth();
  const appearanceRevision = wenflashRevision();
  const entryBlurChance = wenflashEntryBlurChance();
  const entryBlurAmount = wenflashEntryBlurAmount();
  const entryBlurDuration = wenflashEntryBlurDuration();
  const lineBlockOn = temperaHash01(flashSeed, 0, 1913) < wenflashLineBlockChance();

  const exitAt = view.shot.exitAt ?? view.shot.lyricEndTime;
  const exitAge = time - exitAt;
  const exitPhase = exitAge * (flashCount / flashWindow);
  const inExitFlash = flashOnEntry && exitAge >= 0 && exitAge < flashWindow;
  const exitLit = inExitFlash && exitPhase % 1 >= flashDark;
  const exitAlpha =
    exitAge < 0 ? 1 : exitAge < flashWindow ? (flashOnEntry ? (exitLit ? 1 : flashDim) : 1) : 0;

  const entryStyleMode = wenflashEntryStyle();
  const originalEntrance = entryStyleMode === "overlap";
  const entryDelay = wenflashEntryDelay();
  const entryZoom = wenflashEntryZoom();
  const entryRampEnd = entryDelay + entryZoom;
  const exitMotionWindow = Math.max(0.08, Math.min(flashWindow, entryRampEnd));
  const exitMotionProgress = clamp01(exitAge / exitMotionWindow);
  const exitMotionOn = exitAge >= 0 && exitAge < exitMotionWindow;

  const postZoomDuration = wenflashPostZoomDuration();
  const postZoomPeak = wenflashPostZoomScale();
  const postZoomSteps = wenflashPostZoomSteps();
  const postZoomWaveOn =
    wenflashPostZoomChance() > 0 &&
    temperaHash01(flashSeed, 0, 4791) < wenflashPostZoomWaveChance();
  const postZoomWaveAge = time - view.revealDoneTime;
  const postZoomWavePeak = 1 + (postZoomPeak - 1) * temperaHash01(flashSeed, 0, 3571);
  const postZoomWaveRect = view.lineFlashBoxRect;
  const accents = view.glyphAccents;
  accents?.clear();

  view.glyphs.forEach((glyph, index) => {
    const glyphFrame = resolveTemperaGlyphMotion(
      glyph.motion,
      time,
      motion,
      !originalEntrance ? wenflashEntryTime : undefined,
      entryStyleMode === "wenflash" ? "stamp" : undefined,
      entryStyleMode !== "wenflash" ? { delay: entryDelay, duration: entryZoom } : undefined,
    );
    const entryAge = time - glyph.motion.startTime;
    if (!originalEntrance && entryAge >= 0 && entryAge < entryRampEnd) {
      const zoomProgress =
        entryAge <= entryDelay ? 0 : Math.min(1, (entryAge - entryDelay) / entryZoom);
      const size = wenflashEntrySize(temperaHash01(flashSeed, index, 317), zoomProgress);
      glyphFrame.scaleX *= size;
      glyphFrame.scaleY *= size;
    }

    const postZoomOn = temperaHash01(flashSeed, index, 2731) < wenflashPostZoomChance();
    const postZoomAge = time - glyph.motion.settleTime;
    const postZoomPeakForGlyph = 1 + (postZoomPeak - 1) * temperaHash01(flashSeed, index, 3571);
    let postZoom = 1;
    if (postZoomWaveOn) {
      if (
        Number.isFinite(postZoomWaveAge) &&
        postZoomWaveAge >= 0 &&
        postZoomWaveAge < postZoomDuration
      ) {
        const ink = glyph.flashBoxRect;
        const glyphX = glyph.baseX + (ink ? ink.x + ink.width / 2 : 0);
        const glyphY = glyph.baseY + (ink ? ink.y + ink.height / 2 : 0);
        const progress =
          postZoomWaveRect && postZoomWaveRect.width > 0 && !view.lineFlashVertical
            ? clamp01((glyphX - postZoomWaveRect.x) / postZoomWaveRect.width)
            : postZoomWaveRect && postZoomWaveRect.height > 0 && view.lineFlashVertical
              ? clamp01((glyphY - postZoomWaveRect.y) / postZoomWaveRect.height)
              : view.glyphs.length > 1
                ? index / (view.glyphs.length - 1)
                : 0;
        const u = clamp01(postZoomWaveAge / postZoomDuration);
        const head = -0.15 + u * 1.3;
        const distance = progress - head;
        const pulse = Math.exp(-(distance * distance) / (2 * 0.14 * 0.14));
        const envelope = Math.sin(Math.PI * u);
        postZoom = 1 + (postZoomWavePeak - 1) * pulse * envelope;
      }
    } else if (
      postZoomOn &&
      Number.isFinite(postZoomAge) &&
      postZoomAge >= 0 &&
      postZoomAge < postZoomDuration
    ) {
      const raw = postZoomAge / postZoomDuration;
      const stepped = Math.min(1, Math.round(raw * postZoomSteps) / postZoomSteps);
      const shape = stepped < 0.5 ? stepped * 2 : (1 - stepped) * 2;
      postZoom = 1 + (postZoomPeakForGlyph - 1) * shape;
    }
    glyphFrame.scaleX *= postZoom;
    glyphFrame.scaleY *= postZoom;
    if (postZoom > 1.0001 && glyph.hollowSeen === true) {
      glyph.hollowLocked = true;
    }

    const stretchAmount = wenflashStretchAmount();
    const stretchDuration = wenflashStretchDuration();
    const stretchSteps = wenflashStretchSteps();
    if (stretchAmount > 1 && stretchDuration > 0) {
      const stretchAge = time - glyph.motion.startTime;
      if (stretchAge >= 0 && stretchAge < stretchDuration) {
        const rawDecay = 1 - stretchAge / stretchDuration;
        const decay =
          stretchSteps > 1
            ? Math.max(0, Math.min(1, Math.round(rawDecay * stretchSteps) / stretchSteps))
            : rawDecay;
        const smear = 1 + (stretchAmount - 1) * decay * decay;
        if (view.lineFlashVertical) glyphFrame.scaleY = Math.max(glyphFrame.scaleY, smear);
        else glyphFrame.scaleX = Math.max(glyphFrame.scaleX, smear);
      }
    }

    if (exitMotionOn) {
      if (entryStyleMode !== "wenflash") {
        const exitEnter = resolveTemperaEnterFrame(
          glyph.motion.enterStyle,
          glyph.motion,
          exitMotionProgress,
          exitMotionProgress,
          1 - exitMotionProgress,
        );
        glyphFrame.x += exitEnter.x * motion;
        glyphFrame.y += exitEnter.y * motion;
        glyphFrame.rotation += exitEnter.rotation * motion;
        glyphFrame.scaleX *= exitEnter.scaleX;
        glyphFrame.scaleY *= exitEnter.scaleY;
      }
      if (entryStyleMode !== "overlap") {
        const size = wenflashEntrySize(temperaHash01(flashSeed, index, 317), exitMotionProgress);
        glyphFrame.scaleX *= size;
        glyphFrame.scaleY *= size;
      }
      if (postZoomOn || postZoomWaveOn) {
        const stepped = Math.min(1, Math.round(exitMotionProgress * postZoomSteps) / postZoomSteps);
        const shape = postZoomWaveOn ? Math.sin(Math.PI * exitMotionProgress) : stepped;
        const exitZoom = 1 + (postZoomPeakForGlyph - 1) * shape;
        glyphFrame.scaleX *= exitZoom;
        glyphFrame.scaleY *= exitZoom;
      }
    }

    const entryPhase = entryAge * (flashCount / flashWindow);
    const inFlash = flashOnEntry && entryAge >= 0 && entryAge < flashWindow;
    const entryLit = inFlash && entryPhase % 1 >= flashDark;
    const inExit = exitAge >= 0;
    const flashLit = inExit ? exitLit : entryLit;
    const flashPhase = inExit ? exitPhase : entryPhase;
    const flashAlpha = inExit ? exitAlpha : inFlash && !entryLit ? flashDim : 1;
    const flashRoll = flashLit ? temperaHash01(flashSeed, index, 947 + Math.floor(flashPhase)) : 1;
    const paint =
      flashRoll < solidChance
        ? "solid"
        : flashRoll < Math.min(1, solidChance + outlineChance)
          ? "outline"
          : undefined;

    const hollowLingerOn = wenflashHollowLinger();
    let hollowLingering =
      hollowLingerOn && glyph.hollowUntil !== undefined && time < glyph.hollowUntil;
    if (hollowLingerOn && !glyph.hollowRolled && paint === "outline" && glyphFrame.visible) {
      glyph.hollowRolled = true;
      if (temperaHash01(flashSeed, index, 6151) < wenflashHollowLingerChance()) {
        const hold = wenflashHollowLingerDuration();
        const lineEnd = view.shot.lyricEndTime;
        glyph.hollowUntil = hold > 0 ? time + hold : Number.isFinite(lineEnd) ? lineEnd : time + 2;
        hollowLingering = time < glyph.hollowUntil;
      }
    }
    const hollowBase =
      paint === "outline" ||
      (hollowLingering && paint !== "solid") ||
      (glyph.hollowLocked === true && paint !== "solid");
    if (hollowBase) glyph.hollowSeen = true;
    if (exitAge >= 0 && glyph.exitHollow === undefined) {
      glyph.exitHollow =
        hollowBase ||
        glyph.hollowSeen === true ||
        glyph.hollowLocked === true ||
        glyph.flashPaint === "outline" ||
        glyph.hollowUntil !== undefined;
    }
    const hollowLook = exitAge >= 0 && glyph.exitHollow === true ? paint !== "solid" : hollowBase;
    if (glyph.flashPaint !== paint) {
      glyph.flashPaint = paint;
    }

    const ghostAlpha = flashAlpha;
    const revealProgress = clamp01((time - glyph.motion.startTime) / 0.42);
    const revealBase = 1 - revealProgress * revealProgress * (3 - 2 * revealProgress);
    const entryBlurOn =
      entryBlurChance > 0 && temperaHash01(flashSeed, index, 4093) < entryBlurChance;
    const entryBlurPeak = entryBlurOn
      ? entryBlurAmount * (1.15 + 0.35 * temperaHash01(flashSeed, index, 4099))
      : 0;
    const entryBlurSeconds =
      entryBlurDuration * (0.65 + 0.7 * temperaHash01(flashSeed, index, 4111));
    const entryBlurProgress = clamp01(
      (time - glyph.motion.startTime) / Math.max(0.05, entryBlurSeconds),
    );
    const entryBlurEase = 1 - entryBlurProgress * entryBlurProgress * (3 - 2 * entryBlurProgress);
    const entryBlur = entryBlurOn ? entryBlurEase * entryBlurPeak : 0;
    const revealBlur = revealBase;
    const pulseDistance = (time - glyph.motion.startTime) / 0.18;
    const pulse = Math.exp(-(pulseDistance * pulseDistance));
    const x = glyph.baseX + glyphFrame.x;
    const y = glyph.baseY + glyphFrame.y - 1.4 * pulse;
    const scaleX = glyphFrame.scaleX * (1 + 0.02 * pulse);
    const scaleY = glyphFrame.scaleY * (1 + 0.02 * pulse);
    const rotation = glyphFrame.rotation;

    glyph.display.alpha = glyphFrame.alpha * ghostAlpha;
    glyph.display.visible = glyphFrame.visible && ghostAlpha > 0.001;
    glyph.display.position.set(x, y);
    glyph.display.scale.set(scaleX, scaleY);
    glyph.display.rotation = rotation;

    if (glyph.sungBlur) {
      const sung = glyph.sungBlur;
      const strength = sung.maximum * Math.max(lineBlur, revealBlur, entryBlur);
      if (strength > 0 && !sung.filter) sung.filter = sung.create();
      const filter = sung.filter;
      if (filter && filter.strength !== strength) {
        const wasClear = filter.strength === 0;
        filter.strength = strength;
        if (strength === 0) glyph.display.filters = null;
        else if (wasClear) glyph.display.filters = [filter];
      }
    }

    if (glyph.outline) {
      const outlineOn = hollowLook && glyphFrame.visible && ghostAlpha > 0.001 && !glyph.masked;
      const outline = glyph.outline;
      outline.visible = outlineOn;
      if (outlineOn) {
        outline.position.copyFrom(glyph.display.position);
        outline.scale.copyFrom(glyph.display.scale);
        outline.rotation = glyph.display.rotation;
        outline.alpha = glyph.display.alpha;
        if (glyph.flashOutlineWidth !== outlineWidth) {
          glyph.flashOutlineWidth = outlineWidth;
          outline.style.stroke = {
            color: glyph.fill,
            width: Math.max(1, Number(outline.style.fontSize) * outlineWidth),
            join: "round",
          };
        }
      } else {
        glyph.flashOutlineWidth = undefined;
      }
      glyph.display.visible = glyph.display.visible && !outlineOn;
    }

    if (glyph.flashBox) {
      const boxVisible =
        paint === "solid" && glyphFrame.visible && !glyph.masked && ghostAlpha > 0.001;
      glyph.flashBox.visible = boxVisible;
      if (boxVisible) {
        const rect = glyph.flashBoxRect;
        if (rect) {
          const pad = Number(glyph.display.style.fontSize) * blockPadding;
          const color = glyph.fill ?? theme.primaryColor;
          const signature = `${appearanceRevision}:${color}:${pad.toFixed(2)}`;
          if (glyph.flashBoxSignature !== signature) {
            glyph.flashBox
              .clear()
              .rect(rect.x - pad, rect.y - pad, rect.width + pad * 2, rect.height + pad * 2)
              .fill({ color, alpha: 1 });
            glyph.flashBoxSignature = signature;
          }
        }
        glyph.flashBox.position.set(x, y);
        glyph.flashBox.scale.set(scaleX, scaleY);
        glyph.flashBox.rotation = rotation;
        glyph.flashBox.alpha = glyph.display.alpha * blockAlpha;
      }
    }

    if (glyph.glow) {
      const halo = glyph.glow;
      const glowStrength = wenflashGlowStrength();
      const plainRatio = wenflashGlowPlain();
      const gain = 0.7 * glowStrength;
      const light = gain * (1 - clamp01(exitAge / Math.max(0.18, flashWindow)));
      const strength = halo.maximum * wenflashGlowRadius();
      const alpha =
        light *
        glyph.display.alpha *
        (glyphFrame.visible ? 1 : 0) *
        (halo.keyword ? 1 : plainRatio);
      const exitHollowGlow = exitAge >= 0 && glyph.exitHollow === true;
      halo.display.visible = alpha > 0.004 && !glyph.masked && !hollowLook && !exitHollowGlow;
      if (halo.display.visible) {
        halo.display.alpha = Math.min(1, alpha);
        halo.display.position.set(x, y);
        halo.display.scale.set(scaleX * 1.015, scaleY * 1.015);
        halo.display.rotation = rotation;
        if (!halo.filter) halo.filter = halo.create();
        if (halo.gradient && wenflashGlowColorMode() === "custom") {
          const flowSpeed = wenflashGlowFlowSpeed();
          halo.gradient.setTime(
            time * 0.55 * flowSpeed + glyph.baseX * 0.0025 + glyph.baseY * 0.001,
          );
          halo.gradient.setScale(wenflashGlowFlowScale());
          halo.gradient.setColors(wenflashGlowColors());
          if (halo.display.filters?.length !== 2) {
            halo.display.filters = [halo.filter, halo.gradient.filter];
          }
        } else if (halo.display.filters?.length !== 1) {
          halo.display.filters = [halo.filter];
        }
        if (halo.filter.strength !== strength) halo.filter.strength = strength;
      }
    }

    if (glyph.posterEcho) {
      const echo = glyph.posterEcho;
      const onset = glyph.motion.startTime + 0.08;
      const end = Math.min(
        exitAt,
        Math.max(onset + 0.62, Math.min(onset + 1.5, glyph.motion.endTime + 0.48)),
      );
      const phase = easeTemperaInOut(clamp01(Math.min((time - onset) / 0.24, (end - time) / 0.36)));
      const alpha = phase * wenflashDecorIntensity() * 0.28;
      echo.visible = alpha > 0.002;
      if (echo.visible) {
        const side = glyph.baseY < height * 0.45 ? 1 : -1;
        const font = Number(echo.style.fontSize);
        const spread = phase * font;
        echo.position.set(glyph.baseX + spread * 0.45, glyph.baseY + side * spread * 0.85);
        echo.rotation = glyph.motion.rotation - side * phase * 0.06;
        echo.scale.set(1 + 2.1 * phase);
        echo.alpha = alpha;
      }
    }

    if (
      accents &&
      entryAge >= 0 &&
      entryAge < 0.72 &&
      glyph.display.visible &&
      !glyph.flashBox?.visible
    ) {
      const pick = temperaHash01(flashSeed, index, 1409);
      if (pick < (glyph.keyword ? 0.7 : 0.2)) {
        const phase = easeTemperaInOut(
          clamp01(Math.min(entryAge / 0.22, (0.72 - entryAge) / 0.34)),
        );
        const font = Number(glyph.display.style.fontSize) || 32;
        const size = font * Math.min(1.6, Math.abs(scaleY));
        const angle = rotation - Math.PI * 0.25;
        const distance = size * (0.65 + 0.12 * phase);
        const cx = x + Math.cos(angle) * distance;
        const cy = y + Math.sin(angle) * distance;
        const r = size * 0.14 * phase;
        const alpha = Math.min(0.85, glyph.display.alpha) * phase;
        if (pick < (glyph.keyword ? 0.4 : 0.1)) {
          const neck = r * 0.18;
          accents
            .poly([
              cx,
              cy - r,
              cx + neck,
              cy - neck,
              cx + r * 0.75,
              cy,
              cx + neck,
              cy + neck,
              cx,
              cy + r,
              cx - neck,
              cy + neck,
              cx - r * 0.75,
              cy,
              cx - neck,
              cy - neck,
            ])
            .fill({ color: glyph.fill, alpha });
        } else {
          const dx = cx - x;
          const dy = cy - y;
          for (const side of [-1, 1]) {
            const ax = x + side * dx;
            const ay = y + side * dy;
            const ux = Math.cos(rotation) * r * side;
            const uy = Math.sin(rotation) * r * side;
            accents
              .moveTo(ax - ux, ay - uy)
              .lineTo(ax, ay)
              .lineTo(ax - uy, ay + ux);
          }
          accents.stroke({ width: Math.max(1, font * 0.018), color: glyph.fill, alpha });
        }
      }
    }

    const glyphFont = Number(glyph.display.style.fontSize) || 32;
    const decorOn =
      wenflashGlyphDecor() &&
      wenflashDecorIntensity() > 0.001 &&
      !glyph.masked &&
      !hollowLook &&
      paint !== "solid" &&
      /[\p{L}\p{N}]/u.test(glyph.display.text);
    if (accents && decorOn && entryAge > 0.24) {
      const decorRoll = temperaHash01(flashSeed, index, 1301);
      if (decorRoll < wenflashGlyphDecorChance()) {
        const mode = wenflashGlyphDecorStyle();
        const styleIndex =
          mode === "random"
            ? Math.floor(temperaHash01(flashSeed, index, 1307) * 4)
            : mode === "sparkle"
              ? 0
              : mode === "bracket"
                ? 1
                : mode === "orbit"
                  ? 2
                  : 3;
        const size =
          glyphFont *
          0.16 *
          wenflashGlyphDecorSize() *
          ((Math.abs(scaleX) + Math.abs(scaleY)) * 0.5);
        const speed = wenflashGlyphDecorSpeed();
        const phase =
          (time - glyph.motion.startTime) * 2.2 * speed +
          temperaHash01(flashSeed, index, 1319) * Math.PI * 2;
        const fadeIn = clamp01((entryAge - 0.24) / 0.5);
        const decorAlpha =
          fadeIn * Math.max(0, Math.min(1, exitAlpha)) * wenflashDecorIntensity() * 0.9;
        if (decorAlpha > 0.005 && size > 0.5) {
          const accent = glyph.flashBoxColors?.accent ?? glyph.fill;
          const point = (dx: number, dy: number): [number, number] => [
            x + Math.cos(rotation) * dx - Math.sin(rotation) * dy,
            y + Math.sin(rotation) * dx + Math.cos(rotation) * dy,
          ];
          if (styleIndex === 0) {
            const [cx, cy] = point(size * 1.25, -size * 1.1);
            const r = size * (0.28 + 0.16 * Math.sin(phase * 1.7));
            const turn = phase * 0.35;
            const arm = (a: number, length: number): [number, number] => [
              cx + Math.cos(a + turn) * length,
              cy + Math.sin(a + turn) * length,
            ];
            const [ax, ay] = arm(0, r);
            const [bx, by] = arm(Math.PI / 2, r);
            const [cx2, cy2] = arm(Math.PI, r);
            const [dx2, dy2] = arm(-Math.PI / 2, r);
            const neck = r * 0.18;
            accents
              .poly([
                ax,
                ay,
                cx + neck,
                cy - neck,
                bx,
                by,
                cx + neck,
                cy + neck,
                cx2,
                cy2,
                cx - neck,
                cy + neck,
                dx2,
                dy2,
                cx - neck,
                cy - neck,
              ])
              .fill({ color: accent, alpha: decorAlpha * 0.8 });
          } else if (styleIndex === 1) {
            const w = size * (1.5 + 0.12 * Math.sin(phase * 1.2));
            const h = size * (1.7 + 0.12 * Math.cos(phase * 1.2));
            const corner = size * 0.55;
            const stroke = Math.max(1, size * 0.11);
            const [lx, ty] = point(-w / 2, -h / 2);
            const [rx, by] = point(w / 2, h / 2);
            const [lx2, ty2] = point(-w / 2, -h / 2 + corner);
            const [lx3, ty3] = point(-w / 2 + corner, -h / 2);
            const [rx2, by2] = point(w / 2, h / 2 - corner);
            const [rx3, by3] = point(w / 2 - corner, h / 2);
            accents
              .moveTo(lx2, ty2)
              .lineTo(lx, ty)
              .lineTo(lx3, ty3)
              .stroke({ width: stroke, color: accent, alpha: decorAlpha * 0.75 });
            accents
              .moveTo(rx2, by2)
              .lineTo(rx, by)
              .lineTo(rx3, by3)
              .stroke({ width: stroke, color: accent, alpha: decorAlpha * 0.75 });
          } else if (styleIndex === 2) {
            const radius = size * 1.5;
            for (let dot = 0; dot < 3; dot += 1) {
              const angle = phase * (0.8 + dot * 0.12) + (dot * Math.PI * 2) / 3;
              const [px, py] = point(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.55);
              accents
                .circle(px, py, size * (0.1 + 0.04 * Math.sin(phase + dot)))
                .fill({ color: dot === 0 ? accent : glyph.fill, alpha: decorAlpha * 0.7 });
            }
          } else {
            const length = size * (1.9 + 0.35 * Math.sin(phase * 1.4));
            const vertical = view.lineFlashVertical;
            const [ax, ay] = vertical
              ? point(size * 1.15, -length / 2)
              : point(-length / 2, size * 1.15);
            const [bx, by] = vertical
              ? point(size * 1.15, length / 2)
              : point(length / 2, size * 1.15);
            accents
              .moveTo(ax, ay)
              .lineTo(bx, by)
              .stroke({ width: Math.max(1, size * 0.09), color: accent, alpha: decorAlpha * 0.7 });
          }
        }
      }
    }

    if (glyph.shadow) {
      glyph.shadow.alpha = glyphFrame.alpha * ghostAlpha * 0.34;
      glyph.shadow.visible =
        glyphFrame.visible && !glyph.masked && !hollowLook && ghostAlpha > 0.001;
      glyph.shadow.position.set(x + glyph.shadowDX, y + glyph.shadowDY);
      glyph.shadow.scale.set(scaleX, scaleY);
      glyph.shadow.rotation = rotation;
    }

    const ghostOffset = wenflashGhostOffset();
    const ghostBaseAlpha = wenflashGhostAlpha();
    glyph.ghosts.forEach((ghost, ghostIndex) => {
      const layers = Math.max(1, wenflashGhostLayers());
      const spread = ghostOffset * (ghostIndex + 1);
      const layerAlpha =
        flashAlpha *
        Math.max(0, glyphFrame.alpha) *
        ghostBaseAlpha *
        Math.max(0.12, 1 - ghostIndex / (layers + 1));
      ghost.visible =
        glyphFrame.visible &&
        !glyph.masked &&
        !hollowLook &&
        paint !== "solid" &&
        layerAlpha > 0.001;
      if (!ghost.visible) return;
      const angle = rotation + Math.PI * 0.25;
      ghost.position.set(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread);
      ghost.rotation = rotation;
      ghost.scale.set(scaleX, scaleY);
      ghost.alpha = Math.min(1, layerAlpha);
    });

    const echoVisible =
      glyphFrame.visible &&
      !glyph.masked &&
      !hollowLook &&
      ghostAlpha > 0.001 &&
      glyphFrame.echoAlpha > 0.004;
    glyph.echoes.forEach((echo, echoIndex) => {
      echo.visible = echoVisible;
      if (!echoVisible) return;
      const depth = 1 + echoIndex * 0.85;
      echo.alpha = flashAlpha * (glyphFrame.echoAlpha / (echoIndex + 1.4));
      echo.position.set(
        glyph.baseX + glyphFrame.echoX * depth,
        glyph.baseY + glyphFrame.echoY * depth,
      );
      echo.scale.set(scaleX, scaleY);
      echo.rotation = rotation;
    });
  });

  if (view.lineFlashBox && view.lineFlashBoxRect) {
    const rect = view.lineFlashBoxRect;
    const pad = view.lineFlashBoxFontSize * wenflashLineBlockPadding();
    let lineStart = Infinity;
    for (const glyph of view.lineFlashOrder) {
      lineStart = Math.min(lineStart, glyph.motion.startTime);
    }
    const entryAge = time - lineStart;
    const sweep = wenflashLineBlockSweep();
    const progress = clamp01(entryAge / sweep);
    const phase = entryAge * (flashCount / flashWindow);
    const entryLineAlpha =
      entryAge >= 0 && entryAge < flashWindow && phase % 1 < flashDark ? flashDim : 1;
    const lineAlpha = entryLineAlpha * exitAlpha;
    const vertical = view.lineFlashVertical;
    const left = rect.x - pad;
    const top = rect.y - pad;
    const spanW = rect.width + pad * 2;
    const spanH = rect.height + pad * 2;
    const boundary = vertical ? top + spanH * progress : left + spanW * progress;
    const remain = vertical ? top + spanH - boundary : left + spanW - boundary;
    const visible =
      lineBlockOn &&
      Number.isFinite(lineStart) &&
      entryAge >= 0 &&
      progress < 1 &&
      remain > 0.5 &&
      lineAlpha > 0.001;
    view.lineFlashBox.visible = visible;
    if (visible) {
      const color = view.glyphs.find((glyph) => glyph.fill)?.fill ?? theme.primaryColor;
      const signature = `${appearanceRevision}:${color}:${vertical ? 1 : 0}:${boundary.toFixed(2)}:${remain.toFixed(2)}:${pad.toFixed(2)}`;
      if (view.lineFlashBoxSignature !== signature) {
        view.lineFlashBox.clear();
        if (vertical) view.lineFlashBox.rect(left, boundary, spanW, remain);
        else view.lineFlashBox.rect(boundary, top, remain, spanH);
        view.lineFlashBox.fill({ color, alpha: 1 });
        view.lineFlashBoxSignature = signature;
      }
      const settle = Math.max(0.08, Math.min(0.6, view.revealDoneTime - lineStart));
      const entryScale = wenflashEntrySize(
        temperaHash01(flashSeed, 0, 619),
        clamp01(entryAge / settle),
      );
      const exitScale =
        exitAge >= 0
          ? wenflashEntrySize(
              temperaHash01(flashSeed, 0, 619),
              clamp01(exitAge / Math.max(0.08, exitMotionWindow)),
            )
          : 1;
      const scale = entryScale * exitScale;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      view.lineFlashBox.pivot.set(cx, cy);
      view.lineFlashBox.position.set(cx, cy);
      view.lineFlashBox.scale.set(scale);
      view.lineFlashBox.alpha = lineAlpha * wenflashLineBlockAlpha();
    }
  }

  if (view.phraseArt) {
    updatePhraseArt(
      view.phraseArt,
      time,
      exitAt,
      flashWindow,
      wenflashDecorIntensity(),
      wenflashPhraseArtRun(),
      wenflashPhraseArtBrake(),
    );
  }
  if (view.phraseScore) {
    drawPhraseScore(
      view.phraseScore,
      time,
      exitAt,
      flashWindow,
      wenflashDecorIntensity(),
      flashCount,
      flashDark,
      flashDim,
    );
  }

  if (view.marquee) {
    const rect = view.marquee.rect;
    const pad = view.marquee.fontSize * wenflashMarqueePadding();
    const box = {
      x: rect.x - pad,
      y: rect.y - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
    };
    let lineStart = Infinity;
    for (const glyph of view.lineFlashOrder) {
      lineStart = Math.min(lineStart, glyph.motion.startTime);
    }
    const entryAge = time - lineStart;
    const delay = wenflashMarqueeEntryDelay();
    const fade = wenflashMarqueeEntryFade();
    const rolled = temperaHash01(flashSeed, 0, 7331) < wenflashMarqueeChance();
    const reveal = clamp01((entryAge - delay) / fade);
    const eased = reveal * reveal * (3 - 2 * reveal);
    const exitFade = exitAge >= 0 ? 1 - clamp01(exitAge / Math.max(0.08, fade)) : 1;
    const alpha =
      wenflashMarquee() && rolled && Number.isFinite(lineStart) && entryAge >= delay
        ? eased * exitAlpha * exitFade
        : 0;
    if (alpha > 0.002) {
      const perimeter = (box.width + box.height) * 2;
      const strokeWidth = Math.max(0.6, view.marquee.fontSize * wenflashMarqueeWidth());
      const glow = wenflashMarqueeGlow();
      const color = view.glyphs.find((glyph) => glyph.fill)?.fill ?? theme.primaryColor;
      const orbitAge = Math.max(0, entryAge - delay);
      const cycles = wenflashEasedCycles(
        orbitAge,
        wenflashMarqueeDuration(),
        wenflashMarqueeRun(),
        wenflashMarqueeBrake(),
      );
      const phase = ((cycles % 1) + 1) % 1;
      const lineStyle = pickWenflashLineStyle(
        hashTemperaSeed(
          `${view.shot.id}:${view.glyphs.map((glyph) => glyph.display.text).join("")}`,
        ),
        Math.round(view.shot.startTime * 1000),
      );
      const art = {
        rect,
        box,
        perimeter,
        phase,
        cycles,
        alpha,
        color,
        width: strokeWidth,
        glow,
        span: wenflashMarqueeLength(),
        fontSize: view.marquee.fontSize,
        lineY: box.y + box.height,
      };
      view.marquee.glow.clear();
      view.marquee.core.clear();
      if (glow > 0.01) {
        lineStyle.frame(view.marquee.glow, {
          ...art,
          width: strokeWidth * 4.5,
          alpha: alpha * 0.22 * glow,
        });
      }
      lineStyle.frame(view.marquee.core, art);
      view.marquee.blur.strength = Math.max(0, strokeWidth * 2.4 * glow);
      view.marquee.blur.padding = Math.ceil(strokeWidth * 6 + 8);
      const entryScale = wenflashMarqueeEntryScale();
      const retract = exitAge >= 0 ? 1 - exitFade : 0;
      const scale = (1 + (entryScale - 1) * (1 - eased)) * (1 + (entryScale - 1) * retract);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const lineTilt = view.glyphs[0]?.motion.lineRotation ?? 0;
      for (const line of [view.marquee.glow, view.marquee.core]) {
        line.pivot.set(cx, cy);
        line.position.set(cx, cy);
        line.scale.set(scale);
        line.rotation = lineTilt;
      }
      view.marquee.glow.visible = glow > 0.01;
      view.marquee.core.visible = true;
    } else {
      view.marquee.glow.visible = false;
      view.marquee.core.visible = false;
    }
  }

  if (view.bottomLine) {
    const rect = view.bottomLine.rect;
    const fontSize = view.bottomLine.fontSize;
    let lineStart = Infinity;
    for (const glyph of view.lineFlashOrder) {
      lineStart = Math.min(lineStart, glyph.motion.startTime);
    }
    const entryAge = time - lineStart;
    const rolled = temperaHash01(flashSeed, 0, 8419) < wenflashBottomLineChance();
    const fade = Math.max(0.06, wenflashBottomLineFade());
    const reveal = clamp01(entryAge / fade);
    const exitFade = exitAge >= 0 ? 1 - clamp01(exitAge / fade) : 1;
    const alpha =
      wenflashBottomLine() && rolled && Number.isFinite(lineStart) && entryAge >= 0
        ? reveal * exitAlpha * exitFade
        : 0;
    if (alpha > 0.002) {
      const y = rect.y + rect.height + fontSize * wenflashBottomLineOffset();
      const length = Math.max(4, rect.width * wenflashBottomLineLength());
      const strokeWidth = Math.max(0.5, fontSize * wenflashBottomLineWidth());
      const glow = wenflashBottomLineGlow();
      const color = view.glyphs.find((glyph) => glyph.fill)?.fill ?? theme.primaryColor;
      const speed = Math.max(0.1, wenflashBottomLineSpeed());
      const cycles = wenflashEasedCycles(
        entryAge,
        speed,
        wenflashBottomLineRun(),
        wenflashBottomLineBrake(),
      );
      const travel = 0.5 - 0.5 * Math.cos(cycles * Math.PI * 2);
      const cx = rect.x + length / 2 + Math.max(0, rect.width - length) * travel;
      const x0 = cx - length / 2;
      const lineStyle = pickWenflashLineStyle(
        hashTemperaSeed(
          `${view.shot.id}:${view.glyphs.map((glyph) => glyph.display.text).join("")}`,
        ),
        Math.round(view.shot.startTime * 1000),
      );
      const art = {
        rect: { x: x0, y: rect.y, width: length, height: rect.height },
        box: { x: x0, y: rect.y, width: length, height: rect.height },
        perimeter: (length + rect.height) * 2,
        phase: ((cycles % 1) + 1) % 1,
        cycles,
        alpha,
        color,
        width: strokeWidth,
        glow,
        span: wenflashBottomLineLength() / 100,
        fontSize,
        lineY: y,
      };
      view.bottomLine.glow.clear();
      view.bottomLine.core.clear();
      if (glow > 0.01) {
        lineStyle.line(view.bottomLine.glow, {
          ...art,
          width: strokeWidth * 4.5,
          alpha: alpha * 0.22 * glow,
        });
      }
      lineStyle.line(view.bottomLine.core, art);
      view.bottomLine.blur.strength = Math.max(0, strokeWidth * 2.4 * glow);
      view.bottomLine.blur.padding = Math.ceil(strokeWidth * 6 + 8);
      view.bottomLine.glow.visible = glow > 0.01;
      view.bottomLine.core.visible = true;
    } else {
      view.bottomLine.glow.visible = false;
      view.bottomLine.core.visible = false;
    }
  }

  if (view.kinetic) {
    const shotSpan = Math.max(0.01, view.shot.endTime - view.shot.startTime);
    const stageProgress = clamp01((time - view.shot.startTime) / shotSpan);
    const impactPulse =
      time >= view.shot.startTime
        ? Math.pow(Math.max(0, 1 - (time - view.shot.startTime) / 0.55), 2)
        : 0;
    const kineticGlyphs = view.glyphs.map((glyph, index) => {
      const scaleX = glyph.display.scale.x;
      const scaleY = glyph.display.scale.y;
      const ink = glyph.flashBoxRect;
      return {
        x: glyph.display.x,
        y: glyph.display.y,
        width:
          ink?.width ??
          (Math.abs(scaleX) > 0.001 ? glyph.display.width / Math.abs(scaleX) : glyph.display.width),
        height:
          ink?.height ??
          (Math.abs(scaleY) > 0.001
            ? glyph.display.height / Math.abs(scaleY)
            : glyph.display.height),
        alpha: glyph.display.alpha,
        scaleX,
        scaleY,
        color: glyph.fill,
        rotation: glyph.motion.rotation + glyph.motion.enterRotation,
        finalX: glyph.baseX,
        finalY: glyph.baseY,
        finalRotation: glyph.motion.rotation,
        startTime: glyph.motion.startTime,
        endTime: glyph.motion.endTime,
        settleTime: glyph.motion.settleTime,
        enterX: glyph.motion.enterX,
        enterY: glyph.motion.enterY,
        keyword: !!glyph.keyword,
        rowIndex: glyph.rowIndex,
        index,
      };
    });
    const kineticOn = temperaHash01(flashSeed, 0, 1907) < wenflashKineticChance();
    const kineticEntryAge = time - view.shot.startTime;
    const kineticExitAge = time - exitAt;
    const kineticEntryPhase = kineticEntryAge * (flashCount / flashWindow);
    const kineticExitPhase = kineticExitAge * (flashCount / flashWindow);
    const kineticEntryOn = kineticOn && kineticEntryAge >= 0 && kineticEntryAge < flashWindow;
    const kineticExitOn = kineticOn && kineticExitAge >= 0 && kineticExitAge < flashWindow;
    const kineticEntryAlpha = kineticEntryOn
      ? kineticEntryPhase % 1 >= flashDark
        ? 1
        : flashDim
      : 1;
    const kineticExitAlpha = kineticExitOn ? (kineticExitPhase % 1 >= flashDark ? 1 : flashDim) : 1;
    view.kinetic.update(
      time,
      kineticGlyphs,
      stageProgress,
      enter,
      exit,
      impactPulse,
      wenflashKineticDecor() && kineticOn ? 0.78 : 0,
      wenflashKineticDensity(),
      wenflashKineticSpeed(),
      kineticEntryAlpha * kineticExitAlpha,
    );
  }
};
