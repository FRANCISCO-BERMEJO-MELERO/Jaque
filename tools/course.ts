/**
 * Genera src/course/positions.ts a partir de la base de problemas de Lichess (CC0). Solo hace falta para cambiar las posiciones del curso.
 * Las etiquetas de Lichess no bastan para enseñar un motivo, así que cada lección comprueba además el suyo en el tablero.
 *
 *   node tools/course.ts lichess_db_puzzle.csv            las lecciones a las que les falten posiciones
 *   node tools/course.ts lichess_db_puzzle.csv clavada-2  además, esa se elige de nuevo
 */
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { CHALLENGES } from '../src/challenges/challenges.ts';
import positions from '../src/course/positions.ts';
import { Game, formatFen, parseUci } from '../src/rules/index.ts';
import type { PieceType } from '../src/rules/index.ts';
import { RULES } from './course-rules.ts';
import type { Line } from './course-rules.ts';

/** Cuántas posiciones lleva cada lección y, con tres tandas para que no se repitan, cada examen. */
const count = (name: string): number => (name.endsWith('-x') ? 18 : 6);
const NEAR = 60;

const file = process.argv[2];
if (!file) throw new Error('Falta el fichero CSV de problemas');
interface Puzzle { id: string; fen: string; moves: string; rating: number; plays: number; piece: PieceType; white: boolean }
const again = process.argv.slice(3);
// Lo que ya está elegido no se toca: así, añadir una lección no cambia las demás.
const kept = positions.split('\n').filter((row) => !again.includes(row.split('\t')[0]!));
const missing = (name: string): number => count(name) - kept.filter((row) => row.startsWith(`${name}\t`)).length;
const wanted = Object.entries(RULES).filter(([name]) => missing(name) > 0).map(([name, rule]) => [name, { ...rule, theme: [rule.theme].flat() }] as const);
const pools = new Map<string, Puzzle[]>(wanted.map(([name]) => [name, []]));
/** La dificultad de cada problema elegido. */
const ratings = new Map<string, number>(kept.map((row) => [row.split('\t')[1]!, NaN]));
const taken = new Set([...CHALLENGES.map(({ id }) => id), ...kept.map((row) => row.split('\t')[1]!)]);

for await (const row of createInterface({ input: createReadStream(file) })) {
  const [id = '', fen = '', line = '', rating, deviation, popularity, plays, tags = ''] = row.split(',');
  if (ratings.has(id)) ratings.set(id, Number(rating));
  const themes = tags.split(' ');
  // De tablas hay muy pocas.
  const [liked, played] = themes.includes('equality') ? [70, 100] : [88, 500];
  if (!(Number(popularity) >= liked && Number(plays) >= played && Number(deviation) <= 95) || taken.has(id)) continue;
  const uci = line.split(' ');
  const rules = wanted.filter(([, rule]) => rule.theme.some((theme) => themes.includes(theme)) && !rule.without?.some((theme) => themes.includes(theme)) && rule.own.includes(uci.length / 2 - (rule.skip ?? 0))
    && Number(rating) >= rule.from - NEAR && Number(rating) <= rule.to + NEAR);
  if (rules.length === 0) continue;
  const game = new Game(fen);
  for (const one of uci) game.play(parseUci(game.position, one));
  for (const [name, { fits, skip = 0 }] of rules) {
    const first = 1 + skip * 2;
    const solving: Line = { at: game.positions.slice(first), moves: game.moves.slice(first) };
    if (fits && !fits(solving)) continue;
    const start = solving.at[0]!;
    pools.get(name)!.push({ id, fen: formatFen(start), moves: uci.slice(first).join(' '), rating: Number(rating), plays: Number(plays), piece: start.board[solving.moves[0]!.from]!.type, white: start.turn === 'w' });
  }
}

const rows = [...kept];
// Primero las que tienen menos donde elegir: una posición no sale dos veces.
for (const [name, pool] of [...pools].sort((a, b) => a[1].length - b[1].length)) {
  const { from, to } = RULES[name]!;
  const chosen: Puzzle[] = [];
  const need = missing(name);
  for (let i = 0; i < need; i++) {
    const target = from + (to - from) * i / Math.max(1, need - 1);
    const free = pool.filter((one) => !taken.has(one.id)).sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
    const near = free.filter(({ rating }) => Math.abs(rating - target) <= NEAR);
    const turn = (near.length > 0 ? near : free.slice(0, 1)).filter(({ white }) => white === (i % 2 === 0));
    const [best] = (turn.length > 0 ? turn : near.length > 0 ? near : free.slice(0, 1)).toSorted((a, b) => b.plays - a.plays);
    if (!best) {
      console.error(`${name}: solo hay ${pool.length} posiciones`);
      process.exitCode = 1;
      break;
    }
    taken.add(best.id);
    ratings.set(best.id, best.rating);
    chosen.push(best);
  }
  chosen.sort((a, b) => a.rating - b.rating);
  console.log(name.padEnd(14), String(pool.length).padStart(6), chosen.map(({ rating, piece }) => `${piece}${rating}`).join(' '));
  rows.push(...chosen.map(({ id, fen, moves }) => [name, id, fen, moves].join('\t')));
}
const lost = [...ratings].filter(([, rating]) => Number.isNaN(rating)).map(([id]) => id);
if (lost.length > 0) throw new Error(`No están en el fichero: ${lost.join(' ')}`);
// Dentro de cada lección, de fácil a difícil: las primeras son las que llevan ayuda.
const ratingOf = (row: string): number => ratings.get(row.split('\t')[1]!)!;
const nameOf = (row: string): string => row.split('\t')[0]!;
rows.sort((a, b) => (nameOf(a) === nameOf(b) ? ratingOf(a) - ratingOf(b) : nameOf(a) < nameOf(b) ? -1 : 1));
writeFileSync(new URL('../src/course/positions.ts', import.meta.url), `// Generado por tools/course.ts a partir de https://database.lichess.org/#puzzles (CC0).
// Lección, identificador, posición y jugadas en UCI, separados por tabuladores. Empieza moviendo quien resuelve.
export default \`${rows.join('\n')}\`;
`);
