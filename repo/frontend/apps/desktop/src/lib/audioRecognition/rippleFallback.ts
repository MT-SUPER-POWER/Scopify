import { createStrokeBuffer, WAVE } from "@/lib/audioRecognition/rippleDynamics";
import {
  FOAM_CELLS,
  FOAM_DISTANCE_SCALE,
  FOAM_SIZE,
  getFoamTile,
  SEA_COLORS,
} from "@/lib/audioRecognition/rippleFoam";
import { PROFILE_SIZE, REVEAL_INSET } from "@/lib/audioRecognition/rippleReveal";
import type { RippleReveal, RippleSurface } from "@/types/audioRecognition/visual";

function smoothstep(low: number, high: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function verticalScale(depth: number) {
  return depth * WAVE.aspect * (0.5 + 0.5 * depth);
}

/** 波场与泡沫沿用同一张周期表，避免每格反复计算三角函数。 */
function createWaves() {
  const table = new Float32Array(8192);
  const phase = table.length / (2 * Math.PI);
  const mask = table.length - 1;
  for (let i = 0; i < table.length; i++) table[i] = Math.sin(i / phase);
  return {
    sin: (angle: number) => table[(angle * phase) & mask],
    cos: (angle: number) => table[(angle * phase + table.length / 4) & mask],
  };
}

/** 对齐 WebGL 的 REPEAT 与线性距离采样。着色前再做一次硬阈值判定。 */
function foamDistance(tile: Uint8Array, u: number, v: number) {
  const x = u * (FOAM_SIZE / FOAM_CELLS) - 0.5;
  const y = v * (FOAM_SIZE / FOAM_CELLS) - 0.5;
  const left = Math.floor(x);
  const row = Math.floor(y);
  const mask = FOAM_SIZE - 1;
  const x0 = left & mask;
  const x1 = (left + 1) & mask;
  const y0 = (row & mask) * FOAM_SIZE;
  const y1 = ((row + 1) & mask) * FOAM_SIZE;
  const dx = x - left;
  const a = tile[y0 + x0] * (1 - dx) + tile[y0 + x1] * dx;
  const b = tile[y1 + x0] * (1 - dx) + tile[y1 + x1] * dx;
  return (a + (b - a) * (y - row) - 128) / FOAM_DISTANCE_SCALE;
}

function paintSea(
  frame: ImageData,
  field: ReturnType<typeof createWaveField>,
  tile: Uint8Array,
  marks: Uint8Array,
  waves: ReturnType<typeof createWaves>,
  t: number,
) {
  const { width: w, height: h, data } = frame;
  const { SHADOW, OCEAN, AZURE, SKY, ECHO, FOAM, RIM, CREST } = SEA_COLORS;
  const { sin, cos } = waves;
  const { current, previous, velocity } = field;

  // 波场和 WebGL 一样从左下起算，只在写入 ImageData 时翻转行号。
  for (let y = 0; y < h; y++) {
    const py = (y + 0.5) / h - 0.5;
    const depth = 1 - WAVE.perspective * py;
    const scaleY = verticalScale(depth);
    const width = Math.max(0.83, Math.min(1.64, 300 / (h * depth * depth)));
    let diagonal = 0;
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      const px = (x + 0.5 - w * 0.5) / h;
      const speed = velocity[i];
      const height = current[i] - speed;
      const dx = (previous[x ? i - 1 : i] - previous[x < w - 1 ? i + 1 : i]) * 0.5 * depth;
      const dy = (previous[y ? i - w : i] - previous[y < h - 1 ? i + w : i]) * 0.5 * scaleY;
      const slope = Math.sqrt(dx * dx + dy * dy);
      const lift = smoothstep(0.035, 0.22, height + 1.6 * slope);
      const offset = (0.012 * lift) / (0.035 + slope);
      const pushX = dx * offset;
      const pushY = (dy * offset * scaleY) / depth;
      const flowX =
        0.028 * sin(11 * py + 4 * px - 0.62 * t) + 0.015 * cos(13 * px - 8 * py + 0.44 * t);
      const flowY =
        0.013 * sin(15 * px + 7 * py + 0.56 * t) + 0.012 * cos(8 * px - 11 * py - 0.39 * t);
      const u = (px + 0.88 * flowX) / depth;
      const v = (py + 0.88 * flowY) / depth;
      const curlX =
        0.014 * sin(38 * v + 9 * u + 0.73 * t) + 0.007 * cos(23 * u - 41 * v - 0.52 * t);
      const curlY =
        0.006 * sin(31 * u - 23 * v - 0.67 * t) + 0.004 * cos(45 * u + 37 * v + 0.74 * t);
      const swell =
        sin(21 * v + 3 * u - 0.44 * t) +
        0.74 * cos(10 * u - 29 * v + 0.61 * t) +
        0.47 * sin(32 * v + 19 * u + 0.32 * t);
      const echo = foamDistance(
        tile,
        (u + 0.45 * curlX - 0.46 * pushX) * 3.7 * 1.05 + 0.11 - 0.032 * t,
        (v + 0.45 * curlY - 0.46 * pushY) * 8.55 * 1.05 + 0.18 + 0.012 * t,
      );
      const lace = foamDistance(
        tile,
        (u + curlX - pushX) * 3.7 - 0.053 * t,
        (v + curlY - pushY) * 8.55 + 0.032 * t,
      );

      let sea: readonly number[] = swell > 0 ? AZURE : OCEAN;
      if (swell < -1.43) sea = SHADOW;
      if (swell > 1.65) sea = SKY;
      if (echo < 0.038 * width + 0.003 * swell + 0.009 * lift) sea = ECHO;
      const foam = lace < 0.018 * width + 0.002 * swell + 0.006 * lift;
      let crest = false;
      let wash = false;
      // 即使流向和短波都取最大值也翻不出泡沫时，跳过浪尖计算。
      if (height + 8 * slope + 1.5 * Math.abs(speed) > 0.05) {
        const chop =
          0.49 * sin(68 * u + 78 * v + 0.83 * t + swell) +
          0.32 * cos(31 * u - 89 * v - 0.52 * t) +
          0.19 * sin(128 * u + 64 * v + 0.41 * t + 1.3 * swell);
        const bendX = 42 * flowX + 0.72 * swell + 1.6 * chop;
        const bendY = 48 * flowY + 2.1 * chop + 0.45 * swell;
        const warp = 1 - smoothstep(0.4, 1.1, Math.abs(height) + 1.3 * slope);
        const ridge = height + (dx * bendX + dy * bendY) * warp;
        const threshold = Math.max(0.063, 0.139 + 0.133 * chop + 0.019 * swell);
        crest = ridge - (1.37 + 1.07 * chop) * slope + 1.45 * speed > threshold;
        wash = ridge - 1.34 * speed + (0.5 - 0.53 * chop) * slope > 0.85 * threshold;
      }

      // 复用前一行与右侧的标记，按主白沫、浪尖、冰蓝水脚的优先级合成。
      const neighbor = Math.max(marks[x], marks[x + 1], diagonal);
      diagonal = marks[x];
      marks[x] = foam ? 3 : crest ? 2 : wash ? 1 : 0;
      if (crest) sea = CREST;
      else if (foam || neighbor === 3) sea = FOAM;
      else if (neighbor === 2) sea = RIM;
      else if (wash || neighbor === 1) sea = ECHO;
      const pixel = ((h - 1 - y) * w + x) * 4;
      data[pixel] = sea[0];
      data[pixel + 1] = sea[1];
      data[pixel + 2] = sea[2];
      data[pixel + 3] = 255;
    }
  }
  marks.fill(0);
}

