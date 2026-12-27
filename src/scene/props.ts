import type { Builder, Finish, Paint } from './builder.ts';
import { KIND } from './builder.ts';
import { add, lerp, mix, noise, rgb } from './math.ts';
import type { Vec } from './math.ts';

/** Atrezo de los escenarios. Cada función levanta un objeto en el origen, apoyado en el suelo. */

const WOOD = rgb('#7a5233');
const DARK_WOOD = rgb('#4a2f1f');
const LIGHT_WINDOW = rgb('#ffb347');
const TAU = Math.PI * 2;
const vary = (b: Builder, color: Vec, amount = 0.18): Vec => {
  const k = 1 + b.between(-amount, amount);
  return [color[0] * k, color[1] * k, color[2] * k];
};

export function rock(b: Builder, size: number, color: Vec, top?: Vec, finish: Finish = {}): void {
  const paint: Paint = top ? (_x, y) => mix(color, top, Math.min(1, Math.max(0, (y / size - 0.15) * 3))) : vary(b, color);
  b.at({ y: size * 0.25, ry: b.between(0, 6), sx: b.between(0.85, 1.3), sz: b.between(0.8, 1.1) }, () =>
    b.ball(size, paint, { rough: 0.42, grain: 1.5, detail: 8, squash: 0.8, flat: true, ...finish }));
}
export function rocks(b: Builder, size: number, color: Vec, top?: Vec): void {
  rock(b, size, color, top);
  for (let i = 0; i < 3; i++) {
    const a = b.between(0, TAU);
    b.at({ x: Math.cos(a) * size * 1.2, z: Math.sin(a) * size * 1.1 }, () => rock(b, size * b.between(0.25, 0.55), color, top));
  }
}

