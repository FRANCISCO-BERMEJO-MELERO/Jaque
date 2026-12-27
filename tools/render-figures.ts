/**
 * Esculpe y fotografía las doce figuras: `npm run figures` escribe los PNG de src/ui/figures/.
 * Las formas están en sculptures.ts y aquí se recorren rayo a rayo; «z» mira a la cámara.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { SCULPTURES, clamp, smooth } from './sculptures.ts';
import type { Vec } from './sculptures.ts';

// Encuadre: tiene que coincidir con .figure en styles.css.
const SCALE = 160;
const LEFT = -0.75;
const TOP = 1.45;
const WIDTH = 240;
const HEIGHT = 288;
const SAMPLES = 3;

const ELEVATION = (20 * Math.PI) / 180;
const VIEW: Vec = [0, -Math.sin(ELEVATION), -Math.cos(ELEVATION)];
const UP: Vec = [0, Math.cos(ELEVATION), -Math.sin(ELEVATION)];

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec): Vec => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};
const LIGHT = unit([-0.55, 1, 0.42]);

// Luz y materiales

const PORCELAIN = { color: [0.83, 0.8, 0.74], gloss: 0.55 } as const;
const COBALT = { color: [0.035, 0.06, 0.17], gloss: 1.3 } as const;
const BRASS = { color: [0.86, 0.52, 0.16], gloss: 1 } as const;

/** Lo que se refleja: el cielo del patio, el suelo cálido y un ventanal a la izquierda. */
function surroundings([x, y, z]: Vec): Vec {
  const sky = smooth(-0.3, 0.9, y);
  const u = x / Math.max(y, 0.05);
  const v = z / Math.max(y, 0.05);
  const pane = smooth(-1.5, -1.38, u) * smooth(-0.22, -0.34, u) * smooth(-0.35, -0.23, v) * smooth(0.95, 0.83, v);
  const mullion = smooth(0.02, 0.05, Math.abs(u + 0.86));
  const window = y > 0 ? 3.4 * pane * mullion : 0;
  return [0.3 - 0.12 * sky + window, 0.2 + 0.1 * sky + window, 0.14 + 0.36 * sky + window * 0.94];
}

