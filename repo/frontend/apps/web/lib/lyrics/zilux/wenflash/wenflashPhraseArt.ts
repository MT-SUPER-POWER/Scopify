import type { Container, Graphics } from "pixi.js";
import { wenflashEasedCycles } from "./wenflashPhase";
import { pvMotifs } from "./wenflashPvMotifs";
import { temperaHash01 } from "./wenflashRandom";

type Pixi = typeof import("pixi.js");
type Draw = (g: Graphics, i: number, ink: string, accent: string) => void;

type Animate = (
  plate: Container,
  index: number,
  clock: number,
  weight: number,
  beat: number,
) => void;

export interface Motif {
  lettering?: (index: number) => { x: number; y: number; size: number; outline?: boolean };
  animate: Animate;
  chance: number;
  count: number;
  along: number;
  side: number;
  twist: number;
  flash: readonly number[];
  draw?: Draw;
}

const motifs: Motif[] = [
  {
    chance: 0.15,
    count: 5,
    along: 0.03,
    side: -1,
    twist: -0.9,
    flash: [0.65, 0.15, 0.95, 0.32, 1],
    animate(g, i, t, w) {
      g.rotation += (i - 2) * 0.17 * Math.sin(t) * w;
    },
    draw(g, i, ink, accent) {
      const a = -2.65 + i * 0.29;
      const r = 72 - Math.abs(i - 2) * 5;
      g.poly([
        0,
        0,
        Math.cos(a) * r,
        Math.sin(a) * r,
        Math.cos(a + 0.24) * r,
        Math.sin(a + 0.24) * r,
      ]);
      if (i % 2) g.stroke({ color: ink, width: 1.8 });
      else g.fill({ color: accent, alpha: 0.72 });
    },
  },
  {
    chance: 0.16,
    count: 5,
    along: 0.82,
    side: 1,
    twist: 0,
    flash: [1, 0.22, 0.75, 0.14, 0.85, 1],
    animate(g, i, t, w) {
      const wave = Math.sin(t * 2 - i * 0.85) * w;
      g.x += wave * 5;
      g.scale.x *= 1 + wave * 0.2;
    },
    draw(g, i, ink, accent) {
      for (let j = 0; j < 7 - i; j++) {
        g.circle((j - 3) * 9 + i * 3, i * 8, 1.6 + (5 - i) * 0.47).fill({
          color: i === 0 ? accent : ink,
        });
      }
    },
  },
  {
    chance: 0.13,
    count: 3,
    along: 1,
    side: -1,
    twist: 1.2,
    flash: [0.25, 1, 0.3, 0.35, 1],
    animate(g, i, t, w) {
      g.rotation += (i % 2 ? -1 : 1) * t * (0.48 + i * 0.09) * w;
    },
    draw(g, i, ink, accent) {
      const r = 19 + i * 9;
      const a = -2.7 + i * 0.64;
      g.arc(0, 0, r, a, a + Math.PI * 1.35).stroke({
        color: i === 1 ? accent : ink,
        width: i === 1 ? 5 : 1.6,
      });
      g.circle(r * Math.cos(a), r * Math.sin(a), 2.4).fill({ color: accent });
    },
  },
  {
    chance: 0.14,
    count: 3,
    along: 0.13,
    side: 1,
    twist: -0.13,
    flash: [1, 0.08, 0.9, 0.9, 0.18, 1],
    animate(g, i, t, w) {
      const flutter = Math.sin(t * 2.3 - i * 0.8) * w;
      g.y += flutter * (3 + i * 2);
      g.rotation += flutter * 0.12;
    },
    draw(g, i, ink, accent) {
      const x = -22 + i * 7;
      const y = i * 9;
      const w = 70 - i * 12;
      g.poly([x, y, x + w, y - 5, x + w - 10, y, x + w - 4, y + 2, x + 3, y + 7]).fill({
        color: i === 1 ? ink : accent,
        alpha: 1 - i * 0.18,
      });
    },
  },
  {
    chance: 0.12,
    count: 4,
    along: 0.95,
    side: 1,
    twist: 0.15,
    flash: [0.22, 0.8, 0.35, 0.9, 0.55, 1],
    animate(g, i, t, w) {
      const lift = Math.max(0, Math.cos(t * 2 - i * 1.5)) ** 3 * w;
      g.y -= lift * 11;
    },
    draw(g, i, ink, accent) {
      const x = i * 11 - 20;
      const y = -i * 6;
      g.poly([x, y, x + 11, y - 5, x + 23, y, x + 12, y + 5]).fill({ color: accent });
      g.poly([x, y, x + 12, y + 5, x + 12, y + 12, x, y + 7]).fill({ color: ink, alpha: 0.72 });
    },
  },
  {
    chance: 0.14,
    count: 4,
    along: 0.48,
    side: -1,
    twist: -0.36,
    flash: [0.85, 0.15, 0.4, 1, 0.2, 0.6, 1],
    animate(g, _i, t, w) {
      g.x += Math.sin(t * 0.72) * 8 * w;
      g.y += Math.sin(t * 1.44) * 4 * w;
      g.rotation += Math.sin(t * 0.72) * 0.15 * w;
    },
    draw(g, i, ink, accent) {
      const xs = [-40, -16, 9, 37];
      const ys = [-8, -23, -11, -29];
      const x = xs[i]!;
      const y = ys[i]!;
      const r = i === 2 ? 11 : 3;
      if (i)
        g.moveTo(xs[i - 1]!, ys[i - 1]!)
          .lineTo(x, y)
          .stroke({ color: ink, width: 1.6 });
      g.poly([
        x,
        y - r * 1.35,
        x + r * 0.23,
        y - r * 0.24,
        x + r,
        y,
        x + r * 0.23,
        y + r * 0.24,
        x,
        y + r * 1.35,
        x - r * 0.23,
        y + r * 0.24,
        x - r,
        y,
        x - r * 0.23,
        y - r * 0.24,
      ]).fill({ color: accent });
    },
  },
  {
    chance: 0.09,
    count: 6,
    along: 0.29,
    side: -1,
    twist: -0.8,
    flash: [0.4, 1, 0.12, 0.8, 0.35, 1],
    animate(g, i, t, w) {
      const angle = (i * Math.PI) / 3;
      const turn = 0.46 * Math.sin(t * 1.25) * w;
      g.x += 28 * (Math.cos(angle) - Math.cos(angle + turn));
      g.y += 28 * (Math.sin(angle) - Math.sin(angle + turn));
      g.rotation += turn;
    },
    draw(g, i, ink, accent) {
      const a = (i * Math.PI) / 3;
      const xy = (r: number, offset: number) => [
        r * Math.cos(a + offset),
        r * Math.sin(a + offset),
      ];
      g.poly([...xy(28, 0), ...xy(28, 1), ...xy(13, 1.42), ...xy(9, 0.62)]).fill({
        color: i % 3 === 0 ? accent : ink,
      });
    },
  },
  {
    chance: 0.1,
    count: 3,
    along: 0.37,
    side: 1,
    twist: -0.25,
    flash: [1, 0.14, 0.14, 1, 0.26, 1],
    animate(g, _i, t, w) {
      const step = Math.floor((1 - Math.cos(t * 1.5)) * 1.49);
      g.x -= step * 8 * w;
      g.y += step * 1.4 * w;
    },
    draw(g, i, ink, accent) {
      const x = (i - 1) * 23;
      const y = i * -4;
      g.rect(x - 10, y, 20, 16).stroke({ color: ink, width: 2 });
      g.moveTo(x - 7, y + 13)
        .lineTo(x + 7, y + 3)
        .stroke({ color: accent, width: 2 });
      for (const dx of [-8, 0, 7]) g.rect(x + dx, y - 5, 3, 3).fill({ color: ink });
    },
  },
  {
    chance: 0.11,
    count: 4,
    along: 0.6,
    side: 1,
    twist: 0.1,
    flash: [0.25, 1, 0.09, 0.9, 0.3, 0.8, 1],
    animate(g, i, t, w) {
      g.scale.y *= 1 + 0.56 * Math.sin(t * 3 - i * 1.1) * w;
    },
    draw(g, i, ink, accent) {
      const x = i * 18 - 36;
      const h = [5, 20, 11, 4][i]!;
      g.moveTo(x, 0)
        .lineTo(x + 5, 0)
        .lineTo(x + 8, -h)
        .lineTo(x + 12, h * 0.6)
        .lineTo(x + 15, 0)
        .lineTo(x + 18, 0)
        .stroke({ color: i === 1 ? accent : ink, width: 2.4 });
    },
  },
  {
    chance: 0.08,
    count: 3,
    along: 0.75,
    side: -1,
    twist: 0.48,
    flash: [0.5, 0.12, 1, 0.42, 1],
    animate(g, i, t, w) {
      const flight = t * 0.95 - i * 0.28;
      g.x += Math.sin(flight) * 24 * w;
      g.y += Math.sin(flight * 2) * 8 * w;
      g.rotation += Math.cos(flight) * 0.25 * w;
    },
    draw(g, i, ink, accent) {
      const x = i * 20 - 25;
      const y = -i * 10;
      const r = 17 - i * 3;
      g.poly([x - r, y, x + r, y - r, x, y + 3]).fill({ color: accent });
      g.poly([x, y + 3, x + r, y - r, x + 3, y + r * 0.65]).fill({ color: ink });
    },
  },
  {
    chance: 0.09,
    count: 4,
    along: 0.02,
    side: 1,
    twist: -0.5,
    flash: [0.15, 0.7, 0.2, 1, 0.48, 1],
    animate(g, i, t, w) {
      const swell = Math.sin(t * 1.8 + i * 0.64) * w;
      g.scale.x *= 1 + swell * 0.18;
      g.scale.y *= 1 + swell * 0.12;
    },
    draw(g, i, ink, accent) {
      const r = 23 - i * 4.5;
      g.moveTo(-r, 10)
        .bezierCurveTo(-r * 1.35, -r, r * 0.8, -r * 1.4, r, 0)
        .bezierCurveTo(r + 2, r * 0.55, r - 5, r, r - 8, r + 5)
        .stroke({ color: i === 2 ? accent : ink, width: 2.2 });
    },
  },
  {
    chance: 0.1,
    count: 3,
    along: 0.99,
    side: -1,
    twist: 0.38,
    flash: [1, 0.08, 1, 0.12, 0.12, 1],
    animate(g, i, t, w) {
      const beat = (t * 1.3 + i * 0.12) % 1;
      const jolt = beat < 0.12 ? 1 : beat < 0.23 ? -0.45 : 0;
      g.x += jolt * 10 * w;
      g.y -= jolt * 7 * w;
    },
    draw(g, i, ink, accent) {
      const x = (i - 1) * 12;
      const y = (i % 2) * 9;
      g.poly([
        x + 3,
        y - 17,
        x + 12,
        y - 17,
        x + 3,
        y - 3,
        x + 10,
        y - 4,
        x - 7,
        y + 19,
        x - 2,
        y + 2,
        x - 8,
        y + 3,
      ]).fill({ color: i === 1 ? accent : ink });
    },
  },
];

