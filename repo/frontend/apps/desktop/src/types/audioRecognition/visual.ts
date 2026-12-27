export interface RippleRenderer {
  /** 原点在左上，坐标归一化至 0–1，半径以视口高度为单位，标准投石强度为 1。 */
  injectDrop: (normX: number, normY: number, radius: number, strength: number) => void;
  pulseCenter: () => void;
  reveal: (durationMs: number, onComplete: () => void) => void;
  destroy: () => void;
}

/** 共用启动动画的距离单位，左上角为原点。 */
export interface RippleReveal {
  distance: Float32Array;
  profile: Float32Array;
  radius: number;
  spread: number;
}

/** 起止点重合时是水滴，否则沿整段划水，避免快速拖动留下断点。 */
export interface RippleStroke {
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  radius: number;
  strength: number;
}

export interface RippleSurface {
  resize: (width: number, height: number) => void;
  draw: (
    time: number,
    steps: number,
    strokes: readonly RippleStroke[],
    reveal?: RippleReveal,
  ) => void;
  clear: () => void;
  destroy: () => void;
}

export interface RippleRebound {
  x: number;
  y: number;
  at: number;
}
