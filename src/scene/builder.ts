import { add, clamp, cross, dice, dot, lerp, multiply, noise, pose, smooth, transform, unit } from './math.ts';
import type { Mat, Pose, Vec } from './math.ts';

/** Cómo se pinta una superficie; el dibujo de cada una está en shaders.ts. */
export const KIND = {
  plain: 0, paving: 1, ashlar: 2, azulejo: 3, roof: 4, planks: 5, leaves: 6, crystal: 7, snow: 8, soil: 9, window: 10,
  tile: 20, figure: 30,
} as const;

export interface Finish {
  readonly kind?: number;
  readonly gloss?: number;
  readonly glow?: number;
  /** Cuánto lo mece el viento, según la altura. */
  readonly sway?: number;
  readonly flat?: boolean;
  /** Sin ninguna arista, por mucho que se doble: rocas, copas y terreno. */
  readonly soft?: boolean;
  /** Superficie abierta que nunca se ve por detrás, como el terreno. */
  readonly oneSided?: boolean;
}
export type Paint = Vec | ((x: number, y: number, z: number) => Vec);
export interface Flame { readonly at: Vec; readonly color: Vec; readonly size: number; readonly smoke: boolean }

/** Números por vértice: posición, normal, color y acabado (brillo, luz propia, tipo, viento). */
export const STRIDE = 13;
/** Coseno del ángulo (unos 46°) a partir del cual dos caras vecinas forman arista. */
const CREASE = 0.7;

/** Construye mallas a partir de formas sencillas. */
export class Builder {
  #data = new Float32Array(STRIDE * 4096);
  #size = 0;
  readonly flames: Flame[] = [];
  readonly random: () => number;
  #matrix: Mat = pose({});
  /** Altura del suelo de cada objeto: cerca de él se oscurece, como si le faltara luz. */
  #floor = -99;
  #depth = 0;

  constructor(seed = 1) {
    this.random = dice(seed);
  }

