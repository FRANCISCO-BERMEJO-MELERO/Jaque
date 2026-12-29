/**
 * Genera src/course/endgames.ts: posiciones de final en las que solo una jugada conserva el resultado.
 * Las busca al azar y pregunta cada una a la tabla de finales de Lichess, que es exacta. Solo hace falta para cambiarlas.
 *
 *   node tools/endgames.ts            las lecciones a las que les falten posiciones
 *   node tools/endgames.ts clave-1    además, esa se busca de nuevo
 */
import { writeFileSync } from 'node:fs';
import endgames from '../src/course/endgames.ts';
import { Game, applyMove, formatFen, isInCheck, legalMoves, opposite, parseFen, parseUci } from '../src/rules/index.ts';
import type { Color, Move, PieceType, Position, Square } from '../src/rules/index.ts';

type Men = readonly (readonly [color: Color, type: PieceType, at: Square])[];
interface Wish {
  /** Una colocación al azar, o nada si no sirve. */
  readonly place: () => Men | null;
  readonly turn: Color;
  readonly result: 'win' | 'draw';
  /** Mate en este número de jugadas. */
  readonly mate?: readonly number[];
  /** Cuántas jugadas pueden conservar el resultado; si no se dice, una. */
  readonly most?: number;
  readonly fits?: (position: Position, move: Move) => boolean;
}
interface Answer { readonly category: string; readonly dtm: number | null; readonly moves: readonly { readonly uci: string; readonly category: string; readonly dtm: number | null }[] }

let seed = Date.now() >>> 0;
/** Un entero de 0 a n - 1. */
function random(n: number): number {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2 ** 32 * n);
}
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
const at = (file: number, rank: number): Square => (rank - 1) * 8 + file;
const file = (square: Square): number => square % 8;
const rank = (square: Square): number => Math.floor(square / 8) + 1;
const apart = (a: Square, b: Square): number => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)));
const any = (): Square => random(64);
/** Una casilla a menos de `most` de otra. */
const close = (to: Square, most: number): Square => pick([...Array(64).keys()].filter((square) => square !== to && apart(square, to) <= most));
const edge = (): Square => pick([...Array(64).keys()].filter((square) => [0, 7].includes(file(square)) || [1, 8].includes(rank(square))));
const kingAt = ({ board }: Position, color: Color): Square => board.findIndex((piece) => piece?.type === 'k' && piece.color === color);
const typeOf = (position: Position, move: Move): PieceType => position.board[move.from]!.type;
const facing = (a: Square, b: Square): boolean => (file(a) === file(b) && Math.abs(rank(a) - rank(b)) === 2) || (rank(a) === rank(b) && Math.abs(file(a) - file(b)) === 2);

const versus = (type: PieceType, most: number) => (): Men => {
  const king = edge();
  return [['b', 'k', king], ['w', 'k', close(king, most)], ['w', type, any()]];
};
/** Rey y peón contra rey. */
const pawn = (ranks: readonly number[], white: (pawn: Square) => Square, black: (pawn: Square) => Square, files: readonly number[] = [1, 2, 3, 4, 5, 6]) => (): Men => {
  const one = at(pick(files), pick(ranks));
  return [['w', 'p', one], ['w', 'k', white(one)], ['b', 'k', black(one)]];
};
/** La captura que acepta lo entregado deja ahogado. */
const buriesItself = (position: Position, move: Move): boolean => {
  const after = applyMove(position, move);
  return legalMoves(after).some((reply) => { const last = applyMove(after, reply); return reply.to === move.to && legalMoves(last).length === 0 && !isInCheck(last); });
};

const wrongBishop = (): Men | null => {
  // Peón de torre y alfil del color contrario al de la esquina en la que corona.
  const side = pick([0, 7]);
  const one = at(side, 2 + random(4));
  const bishop = any();
  return (file(bishop) + rank(bishop)) % 2 === (side + 8) % 2 ? null : [['w', 'p', one], ['w', 'b', bishop], ['w', 'k', close(one, 3)], ['b', 'k', pick([...Array(64).keys()].filter((square) => rank(square) >= 5))]];
};

