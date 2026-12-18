import { useCallback, useEffect, useRef, useState } from "react";

import {
  getActiveTransitionCue,
  shouldDrawCue,
  subscribeToTransitionCue,
  type TransitionCue,
} from "@/lib/player/automix/transitionCue";
import { useAutomixStore } from "@/store/module/automix";

// 智能过渡进行时的画面：一个圆环，由两首歌共享。移植自 Folia 的 AutomixTransitionAnimation。
// 环上一个移动的点在整个过渡时长里转一圈：点之后是出场曲目，之前是入场曲目的剩余，
// 环外的刻度是两首歌交接的时刻，环按出场曲目的速度呼吸。画面不接收任何点击，
// 任意按键或鼠标点击都会让它淡出。没有使用动画库，全部走 Web Animations API。

const RING_PATH = "M100 34A66 66 0 0 1 100 166A66 66 0 0 1 100 34";
const RING_RADIUS = 66;
const ENTER_MS = 760;
const EXIT_MS = 700;
const DISMISS_MS = 520;
// 会话在过渡结束 150ms 后才宣告结束，落在淡出中段；靠近自然结束时不当作打断。
const NORMAL_END_SLACK_MS = 400;

interface DrawnRun {
  cue: TransitionCue;
  startAtMs: number;
}

const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const isDrawEnabled = () => {
  const { enabled, transitionAnimation, mode } = useAutomixStore.getState();
  return enabled && transitionAnimation && mode === "automix";
};

// 挂载时就要问一次正在进行的过渡：设置页预览与挂载发生在同一次点击里，公告早于订阅。
const readRunningCue = (): DrawnRun | null => {
  const running = getActiveTransitionCue();
  if (!running) return null;
  return shouldDrawCue(running.cue, isDrawEnabled(), "ring")
    ? { cue: running.cue, startAtMs: running.elapsedMs }
    : null;
};

export function AutomixTransitionOverlay() {
  const enabled = useAutomixStore((state) => state.enabled);
  const transitionAnimation = useAutomixStore((state) => state.transitionAnimation);
  const mode = useAutomixStore((state) => state.mode);
  if (!enabled || !transitionAnimation || mode !== "automix") return null;
  return <TransitionRing />;
}

