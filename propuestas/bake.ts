/** Deja las figuras ya convertidas en malla: `npm run propuestas` lo ejecuta antes de arrancar. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { STRIDE, sculpt } from './builder.ts';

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
mkdirSync(new URL('./public/', import.meta.url), { recursive: true });
writeFileSync(new URL('./public/figures.bin', import.meta.url), Buffer.concat(parts));
