import type { RippleStroke } from "@/types/audioRecognition/visual";

export const MAX_STROKES = 12;

/** 两个后端共用投影和波速。近岸横向波速仍须小于每步一格，给速度扩散留出余量。 */
export const WAVE = {
  perspective: 0.46,
  aspect: 0.62,
  speed: 0.73,
  damping: 0.991,
  edgeDamping: 0.946,
  viscosityX: 0.032,
  viscosityY: 0.013,
  heightImpulse: 3.2,
  velocityImpulse: 0.27,
} as const;

/** 用左下角为原点的连续网格坐标。投石只注入一次，拖迹按物理步平分，避免低帧率下整段同时起浪。 */
export function createStrokeBuffer() {
  const paths = new Float32Array(MAX_STROKES * 4);
  const weights = new Float32Array(MAX_STROKES * 2);

  function prepare(
    strokes: readonly RippleStroke[],
    step: number,
    steps: number,
    w: number,
    h: number,
  ) {
    let count = 0;
    for (const stroke of strokes) {
      const dx = ((stroke.x - stroke.fromX) * w) / steps;
      const dy = ((stroke.fromY - stroke.y) * h) / steps;
      const moving = dx !== 0 || dy !== 0;
      if (!moving && step) continue;
      const x = stroke.fromX * w + dx * step;
      const y = (1 - stroke.fromY) * h + dy * step;
      const p = count * 4;
      paths[p] = x;
      paths[p + 1] = y;
      paths[p + 2] = x + dx;
      paths[p + 3] = y + dy;
      // 极短的触笔移动可能在转为 float32 时重合，不能变成多次投石。
      if (moving && paths[p] === paths[p + 2] && paths[p + 1] === paths[p + 3]) continue;
      weights[count * 2] = stroke.radius * h;
      weights[count * 2 + 1] = stroke.strength;
      count++;
    }
    return count;
  }

  return { paths, weights, prepare };
}
