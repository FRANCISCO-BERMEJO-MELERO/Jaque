import { applyMove, isCapture, isInCheck, legalMoves, opposite, squareName, toSan } from '../rules/index.ts';
import type { Color, Move, PieceType, Position, Square } from '../rules/index.ts';

/**
 * Motivos por los que una jugada es buena o mala. Cada uno se comprueba en el tablero con las reglas:
 * si no se puede demostrar, no se dice nada.
 */

const VALUES: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAMES: Readonly<Record<PieceType, string>> = {
  p: 'el peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey',
};
const upper = (text: string): string => text[0]!.toUpperCase() + text.slice(1);
/** «a el caballo» se escribe «al caballo». */
const to = (name: string): string => `a ${name}`.replace(/^a el /, 'al ');
const it = (type: PieceType): string => (NAMES[type].startsWith('la') ? 'la' : 'lo');

const nameAt = ({ board }: Position, square: Square): string => `${NAMES[board[square]!.type]} de ${squareName(square)}`;
const san = (position: Position, move: Move): string => toSan(position, move, 'es');

/** Lo que vale la pieza capturada; 0 si la jugada no captura. */
const taken = (position: Position, move: Move): number =>
  // Si la casilla está vacía, es una captura al paso.
  (isCapture(position, move) ? VALUES[position.board[move.to]?.type ?? 'p'] : 0);

/** Lo que gana quien mueve si empieza a capturar en esa casilla y los dos paran cuando les conviene. */
function exchange(position: Position, square: Square): number {
  const captures = legalMoves(position).filter((move) => move.to === square && isCapture(position, move));
  if (captures.length === 0) return 0;
  const cheapest = captures.reduce((a, b) => (VALUES[position.board[b.from]!.type] < VALUES[position.board[a.from]!.type] ? b : a));
  return Math.max(0, gain(position, cheapest));
}

/** Material que deja una captura, contando con que la otra parte recapture. */
const gain = (position: Position, move: Move): number => taken(position, move) - exchange(applyMove(position, move), move.to);

/** Lo máximo que puede ganar quien mueve con una sola captura. */
const threat = (position: Position): number =>
  Math.max(0, ...legalMoves(position).filter((move) => isCapture(position, move)).map((move) => gain(position, move)));

/** Lo que cuesta una jugada en material: lo que se expone menos lo que captura. */
const cost = (position: Position, move: Move): number => threat(applyMove(position, move)) - taken(position, move);

const isMate = (position: Position): boolean => isInCheck(position) && legalMoves(position).length === 0;

/** Cuántas jugadas tarda en dar mate quien empieza la línea; null si la línea no llega al mate. */
export function mateIn(position: Position, line: readonly Move[]): number | null {
  let current = position;
  for (const move of line) current = applyMove(current, move);
  return line.length % 2 === 1 && isMate(current) ? (line.length + 1) / 2 : null;
}

/** Describe una captura que gana material, o null si no lo gana. */
function capture(position: Position, move: Move): { readonly text: string; readonly free: boolean } | null {
  const piece = position.board[move.to];
  if (!piece || gain(position, move) < 1) return null;
  const after = applyMove(position, move);
  const free = !legalMoves(after).some((reply) => reply.to === move.to);
  // Entre piezas defendidas, un punto de diferencia no es ganar material.
  return free || gain(position, move) >= 2 ? { text: nameAt(position, move.to), free } : null;
}

/**
 * Piezas a las que ataca a la vez la que acaba de mover. `next` es lo que juega después en la mejor línea:
 * solo cuenta como ataque doble si de verdad acaba capturando una de ellas.
 */
function fork(position: Position, move: Move, next: Move | undefined): string[] | null {
  const after = applyMove(position, move);
  if (next?.from !== move.to || exchange(after, move.to) > 0) return null;
  const again: Position = { ...after, turn: position.turn, enPassant: null };
  const targets = legalMoves(again, move.to).filter((hit) => {
    const type = after.board[hit.to]?.type;
    return type && type !== 'k' && gain(again, hit) >= 2;
  });
  if (!targets.some((hit) => hit.to === next.to)) return null;
  const names = [...new Set(targets.map((hit) => nameAt(after, hit.to)))];
  if (isInCheck(after)) names.unshift(NAMES.k);
  return names.length >= 2 ? names : null;
}