  at(place: Pose, build: () => void): void {
    const [matrix, floor] = [this.#matrix, this.#floor];
    this.#matrix = multiply(matrix, pose(place));
    if (this.#depth === 0) this.#floor = this.#matrix[13]!;
    this.#depth++;
    build();
    this.#depth--;
    this.#matrix = matrix;
    this.#floor = floor;
  }

  between(low: number, high: number): number {
    return lerp(low, high, this.random());
  }

  flame(size: number, color: Vec = [1, 0.42, 0.1], smoke = false): void {
    this.flames.push({ at: transform(this.#matrix, [0, 0, 0]), color, size, smoke });
  }

  /** Superficie a partir de filas de puntos; `ring` une el final de cada fila con su principio. */
  grid(rows: readonly (readonly Vec[])[], paint: Paint, finish: Finish = {}, ring = true, up = false): void {
    const wide = rows[0]!.length;
    const spans = ring ? wide : wide - 1;
    const points = rows.map((row) => row.map((p) => transform(this.#matrix, p)));
    const colors = rows.map((row) => row.map((p) => (typeof paint === 'function' ? paint(...p) : paint)));
    const point = (row: readonly Vec[]): boolean => row.every((p) => Math.hypot(...add(p, row[0]!, -1)) < 1e-6);
    // Las caras que tocan cada vértice. En una punta son todas las de la fila: es un solo vértice repetido.
    const touching = rows.map((row) => {
      const shared: Vec[] | null = point(row) ? [] : null;
      return row.map((): Vec[] => shared ?? []);
    });
    const faces: [number, number, number, number][] = [];
    let volume = 0;
    const [ox, oy, oz] = points.flat().reduce<Vec>((sum, p) => add(sum, p, 1 / (rows.length * wide)), [0, 0, 0]);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < spans; i++) {
      const n = (i + 1) % wide;
      const [a, b, c, d] = [points[j]![i]!, points[j]![n]!, points[j + 1]![n]!, points[j + 1]![i]!];
      const normal = cross(add(c, a, -1), add(d, b, -1));
      volume += up ? normal[1] : dot(add(a, [ox, oy, oz], -1), normal);
      faces.push([j, i, j + 1, n]);
      for (const [y, x] of [[j, i], [j, n], [j + 1, n], [j + 1, i]] as const) touching[y]![x]!.push(normal);
    }
    const flip = volume < 0 ? -1 : 1;
    // Al dibujar se descartan las caras de atrás. Los cuerpos cerrados giran todos en el mismo sentido vistos desde fuera;
    // las láminas y los tubos abiertos se ven también por detrás, así que llevan cada cara dos veces.
    const sheet = !finish.oneSided && !(ring && point(rows[0]!) && point(rows.at(-1)!));
    const heights = rows.map((row) => row.map((p) => p[1]));
    for (const [j, i, k, n] of faces) {
      const corners = [[j, i], [j, n], [k, n], [k, i]] as const;
      const [a, b, c, d] = corners.map(([y, x]) => points[y]![x]!) as [Vec, Vec, Vec, Vec];
      const flat = unit(cross(add(c, a, -1), add(d, b, -1)));
      // Las caras que casi siguen el mismo plano se funden en una curva; las que forman arista, no.
      const smoothed = corners.map(([y, x]): Vec => (finish.flat ? flat : unit(touching[y]![x]!.reduce<Vec>(
        (sum, other) => (finish.soft || dot(other, flat) > CREASE * Math.hypot(...other) ? add(sum, other) : sum), [0, 0, 0]))));
      for (const t of sheet ? [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2] : flip > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
        const [y, x] = corners[t]!;
        const normal = smoothed[t]!;
        this.#vertex(points[y]![x]!, [normal[0] * flip, normal[1] * flip, normal[2] * flip], colors[y]![x]!, finish, heights[y]![x]!);
      }
    }
  }

  #vertex(p: Vec, n: Vec, c: Vec, { kind = 0, gloss = 0, glow = 0, sway = 0 }: Finish, height: number): void {
    const shade = kind >= KIND.tile ? 1 : lerp(0.55, 1, smooth(-0.05, 0.5, p[1] - this.#floor));
    if (this.#size === this.#data.length) {
      const data = new Float32Array(this.#size * 2);
      data.set(this.#data);
      this.#data = data;
    }
    const [data, at] = [this.#data, this.#size];
    for (let k = 0; k < 3; k++) {
      data[at + k] = p[k]!;
      data[at + 3 + k] = n[k]!;
      data[at + 6 + k] = c[k]! * shade;
    }
    data[at + 9] = gloss;
    data[at + 10] = glow;
    data[at + 11] = kind;
    data[at + 12] = sway * Math.max(0, height);
    this.#size += STRIDE;
  }

  /** Torno: gira un perfil [radio, altura]. */
  lathe(profile: readonly (readonly [number, number])[], paint: Paint, finish: Finish = {}, sides = 24): void {
    this.grid(profile.map(([r, y]) => Array.from({ length: sides }, (_, i): Vec => {
      const a = (i / sides) * Math.PI * 2;
      return [r * Math.cos(a), y, r * Math.sin(a)];
    })), paint, finish);
  }

  cone(radius: number, height: number, paint: Paint, finish: Finish = {}, sides = 18, top = 0): void {
    this.lathe([[0, 0], [radius, 0], [top, height], [0, height]], paint, finish, sides);
  }

  /** Bola, deformada con ruido para rocas, copas y nubes. */
  ball(radius: number, paint: Paint, { rough = 0, grain = 1.7, detail = 14, squash = 1, ...finish }: Finish & {
    rough?: number; grain?: number; detail?: number; squash?: number;
  } = {}): void {
    const seed = this.random() * 50;
    this.grid(Array.from({ length: detail }, (_, j) => Array.from({ length: detail + 3 }, (_, i): Vec => {
      const v = (j / (detail - 1)) * Math.PI;
      const u = (i / (detail + 3)) * Math.PI * 2;
      const d: Vec = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)];
      const r = radius * (1 + rough * (noise(d[0] * grain + seed, d[1] * grain + seed, d[2] * grain) * 2 - 1));
      return [d[0] * r, d[1] * r * squash, d[2] * r];
    })), paint, { soft: true, ...finish });
  }

  /** Prisma de base convexa [x, z] con el canto superior biselado. */
  prism(base: readonly (readonly [number, number])[], height: number, paint: Paint, finish: Finish = {}, bevel = 0.04, taper = 1): void {
    const size = Math.max(...base.flat().map(Math.abs)) || 1;
    const ring = (y: number, k: number): Vec[] => base.map(([x, z]) => [x * k, y, z * k]);
    const inner = taper * (1 - bevel / size);
    const top = ring(height, inner);
    this.grid([ring(0, 0), ring(0, 1), ring(height - bevel, taper), top, ring(height, 0)], paint, { flat: true, ...finish });
  }

  box(w: number, h: number, d: number, paint: Paint, finish: Finish = {}, bevel = Math.min(0.05, w / 5, h / 3, d / 5), taper = 1): void {
    // Los cantos se redondean con varias caras; en los objetos pequeños no se nota y basta una.
    const steps = bevel < 0.03 ? 1 : 3;
    const turns = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * (Math.PI / 2));
    const ring = (y: number, inset: number): Vec[] => {
      const k = y > h / 2 ? taper : 1;
      const [x, z] = [(w / 2) * k - bevel, (d / 2) * k - bevel];
      return ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([sx, sz], corner) => turns.map((turn): Vec => {
        const angle = turn + corner * (Math.PI / 2);
        return [sx * x + (bevel - inset) * Math.cos(angle), y, sz * z + (bevel - inset) * Math.sin(angle)];
      }));
    };
    const lid = (y: number): Vec[] => ring(y, 0).map((): Vec => [0, y, 0]);
    const rounded = turns.map((turn) => ring(h - bevel * (1 - Math.sin(turn)), bevel * (1 - Math.cos(turn)) * 0.98));
    this.grid([lid(0), ring(0, 0), ...rounded, lid(h)], paint, finish);
  }

  polygon(sides: number, radius: number, turn = 0): [number, number][] {
    return Array.from({ length: sides }, (_, i) => {
      const a = turn + (i / sides) * Math.PI * 2;
      return [radius * Math.cos(a), radius * Math.sin(a)];
    });
  }

  /** Silueta [x, y] con grosor; puede ser cóncava, como un arco. */
  extrude(outline: readonly (readonly [number, number])[], depth: number, paint: Paint, finish: Finish = {}): void {
    const area = outline.reduce((sum, [x, y], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length]!;
      return sum + x * ny - nx * y;
    }, 0);
    const shape = area < 0 ? [...outline].reverse() : [...outline];
    const triangle = (a: Vec, b: Vec, c: Vec): void => {
      const [p, q, r] = [a, b, c].map((v) => transform(this.#matrix, v)) as [Vec, Vec, Vec];
      const n = unit(cross(add(q, p, -1), add(r, p, -1)));
      for (const [world, local] of [[p, a], [q, b], [r, c]] as const) {
        this.#vertex(world, n, typeof paint === 'function' ? paint(...local) : paint, finish, local[1]);
      }
    };
    const z = depth / 2;
    const left = shape.map((_, i) => i);
    const side = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): number =>
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    // Se van recortando orejas: esquinas convexas que no contienen ningún otro vértice.
    for (let guard = 0; left.length > 2 && guard < 2000; guard++) {
      const i = guard % left.length;
      const [ia, ib, ic] = [left[(i + left.length - 1) % left.length]!, left[i]!, left[(i + 1) % left.length]!];
      const [a, b, c] = [shape[ia]!, shape[ib]!, shape[ic]!];
      if (side(a, b, c) <= 1e-9) {
        if (Math.abs(side(a, b, c)) < 1e-9) left.splice(i, 1);
        continue;
      }
      if (left.some((k) => k !== ia && k !== ib && k !== ic
        && side(a, b, shape[k]!) > 0 && side(b, c, shape[k]!) > 0 && side(c, a, shape[k]!) > 0)) continue;
      triangle([...a, z], [...b, z], [...c, z]);
      triangle([...a, -z], [...c, -z], [...b, -z]);
      left.splice(i, 1);
    }
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      triangle([...a, -z], [...b, -z], [...b, z]);
      triangle([...a, -z], [...b, z], [...a, z]);
    });
  }

  /** Tubo que sigue unos puntos, cada uno con su radio: troncos, ramas y corales. */
  tube(path: readonly (readonly [number, number, number, number])[], paint: Paint, finish: Finish = {}, sides = 10): void {
    this.grid(path.map(([x, y, z, r], i) => {
      const [a, b] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
      const along = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const across = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const other = cross(along, across);
      return Array.from({ length: sides }, (_, k): Vec => {
        const angle = (k / sides) * Math.PI * 2;
        return add(add([x, y, z], across, r * Math.cos(angle)), other, r * Math.sin(angle));
      });
    }), paint, finish);
  }

  mesh(): Float32Array {
    return this.#data.slice(0, this.#size);
  }
}