const allMotifs = [...motifs, ...pvMotifs];
const densityScale = 1.41 / allMotifs.reduce((total, m) => total + m.chance, 0);

export function buildPhraseArt(
  pixi: Pixi,
  parent: Container,
  text: Container,
  seed: number,
  rect: { x: number; y: number; width: number; height: number },
  font: number,
  vertical: boolean,
  ink: string,
  accent: string,
  start: number,
  glyph: import("pixi.js").Text,
  onsets: number[],
) {
  const plates: {
    g: Container;
    index: number;
    animate: Animate;
    rate: number;
    delay: number;
    twist: number;
    side: number;
    flash: readonly number[];
  }[] = [];
  const root = new pixi.Container();
  root.visible = false;
  allMotifs.forEach((m, k) => {
    if (temperaHash01(seed, k, 2401) >= m.chance * densityScale) return;
    const group = new pixi.Container();
    const pad = font * (0.24 + 0.2 * temperaHash01(seed, k, 2407));
    if (vertical) {
      group.position.set(
        rect.x + (m.side < 0 ? rect.width + pad : -pad),
        rect.y + rect.height * m.along,
      );
      group.rotation = Math.PI / 2;
    } else {
      group.position.set(
        rect.x + rect.width * m.along,
        rect.y + (m.side < 0 ? -pad : rect.height + pad),
      );
    }
    group.scale.set(Math.max(0.24, Math.min(1.8, font / 100)));
    root.addChild(group);
    const rate = 2.6 + 1.4 * temperaHash01(seed, k, 2423);
    for (let i = 0; i < m.count; i++) {
      let g: Container;
      const letter = m.lettering?.(i);
      if (letter) {
        const carrier = new pixi.Container();
        const stamp = new pixi.Text({
          text: glyph.text,
          style: {
            fontFamily: glyph.style.fontFamily,
            fontWeight: glyph.style.fontWeight,
            fontSize: letter.size,
            fill: letter.outline ? { color: ink, alpha: 0 } : i % 2 ? accent : ink,
            stroke: letter.outline ? { color: i % 2 ? accent : ink, width: 1.5 } : undefined,
          },
        });
        stamp.anchor.set(0.5);
        stamp.position.set(letter.x, letter.y);
        carrier.addChild(stamp);
        g = carrier;
      } else {
        const drawing = new pixi.Graphics();
        m.draw?.(drawing, i, ink, accent);
        g = drawing;
      }
      group.addChild(g);
      plates.push({
        g,
        index: i,
        animate: m.animate,
        rate,
        delay: i * 0.075,
        twist: m.twist,
        side: m.side,
        flash: m.flash,
      });
    }
  });
  if (!plates.length) {
    root.destroy();
    return null;
  }
  parent.addChildAt(root, parent.getChildIndex(text));
  return { root, plates, start, onsets };
}

