// src/lib/player/automix/diag.ts
// Stage marks of the automix session (armed, fading, settle, dropped, and what each blend was planned
// with) into the runtime console log, which the developer log panel collects.

/** Drop a one-line stage marker into the log. Never throws into playback. */
export const diagMark = (text: string): void => {
  try {
    console.info(`[automix] ${text}`);
  } catch {
    /* logging must never break a transition */
  }
};
