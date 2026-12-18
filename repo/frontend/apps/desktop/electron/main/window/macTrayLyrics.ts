import type { MacTrayLyricBitmap } from "@/types/tray";

const HOLD_MS = 1200;
/** @2x 像素/毫秒，即每秒 24pt；每帧最多移动约半个逻辑像素。 */
const PIXELS_PER_MS = 0.048;
const FRAME_MS = 1000 / 60;

/** 固定宽度内按像素平移，首尾停留；由播放时钟驱动以支持暂停。 */
export function getMacTrayLyricFrame(distance: number, elapsedMs: number) {
  if (distance <= 0) return { offset: 0, nextUpdateMs: null };
  const travelMs = distance / PIXELS_PER_MS;
  const cycleMs = HOLD_MS * 2 + travelMs;
  const phase = Math.max(0, elapsedMs) % cycleMs;
  if (phase < HOLD_MS) return { offset: 0, nextUpdateMs: HOLD_MS - phase };
  if (phase >= HOLD_MS + travelMs) return { offset: distance, nextUpdateMs: cycleMs - phase };
  return { offset: (phase - HOLD_MS) * PIXELS_PER_MS, nextUpdateMs: FRAME_MS };
}

/** 短句在透明视口内居中，长句只移动取样位置，输出尺寸始终不变。 */
export function cropMacTrayLyric(
  bitmap: MacTrayLyricBitmap,
  offset: number,
  viewportWidth: number,
) {
  const copyWidth = Math.min(bitmap.width, viewportWidth);
  const left = Math.max(0, Math.min(bitmap.width - copyWidth, Math.round(offset)));
  const paddingLeft = Math.floor((viewportWidth - copyWidth) / 2);
  const stride = viewportWidth * 4;
  const pixels = Buffer.alloc(stride * bitmap.height);
  for (let row = 0; row < bitmap.height; row += 1) {
    const start = (row * bitmap.width + left) * 4;
    bitmap.pixels.copy(pixels, row * stride + paddingLeft * 4, start, start + copyWidth * 4);
  }
  return pixels;
}
