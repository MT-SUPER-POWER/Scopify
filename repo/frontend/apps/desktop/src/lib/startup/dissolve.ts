// Every pixel has a fixed ignition time. Moving the threshold outwards lets the edge
// break into islands without ever covering a part of the application a second time.
const SCALE = 4096;
export const EDGE_WIDTH = 480;

function createNoise() {
  let seed = 17871;
  const grid = Float32Array.from({ length: 256 * 256 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  });

  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = smooth(x - ix);
    const v = smooth(y - iy);
    const top = (iy & 255) * 256;
    const bottom = ((iy + 1) & 255) * 256;
    const left = ix & 255;
    const right = (ix + 1) & 255;
    const a = grid[top + left] * (1 - u) + grid[top + right] * u;
    const b = grid[bottom + left] * (1 - u) + grid[bottom + right] * u;
    return a + (b - a) * v;
  };
}

export function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function dissolveRadius(progress: number) {
  return Math.round(SCALE * (1.25 * (progress * 0.47 + smooth(progress) * 0.53) - 0.055));
}

// The smallest wave is several pixels across. Sample every other pixel and interpolate
// the front to keep the one-time noise calculation small on fast launches.
export function createDissolveFront(width: number, height: number, roughness = 1) {
  const noise = createNoise();
  const stride = Math.ceil(width / 2) + 1;
  const rows = Math.ceil(height / 2) + 1;
  const samples = new Float32Array(stride * rows);
  const stretch = (width / height) ** 0.68;
  const scale = 2 / Math.hypot(stretch, 1);

  for (let y = 0; y < rows; y++) {
    const dy = ((y * 2 + 0.5) / height - 0.5) * scale;
    for (let x = 0; x < stride; x++) {
      const dx = ((x * 2 + 0.5) / width - 0.5) * scale * stretch;
      const radius = Math.sqrt(dx * dx + dy * dy);
      // Bend broad ripples first, then add progressively finer veins.
      const u = dx + 0.088 * noise(4 * dx + 5, 4 * dy) + 0.021 * noise(17 * dx, 14 * dy - 1);
      const v = dy + 0.091 * noise(4 * dx, 4 * dy - 3) + 0.025 * noise(18 * dx + 4, 13 * dy);
      const grain =
        0.085 * noise(4.5 * u + 3, 5.2 * v) +
        0.05 * noise(8 * u + 1, 11 * v - 2) +
        0.028 * noise(19 * u - 5, 22 * v) +
        0.016 * noise(46 * u, 40 * v) +
        0.009 * noise(97 * u, 88 * v) +
        0.006 * noise(192 * u, 184 * v);
      samples[y * stride + x] = SCALE * (radius + roughness * grain * smooth(radius * 9));
    }
  }

  return (x: number, y: number) => {
    const index = (y >> 1) * stride + (x >> 1);
    const right = index + (x & 1);
    const below = (y & 1) * stride;
    return (samples[index] + samples[right] + samples[index + below] + samples[right + below]) / 4;
  };
}

// A white-hot thread, a mint fringe and a wider indigo halo. Tabulate once per launch.
function createGlow() {
  const glow = new Uint8ClampedArray((2 * EDGE_WIDTH + 1) * 4);
  for (let i = -EDGE_WIDTH; i <= EDGE_WIDTH; i++) {
    const offset = (i + EDGE_WIDTH) * 4;
    const d = i / SCALE;
    const core = Math.exp(-Math.abs(d) * 255);
    const mint = Math.exp(-Math.abs(d - 0.006) * 66);
    const halo = Math.exp(-Math.abs(d - 0.021) * 42);
    const afterglow = Math.exp(-Math.abs(d + 0.009) * 95);
    glow[offset] = 242 * core + 23 * halo + 81 * afterglow;
    glow[offset + 1] = 201 * core + 164 * mint + 38 * afterglow;
    glow[offset + 2] = 210 * core + 86 * mint + 96 * halo + 89 * afterglow;
    glow[offset + 3] = 255 * (smooth((d + 0.013) / 0.015) + core * 0.7 + afterglow * 0.1);
  }
  return glow;
}

export function createDissolve(columns: number, rows: number, pitch: number, grain: Float32Array) {
  const width = columns * pitch;
  const height = rows * pitch;
  const front = createDissolveFront(width, height);
  const distance = new Int16Array(width * height);
  const first = new Int16Array(columns * rows).fill(32767);
  const last = new Int16Array(columns * rows).fill(-32768);

  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / pitch) * columns;
    for (let x = 0; x < width; x++) {
      const cell = row + Math.floor(x / pitch);
      const value = Math.round(front(x, y) + SCALE * 0.016 * (grain[cell] - 0.5));
      distance[y * width + x] = value;
      first[cell] = Math.min(first[cell], value);
      last[cell] = Math.max(last[cell], value);
    }
  }
  return { distance, first, last, glow: createGlow() };
}