const list = (names: readonly string[]): string => `${names.slice(0, -1).map(to).join(', ')} y ${to(names.at(-1)!)}`;

/** Clavada contra el rey: si la pieza se aparta, hay jaque. */
function isPinned(position: Position, square: Square): boolean {
  const piece = position.board[square];
  if (!piece || piece.type === 'k' || isInCheck(position, piece.color)) return false;
  const board = [...position.board];
  board[square] = null;
  return isInCheck({ ...position, board }, piece.color);
}

/** Hasta cuántas medias jugadas de una línea se siguen: más allá, ya no es fácil verlo en el tablero. */
const HORIZON = 7;
const worth = ({ board }: Position, color: Color): number =>
  board.reduce((total, piece) => total + (piece && piece.type !== 'k' ? (piece.color === color ? VALUES[piece.type] : -VALUES[piece.type]) : 0), 0);

/** «a, b y c». */
const both = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)!}` : names[0]!);

interface Haul { readonly points: number; readonly text: string }
/**
 * El material que pierde `loser` a lo largo de una línea, dos puntos o más, o null. Se mira cuando le toca mover y se descuenta
 * lo que podría capturar entonces: un cambio a medias no es una pérdida. Tiene que seguir perdido hasta donde llega la línea.
 * `skip` son las jugadas del principio que no hace falta nombrar.
 */
function haul(position: Position, line: readonly Move[], loser: Color, skip = 0): Haul | null {
  const before = worth(position, loser);
  const seen: { at: number; points: number; position: Position }[] = [];
  let current = position;
  for (const [i, move] of line.slice(0, HORIZON).entries()) {
    if (move.promotion) break;
    current = applyMove(current, move);
    if (current.turn === loser) seen.push({ at: i + 1, points: before - worth(current, loser) - threat(current), position: current });
  }
  const from = seen.findIndex((_, i) => seen.slice(i).every(({ points }) => points >= 2));
  // Con una sola comprobación al final podría recuperarse a la siguiente.
  if (from < 0 || from === seen.length - 1) return null;
  const { at, points, position: end } = seen[from]!;
  const text = swapped(position, end, loser);
  if (!text) return null;
  let step = position;
  const names = line.slice(0, at).map((move) => { const name = san(step, move); step = applyMove(step, move); return name; });
  return { points, text: `${text}: ${both(names.slice(skip))}` };
}

const ONE: Readonly<Record<string, readonly [one: string, many: string]>> = {
  q: ['la dama', 'dos damas'], r: ['una torre', 'dos torres'], b: ['un alfil', 'dos alfiles'], n: ['un caballo', 'dos caballos'], p: ['un peón', 'peones'],
};
/** «una torre a cambio de un alfil»: lo que ha perdido cada uno, sin lo que se compensa. */
function swapped(from: Position, to: Position, loser: Color): string | null {
  const gone = (color: Color, type: string): number => {
    const count = ({ board }: Position): number => board.filter((piece) => piece?.color === color && piece.type === type).length;
    return count(from) - count(to);
  };
  const [mine, theirs]: [string[], string[]] = [[], []];
  for (const [type, [one, many]] of Object.entries(ONE)) {
    const net = gone(loser, type) - gone(opposite(loser), type);
    if (net !== 0) (net > 0 ? mine : theirs).push(Math.abs(net) === 1 ? one : type === 'p' ? `${['dos', 'tres', 'cuatro'][Math.abs(net) - 2] ?? Math.abs(net)} ${many}` : many);
  }
  return mine.length === 0 ? null : both(mine) + (theirs.length ? ` a cambio de ${both(theirs)}` : '');
}

/** Por qué es mala. `best` es la línea que había que jugar y `reply`, la que castiga la jugada. */
export function whyBad(position: Position, move: Move, best: readonly Move[], reply: readonly Move[]): string | null {
  const after = applyMove(position, move);
  const [hit, answer, follow] = reply;

  const lost = mateIn(after, reply);
  if (lost && hit) return `Permite mate en ${lost} con ${san(after, hit)}.`;
  const missed = mateIn(position, best);
  if (missed && best[0]) return `Había mate en ${missed} con ${san(position, best[0])}.`;

  if (hit) {
    const text = san(after, hit);
    // Solo es culpa de esta jugada si con la buena se perdía menos.
    if (!best[0] || cost(position, move) > Math.max(0, cost(position, best[0]))) {
      const prize = capture(after, hit);
      const piece = after.board[hit.to];
      if (prize && piece) return prize.free
        ? `${upper(prize.text)} queda sin defensa: ${text} ${it(piece.type)} captura.`
        : `${text} gana material: ${prize.text} vale más que lo que se recupera.`;
    }
    const targets = fork(after, hit, follow);
    if (targets) return `Permite un ataque doble: ${text} ataca ${list(targets)}.`;
    if (answer && follow) {
      const later = applyMove(after, hit);
      const last = applyMove(later, answer);
      if (isPinned(later, follow.to) && !isPinned(position, follow.to) && answer.to !== follow.to && capture(last, follow)) {
        const pinned = later.board[follow.to]!;
        return `${upper(nameAt(later, follow.to))} queda ${it(pinned.type) === 'la' ? 'clavada' : 'clavado'} contra el rey, y después ${san(last, follow)} ${it(pinned.type)} captura.`;
      }
    }
  }

  // Lo que se pierde unas jugadas después, si con la buena no se perdía también.
  const lostLater = haul(position, [move, ...reply], position.turn, 1);
  const lostAnyway = haul(position, best, position.turn);
  if (lostLater && lostLater.points - (lostAnyway?.points ?? 0) >= 2) return `Pierde ${lostLater.text}.`;

  const [wanted, , next] = best;
  if (wanted) {
    const prize = gain(position, wanted) - Math.max(0, gain(position, move)) >= 2 ? capture(position, wanted) : null;
    if (prize) return prize.free
      ? `Se podía capturar ${prize.text}, que no tenía defensa.`
      : `${san(position, wanted)} ganaba material.`;
    const targets = fork(position, wanted, next);
    if (targets) return `Se escapa un ataque doble: ${san(position, wanted)} atacaba ${list(targets)}.`;
  }

  const won = haul(position, best, opposite(position.turn));
  const wonAnyway = haul(position, [move, ...reply], opposite(position.turn));
  if (won && won.points - (wonAnyway?.points ?? 0) >= 2) return `Se escapa ganar ${won.text}.`;

  if (hit && checksInRow(after, reply) >= 3) return `El rey queda expuesto: ${san(after, hit)} empieza una serie de jaques.`;
  return null;
}

/** Jaques seguidos que da quien empieza la línea. */
function checksInRow(position: Position, line: readonly Move[]): number {
  let current = position;
  let count = 0;
  for (const [i, move] of line.entries()) {
    current = applyMove(current, move);
    if (i % 2 === 1) continue;
    if (!isInCheck(current)) break;
    count++;
  }
  return count;
}

/** Qué tiene de bueno. `reply` es la mejor respuesta y cómo sigue. */
export function whyGood(position: Position, move: Move, reply: readonly Move[]): string | null {
  const after = applyMove(position, move);
  if (isMate(after)) return 'Jaque mate.';
  const mate = mateIn(position, [move, ...reply]);
  if (mate) return `Lleva a mate en ${mate}.`;
  const prize = capture(position, move);
  if (prize && gain(position, move) >= 2) return prize.free ? `Captura ${prize.text}, que no tenía defensa.` : `Gana material: captura ${prize.text}.`;
  const targets = fork(position, move, reply[1]);
  if (targets) return `Ataque doble ${list(targets)}.`;
  // Una pieza que estaba perdida y ya no lo está.
  const danger = (at: Position): number => threat({ ...at, turn: opposite(position.turn), enPassant: null });
  // Con un jaque la amenaza solo se aplaza.
  if (!isInCheck(position) && !isInCheck(after) && !isCapture(position, move) && danger(position) >= 3 && threat(after) === 0) return 'Salva el material que estaba amenazado.';
  return null;
}
