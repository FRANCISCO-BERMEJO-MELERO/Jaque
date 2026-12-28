export type Vec = readonly [number, number, number];
export type Mat = Float32Array;

export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (from: number, to: number, x: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (v: Vec): Vec => {
  const l = Math.sqrt(dot(v, v)) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const mix = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Color «#rrggbb» en intensidad lineal. */
export const rgb = (hex: string): Vec =>
  [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as Vec;

/** Azar repetible: el mismo escenario sale siempre igual. */
export function dice(seed: number): () => number {
  let a = seed * 7919 + 13;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (i: number, j: number, k: number): number => {
  const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
const plane = (i: number, j: number, k: number, u: number, v: number): number =>
  lerp(lerp(hash(i, j, k), hash(i + 1, j, k), u), lerp(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
export function noise(x: number, y: number, z = 0): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(0, 1, x - i), smooth(0, 1, y - j), smooth(0, 1, z - k)];
  const near = plane(i, j, k, u, v);
  // En dos dimensiones no hace falta el plano siguiente: es la mitad del trabajo al levantar un escenario.
  return w === 0 ? near : lerp(near, plane(i, j, k + 1, u, v), w);
}
export const fbm = (x: number, y: number, z = 0): number =>
  noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.29 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.16;

// Matrices por columnas, como las quiere WebGL.

export function multiply(a: Mat, b: Mat): Mat {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 4; k++) out[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  }
  return out;
}
export function view(eye: Vec, forward: Vec, up: Vec): Mat {
  const r = unit(cross(forward, up));
  const u = cross(r, forward);
  return new Float32Array([
    r[0], u[0], -forward[0], 0, r[1], u[1], -forward[1], 0, r[2], u[2], -forward[2], 0,
    -dot(r, eye), -dot(u, eye), dot(forward, eye), 1,
  ]);
}
export function perspective(tan: number, aspect: number, near: number, far: number): Mat {
  const f = 1 / tan;
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
export const ortho = (w: number, h: number, near: number, far: number): Mat =>
  new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1]);

export interface Pose {
  readonly x?: number; readonly y?: number; readonly z?: number;
  /** Giros en radianes: primero inclina (rx, rz) y después orienta (ry). */
  readonly rx?: number; readonly ry?: number; readonly rz?: number;
  readonly s?: number; readonly sx?: number; readonly sy?: number; readonly sz?: number;
}
export function pose({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s }: Pose): Mat {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  // Ry · Rx · Rz · escala
  return new Float32Array([
    (c * e + d * b * f) * sx, a * f * sx, (-d * e + c * b * f) * sx, 0,
    (-c * f + d * b * e) * sy, a * e * sy, (d * f + c * b * e) * sy, 0,
    d * a * sz, -b * sz, c * a * sz, 0,
    x, y, z, 1,
  ]);
}
export const transform = (m: Mat, [x, y, z]: Vec): Vec => [
  m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
  m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
  m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
];
