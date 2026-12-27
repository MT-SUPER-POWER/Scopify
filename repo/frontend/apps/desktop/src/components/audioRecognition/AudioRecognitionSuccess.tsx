import { RECOGNITION_EXIT } from "@/constants/audioRecognition";

// 旋转作用在球的外层，避开麦克风音量脉冲。下落的距离是两行提示和上边距的一半。
const MATCH_MOTION = `
@keyframes scopify-match-turn {
  0% {
    transform: perspective(580px) rotate3d(.18, .6, 1, 0deg);
    animation-timing-function: cubic-bezier(.38, 0, .8, .55);
  }
  40% {
    transform: perspective(580px) translateY(-12px) rotate3d(.18, .6, 1, 178deg) scale(.96);
    animation-timing-function: cubic-bezier(.18, .62, .42, 1);
  }
  78%  { transform: perspective(580px) translateY(-1px) rotate3d(.18, .6, 1, 366deg) scale(1.09); }
  100% { transform: perspective(580px) rotate3d(.18, .6, 1, 360deg); }
}
@keyframes scopify-match-sweep {
  from { transform: rotate(-90deg); stroke-dashoffset: .24; }
  to   { transform: rotate(330deg); stroke-dashoffset: 1; }
}
@keyframes scopify-match-check {
  from { stroke-dashoffset: 1; }
  to   { stroke-dashoffset: 0; }
}
@keyframes scopify-match-halo {
  from { transform: scale(.82); opacity: .9; }
  to   { transform: scale(1.65); opacity: 0; }
}
@keyframes scopify-match-dive {
  0%   { transform: translateY(0) scale(1); opacity: 1; }
  28%  { transform: translateY(-.4rem) scale(1.045); }
  88%  { opacity: 1; }
  100% { transform: translateY(2.875rem) scale(.04); opacity: 0; }
}
@media (prefers-reduced-motion: no-preference) {
  [data-recognition-exit="confirm"] [data-match-orb] {
    animation: scopify-match-turn 520ms ease-in-out;
  }
  [data-recognition-exit="confirm"] [data-match-sweep] {
    animation: scopify-match-sweep 410ms ease-in both;
  }
  [data-recognition-exit="confirm"] [data-match-check] {
    animation: scopify-match-check ${RECOGNITION_EXIT.checkDurationMs}ms ${RECOGNITION_EXIT.checkDelayMs}ms ease-out both;
  }
  [data-recognition-exit="confirm"] [data-match-orb]::after {
    content: "";
    position: absolute;
    inset: 0;
    opacity: 0;
    border: 2px solid #c7faff;
    border-radius: 50%;
    animation: scopify-match-halo 490ms 450ms ease-out forwards;
  }
  [data-recognition-exit="dive"] [data-match-orb] {
    animation: scopify-match-dive ${RECOGNITION_EXIT.diveMs}ms ease-in both;
  }
}
[data-recognition-exit="reveal"] [data-match-orb] {
  visibility: hidden;
}
[data-recognition-exit="dive"] [data-match-ui],
[data-recognition-exit="reveal"] [data-match-ui] {
  opacity: 0;
  transition: opacity 210ms ease-out;
  pointer-events: none;
}
`;

/** 选取历史记录和减弱动态效果时直接显示完成标记。 */
export function AudioRecognitionSuccess() {
  return (
    <>
      <style>{MATCH_MOTION}</style>
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="size-16"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1"
      >
        <circle
          data-match-sweep=""
          cx="32"
          cy="32"
          r="22"
          pathLength="1"
          strokeDashoffset="1"
          strokeWidth="5"
          className="origin-center"
        />
        <path data-match-check="" d="M14 33L26 45L51 19" pathLength="1" strokeWidth="7" />
      </svg>
    </>
  );
}