function TransitionRing() {
  const [run, setRun] = useState<DrawnRun | null>(readRunningCue);
  const cue = run?.cue ?? null;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const bloomRef = useRef<HTMLDivElement | null>(null);
  const pulseRef = useRef<HTMLDivElement | null>(null);
  const outgoingRef = useRef<SVGPathElement | null>(null);
  const incomingRef = useRef<SVGPathElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const animationsRef = useRef<Animation[]>([]);
  const dismissRef = useRef<Animation | null>(null);
  const leavingRef = useRef(false);
  const endsAtRef = useRef(0);

  const dismiss = useCallback(() => {
    if (leavingRef.current) return;
    const root = rootRef.current;
    if (!root) {
      setRun(null);
      return;
    }
    leavingRef.current = true;
    // 暂停而不是取消：取消会让所有属性回到起点，闪一帧满环。
    for (const animation of animationsRef.current) animation.pause();
    const from = Number(getComputedStyle(root).opacity) || 0;
    const fade = root.animate([{ opacity: from }, { opacity: 0 }], {
      duration: DISMISS_MS,
      easing: "ease-out",
      fill: "forwards",
    });
    dismissRef.current = fade;
    fade.onfinish = () => setRun(null);
  }, []);

  useEffect(
    () =>
      subscribeToTransitionCue((next) => {
        if (next === null) {
          // 结束公告：自然结束时淡出自己会处理，只有明显提前才是打断。
          if (performance.now() < endsAtRef.current - NORMAL_END_SLACK_MS) dismiss();
          return;
        }
        if (!shouldDrawCue(next, isDrawEnabled(), "ring")) return;
        dismissRef.current?.cancel();
        dismissRef.current = null;
        leavingRef.current = false;
        setRun({ cue: next, startAtMs: 0 });
      }),
    [dismiss],
  );

  useEffect(() => {
    endsAtRef.current = run ? performance.now() + run.cue.seconds * 1000 - run.startAtMs : 0;
  }, [run]);

  useEffect(() => {
    if (!cue) return;
    const onKey = () => dismiss();
    const onMouse = (event: MouseEvent) => {
      if (event.button === 0) dismiss();
    };
    window.addEventListener("keydown", onKey, { capture: true, passive: true });
    window.addEventListener("mousedown", onMouse, { capture: true, passive: true });
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("mousedown", onMouse, { capture: true });
    };
  }, [cue, dismiss]);

  useEffect(() => {
    if (!run) return;
    const { cue: drawn, startAtMs } = run;
    const root = rootRef.current;
    const bloom = bloomRef.current;
    const pulse = pulseRef.current;
    const outgoing = outgoingRef.current;
    const incoming = incomingRef.current;
    const head = headRef.current;
    if (!root || !bloom || !pulse || !outgoing || !incoming || !head) return;

    const calm = prefersReducedMotion();
    const total = drawn.seconds * 1000;
    const base = { duration: total, easing: "linear", fill: "both" } as const;
    const animations: Animation[] = [];

    const enter = Math.min(ENTER_MS / total, 0.4);
    const exit = Math.min(EXIT_MS / total, 0.4);
    animations.push(
      root.animate(
        [
          { opacity: 0, offset: 0 },
          { opacity: 1, offset: enter },
          { opacity: 1, offset: 1 - exit },
          { opacity: 0, offset: 1 },
        ],
        base,
      ),
      bloom.animate(
        [
          { opacity: 0, offset: 0 },
          { opacity: 1, offset: enter },
          { opacity: 1, offset: 1 - exit },
          { opacity: 0, offset: 1 },
        ],
        base,
      ),
      // pathLength=1：出场弧从起点长出，入场弧从当前点缩到终点。
      outgoing.animate(
        [
          { strokeDasharray: "0 1", offset: 0 },
          { strokeDasharray: "1 1", offset: 1 },
        ],
        base,
      ),
      incoming.animate(
        [
          { strokeDasharray: "1 1", strokeDashoffset: "0", offset: 0 },
          { strokeDasharray: "0 1", strokeDashoffset: "-1", offset: 1 },
        ],
        base,
      ),
    );
    if (!calm) {
      animations.push(
        head.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], base),
      );
      if (drawn.periodSec && drawn.periodSec > 0.2 && drawn.periodSec < 2) {
        animations.push(
          pulse.animate(
            [{ transform: "scale(1)" }, { transform: "scale(1.018)" }, { transform: "scale(1)" }],
            {
              duration: drawn.periodSec * 1000,
              iterations: Infinity,
              easing: "ease-in-out",
            },
          ),
        );
      }
    }
    for (const animation of animations) animation.currentTime = Math.min(startAtMs, total);
    animationsRef.current = animations;
    animations[0].onfinish = () => {
      if (!leavingRef.current) setRun(null);
    };

    return () => {
      for (const animation of animations) animation.cancel();
      animationsRef.current = [];
    };
  }, [run]);

  if (!cue) return null;

  const swapRad = ((cue.crossover * 360 - 90) * Math.PI) / 180;
  const tickX = Math.cos(swapRad);
  const tickY = Math.sin(swapRad);

  return (
    <div
      ref={rootRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[170] flex items-center justify-center text-brand"
      style={{ opacity: 0 }}
    >
      <div className="relative" style={{ width: 176, height: 176 }}>
        <div
          ref={bloomRef}
          className="absolute -inset-8"
          style={{
            opacity: 0,
            background:
              "radial-gradient(circle at 50% 50%, color-mix(in srgb, currentColor 18%, transparent) 0%, color-mix(in srgb, currentColor 7%, transparent) 42%, transparent 68%)",
          }}
        />
        <div ref={pulseRef} className="absolute inset-0">
          <svg
            viewBox="0 0 200 200"
            width="100%"
            height="100%"
            fill="none"
            style={{ filter: "drop-shadow(0 1px 12px rgba(0, 0, 0, 0.4))" }}
          >
            <path d={RING_PATH} stroke="currentColor" strokeOpacity={0.12} strokeWidth={1.25} />
            <path
              ref={outgoingRef}
              d={RING_PATH}
              pathLength={1}
              stroke="currentColor"
              strokeOpacity={0.45}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
            <path
              ref={incomingRef}
              d={RING_PATH}
              pathLength={1}
              stroke="currentColor"
              strokeWidth={2.25}
              strokeLinecap="round"
            />
            <g style={{ opacity: 0.3 }}>
              <line
                x1={100 + tickX * (RING_RADIUS + 8)}
                y1={100 + tickY * (RING_RADIUS + 8)}
                x2={100 + tickX * (RING_RADIUS + 15)}
                y2={100 + tickY * (RING_RADIUS + 15)}
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
            </g>
            <g ref={headRef} style={{ transformBox: "view-box", transformOrigin: "100px 100px" }}>
              <circle cx={100} cy={100 - RING_RADIUS} r={7} fill="currentColor" opacity={0.16} />
              <circle cx={100} cy={100 - RING_RADIUS} r={2.6} fill="currentColor" />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