function render(name: string): void {
  const { solid, brass } = SCULPTURES[name]!();
  const normal = (x: number, y: number, z: number): Vec => {
    const e = 0.004;
    return unit([
      solid(x + e, y, z) - solid(x - e, y, z),
      solid(x, y + e, z) - solid(x, y - e, z),
      solid(x, y, z + e) - solid(x, y, z - e),
    ]);
  };
  /** Luz que llega al punto: 1 a pleno sol, 0 en sombra. */
  const sunlight = (x: number, y: number, z: number, softness: number): number => {
    let light = 1;
    for (let t = 0.03; t < 1.9;) {
      const gap = solid(x + LIGHT[0] * t, y + LIGHT[1] * t, z + LIGHT[2] * t);
      if (gap < 0.001) return 0;
      light = Math.min(light, (softness * gap) / t);
      t += clamp(gap * 0.8, 0.012, 0.12);
    }
    return light;
  };
  const openness = (x: number, y: number, z: number, n: Vec): number => {
    let closed = 0;
    for (const d of [0.03, 0.08, 0.16]) {
      const gap = Math.min(solid(x + n[0] * d, y + n[1] * d, z + n[2] * d), y + n[1] * d);
      closed += ((d - gap) / d) * 0.3;
    }
    return clamp(1 - closed, 0.1);
  };

  const images = { w: Buffer.alloc(WIDTH * HEIGHT * 4), b: Buffer.alloc(WIDTH * HEIGHT * 4) };
  for (let row = 0; row < HEIGHT; row++) {
    for (let column = 0; column < WIDTH; column++) {
      const sums = { w: [0, 0, 0], b: [0, 0, 0] };
      let alpha = 0;
      for (let sample = 0; sample < SAMPLES * SAMPLES; sample++) {
        const sx = LEFT + (column + ((sample % SAMPLES) + 0.5) / SAMPLES) / SCALE;
        const sv = TOP - (row + (Math.floor(sample / SAMPLES) + 0.5) / SAMPLES) / SCALE;
        const ox = sx;
        const oy = UP[1] * sv - VIEW[1] * 3;
        const oz = UP[2] * sv - VIEW[2] * 3;
        const ground = oy / -VIEW[1];
        let t = 1;
        let hit = false;
        for (let i = 0; i < 160 && t < ground; i++) {
          const gap = solid(ox, oy + VIEW[1] * t, oz + VIEW[2] * t);
          if (gap < 0.0008) {
            hit = true;
            break;
          }
          t += gap * 0.85;
        }
        if (!hit) {
          // El suelo es transparente: solo recoge la sombra de la figura.
          const z = oz + VIEW[2] * ground;
          const near = Math.max(0, solid(sx, 0.02, z));
          const shade = 0.3 * (1 - sunlight(sx, 0.002, z, 5)) + 0.4 * Math.exp(-near * 22);
          const edge = smooth(LEFT, LEFT + 0.12, sx) * smooth(LEFT + WIDTH / SCALE, LEFT + WIDTH / SCALE - 0.5, sx);
          alpha += clamp(shade, 0, 0.7) * edge;
          continue;
        }
        alpha++;
        const y = oy + VIEW[1] * t;
        const z = oz + VIEW[2] * t;
        const n = normal(sx, y, z);
        const sun = Math.max(0, dot(n, LIGHT));
        const lit = sun > 0 ? sun * sunlight(sx + n[0] * 0.01, y + n[1] * 0.01, z + n[2] * 0.01, 12) : 0;
        const open = openness(sx, y, z, n);
        const facing = -dot(n, VIEW);
        const mirror: Vec = [
          VIEW[0] + 2 * facing * n[0], VIEW[1] + 2 * facing * n[1], VIEW[2] + 2 * facing * n[2],
        ];
        const reflection = surroundings(mirror);
        const fresnel = 0.05 + 0.95 * (1 - clamp(facing)) ** 5;
        const metal = brass(sx, y, z);
        for (const side of ['w', 'b'] as const) {
          const { color, gloss } = metal ? BRASS : side === 'w' ? PORCELAIN : COBALT;
          for (let c = 0; c < 3; c++) {
            const fill = [0.26, 0.29, 0.36][c]! * (0.65 + 0.35 * n[1]);
            const bounce = [0.2, 0.1, 0.05][c]! * Math.max(0, 0.6 - n[1]) * Math.exp(-y * 1.5);
            const diffuse = color[c]! * (lit * [1.05, 0.98, 0.86][c]! + (fill + bounce) * open);
            const shine = reflection[c]! * (0.35 + 0.65 * open);
            sums[side][c]! += metal
              ? diffuse * 0.45 + shine * color[c]! * 0.95
              : diffuse + shine * fresnel * gloss * (side === 'b' ? 1.25 : 1);
          }
        }
      }
      const total = SAMPLES * SAMPLES;
      for (const side of ['w', 'b'] as const) {
        const at = (row * WIDTH + column) * 4;
        for (let c = 0; c < 3; c++) {
          const value = alpha > 0 ? sums[side][c]! / alpha : 0;
          const toned = 1 - Math.exp(-value * 1.75);
          images[side][at + c] = Math.round(255 * clamp(toned) ** (1 / 2.2));
        }
        images[side][at + 3] = Math.round((255 * alpha) / total);
      }
    }
  }
  for (const side of ['w', 'b'] as const) {
    writeFileSync(new URL(`../src/ui/figures/${side}${name}.png`, import.meta.url), png(images[side]));
  }
}

function png(pixels: Buffer): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.set([8, 6, 0, 0, 0], 8);
  // Filtro 1 (diferencia con el píxel anterior): comprime mucho mejor los degradados.
  const stride = WIDTH * 4;
  const rows = Buffer.alloc((stride + 1) * HEIGHT);
  for (let row = 0; row < HEIGHT; row++) {
    rows[row * (stride + 1)] = 1;
    for (let i = 0; i < stride; i++) {
      const left = i < 4 ? 0 : pixels[row * stride + i - 4]!;
      rows[row * (stride + 1) + 1 + i] = pixels[row * stride + i]! - left;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (isMainThread) {
  mkdirSync(new URL('../src/ui/figures/', import.meta.url), { recursive: true });
  for (const name of Object.keys(SCULPTURES)) new Worker(new URL(import.meta.url), { workerData: name });
} else {
  render(workerData as string);
}
