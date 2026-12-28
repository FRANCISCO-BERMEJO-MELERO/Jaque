/**
 * Genera src/course/positions.ts a partir de la base de problemas de Lichess (CC0). Solo hace falta para cambiar las posiciones del curso.
 * Las etiquetas de Lichess no bastan para enseñar un motivo, así que cada lección comprueba además el suyo en el tablero.
 *
 *   node tools/course.ts lichess_db_puzzle.csv
 */
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { CHALLENGES } from '../src/challenges/challenges.ts';
import { Game, formatFen, isAttacked, isCapture, isInCheck, opposite, parseUci } from '../src/rules/index.ts';
import type { Color, Move, PieceType, Position, Square } from '../src/rules/index.ts';

/** Las posiciones desde que le toca a quien resuelve, y sus jugadas y las del rival. */
interface Line { readonly at: readonly Position[]; readonly moves: readonly Move[] }
interface Rule {
  readonly theme: string;
  readonly without?: readonly string[];
  /** Dificultad de la primera y de la última. */
  readonly from: number;
  readonly to: number;
  /** Cuántas jugadas propias tiene. */
  readonly own: readonly number[];
  readonly fits?: (line: Line) => boolean;
}

const VALUE: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const typeAt = (position: Position, square: Square): PieceType | undefined => position.board[square]?.type;
const without = (position: Position, square: Square): Position => ({ ...position, board: position.board.map((piece, at) => (at === square ? null : piece)) });
const slider = (type: PieceType | undefined): boolean => type === 'b' || type === 'r' || type === 'q';

/** Desde dónde ataca una casilla cada figura de un color. */
function attackers(position: Position, square: Square, by: Color): Square[] {
  return [...position.board.keys()].filter((from) => {
    if (from === square || position.board[from]?.color !== by) return false;
    // Las demás del mismo color se cambian de bando: siguen tapando, pero no cuentan.
    const board = position.board.map((piece, at) => (piece && piece.color === by && at !== from ? { ...piece, color: opposite(by) } : piece));
    return isAttacked({ ...position, board }, square, by);
  });
}
/** Las figuras de un color que no pueden moverse sin dejar a la vista su rey o, si se pide, su dama. */
function pinned(position: Position, color: Color, to: 'k' | 'q' = 'k'): Square[] {
  const behind = position.board.findIndex((piece) => piece?.type === to && piece.color === color);
  if (behind < 0) return [];
  const before = attackers(position, behind, opposite(color)).length;
  return [...position.board.keys()].filter((at) => {
    const piece = position.board[at];
    if (!piece || piece.color !== color || at === behind) return false;
    const after = attackers(without(position, at), behind, opposite(color));
    return after.length > before && after.some((from) => slider(typeAt(position, from)) && (to === 'k' || typeAt(position, from) !== 'q'));
  });
}
const enemyOf = ({ at }: Line): Color => opposite(at[0]!.turn);
/** Lo que ataca la figura recién movida y vale la pena: el rey, algo de más valor o algo sin defensa. */
function prey({ at, moves }: Line): Square[] {
  const [after, { to }] = [at[1]!, moves[0]!];
  const color = at[0]!.turn;
  const mine = VALUE[typeAt(after, to)!];
  return [...after.board.keys()].filter((square) => {
    const piece = after.board[square];
    return piece && piece.color !== color && piece.type !== 'p' && attackers(after, square, color).includes(to)
      && (VALUE[piece.type] > mine || attackers(after, square, piece.color).length === 0);
  });
}
const forks = (...types: PieceType[]) => (line: Line): boolean =>
  types.includes(typeAt(line.at[0]!, line.moves[0]!.from)!) && !line.moves[0]!.promotion && prey(line).length >= 2
  && line.moves[2]!.from === line.moves[0]!.to && isCapture(line.at[2]!, line.moves[2]!) && typeAt(line.at[2]!, line.moves[2]!.to) !== 'p';