const WISHES: Readonly<Record<string, Wish>> = {
  'final-dama-1': { place: versus('q', 2), turn: 'w', result: 'win', mate: [1] },
  'final-dama-2': { place: versus('q', 3), turn: 'w', result: 'win', mate: [2] },
  'final-dama-x': { place: versus('q', 4), turn: 'w', result: 'win', mate: [2, 3] },
  'final-torre-1': { place: versus('r', 2), turn: 'w', result: 'win', mate: [1] },
  'final-torre-2': { place: versus('r', 2), turn: 'w', result: 'win', mate: [2] },
  'final-torre-x': { place: versus('r', 3), turn: 'w', result: 'win', mate: [2, 3] },
  'cuadrado-1': { place: pawn([3, 4, 5], any, any, [0, 1, 2, 3, 4, 5, 6, 7]), turn: 'w', result: 'win', fits: (position, move) => typeOf(position, move) === 'p' && apart(move.from, kingAt(position, 'w')) >= 3 && apart(move.from, kingAt(position, 'b')) >= 3 },
  'cuadrado-2': { place: pawn([3, 4, 5], any, any, [0, 1, 2, 3, 4, 5, 6, 7]), turn: 'b', result: 'draw', fits: ({ board }) => { const one = board.findIndex((piece) => piece?.type === 'p'); return apart(one, board.findIndex((piece) => piece?.type === 'k' && piece.color === 'w')) >= 4; } },
  'cuadrado-x': { place: pawn([2, 3, 4, 5], any, any, [0, 1, 2, 3, 4, 5, 6, 7]), turn: 'w', result: 'win', fits: (position, move) => apart(position.board.findIndex((piece) => piece?.type === 'p'), kingAt(position, 'w')) >= 2 && apart(move.from, kingAt(position, 'b')) >= 3 },
  'oposicion-1': { place: pawn([2, 3, 4, 5], (one) => close(one, 2), (one) => close(one, 4)), turn: 'w', result: 'win', fits: (position, move) => typeOf(position, move) === 'k' && facing(move.to, kingAt(position, 'b')) },
  'oposicion-2': { place: pawn([3, 4, 5, 6], (one) => close(one, 1), (one) => close(one, 3)), turn: 'b', result: 'draw', fits: (position, move) => facing(move.to, kingAt(position, 'w')) },
  'oposicion-x': { place: pawn([2, 3, 4, 5, 6], (one) => close(one, 2), (one) => close(one, 4)), turn: 'w', result: 'win', fits: (position, move) => typeOf(position, move) === 'k' },
  'clave-1': { place: pawn([2, 3, 4], (one) => close(one, 2), (one) => close(one, 5)), turn: 'w', result: 'win', fits: (position, move) => typeOf(position, move) === 'k' && rank(move.to) >= rank(position.board.findIndex((piece) => piece?.type === 'p')) + 1 && !facing(move.to, kingAt(position, 'b')) },
  'clave-2': { place: pawn([2, 3, 4], (one) => close(one, 2), (one) => close(one, 4)), turn: 'b', result: 'draw', fits: (position, move) => !facing(move.to, kingAt(position, 'w')) },
  'clave-x': { place: pawn([2, 3, 4], (one) => close(one, 3), (one) => close(one, 5)), turn: 'w', result: 'win' },
  'fortaleza-1': { place: wrongBishop, turn: 'b', result: 'draw', fits: (position, move) => typeOf(position, move) === 'k' && !position.board[move.to] },
  'fortaleza-2': { place: () => {
    const one = at(pick([0, 2, 5, 7]), 7);
    return [['w', 'p', one], ['w', 'k', close(one, 2)], ['b', 'q', any()], ['b', 'k', any()]];
  }, turn: 'w', result: 'draw', fits: (position, move) => typeOf(position, move) === 'k' && !position.board[move.to] },
  'fortaleza-x': { place: () => {
    if (random(2) === 0) return wrongBishop();
    // Alfiles de distinto color.
    const [king, one, white, black] = [pick([...Array(64).keys()].filter((square) => rank(square) >= 6)), at(random(8), 3 + random(3)), any(), any()];
    return (file(white) + rank(white) + file(black) + rank(black)) % 2 === 0 ? null : [['w', 'p', one], ['w', 'b', white], ['w', 'k', close(one, 2)], ['b', 'b', black], ['b', 'k', king]];
  }, turn: 'b', result: 'draw', fits: (position, move) => !position.board[move.to] },
  'tablas-2': { place: () => {
    const king = edge();
    return [['w', 'k', king], ['w', pick(['r', 'q'] as const), any()], ['b', 'k', close(king, 3)], ['b', 'q', any()], ['b', 'p', at(random(8), 3 + random(4))]];
  }, turn: 'w', result: 'draw', fits: buriesItself },
  'finales-torres-3': { place: () => {
    const one = at(1 + random(6), 7);
    return [['w', 'p', one], ['w', 'k', at(file(one), 8)], ['w', 'r', at(random(8), 1 + random(5))], ['b', 'k', pick([...Array(64).keys()].filter((square) => rank(square) >= 5 && rank(square) <= 7 && Math.abs(file(square) - file(one)) === 1))], ['b', 'r', at(random(8), 1 + random(3))]];
  }, turn: 'w', result: 'win', most: 2, fits: (position, move) => typeOf(position, move) === 'r' && !position.board[move.to] },
  'finales-torres-4': { place: () => {
    const one = at(1 + random(6), 4 + random(2));
    return [['w', 'p', one], ['w', 'k', close(one, 1)], ['w', 'r', any()], ['b', 'k', at(file(one), 8)], ['b', 'r', any()]];
  }, turn: 'b', result: 'draw', fits: (position, move) => typeOf(position, move) === 'r' && !position.board[move.to] },
};
/** Los exámenes llevan tres tandas, para que no se repitan. */
const count = (name: string): number => (name.endsWith('-x') ? 18 : 6);

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
async function ask(position: Position): Promise<Answer> {
  // Es un servicio gratuito: sin prisas.
  await pause(700);
  const answer = await fetch(`https://tablebase.lichess.ovh/standard?fen=${formatFen(position).replaceAll(' ', '_')}`);
  if (answer.status === 429) {
    console.log('La tabla pide esperar un minuto');
    await pause(61_000);
    return ask(position);
  }
  if (!answer.ok) throw new Error(`La tabla de finales responde ${answer.status}`);
  return await answer.json() as Answer;
}
const OPPOSITE: Readonly<Record<string, string>> = { win: 'loss', draw: 'draw', loss: 'win' };
/** Las jugadas que conservan el resultado o, si se pide mate, las más rápidas. */
function keeps({ category, dtm, moves }: Answer, mate: boolean): string[] {
  const good = moves.filter((move) => move.category === OPPOSITE[category]);
  return (mate ? good.filter((move) => Math.abs(move.dtm ?? 999) === Math.abs(dtm ?? 0) - 1) : good).map(({ uci }) => uci);
}

