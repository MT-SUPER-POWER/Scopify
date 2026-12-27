import { MAX_STROKES } from "@/lib/audioRecognition/rippleDynamics";
import { createRippleFallback } from "@/lib/audioRecognition/rippleFallback";
import { advanceRippleReveal, createRippleReveal } from "@/lib/audioRecognition/rippleReveal";
import { createRippleSurface } from "@/lib/audioRecognition/rippleSurface";
import type {
  RippleRenderer,
  RippleReveal,
  RippleStroke,
  RippleSurface,
} from "@/types/audioRecognition/visual";

const DROP_RADIUS = 0.042;
const WAKE_RADIUS = 0.036;
const STEPS_PER_SECOND = 120;

/** 优先选整倍数像素，常见的 900p 和 1080p 视口分别为 3 和 4 像素一格。 */
function gridHeight(height: number) {
  const scale = Math.max(1, Math.round(height / 288));
  return Math.max(270, Math.min(320, Math.round(height / scale)));
}

function createCanvas() {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;image-rendering:pixelated";
  return canvas;
}

/** 指针、音频共用同一套归一化水滴接口，渲染器本身不订阅音频。 */
export function mountRippleRenderer(host: HTMLElement): RippleRenderer {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointers = new Map<number, RippleStroke>();
  const strokes: RippleStroke[] = [];
  const listeners = new AbortController();
  const { signal } = listeners;
  let canvas = createCanvas();
  let surface: RippleSurface | undefined;
  let frame = 0;
  let lastFrame: number | undefined;
  let time = 0;
  let activeUntil = 0;
  let needsResize = true;
  let fallback = false;
  let reveal: RippleReveal | undefined;
  let revealStart = 0;
  let revealDuration = 0;
  let finishReveal: (() => void) | undefined;

  function wake() {
    if (!signal.aborted && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resize() {
    needsResize = true;
    wake();
  }

  function sizeCanvas() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const rows = gridHeight(height);
    const columns = Math.max(1, Math.min(2048, Math.round((width / height) * rows)));
    const w = fallback ? columns : Math.round(width * ratio);
    const h = fallback ? rows : Math.round(height * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    surface?.resize(columns, rows);
    if (finishReveal) reveal = createRippleReveal(columns, rows);
    needsResize = false;
  }

  function switchToCanvas() {
    if (signal.aborted || fallback) return;
    fallback = true;
    canvas.removeEventListener("webglcontextlost", switchToCanvas);
    surface?.destroy();
    // 已经获取过 WebGL 上下文的画布不能改取 2D 上下文。
    canvas = createCanvas();
    surface = createRippleFallback(canvas);
    host.replaceChildren(canvas);
    resize();
  }

  function draw(now: number) {
    frame = 0;
    if (signal.aborted || document.hidden) return;
    const elapsed = lastFrame === undefined ? 0 : now - lastFrame;
    // 平静时和软件绘制时只需约 30 帧，避免高刷屏上空转。
    const active = strokes.length > 0 || time < activeUntil || finishReveal !== undefined;
    if (!needsResize && elapsed < (active && !fallback ? 8 : 32)) {
      wake();
      return;
    }

    lastFrame = now;
    const lastStep = Math.round(time * STEPS_PER_SECOND);
    if (!motion.matches) time += Math.min(1 / 15, elapsed / 1000);
    if (strokes.length) activeUntil = time + 4;
    try {
      surface ??= createRippleSurface(canvas);
      if (needsResize) sizeCanvas();
      if (reveal && finishReveal) {
        const progress = (now - revealStart) / revealDuration;
        if (motion.matches || progress >= 1) {
          const complete = finishReveal;
          finishReveal = undefined;
          complete();
          return;
        }
        advanceRippleReveal(reveal, Math.max(0, progress));
      }
      if (activeUntil && (motion.matches || time >= activeUntil)) {
        surface.clear();
        activeUntil = 0;
      }
      // 两种后端共用固定物理步长。长时间挂起后最多补八步。
      const steps = activeUntil ? Math.round(time * STEPS_PER_SECOND) - lastStep : 0;
      surface.draw(time, strokes.length ? Math.max(1, steps) : steps, strokes, reveal);
    } catch (error) {
      if (fallback) throw error;
      console.warn("水面切换为二维绘制", error);
      switchToCanvas();
      return;
    }

    for (const stroke of strokes) {
      stroke.fromX = stroke.x;
      stroke.fromY = stroke.y;
    }
    strokes.length = 0;
    if (!motion.matches) wake();
  }

  function injectDrop(normX: number, normY: number, radius: number, strength: number) {
    if (motion.matches || signal.aborted || strokes.length >= MAX_STROKES) return;
    if (![normX, normY, radius, strength].every(Number.isFinite) || radius <= 0 || !strength)
      return;
    const x = Math.max(0, Math.min(1, normX));
    const y = Math.max(0, Math.min(1, normY));
    strokes.push({
      fromX: x,
      fromY: y,
      x,
      y,
      radius: Math.max(0.012, Math.min(0.25, radius)),
      strength: Math.max(-2, Math.min(2, strength)),
    });
    wake();
  }

  function pointerDown(event: PointerEvent) {
    if (motion.matches || event.button !== 0) return;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    host.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {
      fromX: x,
      fromY: y,
      x,
      y,
      radius: WAKE_RADIUS,
      strength: 0.2,
    });
    injectDrop(x, y, DROP_RADIUS, 1);
  }

  function pointerMove(event: PointerEvent) {
    const stroke = pointers.get(event.pointerId);
    if (!stroke) return;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    // 保留最后一个指针坐标。同一帧回到起点时取消线段，避免被当成投石。
    const index = strokes.indexOf(stroke);
    stroke.x = x;
    stroke.y = y;
    if (x === stroke.fromX && y === stroke.fromY) {
      if (index >= 0) strokes.splice(index, 1);
      return;
    }
    if (index < 0 && strokes.length < MAX_STROKES) strokes.push(stroke);
    wake();
  }

  function release(event: PointerEvent) {
    if (event.type === "pointerup") pointerMove(event);
    pointers.delete(event.pointerId);
  }

  function resetInput() {
    for (const id of pointers.keys()) {
      if (host.hasPointerCapture(id)) host.releasePointerCapture(id);
    }
    pointers.clear();
    strokes.length = 0;
  }

  function motionChanged() {
    resetInput();
    lastFrame = undefined;
    resize();
  }

  function visibilityChanged() {
    resetInput();
    cancelAnimationFrame(frame);
    frame = 0;
    lastFrame = undefined;
    if (!document.hidden) resize();
  }

  // 宿主是整片海面的触摸目标，浏览器默认的点击高亮会让整屏闪暗。
  const tapHighlight = "-webkit-tap-highlight-color";
  const oldHighlight = host.style.getPropertyValue(tapHighlight);
  const oldPriority = host.style.getPropertyPriority(tapHighlight);
  host.style.setProperty(tapHighlight, "transparent");
  host.replaceChildren(canvas);
  canvas.addEventListener("webglcontextlost", switchToCanvas, { signal });
  host.addEventListener("pointerdown", pointerDown, { signal });
  host.addEventListener("pointermove", pointerMove, { signal });
  host.addEventListener("pointerup", release, { signal });
  host.addEventListener("pointercancel", release, { signal });
  host.addEventListener("lostpointercapture", release, { signal });
  window.addEventListener("blur", resetInput, { signal });
  window.addEventListener("resize", resize, { signal });
  document.addEventListener("visibilitychange", visibilityChanged, { signal });
  motion.addEventListener("change", motionChanged, { signal });
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  wake();

  return {
    injectDrop,
    pulseCenter: () => injectDrop(0.5, 0.5, DROP_RADIUS, 1),
    reveal(durationMs, onComplete) {
      if (motion.matches || durationMs <= 0) {
        onComplete();
        return;
      }
      resetInput();
      revealStart = performance.now();
      revealDuration = durationMs;
      finishReveal = onComplete;
      resize();
    },
    destroy() {
      if (signal.aborted) return;
      finishReveal = undefined;
      listeners.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      resetInput();
      surface?.destroy();
      canvas.remove();
      host.style.setProperty(tapHighlight, oldHighlight, oldPriority);
    },
  };
}