const quietSlider = ({ at, moves }: Line): boolean => slider(typeAt(at[0]!, moves[0]!.from)) && moves[2]!.from === moves[0]!.to && isCapture(at[2]!, moves[2]!);

const RULES: Readonly<Record<string, Rule>> = {
  'sueltas-1': { theme: 'hangingPiece', from: 500, to: 850, own: [2], fits: ({ at, moves }) => isCapture(at[0]!, moves[0]!) && typeAt(at[0]!, moves[0]!.to) !== 'p' && attackers(at[0]!, moves[0]!.to, opposite(at[0]!.turn)).length === 0 },
  'sueltas-2': { theme: 'short', without: ['mate', 'pin', 'fork', 'deflection'], from: 600, to: 950, own: [2], fits: (line) => {
    const { at, moves } = line;
    const to = moves[0]!.to;
    const defended = attackers(at[0]!, to, enemyOf(line)).length;
    return isCapture(at[0]!, moves[0]!) && defended > 0 && attackers(at[0]!, to, at[0]!.turn).length > defended && moves[1]!.to === to && moves[2]!.to === to && typeAt(at[0]!, to) !== 'p';
  } },
  'sueltas-3': { theme: 'trappedPiece', from: 900, to: 1200, own: [2], fits: ({ at, moves }) => !isCapture(at[0]!, moves[0]!) && isCapture(at[2]!, moves[2]!) && typeAt(at[2]!, moves[2]!.to) !== 'p' },
  'sueltas-x': { theme: 'hangingPiece', from: 900, to: 1150, own: [2], fits: ({ at, moves }) => isCapture(at[0]!, moves[0]!) },
  'doble-1': { theme: 'fork', from: 600, to: 1000, own: [2], fits: forks('n') },
  'doble-2': { theme: 'fork', from: 700, to: 1150, own: [2], fits: forks('p') },
  'doble-3': { theme: 'fork', from: 700, to: 1100, own: [2], fits: forks('q') },
  'doble-4': { theme: 'fork', from: 800, to: 1200, own: [2], fits: forks('r', 'b', 'k') },
  'doble-x': { theme: 'fork', from: 1050, to: 1300, own: [2, 3], fits: (line) => prey(line).length >= 2 },
  'clavada-1': { theme: 'pin', from: 800, to: 1150, own: [2], fits: (line) => {
    const { at, moves } = line;
    const made = pinned(at[1]!, enemyOf(line)).filter((square) => !pinned(at[0]!, enemyOf(line)).includes(square));
    return quietSlider(line) && !isCapture(at[0]!, moves[0]!) && made.includes(moves[2]!.to);
  } },
  'clavada-2': { theme: 'pin', from: 850, to: 1250, own: [2], fits: (line) => {
    const { at, moves } = line;
    return !isCapture(at[0]!, moves[0]!) && !slider(typeAt(at[0]!, moves[0]!.from)) && pinned(at[0]!, enemyOf(line)).includes(moves[2]!.to) && moves[2]!.from === moves[0]!.to;
  } },
  'clavada-3': { theme: 'pin', without: ['mateIn1'], from: 800, to: 1250, own: [1, 2], fits: (line) => {
    const { at, moves } = line;
    const to = moves[0]!.to;
    const guards = attackers(at[1]!, to, enemyOf(line));
    const stuck = pinned(at[1]!, enemyOf(line));
    return typeAt(at[1]!, to) !== 'p' && guards.length > 0 && guards.every((from) => stuck.includes(from));
  } },
  'clavada-4': { theme: 'short', without: ['mate'], from: 900, to: 1400, own: [2], fits: ({ at, moves }) => {
    const color = at[0]!.turn;
    const [before, after] = [pinned(at[0]!, color).filter((square) => typeAt(at[0]!, square) !== 'p'), pinned(at[1]!, color)];
    return before.length === 1 && after.length === 0 && !isInCheck(at[0]!) && typeAt(at[0]!, moves[0]!.from) !== 'q'
      // La figura liberada es la que después captura.
      && moves[2]!.from === before[0] && isCapture(at[2]!, moves[2]!);
  } },
  'clavada-5': { theme: 'middlegame', from: 1000, to: 1500, own: [2, 3], fits: ({ at, moves }) => {
    const color = at[0]!.turn;
    return typeAt(at[0]!, moves[0]!.from) === 'n' && !pinned(at[0]!, color).includes(moves[0]!.from) && pinned(at[0]!, color, 'q').includes(moves[0]!.from)
      && attackers(at[0]!, at[0]!.board.findIndex((piece) => piece?.type === 'q' && piece.color === color), opposite(color)).length === 0;
  } },
  'clavada-x': { theme: 'pin', without: ['mateIn1'], from: 1250, to: 1550, own: [2, 3] },
  'enfilada-1': { theme: 'skewer', from: 700, to: 1200, own: [2], fits: (line) => quietSlider(line) && isInCheck(line.at[1]!) && typeAt(line.at[2]!, line.moves[2]!.to) !== 'p' && !isAttacked(line.at[1]!, line.moves[2]!.to, line.at[0]!.turn) },
  'enfilada-2': { theme: 'skewer', from: 1000, to: 1600, own: [2], fits: (line) => quietSlider(line) && !isInCheck(line.at[1]!) && !isAttacked(line.at[1]!, line.moves[2]!.to, line.at[0]!.turn) },
  'enfilada-3': { theme: 'xRayAttack', from: 1000, to: 1500, own: [2] },
  'enfilada-x': { theme: 'skewer', from: 1350, to: 1650, own: [2, 3] },
  'descubierta-1': { theme: 'discoveredAttack', without: ['discoveredCheck', 'doubleCheck', 'mate'], from: 1000, to: 1400, own: [2], fits: (line) => {
    const { at, moves } = line;
    const target = moves[2]!.to;
    // La que captura al final no es la que se movió: estaba detrás, tapada.
    return moves[2]!.from !== moves[0]!.to && typeAt(at[2]!, target) !== 'p' && attackers(at[1]!, target, at[0]!.turn).includes(moves[2]!.from) && !attackers(at[0]!, target, at[0]!.turn).includes(moves[2]!.from);
  } },
  'descubierta-2': { theme: 'discoveredCheck', without: ['doubleCheck', 'mate'], from: 1000, to: 1500, own: [2], fits: (line) => isInCheck(line.at[1]!) },
  'descubierta-3': { theme: 'doubleCheck', from: 1000, to: 1600, own: [2, 3], fits: ({ at, moves }) => {
    const double = (ply: number): boolean => {
      const position = at[ply + 1];
      return Boolean(position && moves[ply]) && attackers(position!, position!.board.findIndex((piece) => piece?.type === 'k' && piece.color === position!.turn), opposite(position!.turn)).length === 2;
    };
    return double(0) || double(2);
  } },
  'descubierta-x': { theme: 'discoveredAttack', from: 1500, to: 1800, own: [2, 3] },
  'defensor-1': { theme: 'capturingDefender', from: 1100, to: 1500, own: [2], fits: (line) => {
    const { at, moves } = line;
    return attackers(at[0]!, moves[2]!.to, enemyOf(line)).includes(moves[0]!.to);
  } },
  'defensor-2': { theme: 'deflection', from: 1200, to: 1600, own: [2], fits: ({ at, moves }) => moves[1]!.to === moves[0]!.to && attackers(at[0]!, moves[2]!.to, opposite(at[0]!.turn)).includes(moves[1]!.from) },
  'defensor-3': { theme: 'attraction', from: 1200, to: 1700, own: [2, 3], fits: ({ at, moves }) => moves[1]!.to === moves[0]!.to && ['k', 'q', 'r'].includes(typeAt(at[1]!, moves[1]!.from)!) },
  'defensor-x': { theme: 'deflection', from: 1600, to: 1900, own: [2, 3] },
  'combinar-1': { theme: 'intermezzo', from: 1300, to: 1800, own: [2, 3] },
  'combinar-2': { theme: 'clearance', from: 1400, to: 1900, own: [2, 3] },
  'combinar-3': { theme: 'quietMove', without: ['endgame'], from: 1500, to: 2000, own: [2, 3], fits: ({ at, moves }) => !isCapture(at[0]!, moves[0]!) && !isInCheck(at[1]!) },
  'combinar-4': { theme: 'veryLong', without: ['endgame'], from: 1700, to: 2150, own: [4] },
  'combinar-x': { theme: 'sacrifice', without: ['endgame'], from: 2000, to: 2350, own: [3, 4] },
};
/** Cuántas posiciones lleva cada lección y cada examen. */
const COUNT = 6;
const NEAR = 60;