function build(men: Men, turn: Color): Position | null {
  if (new Set(men.map(([, , square]) => square)).size < men.length || men.some(([, type, square]) => type === 'p' && [1, 8].includes(rank(square)))) return null;
  const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((row) => Array.from({ length: 8 }, (_, column) => {
    const one = men.find(([, , square]) => square === at(column, row));
    return one ? (one[0] === 'w' ? one[1].toUpperCase() : one[1]) : '1';
  }).join(''));
  try {
    const position = parseFen(`${rows.join('/').replace(/1+/g, (run) => String(run.length))} ${turn} - - 0 1`);
    return isInCheck({ ...position, turn: opposite(turn) }) || new Game(formatFen(position)).status.kind !== 'playing' ? null : position;
  } catch {
    return null;
  }
}

const again = process.argv.slice(2);
const rows = endgames.split('\n').filter((row) => row && !again.includes(row.split('\t')[0]!));
const save = (): void => writeFileSync(new URL('../src/course/endgames.ts', import.meta.url), `// Generado por tools/endgames.ts con la tabla de finales de Lichess (https://tablebase.lichess.ovh).
// Lección, posición y pasos en UCI, separados por tabuladores. Empieza moviendo quien resuelve.
export default \`${rows.sort().join('\n')}\`;
`);
for (const [name, { place, turn, result, mate, most = 1, fits }] of Object.entries(WISHES)) {
  const found = new Map(rows.filter((row) => row.startsWith(`${name}\t`)).map((row) => row.split('\t').slice(1) as [string, string]));
  if (found.size >= count(name)) continue;
  let asked = 0;
  // La reflejada enseña lo mismo.
  const seen = new Set(found.keys());
  while (found.size < count(name) && asked < 400) {
    const men = place();
    const start = men && build(men, turn);
    if (!start || seen.has(formatFen(start))) continue;
    seen.add(formatFen(start));
    if (mate?.[0] === 1 && mate.length === 1) {
      const mates = legalMoves(start).filter((move) => { const after = applyMove(start, move); return isInCheck(after) && legalMoves(after).length === 0; });
      if (mates.length > 0 && legalMoves(start).some((move) => { const after = applyMove(start, move); return !isInCheck(after) && legalMoves(after).length === 0; })) found.set(formatFen(start), '#');
      else if (mates.length > 0 && name === 'final-torre-1') found.set(formatFen(start), '#');
      continue;
    }
    // Con una sola jugada legal no hay nada que encontrar.
    if (legalMoves(start).length === 1) continue;
    // Antes de preguntar, que alguna jugada pueda cumplir lo que se busca.
    if (fits && !legalMoves(start).some((move) => fits(start, move))) continue;
    asked++;
    const answer = await ask(start);
    if (answer.category !== result || (mate && !mate.includes((Math.abs(answer.dtm ?? 0) + 1) / 2))) continue;
    const good = keeps(answer, Boolean(mate));
    if (good.length === 0 || good.length > most || (fits && !good.every((uci) => fits(start, parseUci(start, uci))))) continue;
    if (good.length > 1) {
      // Cada una tendría su respuesta: se acaba ahí.
      found.set(formatFen(start), good.join('|'));
      continue;
    }
    const steps = [good[0]!];
    let position = applyMove(start, parseUci(start, good[0]!));
    // Otra jugada, si sigue sin haber muchas buenas. El rival responde con lo mejor según la tabla.
    for (let turns = mate ? 2 : 1; turns > 0 && legalMoves(position).length > 0; turns--) {
      const reply = (await ask(position)).moves[0]!.uci;
      const next = applyMove(position, parseUci(position, reply));
      if (legalMoves(next).length === 0 || next.board.filter(Boolean).length < 3) break;
      const more = keeps(await ask(next), Boolean(mate));
      const mates = legalMoves(next).some((move) => { const after = applyMove(next, move); return isInCheck(after) && legalMoves(after).length === 0; });
      if (!mate && more.length > 2) break;
      steps.push(reply, mates && mate ? '#' : more.join('|'));
      if (mates && mate) break;
      // Con dos jugadas buenas, cada una tendría su respuesta: se acaba ahí.
      if (more.length > 1) break;
      position = applyMove(next, parseUci(next, more[0]!));
    }
    if (mate && steps.at(-1) !== '#') continue;
    found.set(formatFen(start), steps.join(' '));
  }
  const others = rows.filter((row) => !row.startsWith(`${name}\t`));
  rows.splice(0, rows.length, ...others, ...[...found].map(([fen, steps]) => [name, fen, steps].join('\t')));
  save();
  console.log(name.padEnd(18), found.size, `con ${asked} preguntas`, [...found].map(([fen, steps]) => `${fen.split(' ')[0]} ${steps}`).join(' ; '));
  if (found.size < count(name)) process.exitCode = 1;
}