export function updatePhraseArt(
  art: NonNullable<ReturnType<typeof buildPhraseArt>>,
  time: number,
  exitAt: number,
  exitDuration: number,
  intensity: number,
  run: number,
  brake: number,
) {
  const phase = Math.max(
    0,
    Math.min(
      1,
      (time - art.start) / 0.38,
      (exitAt + exitDuration - time) / Math.max(0.001, exitDuration),
    ),
  );
  art.root.visible = phase > 0 && intensity > 0;
  if (!art.root.visible) return;
  art.root.alpha = intensity * 0.85;
  const age = wenflashEasedCycles(Math.min(time, exitAt) - art.start, 1, run, brake);
  const lyricTime = art.start + age;
  let lastOnset = art.start;
  for (const onset of art.onsets) {
    if (onset > lyricTime) break;
    lastOnset = onset;
  }
  const beat = Math.max(0, 1 - (lyricTime - lastOnset) / 0.24) ** 2;
  for (const p of art.plates) {
    const t = Math.max(0, (phase - p.delay) / (1 - p.delay));
    const open = t * t * (3 - 2 * t);
    const frame = Math.min(p.flash.length - 1, Math.floor(t * p.flash.length));
    p.g.alpha = open * (p.flash[frame] ?? 1);
    p.g.x = 0;
    p.g.y = (1 - open) * p.side * 18;
    p.g.rotation = (1 - open) * p.twist;
    p.g.scale.set(0.45 + 0.55 * open, 0.18 + 0.82 * open);
    p.animate(p.g, p.index, age * p.rate, open, beat);
  }
}