function createWaveField(w: number, h: number) {
  const interior = new Float32Array(w * h);
  for (let i = 0; i < interior.length; i++) {
    const x = (i % w) + 0.5;
    const y = Math.floor(i / w) + 0.5;
    interior[i] = smoothstep(0, 14, Math.min(x, y, w - x, h - y));
  }
  return {
    current: new Float32Array(w * h),
    previous: new Float32Array(w * h),
    velocity: new Float32Array(w * h),
    lastVelocity: new Float32Array(w * h),
    speed: new Float32Array(w * h),
    interior,
    left: w,
    right: -1,
    bottom: h,
    top: -1,
  };
}

/** 同一帧的补步共用流速，避免反复采样同一时刻的海流。 */
function updateSpeed(
  speed: Float32Array,
  waves: ReturnType<typeof createWaves>,
  w: number,
  h: number,
  time: number,
) {
  for (let y = 0; y < h; y++) {
    const py = (y + 0.5) / h - 0.5;
    const a = 43 * py - 0.44 * time;
    const b = -34 * py + 0.61 * time;
    for (let x = 0; x < w; x++) {
      const px = (x + 0.5 - 0.5 * w) / h;
      const drift = 0.034 * waves.sin(26 * px + a) + 0.021 * waves.cos(39 * px + b);
      speed[y * w + x] = WAVE.speed * (1 + drift);
    }
  }
}

