/** 命中后在海面下渲染搜索页。慢请求超过等待上限时，交给搜索页自己的加载状态。 */
export const RECOGNITION_EXIT = {
  checkDelayMs: 325,
  checkDurationMs: 260,
  confirmMs: 1_050,
  maxWaitMs: 1_750,
  diveMs: 320,
  impactMs: 120,
  revealMs: 1_050,
  historyHoldMs: 480,
  historyMaxWaitMs: 850,
  fadeMs: 350,
} as const;
