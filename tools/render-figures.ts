/**
 * Esculpe y fotografía las doce figuras: `npm run figures` escribe los PNG de src/ui/figures/.
 * Cada figura es una función de distancia (cuánto falta hasta su superficie) que se recorre
 * rayo a rayo. Una unidad es el lado de una casilla; «y» es la altura y «z» mira a la cámara.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { Worker, isMainThread, workerData } from 'node:worker_threads';

type Vec = readonly [number, number, number];
type Point = readonly [number, number];
type Solid = (x: number, y: number, z: number) => number;
interface Sculpture {
  readonly solid: Solid;
  /** Qué partes son de latón. */
  readonly brass: (x: number, y: number, z: number) => boolean;
}

// Encuadre: tiene que coincidir con .figure en styles.css.
const SCALE = 160;
const LEFT = -0.6;
const TOP = 1.3;
const WIDTH = 240;
const HEIGHT = 288;
const SAMPLES = 3;

const ELEVATION = (50 * Math.PI) / 180;
const VIEW: Vec = [0, -Math.sin(ELEVATION), -Math.cos(ELEVATION)];
const UP: Vec = [0, Math.cos(ELEVATION), -Math.sin(ELEVATION)];

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec): Vec => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};
const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
const smooth = (from: number, to: number, x: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const LIGHT = unit([-0.55, 1, 0.42]);

// Formas

/** Curva suave entre dos puntos, atraída por un tercero. */
function curve(from: Point, pull: Point, to: Point): Point[] {
  return Array.from({ length: 13 }, (_, i): Point => {
    const t = i / 12;
    const at = (axis: 0 | 1): number =>
      (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * pull[axis] + t * t * to[axis];
    return [at(0), at(1)];
  });
}

/** Perfil de una bola, de abajo arriba. */
const ball = (y: number, radius: number): Point[] =>
  Array.from({ length: 21 }, (_, i): Point => {
    const angle = -Math.PI / 2 + 0.35 + (i / 20) * (Math.PI - 0.35);
    return [radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });

/** Distancia a un polígono, precalculada en una rejilla porque se consulta millones de veces. */
function polygon(points: readonly Point[], [x0, y0]: Point, [x1, y1]: Point): (x: number, y: number) => number {
  const step = 0.006;
  const columns = Math.ceil((x1 - x0) / step) + 2;
  const rows = Math.ceil((y1 - y0) / step) + 2;
  const grid = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const px = x0 + column * step;
      const py = y0 + row * step;
      let nearest = Infinity;
      let inside = false;
      points.forEach(([ax, ay], i) => {
        const [bx, by] = points[(i + 1) % points.length]!;
        const ex = bx - ax;
        const ey = by - ay;
        const t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1));
        nearest = Math.min(nearest, Math.hypot(px - ax - t * ex, py - ay - t * ey));
        if (ay > py !== by > py && px < ax + ((py - ay) / ey) * ex) inside = !inside;
      });
      grid[row * columns + column] = inside ? -nearest : nearest;
    }
  }
  return (x, y) => {
    const cx = clamp(x, x0, x1);
    const cy = clamp(y, y0, y1);
    const u = (cx - x0) / step;
    const v = (cy - y0) / step;
    const at = Math.floor(v) * columns + Math.floor(u);
    const fu = u % 1;
    const fv = v % 1;
    const low = grid[at]! * (1 - fu) + grid[at + 1]! * fu;
    const high = grid[at + columns]! * (1 - fu) + grid[at + columns + 1]! * fu;
    return low * (1 - fv) + high * fv + Math.hypot(x - cx, y - cy);
  };
}

/** Pieza de torno: gira un perfil [radio, altura] alrededor del eje. */
function lathe(profile: readonly Point[]): Solid {
  const mirrored = [...profile, ...[...profile].reverse().map(([r, y]): Point => [-r, y])];
  const outline = polygon(mirrored, [0, -0.05], [0.45, 1.65]);
  return (x, y, z) => outline(Math.hypot(x, z), y) - 0.008;
}

