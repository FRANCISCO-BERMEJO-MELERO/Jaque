/**
 * Las seis figuras, esculpidas como funciones de distancia: cuánto falta hasta su superficie.
 * Una unidad es el lado de una casilla; «y» es la altura.
 */
export type Vec = readonly [number, number, number];
export type Point = readonly [number, number];
export type Solid = (x: number, y: number, z: number) => number;
export interface Sculpture {
  readonly solid: Solid;
  /** Qué partes son de latón. */
  readonly brass: (x: number, y: number, z: number) => boolean;
}

export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
export const smooth = (from: number, to: number, x: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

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

/**
 * En la partida cada figura mide unos cincuenta píxeles y se ve desde arriba. Por eso son bajas y anchas
 * y el remate, que es lo que las distingue, está exagerado.
 */
export const SCULPTURES: Readonly<Record<string, () => Sculpture>> = {
  p: () => ({
    solid: lathe([...foot(0.27), ...curve([0.2, 0.16], [0.11, 0.22], [0.105, 0.38]), ...collar(0.185, 0.38), ...ball(0.575, 0.17)]),
    brass: band(0.372, 0.448),
  }),
  r: () => {
    const body = lathe([
      ...foot(0.33), ...curve([0.26, 0.16], [0.2, 0.24], [0.2, 0.48]), ...collar(0.265, 0.48),
      ...curve([0.23, 0.55], [0.24, 0.6], [0.305, 0.62]), [0.31, 0.88], [0.205, 0.88], [0.2, 0.7], [0, 0.7],
    ]);
    return {
      solid: (x, y, z) => {
        // Cuatro huecos en diagonal: de frente se ven tres almenas, como en los diagramas.
        const sector = Math.PI / 2;
        const angle = Math.atan2(z, x);
        const turned = angle - sector * Math.floor(angle / sector) - sector / 2;
        const radius = Math.hypot(x, z);
        const slot = box(radius * Math.cos(turned) - 0.27, y - 0.88, radius * Math.sin(turned), [0.14, 0.13, 0.07], 0.01);
        return Math.max(body(x, y, z), -slot);
      },
      brass: band(0.472, 0.548),
    };
  },
  b: () => {
    const body = lathe([
      ...foot(0.3), ...curve([0.22, 0.16], [0.1, 0.26], [0.105, 0.46]), ...collar(0.205, 0.46),
      ...curve([0.12, 0.53], [0.37, 0.7], [0.05, 1.0]), ...ball(1.04, 0.062),
    ]);
    const tilt = 0.85;
    return {
      solid: (x, y, z) => {
        const px = x - 0.13;
        const py = y - 0.85;
        const cut = box(px * Math.cos(tilt) + py * Math.sin(tilt), -px * Math.sin(tilt) + py * Math.cos(tilt), z, [0.17, 0.032, 0.4], 0.004);
        return Math.max(body(x, y, z), -cut);
      },
      brass: (_x, y) => (y > 0.452 && y < 0.528) || y > 0.985,
    };
  },
  q: () => {
    const body = lathe([
      ...foot(0.335), ...curve([0.25, 0.16], [0.11, 0.3], [0.12, 0.62]), ...collar(0.235, 0.62),
      ...curve([0.14, 0.69], [0.15, 0.84], [0.3, 1.04]), [0.25, 1.05], ...curve([0.22, 0.98], [0.14, 0.98], [0.08, 1.02]), ...ball(1.08, 0.085),
    ]);
    const sector = Math.PI / 4;
    /** Distancia al eje de la punta más cercana de la corona, o del hueco si se gira media punta. */
    const around = (x: number, z: number, shift: number): Point => {
      const angle = Math.atan2(z, x) + shift;
      const turned = angle - sector * Math.round(angle / sector);
      const radius = Math.hypot(x, z);
      return [radius * Math.cos(turned), radius * Math.sin(turned)];
    };
    const pearl = (x: number, y: number, z: number): number => {
      const [a, b] = around(x, z, 0);
      return Math.hypot(a - 0.29, y - 1.07, b) - 0.046;
    };
    return {
      solid: (x, y, z) => {
        const [a, b] = around(x, z, sector / 2);
        const notch = Math.hypot(a - 0.29, y - 1.055, b) - 0.085;
        return Math.min(Math.max(body(x, y, z), -notch), pearl(x, y, z));
      },
      brass: (x, y, z) => (y > 0.612 && y < 0.688) || (y > 1.02 && Math.hypot(x, z) < 0.12) || pearl(x, y, z) < 0.008,
    };
  },
  k: () => {
    const body = lathe([
      ...foot(0.345), ...curve([0.26, 0.16], [0.12, 0.32], [0.135, 0.66]), ...collar(0.25, 0.66),
      ...curve([0.155, 0.73], [0.17, 0.88], [0.265, 1.0]), [0.265, 1.05], ...curve([0.24, 1.06], [0.16, 1.13], [0, 1.14]),
    ]);
    return {
      solid: (x, y, z) => Math.min(
        body(x, y, z),
        box(x, y - 1.27, z, [0.052, 0.17, 0.045], 0.014),
        box(x, y - 1.3, z, [0.145, 0.05, 0.045], 0.014),
      ),
      brass: (_x, y) => (y > 0.652 && y < 0.728) || y > 1.142,
    };
  },
  n: () => {
    const base = lathe([...foot(0.32), ...curve([0.25, 0.16], [0.22, 0.18], [0.21, 0.2]), ...collar(0.255, 0.2), [0.15, 0.28], [0, 0.32]]);
    // Silueta mirando a la izquierda: pecho, quijada, morro, frente, oreja y crin.
    const head = polygon([
      ...curve([-0.17, 0.27], [-0.2, 0.42], [-0.07, 0.56]), ...curve([-0.05, 0.6], [-0.06, 0.66], [-0.13, 0.64]),
      ...curve([-0.2, 0.6], [-0.27, 0.54], [-0.315, 0.59]), ...curve([-0.36, 0.65], [-0.33, 0.72], [-0.28, 0.78]),
      ...curve([-0.24, 0.9], [-0.16, 0.98], [-0.075, 1.0]), [-0.05, 1.1], [0.015, 1.01],
      ...curve([0.06, 1.0], [0.26, 0.9], [0.23, 0.6]), ...curve([0.22, 0.5], [0.16, 0.42], [0.19, 0.27]),
    ], [-0.45, 0.2], [0.35, 1.2]);
    // De perfil, que es como se reconoce, y con el morro un poco hacia quien juega.
    const turn = 0.22;
    const local = (x: number, z: number): Point => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
    return {
      solid: (x, y, z) => {
        const [px, pz] = local(x, z);
        const outline = head(px, y);
        const half = 0.09 + 0.085 * smooth(-0.34, 0.05, px) - 0.05 * smooth(0.75, 1.08, y);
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
        return (y > 0.192 && y < 0.268 && Math.hypot(x, z) > 0.19)
          || Math.hypot(px + 0.135, y - 0.83, Math.abs(pz) - 0.105) < 0.036;
      },
    };
  },
};