export function tree(b: Builder, height: number, leaf: Vec, fruit?: Vec): void {
  const lean = b.between(-0.12, 0.12);
  b.tube([[0, -0.1, 0, height * 0.085], [lean, height * 0.25, 0, height * 0.055], [lean * 1.4, height * 0.55, 0, height * 0.04]], vary(b, WOOD));
  for (let i = 0; i < 6; i++) {
    const a = (i / 5) * TAU;
    const r = i === 5 ? 0 : height * 0.2;
    const at = { x: lean + Math.cos(a) * r, z: Math.sin(a) * r, y: height * (i === 5 ? 0.82 : b.between(0.52, 0.68)) };
    b.at(at, () => b.ball(height * b.between(0.19, 0.26), vary(b, leaf), { kind: KIND.leaves, rough: 0.45, grain: 2.6, sway: 0.5 }));
    if (fruit) for (let k = 0; k < 3; k++) {
      const f = b.between(0, TAU);
      b.at({ ...at, x: at.x + Math.cos(f) * height * 0.22, z: at.z + Math.sin(f) * height * 0.22, y: at.y + b.between(-0.1, 0.1) },
        () => b.ball(height * 0.034, fruit, { detail: 5, gloss: 0.4 }));
    }
  }
}
export function cypress(b: Builder, height: number, leaf: Vec = rgb('#2f5130')): void {
  b.cone(height * 0.03, height * 0.2, DARK_WOOD, {}, 6, height * 0.03);
  b.at({ y: height * 0.54, sx: 0.27, sz: 0.27 }, () => b.ball(height * 0.48, vary(b, leaf), { kind: KIND.leaves, rough: 0.22, grain: 4, detail: 12, sway: 0.25 }));
}
export function pine(b: Builder, height: number, leaf: Vec, snow = 0): void {
  b.cone(height * 0.05, height * 0.3, DARK_WOOD, {}, 6, height * 0.04);
  const color = vary(b, leaf);
  for (let i = 0; i < 4; i++) {
    const r = height * (0.3 - i * 0.06);
    b.at({ y: height * (0.16 + i * 0.19), ry: b.between(0, 3), rx: b.between(-0.05, 0.05) }, () => {
      const sides = 11;
      const ring = (radius: number, y: number, jag: number): Vec[] => Array.from({ length: sides * 2 }, (_, k): Vec => {
        const a = (k / sides) * Math.PI;
        const rr = radius * (k % 2 ? 1 - jag : 1);
        return [rr * Math.cos(a), y - (k % 2 ? 0 : jag * height * 0.06), rr * Math.sin(a)];
      });
      b.grid([ring(0.01, height * 0.02, 0), ring(r, 0, 0.3), ring(r * 0.45, height * 0.16, 0.15), ring(0.005, height * 0.31, 0)],
        (_x, y) => mix(color, [0.75, 0.82, 0.95], snow * Math.min(1, Math.max(0, y / (height * 0.1) + 0.1))), { kind: snow > 0.4 ? KIND.snow : KIND.leaves, sway: 0.25 });
    });
  }
}
export function palm(b: Builder, height: number, leaf: Vec = rgb('#4c8a3a')): void {
  const lean = b.between(-0.5, 0.5);
  const path = Array.from({ length: 7 }, (_, i): [number, number, number, number] => {
    const t = i / 6;
    return [lean * t * t, height * t, 0, height * (0.055 - 0.022 * t) * (i % 2 ? 1 : 1.12)];
  });
  b.tube(path, rgb('#8b6b45'));
  b.at({ x: lean, y: height }, () => {
    for (let i = 0; i < 10; i++) {
      b.at({ ry: (i / 10) * TAU + b.between(-0.2, 0.2) }, () => {
        const long = height * b.between(0.42, 0.55);
        const rise = b.between(0.05, 0.3);
        const row = (side: number): Vec[] => Array.from({ length: 7 }, (_, k): Vec => {
          const t = k / 6;
          return [long * t, long * (rise * Math.sin(t * 2.4) - 0.75 * t * t) - Math.abs(side) * 0.09 * long, side * long * 0.17 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1))];
        });
        b.grid([row(-1), row(0), row(1)], vary(b, leaf), { kind: KIND.leaves, sway: 0.5 }, false, true);
      });
    }
    b.ball(height * 0.05, rgb('#6b4423'), { detail: 6 });
  });
}
export function bush(b: Builder, size: number, leaf: Vec, flower?: Vec): void {
  for (let i = 0; i < 4; i++) {
    const at = { x: b.between(-0.6, 0.6) * size, z: b.between(-0.5, 0.5) * size, y: size * b.between(0.25, 0.5) };
    b.at(at, () => b.ball(size * b.between(0.4, 0.6), vary(b, leaf), { kind: KIND.leaves, rough: 0.4, grain: 2.5, detail: 7, sway: 0.3 }));
    if (flower) for (let k = 0; k < 5; k++) {
      const a = b.between(0, TAU);
      const r = size * 0.48;
      b.at({ x: at.x + Math.cos(a) * r, y: at.y + size * b.between(0.05, 0.45), z: at.z + Math.sin(a) * r }, () => b.ball(size * 0.11, vary(b, flower), { detail: 5, glow: 0.08 }));
    }
  }
}
export function grass(b: Builder, size: number, color: Vec, tip: Vec = add(color, color, 0.5)): void {
  for (let i = 0; i < 6; i++) {
    const a = b.between(0, TAU);
    const [x, z] = [Math.cos(a) * size * 0.3, Math.sin(a) * size * 0.3];
    const h = size * b.between(0.6, 1.1);
    b.grid([[[x - size * 0.06, 0, z], [x + size * 0.06, 0, z]], [[x * 1.9, h, z * 1.9], [x * 1.9 + 0.01, h, z * 1.9]]],
      (_x, y) => mix(color, tip, y / h), { sway: 1 }, false, true);
  }
}
export function flowers(b: Builder, size: number, petals: readonly Vec[], leaf: Vec = rgb('#4f7a33')): void {
  grass(b, size, leaf);
  for (let i = 0; i < 4; i++) {
    const a = b.between(0, TAU);
    b.at({ x: Math.cos(a) * size * 0.45, z: Math.sin(a) * size * 0.45, y: size * b.between(0.55, 0.95) }, () =>
      b.ball(size * 0.15, petals[Math.floor(b.random() * petals.length)]!, { detail: 5, squash: 0.6, glow: 0.1 }));
  }
}
export function lavender(b: Builder, size: number): void {
  b.ball(size * 0.5, rgb('#6f7f4d'), { squash: 0.6, detail: 6, rough: 0.2, kind: KIND.leaves });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const r = i % 3 === 0 ? 0.12 : 0.34;
    b.at({ x: Math.cos(a) * size * r, z: Math.sin(a) * size * r, y: size * 0.2, rz: -Math.cos(a) * r, rx: Math.sin(a) * r }, () =>
      b.lathe([[0, 0], [size * 0.05, size * 0.25], [size * 0.13, size * 0.5], [size * 0.09, size * 0.85], [0, size]], (_x, y) => mix(rgb('#5b4a86'), vary(b, rgb('#a987e0')), y / size), { sway: 0.8 }, 5));
  }
}
export function pot(b: Builder, size: number, clay: Vec, fill: () => void): void {
  b.lathe([[0, 0], [size * 0.26, 0], [size * 0.38, size * 0.5], [size * 0.44, size * 0.52], [size * 0.44, size * 0.64], [size * 0.36, size * 0.64], [0, size * 0.56]], clay, { gloss: 0.25 });
  b.at({ y: size * 0.55 }, fill);
}

