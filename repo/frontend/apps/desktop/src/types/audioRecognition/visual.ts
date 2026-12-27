/** 采样盘的单帧参数。触点按宽高比修正后的 x、y 与归一化年龄依次存放。 */
export interface RippleSurface {
  draw: (
    head: number,
    scan: number,
    timeSec: number,
    energy: number,
    touches: Float32Array,
  ) => void;
  destroy: () => void;
}