const file = process.argv[2];
if (!file) throw new Error('Falta el fichero CSV de problemas');
interface Puzzle { id: string; fen: string; moves: string; rating: number; plays: number; piece: PieceType; white: boolean }
const pools = new Map<string, Puzzle[]>(Object.keys(RULES).map((name) => [name, []]));
const taken = new Set(CHALLENGES.map(({ id }) => id));

for await (const row of createInterface({ input: createReadStream(file) })) {
  const [id = '', fen = '', line = '', rating, deviation, popularity, plays, tags = ''] = row.split(',');
  if (!(Number(popularity) >= 88 && Number(plays) >= 500 && Number(deviation) <= 95) || taken.has(id)) continue;
  const themes = tags.split(' ');
  const uci = line.split(' ');
  const rules = Object.entries(RULES).filter(([, rule]) => themes.includes(rule.theme) && !rule.without?.some((theme) => themes.includes(theme)) && rule.own.includes(uci.length / 2)
    && Number(rating) >= rule.from - NEAR && Number(rating) <= rule.to + NEAR);
  if (rules.length === 0) continue;
  const game = new Game(fen);
  for (const one of uci) game.play(parseUci(game.position, one));
  const solving: Line = { at: game.positions.slice(1), moves: game.moves.slice(1) };
  for (const [name, { fits }] of rules) {
    if (fits && !fits(solving)) continue;
    const start = solving.at[0]!;
    pools.get(name)!.push({ id, fen: formatFen(start), moves: uci.slice(1).join(' '), rating: Number(rating), plays: Number(plays), piece: typeAt(start, solving.moves[0]!.from)!, white: start.turn === 'w' });
  }
}

