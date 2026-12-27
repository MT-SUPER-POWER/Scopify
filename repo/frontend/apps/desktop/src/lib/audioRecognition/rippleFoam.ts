/** 两个后端共用的硬边色阶，数值为 sRGB 字节。 */
export const SEA_COLORS = {
  SHADOW: [20, 112, 203],
  OCEAN: [28, 139, 224],
  AZURE: [34, 150, 232],
  SKY: [86, 191, 247],
  ECHO: [120, 214, 255],
  FOAM: [244, 251, 255],
  RIM: [206, 239, 255],
  CREST: [255, 255, 255],
} as const;

/** 边长取 2 的幂，便于 Canvas 逐格采样时用位掩码循环寻址。 */
export const FOAM_CELLS = 8;
export const FOAM_SIZE = FOAM_CELLS * 64;
export const FOAM_DISTANCE_SCALE = 384;

let cachedTile: Uint8Array | undefined;

/** 只在首次打开时生成 256 KiB 轮廓。尺寸变化、重新打开和切换后端均不依赖新的图案。 */
export function getFoamTile() {
  cachedTile ??= createFoamTile();
  return cachedTile;
}

/** 在环面上从泡沫中挖出圆弧，编码到边界的有符号距离。 */
function createFoamTile() {
  let seed = 24;
  function random() {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    return seed / 2 ** 32;
  }
  const bubbles = Array.from({ length: FOAM_CELLS ** 2 }, () => ({
    x: 0.18 + random() * 0.64,
    y: 0.18 + random() * 0.64,
    radius: 0.2 * random(),
  }));
  const tile = new Uint8Array(FOAM_SIZE ** 2);
  for (let y = 0; y < FOAM_SIZE; y++) {
    const v = ((y + 0.5) * FOAM_CELLS) / FOAM_SIZE;
    const cellY = Math.floor(v);
    for (let x = 0; x < FOAM_SIZE; x++) {
      const u = ((x + 0.5) * FOAM_CELLS) / FOAM_SIZE;
      const cellX = Math.floor(u);
      let first = 10;
      let second = 10;
      let third = 10;
      for (let j = cellY - 1; j <= cellY + 1; j++) {
        const row = ((j + FOAM_CELLS) % FOAM_CELLS) * FOAM_CELLS;
        for (let i = cellX - 1; i <= cellX + 1; i++) {
          const bubble = bubbles[row + ((i + FOAM_CELLS) % FOAM_CELLS)];
          const dx = u - i - bubble.x;
          const dy = v - j - bubble.y;
          const d = Math.sqrt(dx * dx + dy * dy) - bubble.radius;
          third = Math.min(third, Math.max(second, d));
          second = Math.min(second, Math.max(first, d));
          first = Math.min(first, d);
        }
      }
      // 太近的水团相互连通，白边在开口处收成圆头，三圆交汇处加宽。
      const edge = (second - first) * 0.5;
      const pinch = Math.max(0, 0.471 - (first + second) * 0.5);
      const junction = Math.max(0, 0.44 - (third - second));
      const border = Math.sqrt(edge * edge + pinch * pinch) - 0.26 * junction * junction;
      // 到三个水团等距的地方是节点中心，只在宽阔的节点里露出小水眼。
      const center = Math.sqrt(
        ((third - first) ** 2 + (second - first) ** 2 + (third - second) ** 2) / 3,
      );
      const hole = Math.min(0.091, ((first + second + third) / 3 - 0.552) * 1.5) - center;
      const encoded = Math.round(128 + FOAM_DISTANCE_SCALE * Math.max(border, hole));
      tile[y * FOAM_SIZE + x] = Math.max(0, Math.min(255, encoded));
    }
  }
  return tile;
}
