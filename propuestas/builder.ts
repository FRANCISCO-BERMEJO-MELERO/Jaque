import { SCULPTURES } from '../tools/sculptures.ts';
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
}
export type Paint = Vec | ((x: number, y: number, z: number) => Vec);
export interface Flame { readonly at: Vec; readonly color: Vec; readonly size: number; readonly smoke: boolean }

/** Números por vértice: posición, normal, color y acabado (brillo, luz propia, tipo, viento). */
export const STRIDE = 13;

/** Construye mallas a partir de formas sencillas. */
export class Builder {
  readonly data: number[] = [];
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
    const normals = rows.map((row) => row.map((): [number, number, number] => [0, 0, 0]));
    const faces: [number, number, number, number][] = [];
    let volume = 0;
    const [ox, oy, oz] = points.flat().reduce<Vec>((sum, p) => add(sum, p, 1 / (rows.length * wide)), [0, 0, 0]);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < spans; i++) {
      const n = (i + 1) % wide;
      const [a, b, c, d] = [points[j]![i]!, points[j]![n]!, points[j + 1]![n]!, points[j + 1]![i]!];
      const normal = cross(add(c, a, -1), add(d, b, -1));
      volume += up ? normal[1] : dot(add(a, [ox, oy, oz], -1), normal);
      faces.push([j, i, j + 1, n]);
      for (const [y, x] of [[j, i], [j, n], [j + 1, n], [j + 1, i]] as const) {
        const sum = normals[y]![x]!;
        for (let k = 0; k < 3; k++) sum[k]! += normal[k]!;
      }
    }
    const flip = volume < 0 ? -1 : 1;
    const heights = rows.map((row) => row.map((p) => p[1]));
    for (const [j, i, k, n] of faces) {
      const corners = [[j, i], [j, n], [k, n], [k, i]] as const;
      const [a, b, c, d] = corners.map(([y, x]) => points[y]![x]!) as [Vec, Vec, Vec, Vec];
      const flat = unit(cross(add(c, a, -1), add(d, b, -1)));
      for (const t of [0, 1, 2, 0, 2, 3]) {
        const [y, x] = corners[t]!;
        const normal = finish.flat ? flat : unit(normals[y]![x]!);
        this.#vertex(points[y]![x]!, [normal[0] * flip, normal[1] * flip, normal[2] * flip], colors[y]![x]!, finish, heights[y]![x]!);
      }
    }
  }

  #vertex(p: Vec, n: Vec, c: Vec, { kind = 0, gloss = 0, glow = 0, sway = 0 }: Finish, height: number): void {
    const shade = kind >= KIND.tile ? 1 : lerp(0.55, 1, smooth(-0.05, 0.5, p[1] - this.#floor));
    this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0] * shade, c[1] * shade, c[2] * shade, gloss, glow, kind, sway * Math.max(0, height));
  }

  /** Torno: gira un perfil [radio, altura]. */
  lathe(profile: readonly (readonly [number, number])[], paint: Paint, finish: Finish = {}, sides = 12): void {
    this.grid(profile.map(([r, y]) => Array.from({ length: sides }, (_, i): Vec => {
      const a = (i / sides) * Math.PI * 2;
      return [r * Math.cos(a), y, r * Math.sin(a)];
    })), paint, finish);
  }

  cone(radius: number, height: number, paint: Paint, finish: Finish = {}, sides = 10, top = 0): void {
    this.lathe([[0, 0], [radius, 0], [top, height], [0, height]], paint, finish, sides);
  }

  /** Bola, deformada con ruido para rocas, copas y nubes. */
  ball(radius: number, paint: Paint, { rough = 0, grain = 1.7, detail = 9, squash = 1, ...finish }: Finish & {
    rough?: number; grain?: number; detail?: number; squash?: number;
  } = {}): void {
    const seed = this.random() * 50;
    this.grid(Array.from({ length: detail }, (_, j) => Array.from({ length: detail + 3 }, (_, i): Vec => {
      const v = (j / (detail - 1)) * Math.PI;
      const u = (i / (detail + 3)) * Math.PI * 2;
      const d: Vec = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)];
      const r = radius * (1 + rough * (noise(d[0] * grain + seed, d[1] * grain + seed, d[2] * grain) * 2 - 1));
      return [d[0] * r, d[1] * r * squash, d[2] * r];
    })), paint, finish);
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
    const [x, z, c] = [w / 2, d / 2, bevel * 0.8];
    // El bisel superior se calcula lado a lado para que no dependa de la proporción.
    const ring = (y: number, k: number): Vec[] => {
      const [a, b] = [x * taper ** (y > h / 2 ? 1 : 0) - k, z * taper ** (y > h / 2 ? 1 : 0) - k];
      return ([[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]] as const)
        .map(([px, pz]): Vec => [px, y, pz]);
    };
    this.grid([ring(0, 0).map((): Vec => [0, 0, 0]), ring(0, 0), ring(h - bevel, 0), ring(h, bevel), ring(h, 0).map((): Vec => [0, h, 0])], paint, { flat: true, ...finish });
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
  tube(path: readonly (readonly [number, number, number, number])[], paint: Paint, finish: Finish = {}, sides = 6): void {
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
    return new Float32Array(this.data);
  }
}