const box = (x: number, y: number, z: number, [a, b, c]: Vec, round: number): number => {
  const dx = Math.abs(x) - a + round;
  const dy = Math.abs(y) - b + round;
  const dz = Math.abs(z) - c + round;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0) - round;
};
const blend = (a: number, b: number, k: number): number => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b * (1 - h) + a * h - k * h * (1 - h);
};

const foot = (r: number): Point[] => [
  [0, 0], [r, 0], [r + 0.012, 0.03], [r, 0.07], [r - 0.035, 0.085], [r - 0.03, 0.115], [r - 0.06, 0.15],
];
const collar = (r: number, y: number): Point[] => [
  [r - 0.05, y], [r, y + 0.012], [r + 0.008, y + 0.03], [r, y + 0.048], [r - 0.05, y + 0.06],
];
const band = (from: number, to: number) => (_x: number, y: number): boolean => y > from && y < to;

const SCULPTURES: Readonly<Record<string, () => Sculpture>> = {
  p: () => ({
    solid: lathe([...foot(0.27), ...curve([0.2, 0.16], [0.09, 0.26], [0.085, 0.46]), ...collar(0.17, 0.47), ...ball(0.67, 0.155)]),
    brass: band(0.462, 0.538),
  }),
  r: () => {
    const body = lathe([
      ...foot(0.31), ...curve([0.24, 0.16], [0.16, 0.3], [0.165, 0.6]), ...collar(0.225, 0.61),
      ...curve([0.19, 0.68], [0.2, 0.74], [0.25, 0.76]), [0.255, 0.96], [0.175, 0.96], [0.17, 0.84], [0, 0.84],
    ]);
    return {
      solid: (x, y, z) => {
        const sector = Math.PI / 3;
        const angle = Math.atan2(z, x) + sector / 2;
        const turned = angle - sector * Math.floor(angle / sector) - sector / 2;
        const radius = Math.hypot(x, z);
        const slot = box(radius * Math.cos(turned) - 0.22, y - 0.96, radius * Math.sin(turned), [0.11, 0.09, 0.042], 0.01);
        return Math.max(body(x, y, z), -slot);
      },
      brass: band(0.602, 0.678),
    };
  },
  b: () => {
    const body = lathe([
      ...foot(0.29), ...curve([0.21, 0.16], [0.085, 0.3], [0.09, 0.62]), ...collar(0.19, 0.63),
      ...curve([0.1, 0.71], [0.27, 0.86], [0.045, 1.13]), ...ball(1.17, 0.05),
    ]);
    const tilt = 0.7;
    return {
      solid: (x, y, z) => {
        const px = x - 0.1;
        const py = y - 1.0;
        const cut = box(px * Math.cos(tilt) + py * Math.sin(tilt), -px * Math.sin(tilt) + py * Math.cos(tilt), z, [0.14, 0.018, 0.4], 0.004);
        return Math.max(body(x, y, z), -cut);
      },
      brass: (_x, y) => (y > 0.622 && y < 0.698) || y > 1.125,
    };
  },
  q: () => {
    const body = lathe([
      ...foot(0.32), ...curve([0.24, 0.16], [0.09, 0.36], [0.1, 0.8]), ...collar(0.21, 0.81),
      ...curve([0.12, 0.88], [0.13, 1.02], [0.235, 1.2]), [0.2, 1.21], ...curve([0.19, 1.17], [0.12, 1.2], [0.06, 1.24]), ...ball(1.28, 0.062),
    ]);
    return {
      solid: (x, y, z) => {
        const sector = Math.PI / 4.5;
        const angle = Math.atan2(z, x) + 0.35;
        const turned = angle - sector * Math.round(angle / sector);
        const radius = Math.hypot(x, z);
        const notch = Math.hypot(radius * Math.cos(turned) - 0.25, y - 1.225, radius * Math.sin(turned)) - 0.062;
        return Math.max(body(x, y, z), -notch);
      },
      brass: (x, y, z) => (y > 0.802 && y < 0.878) || (y > 1.225 && Math.hypot(x, z) < 0.09),
    };
  },
  k: () => {
    const body = lathe([
      ...foot(0.33), ...curve([0.25, 0.16], [0.1, 0.38], [0.115, 0.86]), ...collar(0.225, 0.87),
      ...curve([0.13, 0.94], [0.15, 1.08], [0.215, 1.22]), [0.215, 1.26], ...curve([0.2, 1.27], [0.14, 1.34], [0, 1.36]),
    ]);
    return {
      solid: (x, y, z) => Math.min(
        body(x, y, z),
        box(x, y - 1.45, z, [0.034, 0.13, 0.03], 0.012),
        box(x, y - 1.475, z, [0.095, 0.034, 0.03], 0.012),
      ),
      brass: (_x, y) => (y > 0.862 && y < 0.938) || y > 1.355,
    };
  },
  n: () => {
    const base = lathe([...foot(0.3), ...curve([0.23, 0.16], [0.2, 0.2], [0.2, 0.24]), ...collar(0.235, 0.24), [0.15, 0.32], [0, 0.32]]);
    // Silueta mirando a la izquierda: pecho, quijada, morro, frente, oreja y crin.
    const head = polygon([
      ...curve([-0.17, 0.27], [-0.2, 0.42], [-0.07, 0.56]), ...curve([-0.05, 0.6], [-0.06, 0.66], [-0.13, 0.64]),
      ...curve([-0.2, 0.6], [-0.27, 0.54], [-0.315, 0.59]), ...curve([-0.36, 0.65], [-0.33, 0.72], [-0.28, 0.78]),
      ...curve([-0.24, 0.9], [-0.16, 0.98], [-0.075, 1.0]), [-0.05, 1.1], [0.015, 1.01],
      ...curve([0.06, 1.0], [0.26, 0.9], [0.23, 0.6]), ...curve([0.22, 0.5], [0.16, 0.42], [0.19, 0.27]),
    ], [-0.45, 0.2], [0.35, 1.2]);
    const turn = 0.5;
    const local = (x: number, z: number): Point => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
    return {
      solid: (x, y, z) => {
        const [px, pz] = local(x, z);
        const outline = head(px, y);
        const half = 0.075 + 0.075 * smooth(-0.34, 0.05, px) - 0.05 * smooth(0.75, 1.08, y);
        // Bordes muy redondeados: es una cabeza, no una plancha recortada.
        const round = 0.07;
        const a = outline + round;
        const b = Math.abs(pz) - half + round;
        let solid = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
        const mane = smooth(0.0, 0.05, px + 0.25 * (y - 0.75)) * smooth(0.4, 0.5, y);
        solid += 0.009 * mane * Math.sin(y * 62 + px * 26);
        const eye = Math.hypot(px + 0.135, y - 0.83, Math.abs(pz) - half + 0.012) - 0.026;
        const nostril = Math.hypot(px + 0.29, y - 0.655, Math.abs(pz) - half + 0.012) - 0.018;
        solid = Math.min(Math.max(solid, -(eye - 0.012), -nostril), eye);
        return blend(base(x, y, z), solid * 0.85, 0.02);
      },
      brass: (x, y, z) => {
        const [px, pz] = local(x, z);
        return (y > 0.232 && y < 0.308 && Math.hypot(x, z) > 0.19)
          || Math.hypot(px + 0.135, y - 0.83, Math.abs(pz) - 0.105) < 0.036;
      },
    };
  },
};

// Luz y materiales

const PORCELAIN = { color: [0.83, 0.8, 0.74], gloss: 0.55 } as const;
const COBALT = { color: [0.006, 0.013, 0.05], gloss: 1 } as const;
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
