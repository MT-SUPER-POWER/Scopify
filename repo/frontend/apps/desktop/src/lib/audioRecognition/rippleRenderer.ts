import {
  FRAME_RATE,
  HISTORY_COLUMNS,
  HISTORY_ROWS,
  ROW_BYTES,
  type AudioHistory,
} from "@/lib/audioRecognition/audioHistory";
import { TOUCH_COUNT } from "@/lib/audioRecognition/rippleShader";
import { createRippleSurface } from "@/lib/audioRecognition/rippleSurface";
import type { AudioRecognitionPhase } from "@/types/audioRecognition/model";
import type { RippleSurface } from "@/types/audioRecognition/visual";

const TOUCH_DURATION_MS = 1_650;

/** 禁用硬件加速或上下文丢失时，铺满整屏绘制同一份采样历史的流动波环。 */
function createInkSurface(canvas: HTMLCanvasElement, history: AudioHistory): RippleSurface {
  const ctx = canvas.getContext("2d");
  return {
    draw(head, scan, timeSec, energy, touches) {
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.hypot(cx, cy);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
      grad.addColorStop(0, "#092a2e");
      grad.addColorStop(0.55, "#05191f");
      grad.addColorStop(1, "#020a0d");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.lineWidth = Math.max(1, Math.min(w, h) / 480);
      const rings = 26;
      for (let ring = 0; ring < rings; ring++) {
        const t = ring / (rings - 1);
        const age = Math.round(Math.pow(t, 1.18) * Math.min(145, HISTORY_ROWS - 1));
        const row = Math.round(head) - age;
        const hasFrame = row >= 0 && age < history.written;
        const offset = (row % HISTORY_ROWS) * ROW_BYTES;
        const level = hasFrame ? history.data[offset + 2] / 255 : 0;
        const baseR = (0.06 + t * 0.96) * maxR;
        ctx.beginPath();
        for (let x = 0; x <= HISTORY_COLUMNS; x += 4) {
          const theta = ((x % HISTORY_COLUMNS) * Math.PI * 2) / HISTORY_COLUMNS;
          const i = offset + (x % HISTORY_COLUMNS) * 4;
          const sample = hasFrame
            ? ((history.data[i] - 128) / 127) * 0.045 + (history.data[i + 3] / 255) * 0.03
            : 0;
          const swell = Math.sin(theta * 3 + timeSec * 1.1 - t * 6) * (0.008 + energy * 0.014);
          const r = baseR + (sample + swell) * Math.min(w, h);
          const px = cx + Math.sin(theta) * r;
          const py = cy - Math.cos(theta) * r;
          if (x === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(104, 240, 212, ${0.12 + level * 0.45 + (1 - t) * 0.08})`;
        ctx.stroke();
      }

      if (scan >= 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, scan * maxR * 1.05, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(218, 255, 248, ${(1 - scan) * 0.6})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const halfH = h / 2;
      for (let i = 0; i < touches.length; i += 3) {
        const age = touches[i + 2];
        if (age <= 0 || age >= 1) continue;
        const px = cx + touches[i] * halfH;
        const py = cy - touches[i + 1] * halfH;
        ctx.beginPath();
        ctx.arc(px, py, age * maxR * 1.05, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(182, 252, 238, ${(1 - age) * 0.55})`;
        ctx.stroke();
      }
    },
    destroy() {
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}

/** 驱动全视口 3D+2D 流体波浪渲染器；关闭或开启减弱动态效果时停止循环并释放 GPU 资源。 */
export function mountRippleRenderer(host: HTMLElement, history: AudioHistory) {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const touches = new Float32Array(TOUCH_COUNT * 3);
  const births = new Float64Array(TOUCH_COUNT).fill(-Infinity);
  const startMs = performance.now();
  let nextTouch = 0;
  let phase: AudioRecognitionPhase = "idle";
  let frame = 0;
  let lastWrite = -Infinity;
  let scanStart = 0;
  let smoothEnergy = 0;
  let destroyed = false;
  let canvas = document.createElement("canvas");
  let surface: RippleSurface | undefined;

  function wake() {
    if (!destroyed && !frame) frame = requestAnimationFrame(draw);
  }

  function readLatestEnergy() {
    if (history.written <= 0) return 0;
    const row = (history.written - 1) % HISTORY_ROWS;
    return history.data[row * ROW_BYTES + 2] / 255;
  }

  function draw(now: number) {
    frame = 0;
    if (destroyed) return;
    if (!surface) {
      try {
        surface = createRippleSurface(canvas, history);
        canvas.addEventListener("webglcontextlost", useFallback);
      } catch (error) {
        console.warn("全屏波浪切换为二维绘制", error);
        useFallback();
        return;
      }
    }

    const scanning = phase === "matching" && !motion.matches;
    const sliding = phase === "listening" && !motion.matches && history.written > 1;
    const remaining = sliding ? Math.max(0, 1 - ((now - lastWrite) * FRAME_RATE) / 1000) : 0;

    const targetEnergy = phase === "listening" ? readLatestEnergy() : 0;
    smoothEnergy += (targetEnergy - smoothEnergy) * (targetEnergy > smoothEnergy ? 0.28 : 0.1);

    for (let i = 0; i < TOUCH_COUNT; i++) {
      touches[i * 3 + 2] = Math.min(1, (now - births[i]) / TOUCH_DURATION_MS);
    }

    const head = Math.max(-1, history.written - 1 - Math.min(1, remaining));
    const timeSec = motion.matches ? 0.6 : (now - startMs) / 1000;
    surface.draw(
      head,
      scanning ? ((now - scanStart) / 2400) % 1 : -1,
      timeSec,
      smoothEnergy,
      touches,
    );

    if (!motion.matches) wake();
  }

  function resize() {
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(host.clientWidth * pixelRatio));
    const height = Math.max(1, Math.round(host.clientHeight * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    wake();
  }

  function useFallback() {
    canvas.removeEventListener("webglcontextlost", useFallback);
    surface?.destroy();
    canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    surface = createInkSurface(canvas, history);
    host.replaceChildren(canvas);
    resize();
  }

  function motionChanged() {
    births.fill(-Infinity);
    wake();
  }

  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  host.replaceChildren(canvas);

  const unsubscribe = history.subscribe(() => {
    lastWrite = performance.now();
    if (history.written === 0) births.fill(-Infinity);
    wake();
  });
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  motion.addEventListener("change", motionChanged);
  window.addEventListener("resize", resize);
  resize();

  return {
    setPhase(next: AudioRecognitionPhase) {
      if (next === phase) return;
      phase = next;
      if (next === "matching") scanStart = performance.now();
      wake();
    },
    pulse(clientX: number, clientY: number) {
      if (motion.matches || destroyed) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const aspect = rect.width / rect.height;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
      touches[nextTouch * 3] = nx * aspect;
      touches[nextTouch * 3 + 1] = ny;
      births[nextTouch] = performance.now();
      nextTouch = (nextTouch + 1) % TOUCH_COUNT;
      wake();
    },
    pulseCenter() {
      if (motion.matches || destroyed) return;
      touches[nextTouch * 3] = 0;
      touches[nextTouch * 3 + 1] = 0;
      births[nextTouch] = performance.now();
      nextTouch = (nextTouch + 1) % TOUCH_COUNT;
      wake();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      unsubscribe();
      observer.disconnect();
      motion.removeEventListener("change", motionChanged);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", useFallback);
      surface?.destroy();
      canvas.remove();
    },
  };
}