/** 与着色器共用九点差分。边缘索引钳在当前行列，避免左右两岸串波。 */
function advance(field: ReturnType<typeof createWaveField>, w: number, h: number) {
  if (field.right < field.left) return;
  // 九点模板每步最多触及相邻一格，尚未被波及的区域保持为零。
  field.left = Math.max(0, field.left - 1);
  field.right = Math.min(w - 1, field.right + 1);
  field.bottom = Math.max(0, field.bottom - 1);
  field.top = Math.min(h - 1, field.top + 1);
  const { current, previous, velocity, lastVelocity, interior } = field;
  for (let y = field.bottom; y <= field.top; y++) {
    const py = (y + 0.5) / h - 0.5;
    const depth = 1 - WAVE.perspective * py;
    const scaleY = verticalScale(depth);
    const below = y ? -w : 0;
    const above = y < h - 1 ? w : 0;
    for (let x = field.left; x <= field.right; x++) {
      const i = y * w + x;
      const sx = depth * field.speed[i];
      const sy = scaleY * field.speed[i];
      const l = x ? i - 1 : i;
      const r = x < w - 1 ? i + 1 : i;
      const b = i + below;
      const t = i + above;
      const across = current[l] + current[r];
      const dx = across - 2 * current[i];
      const dy = current[b] + current[t] - 2 * current[i];
      let v: number;
      if (!y || y === h - 1) v = sy * dy;
      else if (!x || x === w - 1) v = sx * dx;
      else {
        const corners = current[b - 1] + current[b + 1] + current[t - 1] + current[t + 1];
        const lapY = 0.5 * dy + 0.25 * (corners - 2 * across);
        v =
          velocity[i] +
          sx * sx * dx +
          sy * sy * lapY +
          WAVE.viscosityX * (velocity[l] + velocity[r] - 2 * velocity[i]) +
          WAVE.viscosityY * (velocity[b] + velocity[t] - 2 * velocity[i]);
      }
      v *= WAVE.edgeDamping + (WAVE.damping - WAVE.edgeDamping) * interior[i];
      lastVelocity[i] = v;
      previous[i] = (current[i] + v) * (0.998 + 0.0016 * interior[i]);
    }
  }
  field.current = previous;
  field.previous = current;
  field.velocity = lastVelocity;
  field.lastVelocity = velocity;
}

/** Canvas 只遍历轨迹附近的网格。相邻线段端点互补，长拖迹和短拖迹用相同的力度。 */
function disturb(
  field: ReturnType<typeof createWaveField>,
  input: ReturnType<typeof createStrokeBuffer>,
  index: number,
  w: number,
  h: number,
) {
  const { paths, weights } = input;
  const x0 = paths[4 * index];
  const y0 = paths[4 * index + 1];
  const x1 = paths[4 * index + 2];
  const y1 = paths[4 * index + 3];
  const radius = weights[2 * index];
  const strength = weights[2 * index + 1];
  const startY = Math.max(0, Math.floor(Math.min(y0, y1) - 2 * radius));
  const endY = Math.min(h - 1, Math.floor(Math.max(y0, y1) + 2 * radius));
  field.bottom = Math.min(field.bottom, startY);
  field.top = Math.max(field.top, endY);
  for (let y = startY; y <= endY; y++) {
    const depth = 1 - WAVE.perspective * ((y + 0.5) / h - 0.5);
    const scaleY = verticalScale(depth);
    const dy = (y + 0.5 - y0) / scaleY;
    const lineX = (x1 - x0) / depth;
    const lineY = (y1 - y0) / scaleY;
    const length = Math.hypot(lineX, lineY);
    const startX = Math.max(0, Math.floor(Math.min(x0, x1) - 2 * radius * depth));
    const endX = Math.min(w - 1, Math.floor(Math.max(x0, x1) + 2 * radius * depth));
    field.left = Math.min(field.left, startX);
    field.right = Math.max(field.right, endX);
    for (let x = startX; x <= endX; x++) {
      const dx = (x + 0.5 - x0) / depth;
      let impulse: number;
      if (length === 0) {
        const q = (4 * (dx * dx + dy * dy)) / (radius * radius);
        impulse = (1 - q) * Math.exp(-q);
      } else {
        const along = (dx * lineX + dy * lineY) / length;
        const across = (dy * lineX - dx * lineY) / (length * radius);
        const span = radius * 0.62;
        const weight = smoothstep(-span, span, along) - smoothstep(-span, span, along - length);
        const q = 3 * across * across;
        impulse = (1 - 2 * q) * Math.exp(-q) * weight;
      }
      const i = y * w + x;
      field.current[i] += WAVE.heightImpulse * strength * impulse;
      field.velocity[i] += WAVE.velocityImpulse * strength * impulse;
    }
  }
}

