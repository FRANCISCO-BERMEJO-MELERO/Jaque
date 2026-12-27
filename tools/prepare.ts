/**
 * Deja en public/ lo que no se guarda en el repositorio: las figuras convertidas en malla
 * y Stockfish con su licencia. Se ejecuta solo antes de arrancar y de compilar.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { KIND, STRIDE } from '../src/scene/builder.ts';
import { add, clamp, lerp, unit } from '../src/scene/math.ts';
import type { Vec } from '../src/scene/math.ts';
import { SCULPTURES } from './sculptures.ts';

/**
 * Pasa una figura de función de distancia a malla: un vértice por cada cubo que cruza
 * la superficie, ajustado después hasta quedar justo encima.
 */
function sculpt(name: string, step = 0.021): { readonly points: Float32Array; readonly index: Uint32Array } {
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

const parts: Buffer[] = [];
for (const name of 'pnbrqk') {
  const { points, index } = sculpt(name);
  const count = points.length / STRIDE;
  // Por vértice: posición en diezmilésimas, normal en 1/127 y si es de latón.
  const vertices = Buffer.alloc(count * 10);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      vertices.writeInt16LE(Math.round(points[i * STRIDE + k]! * 10_000), i * 10 + k * 2);
      vertices.writeInt8(Math.round(points[i * STRIDE + 3 + k]! * 127), i * 10 + 6 + k);
    }
    vertices.writeInt8(points[i * STRIDE + 6]!, i * 10 + 9);
  }
  const head = Buffer.alloc(8);
  head.writeUInt32LE(count, 0);
  head.writeUInt32LE(index.length, 4);
  parts.push(head, vertices, Buffer.from(new Uint16Array(index).buffer));
}
const root = new URL('../', import.meta.url);
mkdirSync(new URL('public/stockfish/', root), { recursive: true });
writeFileSync(new URL('public/figures.bin', root), Buffer.concat(parts));
for (const file of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  copyFileSync(new URL(`node_modules/stockfish/${file}`, root), new URL(`public/stockfish/${file.replace('bin/', '')}`, root));
}
