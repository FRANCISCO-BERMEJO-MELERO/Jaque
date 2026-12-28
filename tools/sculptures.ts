/**
 * Las seis figuras, esculpidas como funciones de distancia: cuánto falta hasta su superficie.
 * Una unidad es el lado de una casilla; «y» es la altura.
 */
export type Vec = readonly [number, number, number];
export type Point = readonly [number, number];
export type Solid = (x: number, y: number, z: number) => number;
export interface Sculpture {
  readonly solid: Solid;
  /** Cuánto se adentra el punto en una parte de latón; negativo, lo que falta para llegar a ella. */
  readonly brass: Solid;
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

/**
 * Distancia a un polígono, precalculada en una rejilla porque se consulta millones de veces.
 * Entre sus puntos se interpola con una curva (B-spline cúbica) que no pasa por ellos sino cerca: así los cantos
 * salen redondeados y los brillos corren sin saltos. `step` es, más o menos, el radio de ese redondeo.
 */
function polygon(points: readonly Point[], [x0, y0]: Point, [x1, y1]: Point, step = 0.015): (x: number, y: number) => number {
  const columns = Math.ceil((x1 - x0) / step) + 4;
  const rows = Math.ceil((y1 - y0) / step) + 4;
  const grid = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const px = x0 + (column - 1) * step;
      const py = y0 + (row - 1) * step;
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
  const weights = (f: number): readonly number[] =>
    [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
  return (x, y) => {
    const cx = clamp(x, x0, x1);
    const cy = clamp(y, y0, y1);
    const u = (cx - x0) / step;
    const v = (cy - y0) / step;
    const [across, up] = [weights(u % 1), weights(v % 1)];
    let sum = 0;
    for (let row = 0; row < 4; row++) for (let column = 0; column < 4; column++) {
      sum += up[row]! * across[column]! * grid[(Math.floor(v) + row) * columns + Math.floor(u) + column]!;
    }
    return sum + Math.hypot(x - cx, y - cy);
  };
}

/** Pieza de torno: gira un perfil [radio, altura] alrededor del eje. */
function lathe(profile: readonly Point[]): Solid {
  const mirrored = [...profile, ...[...profile].reverse().map(([r, y]): Point => [-r, y])];
  const outline = polygon(mirrored, [0, -0.05], [0.45, 1.35]);
  return (x, y, z) => outline(Math.hypot(x, z), y) - 0.004;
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

/** Quita `cut` de `solid` y remata el canto con un redondeo de radio `k`. */
const carve = (solid: number, cut: number, k = 0.014): number => -blend(-solid, cut, k);

const foot = (r: number): Point[] => [
  [0, 0], [r - 0.012, 0], ...curve([r, 0.012], [r + 0.022, 0.045], [r - 0.012, 0.08]), [r - 0.045, 0.086],
  ...curve([r - 0.045, 0.1], [r - 0.024, 0.128], [r - 0.06, 0.15]),
];
/** Medio aro visto de perfil: el canto de un anillo. */
const ringed = (r: number, y: number, radius: number): Point[] =>
  Array.from({ length: 13 }, (_, i): Point => [r + radius * Math.cos((i / 12 - 0.5) * Math.PI), y + radius * Math.sin((i / 12 - 0.5) * Math.PI)]);
const collar = (r: number, y: number): Point[] => [
  [r - 0.06, y - 0.004], ...ringed(r - 0.024, y + 0.03, 0.034), [r - 0.06, y + 0.064],
];
const band = (from: number, to: number): Solid => (_x, y) => Math.min(y - from, to - y);

/**
 * En la partida cada figura mide unos cincuenta píxeles y se ve desde arriba. Por eso son bajas y anchas
 * y el remate, que es lo que las distingue, está exagerado.
 */
export const SCULPTURES: Readonly<Record<string, () => Sculpture>> = {
  p: () => ({
    solid: lathe([...foot(0.235), ...curve([0.17, 0.16], [0.095, 0.2], [0.09, 0.31]), ...collar(0.16, 0.31), ...ball(0.475, 0.14)]),
    brass: band(0.302, 0.378),
  }),
  r: () => {
    const body = lathe([
      ...foot(0.33), ...curve([0.26, 0.16], [0.2, 0.24], [0.2, 0.42]), ...collar(0.265, 0.42),
      ...curve([0.23, 0.49], [0.24, 0.54], [0.305, 0.56]), [0.31, 0.8], [0.205, 0.8], [0.2, 0.62], [0, 0.62],
    ]);
    return {
      solid: (x, y, z) => {
        // Cuatro huecos en diagonal: de frente se ven tres almenas, como en los diagramas.
        const sector = Math.PI / 2;
        const angle = Math.atan2(z, x);
        const turned = angle - sector * Math.floor(angle / sector) - sector / 2;
        const radius = Math.hypot(x, z);
        const slot = box(radius * Math.cos(turned) - 0.27, y - 0.8, radius * Math.sin(turned), [0.14, 0.13, 0.07], 0.02);
        return carve(body(x, y, z), slot);
      },
      brass: band(0.412, 0.488),
    };
  },
  b: () => {
    const body = lathe([
      ...foot(0.3), ...curve([0.22, 0.16], [0.1, 0.24], [0.105, 0.37]), ...collar(0.205, 0.37),
      ...curve([0.12, 0.44], [0.37, 0.61], [0.05, 0.9]), ...ball(0.94, 0.062),
    ]);
    const tilt = 0.85;
    return {
      solid: (x, y, z) => {
        const px = x - 0.13;
        const py = y - 0.76;
        const cut = box(px * Math.cos(tilt) + py * Math.sin(tilt), -px * Math.sin(tilt) + py * Math.cos(tilt), z, [0.17, 0.03, 0.4], 0.012);
        return carve(body(x, y, z), cut);
      },
      brass: (_x, y) => Math.max(Math.min(y - 0.362, 0.438 - y), y - 0.885),
    };
  },
  q: () => {
    const body = lathe([
      ...foot(0.335), ...curve([0.25, 0.16], [0.12, 0.26], [0.125, 0.46]), ...collar(0.235, 0.46),
      ...curve([0.15, 0.53], [0.16, 0.68], [0.325, 0.86]), [0.27, 0.87], ...curve([0.23, 0.78], [0.14, 0.76], [0.08, 0.8]), ...ball(0.88, 0.1),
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
      return Math.hypot(a - 0.315, y - 0.9, b) - 0.05;
    };
    return {
      solid: (x, y, z) => {
        const [a, b] = around(x, z, sector / 2);
        const notch = Math.hypot(a - 0.315, y - 0.885, b) - 0.09;
        return Math.min(carve(body(x, y, z), notch), pearl(x, y, z));
      },
      brass: (x, y, z) => Math.max(Math.min(y - 0.452, 0.528 - y), Math.min(y - 0.8, 0.14 - Math.hypot(x, z)), 0.008 - pearl(x, y, z)),
    };
  },
  k: () => {
    const body = lathe([
      ...foot(0.345), ...curve([0.26, 0.16], [0.13, 0.28], [0.145, 0.5]), ...collar(0.25, 0.5),
      ...curve([0.165, 0.57], [0.18, 0.68], [0.25, 0.77]), [0.25, 0.82], ...curve([0.23, 0.83], [0.16, 0.89], [0, 0.9]),
    ]);
    return {
      solid: (x, y, z) => blend(body(x, y, z), blend(
        box(x, y - 1.05, z, [0.06, 0.2, 0.056], 0.026),
        box(x, y - 1.08, z, [0.185, 0.06, 0.056], 0.026),
        0.02,
      ), 0.014),
      brass: (_x, y) => Math.max(Math.min(y - 0.492, 0.568 - y), y - 0.905),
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
    const small = 0.9;
    const local = (x: number, z: number): Point => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
    return {
      solid: (ex, ey, ez) => {
        const [x, y, z] = [ex / small, ey / small, ez / small];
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
        solid = Math.min(carve(carve(solid, eye - 0.012), nostril), eye);
        return small * blend(base(x, y, z), solid * 0.85, 0.02);
      },
      brass: (ex, ey, ez) => {
        const [x, y, z] = [ex / small, ey / small, ez / small];
        const [px, pz] = local(x, z);
        return Math.max(
          Math.min(y - 0.192, 0.268 - y, Math.hypot(x, z) - 0.19),
          0.03 - Math.hypot(px + 0.135, y - 0.83, Math.abs(pz) - 0.105),
        );
      },
    };
  },
};