export function column(b: Builder, height: number, stone: Vec, trim: Vec = stone, broken = false): void {
  const r = height * 0.09;
  b.box(r * 3, r * 0.7, r * 3, trim);
  b.at({ y: r * 0.7 }, () => {
    const tall = broken ? height * b.between(0.35, 0.65) : height - r * 2;
    b.grid(Array.from({ length: 6 }, (_, j) => Array.from({ length: 20 }, (_, i): Vec => {
      const a = (i / 20) * TAU;
      const k = r * (i % 2 ? 0.88 : 1) * (1.05 - 0.17 * (j / 5));
      const jag = broken && j === 5 ? (noise(i * 0.9, height * 7) - 0.5) * r * 2.2 : 0;
      return [k * Math.cos(a), tall * (j / 5) + jag, k * Math.sin(a)];
    })), stone);
    b.at({ y: tall }, () => (broken ? b.at({ y: -r * 0.4 }, () => b.cone(r * 0.75, r * 0.3, stone, {}, 10, r * 0.4)) : (b.cone(r * 0.9, r * 0.6, trim, {}, 14, r * 1.5), b.at({ y: r * 0.6 }, () => b.box(r * 3.2, r * 0.6, r * 3.2, trim)))));
  });
}
/** Muro con arcos. `horseshoe` los cierra por abajo, como los de herradura. */
export function arcade(b: Builder, count: number, span: number, height: number, wall: Paint, finish: Finish = {}, horseshoe = 0, depth = 0.45): void {
  const total = count * span;
  const outline: [number, number][] = [[-total / 2, 0], [-total / 2, height], [total / 2, height], [total / 2, 0]];
  const r = span * 0.34;
  const spring = height * 0.45;
  for (let i = count - 1; i >= 0; i--) {
    const x = -total / 2 + (i + 0.5) * span;
    const foot = r * (1 - horseshoe * 0.25);
    outline.push([x + foot, 0], [x + foot, spring - r * 0.3 * horseshoe]);
    for (let k = 0; k <= 10; k++) {
      const a = lerp(-0.35 * horseshoe, Math.PI + 0.35 * horseshoe, k / 10);
      outline.push([x + r * Math.cos(a), spring + r * Math.sin(a)]);
    }
    outline.push([x - foot, spring - r * 0.3 * horseshoe], [x - foot, 0]);
  }
  b.extrude(outline, depth, wall, finish);
}
export function gable(b: Builder, w: number, d: number, h: number, color: Vec, finish: Finish = { kind: KIND.roof }): void {
  const [x, z, t] = [w / 2 + 0.12, d / 2 + 0.12, 0.07];
  for (const s of [-1, 1]) {
    b.grid([[[s * x, -0.06, -z], [s * x, -0.06, z]], [[0, h, -z], [0, h, z]], [[0, h + t, -z], [0, h + t, z]], [[s * x, t - 0.06, -z], [s * x, t - 0.06, z]], [[s * x, -0.06, -z], [s * x, -0.06, z]]], color, { flat: true, ...finish }, false);
  }
}
export function house(b: Builder, w: number, d: number, h: number, wall: Vec, roof: Vec, { kind = KIND.plain as number, glass = LIGHT_WINDOW, steep = 0.5 } = {}): void {
  b.box(w, h, d, wall, { kind });
  b.at({ y: h }, () => {
    b.extrude([[-w / 2, 0], [0, w * steep], [w / 2, 0]], d, wall, { kind });
    gable(b, w, d, w * steep, roof);
  });
  for (const [x, z, ry] of [[-w * 0.26, d / 2, 0], [w * 0.26, d / 2, 0], [w / 2, d * 0.2, Math.PI / 2], [w / 2, -d * 0.25, Math.PI / 2], [-w / 2, d * 0.1, Math.PI / 2]] as const) {
    b.at({ x, z, y: h * 0.45, ry }, () => {
      b.box(w * 0.17, h * 0.34, 0.05, DARK_WOOD);
      b.at({ y: h * 0.04 }, () => b.box(w * 0.125, h * 0.26, 0.075, glass, { kind: KIND.window }));
    });
  }
  b.at({ z: d / 2 }, () => b.box(w * 0.19, h * 0.62, 0.08, DARK_WOOD, { kind: KIND.planks }));
  b.at({ x: w * 0.28, y: h, z: -d * 0.2 }, () => b.box(w * 0.13, w * steep * 0.95, w * 0.13, wall, { kind: KIND.ashlar }));
}
export function tower(b: Builder, radius: number, height: number, stone: Vec, roof: Vec, glass: Vec = LIGHT_WINDOW): void {
  b.cone(radius, height, stone, { kind: KIND.ashlar }, 14, radius * 0.88);
  b.at({ y: height }, () => {
    b.lathe([[0, 0], [radius * 0.9, 0], [radius * 1.15, 0.12], [radius * 1.15, 0.3], [0, 0.3]], stone, { flat: true }, 14);
    b.at({ y: 0.3 }, () => b.cone(radius * 1.25, height * 0.62, roof, { kind: KIND.roof }, 14));
  });
  for (let i = 0; i < 4; i++) b.at({ ry: i * 1.57 + 0.4, y: height * (0.4 + 0.12 * i) }, () => b.at({ z: radius * 0.93 }, () => b.box(radius * 0.28, height * 0.13, 0.08, glass, { kind: KIND.window })));
}
/** Cúpula bulbosa sobre tambor. */
export function dome(b: Builder, radius: number, color: Paint, gold: Vec, finish: Finish = { gloss: 0.8 }): void {
  b.lathe([[0, 0], [radius * 0.92, 0], [radius * 1.08, radius * 0.3], [radius * 1.1, radius * 0.6], [radius * 0.95, radius], [radius * 0.62, radius * 1.4], [radius * 0.28, radius * 1.68], [radius * 0.08, radius * 1.95], [0, radius * 2.1]], color, finish, 20);
  b.at({ y: radius * 1.9 }, () => b.lathe([[0, 0], [radius * 0.05, 0], [radius * 0.13, radius * 0.15], [radius * 0.03, radius * 0.3], [radius * 0.08, radius * 0.42], [0, radius * 0.75]], gold, { gloss: 1, glow: 0.12 }, 8));
}
export function brazier(b: Builder, height: number, stone: Vec, color?: Vec): void {
  b.lathe([[0, 0], [height * 0.3, 0], [height * 0.26, height * 0.1], [height * 0.1, height * 0.2], [height * 0.1, height * 0.6], [height * 0.34, height * 0.78], [height * 0.38, height], [height * 0.28, height], [0, height * 0.86]], stone, { flat: true, gloss: 0.2 }, 8);
  b.at({ y: height * 0.9 }, () => {
    b.ball(height * 0.23, color ?? [1, 0.3, 0.05], { rough: 0.5, detail: 6, glow: 1.4, squash: 0.5 });
    b.flame(height * 0.75, color);
  });
}
export function lantern(b: Builder, height: number, metal: Vec, color: Vec = [1, 0.6, 0.22]): void {
  b.cone(height * 0.05, height * 0.8, metal, { gloss: 0.5 }, 6, height * 0.025);
  b.at({ y: height * 0.78 }, () => {
    b.cone(height * 0.05, height * 0.05, metal, {}, 6, height * 0.09);
    b.at({ y: height * 0.05 }, () => b.box(height * 0.12, height * 0.16, height * 0.12, color, { kind: KIND.window }));
    b.at({ y: height * 0.2 }, () => b.cone(height * 0.11, height * 0.1, metal, {}, 6));
    b.at({ y: height * 0.12 }, () => b.flame(0, color));
  });
}
export function crystal(b: Builder, height: number, color: Vec, count = 5): void {
  for (let i = 0; i < count; i++) {
    const a = b.between(0, TAU);
    const h = height * (i === 0 ? 1 : b.between(0.35, 0.75));
    const lean = i === 0 ? 0.06 : b.between(0.25, 0.65);
    b.at({ ry: a, x: Math.cos(a) * height * 0.08 * i * 0.6, z: Math.sin(a) * height * 0.08 * i * 0.6, rx: lean }, () =>
      b.lathe([[0, -0.1], [h * 0.12, 0], [h * 0.17, h * 0.68], [0, h]], vary(b, color, 0.3), { kind: KIND.crystal, flat: true, gloss: 1 }, 6));
  }
}
export function mushroom(b: Builder, height: number, cap: Vec, glow = 0): void {
  b.tube([[0, -0.05, 0, height * 0.1], [height * 0.05, height * 0.4, 0, height * 0.07], [0, height * 0.75, 0, height * 0.08]], rgb('#d8cfc0'), { glow: glow * 0.25 });
  b.at({ y: height * 0.66 }, () => {
    b.lathe([[0, height * 0.06], [height * 0.36, 0], [height * 0.42, height * 0.05], [height * 0.3, height * 0.23], [0, height * 0.34]], cap, { glow, gloss: 0.4 });
    for (let i = 0; i < 6; i++) b.at({ x: Math.cos(i * 1.05) * height * 0.25, z: Math.sin(i * 1.05) * height * 0.25, y: height * 0.21 }, () => b.ball(height * 0.04, [0.9, 0.9, 0.85], { detail: 5, glow: glow * 1.5 }));
  });
}
export function coral(b: Builder, size: number, color: Vec): void {
  const branch = (x: number, y: number, z: number, dx: number, dz: number, long: number, r: number, level: number): void => {
    const end: Vec = [x + dx * long, y + long * 0.8, z + dz * long];
    b.tube([[x, y, z, r], [(x + end[0]) / 2 + 0.02, (y + end[1]) / 2, (z + end[2]) / 2, r * 0.9], [...end, r * 0.75]], (_x, yy) => mix(color, [1, 0.85, 0.8], Math.min(1, yy / size) * 0.45), { gloss: 0.2 }, 5);
    if (level === 0) return b.at({ x: end[0], y: end[1], z: end[2] }, () => b.ball(r * 0.95, mix(color, [1, 1, 1], 0.4), { detail: 5 }));
    for (let i = 0; i < 2 + (level > 1 ? 1 : 0); i++) branch(...end, dx * 0.5 + b.between(-0.7, 0.7), dz * 0.5 + b.between(-0.7, 0.7), long * 0.72, r * 0.72, level - 1);
  };
  branch(0, -0.05, 0, b.between(-0.2, 0.2), b.between(-0.2, 0.2), size * 0.42, size * 0.09, 2);
}
export function kelp(b: Builder, height: number, color: Vec): void {
  for (let i = 0; i < 4; i++) {
    const [x, z, turn] = [b.between(-0.3, 0.3), b.between(-0.3, 0.3), b.between(0, 6)];
    const h = height * b.between(0.6, 1);
    const row = (s: number): Vec[] => Array.from({ length: 9 }, (_, k): Vec => {
      const t = k / 8;
      const w = 0.13 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.06)) * s;
      return [x + 0.16 * Math.sin(t * 5 + turn) + w * Math.cos(turn), h * t, z + 0.12 * Math.cos(t * 4 + turn) + w * Math.sin(turn)];
    });
    b.grid([row(-1), row(1)], (_x, y) => mix(color, [0.35, 0.6, 0.12], y / h), { sway: 1.5 }, false, true);
  }
}
export function fence(b: Builder, long: number, color: Vec = WOOD): void {
  for (let x = -long / 2; x <= long / 2 + 0.01; x += 0.7) b.at({ x, ry: b.between(-0.2, 0.2) }, () => b.box(0.11, b.between(0.5, 0.62), 0.11, vary(b, color)));
  for (const y of [0.2, 0.4]) b.at({ y }, () => b.box(long, 0.07, 0.05, color));
}
export function barrel(b: Builder, size: number): void {
  b.lathe([[0, 0], [size * 0.32, 0], [size * 0.42, size * 0.5], [size * 0.32, size], [size * 0.28, size], [0, size * 0.95]], WOOD, { kind: KIND.planks });
  for (const y of [0.2, 0.78]) b.at({ y: size * y }, () => b.lathe([[size * 0.36, 0], [size * 0.41, 0.01], [size * 0.41, size * 0.07], [size * 0.36, size * 0.08]], rgb('#5c5f66'), { gloss: 0.7 }));
}
export function fountain(b: Builder, size: number, stone: Vec, water: Vec, basin: Finish = { kind: KIND.azulejo }): void {
  const octagon = b.polygon(8, size, Math.PI / 8);
  b.prism(octagon, size * 0.3, stone, basin, 0.05);
  b.at({ y: size * 0.305 }, () => b.prism(b.polygon(8, size * 0.84, Math.PI / 8), 0.015, water, { gloss: 1.5, glow: 0.15 }, 0.005));
  b.lathe([[0, 0], [size * 0.2, 0], [size * 0.12, size * 0.35], [size * 0.12, size * 0.7], [size * 0.45, size * 0.88], [size * 0.48, size * 0.95], [size * 0.4, size * 0.95], [0, size * 0.85]], stone, { gloss: 0.4 }, 14);
  b.at({ y: size * 0.9 }, () => b.lathe([[0, 0], [size * 0.38, 0], [size * 0.1, size * 0.03], [size * 0.05, size * 0.28], [0, size * 0.42]], water, { gloss: 1.5, glow: 0.35 }));
}
export function boat(b: Builder, long: number, sail: Vec): void {
  const hull = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const w = long * 0.15 * Math.sin(Math.PI * t) ** 0.6 + 0.012;
    const lift = long * 0.34 * Math.abs(t * 2 - 1) ** 3.4;
    const x = (t - 0.5) * long;
    return Array.from({ length: 9 }, (_, k): Vec => {
      const a = Math.PI * (k / 8);
      return [x, lift + long * 0.13 - long * 0.13 * Math.sin(a), w * Math.cos(a)];
    });
  });
  b.grid(hull, DARK_WOOD, { kind: KIND.planks }, false, false);
  b.at({ y: long * 0.1 }, () => b.box(long * 0.72, 0.04, long * 0.2, WOOD, { kind: KIND.planks }));
  for (const s of [-1, 1]) {
    b.at({ x: s * long * 0.49, y: long * 0.44 }, () => b.tube([[0, 0, 0, long * 0.03], [s * 0.05, long * 0.13, 0, long * 0.028], [s * long * 0.08, long * 0.2, 0, long * 0.03], [s * long * 0.16, long * 0.17, 0, long * 0.012]], WOOD));
    for (let i = 0; i < 6; i++) b.at({ x: (i - 2.5) * long * 0.1, z: s * long * 0.155, y: long * 0.16, rx: s * 1.4 }, () => b.lathe([[0, 0], [long * 0.05, 0], [long * 0.045, 0.03], [long * 0.012, 0.045], [0, 0.06]], i % 2 ? rgb('#b03427') : rgb('#d6b265'), { gloss: 0.3 }));
  }
  b.cone(long * 0.018, long * 0.82, WOOD, {}, 6, long * 0.012);
  b.at({ y: long * 0.34, z: long * 0.02 }, () => b.grid(Array.from({ length: 6 }, (_, j) => Array.from({ length: 9 }, (_, i): Vec => {
    const [u, v] = [i / 8, j / 5];
    return [(u - 0.5) * long * 0.62, v * long * 0.4, long * 0.13 * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.25 + v * 0.7))];
  })), (x) => (Math.floor((x / long + 0.5) * 9) % 2 ? sail : rgb('#e8dcc0')), { sway: 0.25 }, false));
}
export function tomb(b: Builder, size: number, stone: Vec): void {
  b.at({ rz: b.between(-0.14, 0.14), rx: b.between(-0.1, 0.06) }, () =>
    b.extrude([[-size * 0.3, -0.1], [size * 0.3, -0.1], ...Array.from({ length: 9 }, (_, i): [number, number] => [size * 0.3 * Math.cos((i / 8) * Math.PI), size * 0.65 + size * 0.3 * Math.sin((i / 8) * Math.PI)])], size * 0.18, vary(b, stone)));
}
export function deadTree(b: Builder, height: number, color: Vec): void {
  const branch = (from: Vec, dx: number, dz: number, long: number, r: number, level: number): void => {
    const end: Vec = [from[0] + dx * long, from[1] + long * 0.85, from[2] + dz * long];
    b.tube([[...from, r], [(from[0] + end[0]) / 2 + b.between(-0.08, 0.08), (from[1] + end[1]) / 2, (from[2] + end[2]) / 2, r * 0.8], [...end, r * 0.45]], color, {}, 5);
    if (level > 0) for (let i = 0; i < 3; i++) branch(end, dx + b.between(-1, 1), dz + b.between(-1, 1), long * 0.6, r * 0.5, level - 1);
  };
  branch([0, -0.1, 0], b.between(-0.15, 0.15), 0, height * 0.45, height * 0.07, 2);
}
export function pumpkin(b: Builder, size: number, face = true): void {
  b.at({ y: size * 0.36 }, () => b.grid(Array.from({ length: 8 }, (_, j) => Array.from({ length: 20 }, (_, i): Vec => {
    const [v, u] = [(j / 7) * Math.PI, (i / 20) * TAU];
    const r = size * 0.48 * Math.sin(v) * (0.9 + 0.1 * Math.cos(u * 10));
    return [r * Math.cos(u), size * 0.36 * Math.cos(v), r * Math.sin(u)];
  })), rgb('#d9691a'), { gloss: 0.3, glow: 0.12 }));
  b.at({ y: size * 0.68 }, () => b.cone(size * 0.06, size * 0.2, rgb('#4f6b2c'), {}, 5, size * 0.04));
  if (!face) return;
  for (const s of [-1, 1]) b.at({ x: s * size * 0.17, y: size * 0.42, z: size * 0.44, rx: -0.15 }, () => b.extrude([[-0.08 * size, 0], [0.08 * size, 0], [0, 0.14 * size]], 0.05, [1, 0.62, 0.12], { glow: 2.4 }));
  b.at({ y: size * 0.2, z: size * 0.44 }, () => b.extrude([[-0.22, 0.09], [-0.13, 0], [-0.05, 0.05], [0.05, 0], [0.13, 0.05], [0.22, 0.09], [0.1, 0.1], [0, 0.12], [-0.1, 0.1]].map(([x, y]): [number, number] => [x! * size, y! * size]), 0.05, [1, 0.62, 0.12], { glow: 2.4 }));
  b.at({ y: size * 0.4, z: size * 0.2 }, () => b.flame(0, [1, 0.5, 0.12]));
}
export { DARK_WOOD, LIGHT_WINDOW, WOOD, vary };