/**
 * Pasa una figura de función de distancia a malla: un vértice por cada cubo que cruza
 * la superficie, ajustado después hasta quedar justo encima.
 */
export function sculpt(name: string, step = 0.021): { readonly points: Float32Array; readonly index: Uint32Array } {
  const { solid, brass } = SCULPTURES[name]!();
  const [nx, ny, nz] = [Math.ceil(0.82 / step), Math.ceil(1.68 / step), Math.ceil(0.82 / step)];
  const at = (i: number, j: number, k: number): number => (k * (ny + 1) + j) * (nx + 1) + i;
  const values = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    values[at(i, j, k)] = solid(i * step - 0.41, j * step - 0.035, k * step - 0.41);
  }
  const points: number[] = [];
  const cells = new Int32Array(values.length).fill(-1);
  const gradient = (x: number, y: number, z: number): Vec => {
    const e = 0.005;
    return unit([
      solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e),
    ]);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let [count, x, y, z] = [0, 0, 0, 0];
    for (const [a, b, c, d, e, f] of EDGES) {
      const v0 = values[at(i + a, j + b, k + c)]!;
      const v1 = values[at(i + d, j + e, k + f)]!;
      if (v0 < 0 === v1 < 0) continue;
      const t = v0 / (v0 - v1);
      count++;
      x += lerp(a, d, t);
      y += lerp(b, e, t);
      z += lerp(c, f, t);
    }
    if (count === 0) continue;
    let p: Vec = [(i + x / count) * step - 0.41, (j + y / count) * step - 0.035, (k + z / count) * step - 0.41];
    let n = gradient(...p);
    for (let pass = 0; pass < 2; pass++) {
      p = add(p, n, -clamp(solid(...p), -step, step) * 0.8);
      n = gradient(...p);
    }
    cells[at(i, j, k)] = points.length / STRIDE;
    points.push(...p, ...n, brass(...p) ? 1 : 0, 0, 0, 0, 0, KIND.figure, 0);
  }
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (Math.min(a, b, c, d) < 0) return;
    index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const here = values[at(i, j, k)]! < 0;
    if (here !== values[at(i + 1, j, k)]! < 0) quad(cells[at(i, j - 1, k - 1)]!, cells[at(i, j, k - 1)]!, cells[at(i, j, k)]!, cells[at(i, j - 1, k)]!, !here);
    if (here !== values[at(i, j + 1, k)]! < 0) quad(cells[at(i - 1, j, k - 1)]!, cells[at(i - 1, j, k)]!, cells[at(i, j, k)]!, cells[at(i, j, k - 1)]!, !here);
    if (here !== values[at(i, j, k + 1)]! < 0) quad(cells[at(i - 1, j - 1, k)]!, cells[at(i, j - 1, k)]!, cells[at(i, j, k)]!, cells[at(i - 1, j, k)]!, !here);
  }
  return { points: new Float32Array(points), index: new Uint32Array(index) };
}

const EDGES = [
  [0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1],
] as const;
