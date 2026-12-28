/**
 * Deja en public/ lo que no se guarda en el repositorio: las figuras convertidas en malla
 * y Stockfish con su licencia. Se ejecuta solo antes de arrancar y de compilar.
 */
import { copyFileSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { KIND, STRIDE } from '../src/scene/builder.ts';
import { add, clamp, cross, dot, lerp, unit } from '../src/scene/math.ts';
import type { Vec } from '../src/scene/math.ts';
import { SCULPTURES } from './sculptures.ts';

interface Mesh { readonly points: Float32Array; readonly index: Uint32Array }
type Triangle = [number, number, number];
/** Curvatura que se admite en un lado al simplificar: menos conserva más triángulos. */
const BEND = 0.01;
/** Hasta qué distancia del borde del latón se apunta cuánto falta para llegar a él. */
const BRASS = 0.016;

/**
 * Pasa una figura de función de distancia a malla: un vértice por cada cubo que cruza
 * la superficie, ajustado después hasta quedar justo encima.
 */
function sculpt(name: string, step = 0.0125): Mesh {
  const { solid, brass } = SCULPTURES[name]!();
  const [nx, ny, nz] = [Math.ceil(0.82 / step), Math.ceil(1.38 / step), Math.ceil(0.82 / step)];
  const at = (i: number, j: number, k: number): number => (k * (ny + 1) + j) * (nx + 1) + i;
  const values = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    values[at(i, j, k)] = solid(i * step - 0.41, j * step - 0.035, k * step - 0.41);
  }
  const points: number[] = [];
  const cells = new Int32Array(values.length).fill(-1);
  const gradient = (x: number, y: number, z: number): Vec => {
    const e = 0.003;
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
    for (let pass = 0; pass < 3; pass++) {
      p = add(p, n, -clamp(solid(...p), -step, step) * 0.8);
      n = gradient(...p);
    }
    cells[at(i, j, k)] = points.length / STRIDE;
    points.push(...p, ...n, clamp(brass(...p) / BRASS, -1), 0, 0, 0, 0, KIND.figure, 0);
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

/**
 * Quita los vértices que no aportan forma: cada uno se junta con un vecino mientras los triángulos que quedan
 * sigan pegados a la superficie. Donde la figura es lisa bastan unos pocos; en los cantos no se toca nada.
 */
function simplify({ points, index }: Mesh): Mesh {
  const at = (v: number, k: number): Vec => [points[v * STRIDE + k]!, points[v * STRIDE + k + 1]!, points[v * STRIDE + k + 2]!];
  const spots = Array.from({ length: points.length / STRIDE }, (_, v) => ({ p: at(v, 0), n: at(v, 3), brass: points[v * STRIDE + 6]! }));
  const around = spots.map(() => new Set<Triangle>());
  for (let i = 0; i < index.length; i += 3) {
    const triangle: Triangle = [index[i]!, index[i + 1]!, index[i + 2]!];
    for (const v of triangle) around[v]!.add(triangle);
  }
  const far = (a: number, b: number): number => Math.hypot(...add(spots[a]!.p, spots[b]!.p, -1));
  /** Lo que un lado se separa de la superficie crece con su largo y con lo que gira la normal entre sus extremos. */
  const smoothEdge = (a: number, b: number): boolean => {
    const [s, t, long] = [spots[a]!, spots[b]!, far(a, b)];
    const turn = Math.acos(clamp(dot(s.n, t.n), -1));
    // Un lado corto que gira mucho está en una ranura: si se juntaran sus extremos, quedaría mellada.
    return long < 0.1 && turn < 0.24 && Math.abs(s.brass) === 1 && s.brass === t.brass && long * turn < BEND;
  };
  const facing = (a: number, b: number, c: number): Vec => unit(cross(add(spots[b]!.p, spots[a]!.p, -1), add(spots[c]!.p, spots[a]!.p, -1)));
  const neighbours = (v: number): Set<number> => new Set([...around[v]!].flat().filter((other) => other !== v));
  const merges = (from: number, to: number, ring: Set<number>): boolean => {
    // Con otro número de vecinos comunes se cerraría un agujero o se doblaría la malla.
    if ([...neighbours(to)].filter((v) => ring.has(v)).length !== 2) return false;
    if (![...ring].every((v) => v === to || smoothEdge(to, v))) return false;
    return [...around[from]!].every((triangle) => {
      if (triangle.includes(to)) return true;
      const [a, b, c] = triangle.map((v) => (v === from ? to : v)) as unknown as Triangle;
      const normal = facing(a, b, c);
      return [a, b, c].every((v) => dot(normal, spots[v]!.n) > 0.94);
    });
  };
  for (let changed = true; changed;) {
    changed = false;
    // En cada vuelta no se repite zona, para que la malla se aclare por igual.
    const busy = new Set<number>();
    for (let from = 0; from < spots.length; from++) {
      if (busy.has(from) || around[from]!.size === 0) continue;
      const ring = neighbours(from);
      const to = [...ring].sort((a, b) => far(from, a) - far(from, b)).find((v) => merges(from, v, ring));
      if (to === undefined) continue;
      for (const triangle of [...around[from]!]) {
        for (const v of triangle) around[v]!.delete(triangle);
        if (triangle.includes(to)) continue;
        triangle[triangle.indexOf(from)] = to;
        for (const v of triangle) around[v]!.add(triangle);
      }
      for (const v of ring) busy.add(v);
      changed = true;
    }
  }
  const kept = spots.map((_, v) => v).filter((v) => around[v]!.size > 0);
  const renamed = new Map(kept.map((v, i) => [v, i]));
  return {
    points: new Float32Array(kept.flatMap((v) => [...points.subarray(v * STRIDE, (v + 1) * STRIDE)])),
    index: new Uint32Array([...new Set(kept.flatMap((v) => [...around[v]!]))].flat().map((v) => renamed.get(v)!)),
  };
}

const EDGES = [
  [0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1],
] as const;

/** Todas las mallas seguidas, como las lee `Renderer`. */
function pack(): Buffer {
  const parts: Buffer[] = [];
  for (const name of 'pnbrqk') {
    const { points, index } = simplify(sculpt(name));
    const count = points.length / STRIDE;
    // Por vértice: posición en diezmilésimas, normal en 1/32767 y cercanía del latón en 1/32767.
    const vertices = Buffer.alloc(count * 14);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        vertices.writeInt16LE(Math.round(points[i * STRIDE + k]! * 10_000), i * 14 + k * 2);
        vertices.writeInt16LE(Math.round(points[i * STRIDE + 3 + k]! * 32767), i * 14 + 6 + k * 2);
      }
      vertices.writeInt16LE(Math.round(points[i * STRIDE + 6]! * 32767), i * 14 + 12);
    }
    const head = Buffer.alloc(8);
    head.writeUInt32LE(count, 0);
    head.writeUInt32LE(index.length, 4);
    parts.push(head, vertices, Buffer.from(new Uint16Array(index).buffer));
  }
  return Buffer.concat(parts);
}

const root = new URL('../', import.meta.url);
mkdirSync(new URL('public/stockfish/', root), { recursive: true });
// Tallarlas lleva unos segundos: solo se repite si ha cambiado algo de lo que dependen.
const figures = new URL('public/figures.bin', root);
const sources = ['tools/prepare.ts', 'tools/sculptures.ts', 'src/scene/builder.ts', 'src/scene/math.ts'];
const carved = statSync(figures, { throwIfNoEntry: false })?.mtimeMs ?? 0;
if (sources.some((file) => statSync(new URL(file, root)).mtimeMs > carved)) writeFileSync(figures, pack());
for (const file of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  copyFileSync(new URL(`node_modules/stockfish/${file}`, root), new URL(`public/stockfish/${file.replace('bin/', '')}`, root));
}
