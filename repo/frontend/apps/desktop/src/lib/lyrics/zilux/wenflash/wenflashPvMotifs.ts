import type { Motif } from "@/types/lyrics/zilux/wenflashEffects";

export const pvMotifs: Motif[] = [
  {
    chance: 0.16,
    count: 3,
    along: 0.12,
    side: -1,
    twist: 0.12,
    flash: [1, 0.12, 0.76, 0.18, 1],
    lettering: () => ({ x: 0, y: 0, size: 42 }),
    animate(g, i, _t, w, beat) {
      g.x += (i - 1) * (2 + 14 * beat) * w;
      g.alpha *= 0.7;
    },
  },
  {
    chance: 0.14,
    count: 4,
    along: 0.84,
    side: 1,
    twist: -0.18,
    flash: [0.4, 1, 0.16, 0.84, 1],
    lettering: (i) => ({ x: i * 9 - 15, y: i * 4, size: 37 - i * 4, outline: i !== 0 }),
    animate(g, i, t, w, beat) {
      g.x += i * (3 * Math.sin(t) + 5 * beat) * w;
    },
  },
  {
    chance: 0.13,
    count: 3,
    along: 0.56,
    side: -1,
    twist: 0,
    flash: [0.8, 0.25, 1, 0.14, 1],
    lettering: () => ({ x: 0, y: 0, size: 28 }),
    animate(g, i, t, w) {
      g.x += (i - 1) * 25 * w;
      g.scale.x *= 1 - w * (1 - Math.abs(Math.cos(t - i * 0.7))) * 0.92;
    },
  },
  {
    chance: 0.13,
    count: 2,
    along: 0.03,
    side: 1,
    twist: 0.25,
    flash: [1, 0.3, 0.12, 0.9, 1],
    lettering: (i) => ({ x: 0, y: 0, size: i ? 20 : 57, outline: !i }),
    animate(g, i, t, w, beat) {
      g.x += (i ? 1 : -1) * Math.sin(t * 0.8) * 11 * w;
      g.y += (i ? 8 : -3) * beat * w;
    },
  },
  {
    chance: 0.12,
    count: 3,
    along: 1,
    side: -1,
    twist: -0.14,
    flash: [0.24, 1, 0.32, 0.15, 1],
    lettering: (i) => ({ x: 0, y: 0, size: 17, outline: i === 2 }),
    animate(g, i, t, w) {
      const slot = (i + Math.floor(t * 1.15)) % 3;
      g.y += (slot - 1) * 18 * w;
      g.alpha *= 1 - slot * 0.19;
    },
  },
  {
    chance: 0.15,
    count: 2,
    along: 0.5,
    side: 1,
    twist: 0,
    flash: [1, 0.12, 1, 0.24, 1],
    draw(g, i, ink, accent) {
      g.rect(-36, i ? 4 : -9, 72, i ? 3 : 6).fill(i ? accent : ink);
    },
    animate(g, i, t, w, b) {
      g.y += (i ? 1 : -1) * (6 + 3 * Math.sin(t) - 6 * b) * w;
      g.scale.x *= 1 + 0.24 * b * w;
    },
  },
  {
    chance: 0.15,
    count: 4,
    along: 0.93,
    side: -1,
    twist: 0.18,
    flash: [0.28, 0.94, 0.18, 0.72, 1],
    draw(g, i, ink, accent) {
      const x = i % 2 ? 1 : -1;
      const y = i < 2 ? -1 : 1;
      g.moveTo(x * 10, y * 13)
        .lineTo(x * 21, y * 13)
        .lineTo(x * 21, y * 4)
        .stroke({ color: i % 2 ? ink : accent, width: 2.8 });
    },
    animate(g, i, _t, w, b) {
      g.x += (i % 2 ? 1 : -1) * 10 * (1 - b) * w;
      g.y += (i < 2 ? -1 : 1) * 5 * (1 - b) * w;
    },
  },
  {
    chance: 0.15,
    count: 4,
    along: 0.22,
    side: 1,
    twist: -0.12,
    flash: [1, 0.1, 0.6, 0.23, 1],
    draw(g, i, ink, accent) {
      const y = i * 5;
      g.poly([-29, y, 9 + i * 4, y, 3 + i * 4, y + 4, -35, y + 4]).fill(i === 1 ? accent : ink);
    },
    animate(g, i, t, w, b) {
      g.x += (10 * Math.sin(t * 1.3 - i * 0.5) + (i - 1.5) * 10 * b) * w;
    },
  },
  {
    chance: 0.12,
    count: 5,
    along: 0.66,
    side: -1,
    twist: 0,
    flash: [0.3, 1, 0.18, 1, 0.35, 1],
    draw(g, i, ink, accent) {
      g.rect(-22, i * 4 - 10, 44, 3).fill(i === 2 ? accent : ink);
    },
    animate(g, i, t, w) {
      g.x += (i % 2 ? 1 : -1) * 15 * (0.5 + 0.5 * Math.sin(t)) * w;
    },
  },
  {
    chance: 0.13,
    count: 2,
    along: 0.4,
    side: 1,
    twist: 0,
    flash: [0.2, 0.85, 0.13, 0.68, 1],
    draw(g, i, ink, accent) {
      if (i) {
        g.poly([-4, -14, 4, -14, 0, -8]).fill(accent);
        g.rect(-1, -8, 2, 17).fill(accent);
      } else {
        g.rect(-32, 0, 64, 1.4).fill(ink);
        for (let j = 0; j < 9; j++) g.rect(j * 8 - 32, 1, 1.5, j % 3 ? 4 : 8).fill(ink);
      }
    },
    animate(g, i, t, w) {
      if (i) g.x += Math.sin(t * 0.86) * 29 * w;
    },
  },
  {
    chance: 0.14,
    count: 2,
    along: 0.15,
    side: -1,
    twist: -0.16,
    flash: [1, 0.23, 0.8, 0.12, 1],
    draw(g, i, ink, accent) {
      const d = i ? 1 : -1;
      g.moveTo(d * 5, -12)
        .lineTo(d * 18, 0)
        .lineTo(d * 5, 12)
        .stroke({ color: i ? accent : ink, width: 4 });
    },
    animate(g, i, t, w, b) {
      g.x += (i ? 1 : -1) * (11 * b + 3 * Math.sin(t)) * w;
    },
  },
  {
    chance: 0.14,
    count: 4,
    along: 0.91,
    side: 1,
    twist: 0.08,
    flash: [0.6, 0.2, 1, 0.15, 1],
    draw(g, i, ink, accent) {
      g.poly([0, i * 5, -39 + i * 6, i * 5 - 1, 0, i * 5 - 3]).fill(i === 0 ? accent : ink);
    },
    animate(g, i, t, w, b) {
      g.scale.x *= 1 + w * (0.6 * b + 0.23 * Math.sin(t * 1.4 - i));
    },
  },
  {
    chance: 0.12,
    count: 5,
    along: 0.44,
    side: -1,
    twist: 0.05,
    flash: [1, 0.16, 0.5, 0.87, 1],
    draw(g, i, ink, accent) {
      g.rect(i * 9 - 22, -8, 8, 16).fill(i % 2 ? ink : accent);
    },
    animate(g, i, t, w) {
      g.alpha *= 1 - w * 0.72 * (0.5 + 0.5 * Math.cos(t * 2 - i));
    },
  },
  {
    chance: 0.13,
    count: 2,
    along: 0.8,
    side: -1,
    twist: 0.22,
    flash: [0.85, 0.12, 0.8, 0.32, 1],
    draw(g, i, ink, accent) {
      g.poly(i ? [-18, 12, 20, -12, 20, 12] : [-20, -12, 18, -12, -20, 12]).fill(i ? accent : ink);
    },
    animate(g, i, t, w, b) {
      const split = (i ? 1 : -1) * (5 + 4 * Math.sin(t) + 9 * b) * w;
      g.x += split;
      g.y += split * 0.48;
    },
  },
  {
    chance: 0.1,
    count: 4,
    along: 0.06,
    side: -1,
    twist: -0.08,
    flash: [0.2, 0.7, 0.14, 1, 0.45, 1],
    draw(g, i, ink, accent) {
      if (!i) {
        g.poly([-22, -12, 22, -12, 22, 8, -4, 8, -11, 15, -10, 8, -22, 8]).stroke({
          color: ink,
          width: 2,
        });
      } else {
        g.circle((i - 2) * 9, -2, 2.5).fill(accent);
      }
    },
    animate(g, i, t, w) {
      if (i) g.y -= Math.max(0, Math.sin(t * 2 - i)) * 5 * w;
    },
  },
  {
    chance: 0.12,
    count: 2,
    along: 0.68,
    side: 1,
    twist: 0,
    flash: [1, 0.11, 0.94, 0.28, 1],
    draw(g, i, ink, accent) {
      for (let j = 0; j < 4; j++) g.rect(-28 + j * 14 + i * 7, i * 7, 7, 7).fill(i ? ink : accent);
    },
    animate(g, i, t, w) {
      g.x += (i ? 1 : -1) * Math.floor((1 + Math.sin(t)) * 1.49) * 7 * w;
    },
  },
  {
    chance: 0.11,
    count: 3,
    along: 0.32,
    side: -1,
    twist: 0.22,
    flash: [0.55, 1, 0.12, 0.45, 1],
    draw(g, i, ink, accent) {
      if (!i) {
        for (let j = 0; j < 5; j++) g.rect(-1, j * 6 - 14, 2, 3).fill(ink);
      } else {
        const d = i === 1 ? -1 : 1;
        g.poly([d * 3, -3, d * 24, -9, d * 25, 0, d * 3, 6]).fill(i === 1 ? ink : accent);
      }
    },
    animate(g, i, t, w, b) {
      if (i) g.rotation += (i === 1 ? -1 : 1) * (0.28 * Math.sin(t) + 0.38 * b) * w;
    },
  },
  {
    chance: 0.1,
    count: 6,
    along: 0.96,
    side: 1,
    twist: 0.3,
    flash: [0.3, 1, 0.22, 0.85, 1],
    draw(g, i, ink, accent) {
      const a = (i * Math.PI) / 3;
      g.moveTo(10 * Math.cos(a), 10 * Math.sin(a))
        .lineTo(20 * Math.cos(a), 20 * Math.sin(a))
        .stroke({ color: i ? ink : accent, width: i ? 2.5 : 5 });
    },
    animate(g, _i, t, w) {
      g.rotation += ((Math.floor(t * 1.8) * Math.PI) / 3) * w;
    },
  },
  {
    chance: 0.13,
    count: 3,
    along: 0.55,
    side: -1,
    twist: -0.17,
    flash: [0.75, 0.15, 1, 0.36, 1],
    draw(g, i, ink, accent) {
      g.poly([-22, -14, 22, -9, 22, 13, -22, 9]).stroke({
        color: i === 2 ? accent : ink,
        width: 1.7,
      });
    },
    animate(g, i, t, w) {
      const depth = (t * 0.23 + i / 3) % 1;
      const s = 0.3 + 0.9 * depth;
      g.scale.x *= 1 + (s - 1) * w;
      g.scale.y *= 1 + (s - 1) * w;
      g.alpha *= Math.sin(Math.PI * depth);
    },
  },
  {
    chance: 0.12,
    count: 2,
    along: 0.29,
    side: 1,
    twist: -0.2,
    flash: [1, 0.18, 0.62, 0.2, 1],
    draw(g, i, ink, accent) {
      for (let j = 0; j < 8; j++) g.moveTo(j * 5 - 23, -12).lineTo(j * 5 - 16, 12);
      g.stroke({ color: i ? accent : ink, width: 1.5 });
    },
    animate(g, i, t, w) {
      g.rotation += (i ? 1 : -1) * (0.14 + 0.22 * Math.sin(t * 0.84)) * w;
      g.x += (i ? 1 : -1) * 3 * Math.cos(t) * w;
    },
  },
];
