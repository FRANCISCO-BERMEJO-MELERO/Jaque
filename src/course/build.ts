import type { Content, CourseLesson, Demo, Task } from './course.ts';
import { full } from './basics.ts';
import endgames from './endgames.ts';
import positions from './positions.ts';

/** Las posiciones de cada lección, y las de cada examen con la clave «capítulo-x». */
const pools = new Map<string, Omit<Task, 'say'>[]>();
const rows = [...positions.split('\n').map((row) => { const [key, , ...rest] = row.split('\t'); return [key, ...rest]; }), ...endgames.split('\n').map((row) => row.split('\t'))];
for (const [key = '', fen = '', moves = ''] of rows) {
  pools.set(key, [...(pools.get(key) ?? []), { fen, steps: moves.split(' ') }]);
}
/** Los exámenes en los que hay que saber qué se busca: con «la mejor jugada» no bastaría. */
const DRAW = 'Vas peor. Salva las tablas.';
const ASKS: Readonly<Record<string, string>> = { tablas: DRAW, fortaleza: DRAW, 'final-dama': 'Da mate cuanto antes.', 'final-torre': 'Da mate cuanto antes.', cuadrado: 'Solo una jugada gana.', oposicion: 'Solo una jugada gana.', clave: 'Solo una jugada gana.' };
/** Una lección: lo que se pide en sus posiciones y la demostración. */
export const lesson = (name: string, say: string, fen: string, scenes: Demo['scenes']) => (key: string): CourseLesson =>
  ({ name, demo: { fen: full(fen), scenes }, tasks: pools.get(key)!.map((one) => ({ ...one, say })) });
export const chapter = (id: string, ...lessons: readonly ((key: string) => CourseLesson)[]): Content => ({
  id, lessons: lessons.map((one, i) => one(`${id}-${i + 1}`)), exam: pools.get(`${id}-x`)!.map((one) => ({ ...one, say: ASKS[id] ?? 'Encuentra la mejor jugada.' })),
});
