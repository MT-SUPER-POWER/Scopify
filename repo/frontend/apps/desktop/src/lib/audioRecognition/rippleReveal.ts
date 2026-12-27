import { createDissolveFront, dissolveRadius, smooth } from "@/lib/startup/dissolve";
import type { RippleReveal } from "@/types/audioRecognition/visual";

// 给主浪后方的透明过渡留出距离。WebGL 与二维渲染使用同一张波形表。
export const REVEAL_INSET = 64;
export const PROFILE_SIZE = 1024;

function createProfile() {
  const profile = new Float32Array(PROFILE_SIZE * 4);
  for (let i = 0; i < PROFILE_SIZE; i++) {
    const d = i - REVEAL_INSET;
    const band = (center: number, width: number) => 1 - smooth(Math.abs(d - center) / width);
    // 每道亮浪前面都有一段较暗的波谷。离开主浪后，折射和白沫逐渐衰减。
    const bend = 0.031 * Math.cos((d - 10) * (Math.PI / 143)) * (1 - smooth(d / 900));
    const tint =
      0.9 * band(68, 143) +
      0.68 * band(318, 100) +
      0.37 * band(598, 100) -
      0.55 * band(182, 96) -
      0.36 * band(455, 95) -
      0.17 * band(721, 90);
    const foam = band(9, 44) + 0.87 * band(285, 27) + 0.59 * band(565, 21);
    profile[i * 4] = bend;
    profile[i * 4 + 1] = tint;
    profile[i * 4 + 2] = foam;
    profile[i * 4 + 3] = smooth(i / 78);
  }
  return profile;
}

/** 只在命中后按海面像素网格建一次波前，减少细碎的分叉以保留连续的浪环。 */
export function createRippleReveal(width: number, height: number): RippleReveal {
  const sample = createDissolveFront(width, height, 0.36);
  const distance = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      distance[y * width + x] = sample(x, y);
    }
  }
  return { distance, profile: createProfile(), radius: 0, spread: 1 };
}

export function advanceRippleReveal(reveal: RippleReveal, progress: number) {
  reveal.radius = dissolveRadius(progress);
  reveal.spread = 0.18 + 0.82 * smooth(reveal.radius / 950);
}
