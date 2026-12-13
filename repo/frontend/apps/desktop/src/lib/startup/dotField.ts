import { createDissolve, dissolveRadius, EDGE_WIDTH, smooth } from "./dissolve";

const PITCH = 5;
// Bound per-frame work independently of display resolution and scaling.
const MAX_DOTS = 40_000;

function sampleWordmark(columns: number, rows: number, wordmark: ImageBitmap) {
  const mask = new OffscreenCanvas(columns * 4, rows * 4);
  const pen = mask.getContext("2d");
  if (!pen) throw new Error("Unable to draw the startup wordmark");
  const width = Math.min(0.41 * mask.width, 0.77 * mask.height);
  const height = (width * wordmark.height) / wordmark.width;
  pen.drawImage(wordmark, (mask.width - width) / 2, (mask.height - height) / 2, width, height);
  wordmark.close();

  const pixels = pen.getImageData(0, 0, mask.width, mask.height).data;
  const coverage = new Float32Array(columns * rows);
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const cell = Math.floor(y / 4) * columns + Math.floor(x / 4);
      coverage[cell] += pixels[(y * mask.width + x) * 4 + 3] / (255 * 16);
    }
  }
  return coverage;
}

// RGB emitters sit slightly apart within each dot. The fourth channel lights the embers.
function createDot() {
  const light = new Float32Array(PITCH * PITCH * 4);
  for (let y = 0; y < PITCH; y++) {
    for (let x = 0; x < PITCH; x++) {
      const dx = (x + 0.5) / PITCH - 0.5;
      const dy = (y + 0.5) / PITCH - 0.5;
      const offset = (y * PITCH + x) * 4;
      const halo = 0.046 + 0.19 * Math.exp(-6 * (dx * dx + dy * dy));
      for (let channel = 0; channel < 3; channel++) {
        const shift = dx - (channel - 1) * 0.115;
        light[offset + channel] = halo + 0.83 * Math.exp(-23 * (shift * shift + dy * dy));
      }
      light[offset + 3] = Math.exp(-33 * (dx * dx + dy * dy));
    }
  }
  return light;
}

export function createDotField(canvas: OffscreenCanvas, logo: ImageBitmap) {
  const aspect = canvas.width / canvas.height;
  const columns = Math.round(Math.min(canvas.width / 4.6, Math.sqrt(MAX_DOTS * aspect)));
  const rows = Math.round(columns / aspect);
  const width = columns * PITCH;
  const height = rows * PITCH;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to draw the startup overlay");
  const frame = context.createImageData(width, height);
  const pixels = frame.data;
  const wordmark = sampleWordmark(columns, rows, logo);
  const light = createDot();
  const grain = Float32Array.from({ length: columns * rows }, () => Math.random());
  const { distance, first, last, glow } = createDissolve(columns, rows, PITCH, grain);

  return function draw(time: number, progress: number) {
    const radius = dissolveRadius(progress);
    const ignition = smooth(progress / 0.09) * (1 - smooth((progress - 0.09) / 0.22));
    const title = 1 - smooth(progress / 0.26);
    pixels.fill(0);

    for (let column = 0; column < columns; column++) {
      const x = (column + 0.5) / columns - 0.5;
      const phase = x * 10 + 2 * time;
      const shift = 0.5 + 0.5 * Math.sin(phase);
      const tealY =
        0.152 * Math.sin(8.6 * x - 1.55 * time + 0.32) + 0.035 * Math.sin(18 * x - 2.9 * time);
      const violetY =
        0.124 * Math.cos(11 * x + 1.9 * time + 1.1) - 0.052 * Math.cos(6.2 * x - 2.4 * time);
      const blueY = 0.205 * Math.cos(6.6 * x + 1.25 * time - 0.85);

      for (let row = 0; row < rows; row++) {
        const cell = row * columns + column;
        if (progress && last[cell] < radius - EDGE_WIDTH) continue;
        const y = (row + 0.5) / rows - 0.5;
        const salt = grain[cell];
        const fade = Math.exp(-6 * (x * x + y * y));
        const shimmer = 0.89 + 0.11 * Math.sin(12 * salt + 5 * time + phase);
        const flow = y + 0.018 * Math.sin(x * 24 + y * 13 - time * 1.8) + 0.015 * (salt - 0.5);
        const teal = Math.exp(-100 * (flow - tealY) ** 2) * (0.35 + 0.65 * shift);
        const violet = Math.exp(-81 * (flow - violetY) ** 2) * (0.9 - 0.4 * shift);
        const blue = Math.exp(-64 * (flow - blueY) ** 2) * (0.8 - 0.35 * shift);
        const contrast = 1 - 0.82 * title * Math.exp(-72 * y * y - 28 * x * x);
        const strength = fade * shimmer * (0.69 + 0.57 * salt) * contrast;
        const ink = wordmark[cell] * title * (0.91 + 0.09 * shimmer);
        const flash = ignition * Math.exp(-9 * Math.abs(x) - 60 * Math.abs(y));
        const ambient = fade * (0.42 + 0.58 * salt);
        const red =
          ambient * 16 +
          strength * (17 * teal + 113 * violet + 30 * blue) +
          ink * 304 +
          flash * 290;
        const green =
          ambient * 27 +
          strength * (218 * teal + 30 * violet + 88 * blue) +
          ink * 325 +
          flash * 445;
        const blueLight =
          ambient * 46 +
          strength * (154 * teal + 185 * violet + 212 * blue) +
          ink * 338 +
          flash * 480;

        // Only dots crossed by the moving front need a per-pixel alpha and coloured edge.
        const atEdge = progress && first[cell] < radius + EDGE_WIDTH;
        const origin = (row * width + column) * PITCH;
        let sample = 0;
        for (let dy = 0; dy < PITCH; dy++) {
          const start = origin + dy * width;
          for (let i = start; i < start + PITCH; i++, sample += 4) {
            const offset = i * 4;
            let r = 4 + 4 * fade + (0.07 + light[sample]) * red;
            let g = 7 + 6 * fade + (0.07 + light[sample + 1]) * green;
            let b = 12 + 10 * fade + (0.08 + light[sample + 2]) * blueLight;
            let alpha = 255;
            if (atEdge) {
              const delta = distance[i] - radius;
              if (delta <= -EDGE_WIDTH) continue;
              if (delta < EDGE_WIDTH) {
                const index = (delta + EDGE_WIDTH) * 4;
                const spark =
                  salt > 0.8 ? light[sample + 3] * (1 - Math.abs(delta) / EDGE_WIDTH) : 0;
                const power = (0.8 + 0.36 * salt) * (0.73 + 0.36 * light[sample + 1]);
                alpha = glow[index + 3] + spark * 395;
                r += glow[index] * power + spark * 335;
                g += glow[index + 1] * power + spark * 460;
                b += glow[index + 2] * power + spark * 445;
              }
            }
            pixels[offset] = r;
            pixels[offset + 1] = g;
            pixels[offset + 2] = b;
            pixels[offset + 3] = alpha;
          }
        }
      }
    }
    context.putImageData(frame, 0, 0);
  };
}