const rows: string[] = [];
// Primero las que tienen menos donde elegir: una posición no sale dos veces.
for (const [name, pool] of [...pools].sort((a, b) => a[1].length - b[1].length)) {
  const { from, to } = RULES[name]!;
  const chosen: Puzzle[] = [];
  for (let i = 0; i < COUNT; i++) {
    const target = from + (to - from) * i / (COUNT - 1);
    const free = pool.filter((one) => !taken.has(one.id)).sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
    const near = free.filter(({ rating }) => Math.abs(rating - target) <= NEAR);
    const turn = (near.length > 0 ? near : free.slice(0, 1)).filter(({ white }) => white === (i % 2 === 0));
    const [best] = (turn.length > 0 ? turn : near.length > 0 ? near : free.slice(0, 1)).toSorted((a, b) => b.plays - a.plays);
    if (!best) throw new Error(`${name}: solo hay ${pool.length} posiciones`);
    taken.add(best.id);
    chosen.push(best);
  }
  chosen.sort((a, b) => a.rating - b.rating);
  console.log(name.padEnd(14), String(pool.length).padStart(6), chosen.map(({ rating, piece }) => `${piece}${rating}`).join(' '));
  rows.push(...chosen.map(({ id, fen, moves }) => [name, id, fen, moves].join('\t')));
}
rows.sort();
writeFileSync(new URL('../src/course/positions.ts', import.meta.url), `// Generado por tools/course.ts a partir de https://database.lichess.org/#puzzles (CC0).
// Lección, identificador, posición y jugadas en UCI, separados por tabuladores. Empieza moviendo quien resuelve.
export default \`${rows.join('\n')}\`;
`);