/** 和 WebGL 合成阶段共用波前，折射只需重新采样浪尖附近的像素。 */
function revealSea(sea: ImageData, output: ImageData, reveal: RippleReveal) {
  const { data, width, height } = output;
  const { profile, distance, radius, spread } = reveal;
  data.set(sea.data);
  for (let i = 0; i < distance.length; i++) {
    const index = Math.floor((distance[i] - radius) / spread) + REVEAL_INSET;
    if (index >= PROFILE_SIZE) continue;
    const offset = i * 4;
    if (index <= 0) {
      data[offset + 3] = 0;
      continue;
    }
    const x = i % width;
    const y = Math.floor(i / width);
    const dx = x + 0.5 - width / 2;
    const dy = y + 0.5 - height / 2;
    const wave = index * 4;
    const shift = (height * profile[wave] * spread) / Math.max(1, Math.sqrt(dx * dx + dy * dy));
    const u = Math.min(width - 1, Math.max(0, Math.round(x + dx * shift)));
    const v = Math.min(height - 1, Math.max(0, Math.round(y + dy * shift)));
    const sample = (v * width + u) * 4;
    const tint = profile[wave + 1] > 0 ? SEA_COLORS.ECHO : SEA_COLORS.SHADOW;
    const wash = Math.abs(profile[wave + 1]);
    const crest = profile[wave + 2];
    for (let c = 0; c < 3; c++) {
      const water = sea.data[sample + c];
      const tinted = water + (tint[c] - water) * wash;
      data[offset + c] = tinted + (SEA_COLORS.CREST[c] - tinted) * crest;
    }
    data[offset + 3] = 255 * profile[wave + 3];
  }
  return output;
}

export function createRippleFallback(canvas: HTMLCanvasElement): RippleSurface {
  const ctx = canvas.getContext("2d");
  const tile = getFoamTile();
  const waves = createWaves();
  const input = createStrokeBuffer();
  let frame: ImageData;
  let revealed: ImageData | undefined;
  let field: ReturnType<typeof createWaveField>;
  let marks: Uint8Array;

  return {
    resize(w, h) {
      if (!ctx || (frame?.width === w && frame.height === h)) return;
      frame = ctx.createImageData(w, h);
      revealed = undefined;
      field = createWaveField(w, h);
      marks = new Uint8Array(w + 1);
    },
    clear() {
      if (!field) return;
      field.current.fill(0);
      field.previous.fill(0);
      field.velocity.fill(0);
      field.lastVelocity.fill(0);
      field.left = frame.width;
      field.right = -1;
      field.bottom = frame.height;
      field.top = -1;
    },
    draw(time, steps, strokes, reveal) {
      if (!ctx) return;
      const { width: w, height: h } = frame;
      if (steps) updateSpeed(field.speed, waves, w, h, time);
      for (let step = 0; step < steps; step++) {
        advance(field, w, h);
        const count = input.prepare(strokes, step, steps, w, h);
        for (let i = 0; i < count; i++) disturb(field, input, i, w, h);
      }
      paintSea(frame, field, tile, marks, waves, time);
      if (reveal && reveal.radius > 0) {
        revealed ??= ctx.createImageData(w, h);
        ctx.putImageData(revealSea(frame, revealed, reveal), 0, 0);
      } else {
        ctx.putImageData(frame, 0, 0);
      }
    },
    destroy() {
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
