import type { DynamicIslandMetrics, MarqueeFadeState } from "@/types/desktop/dynamicIsland";

/** scale = 1 时主行高度；其余尺寸都按它等比换算，与 SPlayer-Next 的灵动岛比例一致。 */
const BASE_ROW_HEIGHT = 40;
const LOOP_HOLD_START_MS = 1_500;
const LOOP_HOLD_END_MS = 1_500;
const LOOP_SPEED_PX_PER_SEC = 36;
const LOOP_MIN_SCROLL_MS = 1_200;
const LOOP_MAX_RETURN_MS = 1_200;
const MARQUEE_EDGE_FADE_PX = 16;
const MARQUEE_OVERFLOW_EPSILON = 0.5;

export function computeDynamicIslandMetrics(scale: number): DynamicIslandMetrics {
  const rowHeight = Math.round(BASE_ROW_HEIGHT * scale);
  const coverSize = Math.round(rowHeight * 0.65);
  const fontSize = Math.max(13, Math.round(rowHeight * 0.5));
  const subFontSize = Math.max(11, Math.round(fontSize * 0.65));
  return {
    rowHeight,
    paddingX: Math.round(rowHeight * 0.4),
    gap: Math.round(rowHeight * 0.25),
    coverSize,
    coverRadius: Math.max(6, Math.round(coverSize * 0.35)),
    fontSize,
    subFontSize,
    subRowHeight: Math.round(subFontSize * 1.2),
    snapRadius: Math.round(rowHeight * 0.6),
  };
}

/** 胶囊除歌词外的固定宽度：左右内边距、封面与间距。 */
export function getDynamicIslandChromeWidth(metrics: DynamicIslandMetrics) {
  return metrics.paddingX * 2 + metrics.coverSize + metrics.gap;
}

/** 无单句时长时（如歌名回退）使用的柔和往返走马灯偏移。 */
export function computeDynamicIslandLoopMarqueeOffset(elapsedMs: number, distance: number) {
  if (distance <= MARQUEE_OVERFLOW_EPSILON) return 0;
  const scrollMs = Math.max(LOOP_MIN_SCROLL_MS, (distance / LOOP_SPEED_PX_PER_SEC) * 1_000);
  const returnMs = Math.min(LOOP_MAX_RETURN_MS, Math.max(500, scrollMs * 0.45));
  const cycleMs = LOOP_HOLD_START_MS + scrollMs + LOOP_HOLD_END_MS + returnMs;
  const t = ((elapsedMs % cycleMs) + cycleMs) % cycleMs;

  if (t <= LOOP_HOLD_START_MS) return 0;
  if (t <= LOOP_HOLD_START_MS + scrollMs) {
    return -distance * ((t - LOOP_HOLD_START_MS) / scrollMs);
  }
  if (t <= LOOP_HOLD_START_MS + scrollMs + LOOP_HOLD_END_MS) {
    return -distance;
  }

  const returnElapsed = t - LOOP_HOLD_START_MS - scrollMs - LOOP_HOLD_END_MS;
  const progress = Math.max(0, Math.min(1, returnElapsed / returnMs));
  const eased = 0.5 * (1 - Math.cos(Math.PI * progress));
  return -distance * (1 - eased);
}

/** 根据当前偏移和溢出距离判定左右渐隐方向。 */
export function resolveMarqueeFadeState(offset: number, distance: number): MarqueeFadeState {
  if (distance <= MARQUEE_OVERFLOW_EPSILON) return "none";
  const atStart = offset >= -MARQUEE_OVERFLOW_EPSILON;
  const atEnd = offset <= -distance + MARQUEE_OVERFLOW_EPSILON;
  if (atStart && atEnd) return "none";
  if (atStart) return "right";
  if (atEnd) return "left";
  return "both";
}

/** 生成水平渐隐 mask-image 样式；无需渐隐时返回空字符串。 */
export function buildMarqueeMaskImage(fadeState: MarqueeFadeState, viewportWidth: number) {
  if (fadeState === "none" || viewportWidth <= 0) return "";
  const fade = Math.max(4, Math.min(MARQUEE_EDGE_FADE_PX, Math.floor(viewportWidth / 3)));
  if (fadeState === "right") {
    return `linear-gradient(90deg, #000 0, #000 calc(100% - ${fade}px), transparent 100%)`;
  }
  if (fadeState === "left") {
    return `linear-gradient(90deg, transparent 0, #000 ${fade}px, #000 100%)`;
  }
  return `linear-gradient(90deg, transparent 0, #000 ${fade}px, #000 calc(100% - ${fade}px), transparent 100%)`;
}
