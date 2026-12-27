import { fileOf, opposite, rankOf } from './types.ts';
import type { CastlingRights, Color, Move, Piece, PieceType, Position, Promotion, Square } from './types.ts';

type Step = readonly [file: number, rank: number];

const DIAGONALS: readonly Step[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHTS: readonly Step[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ALL_DIRECTIONS: readonly Step[] = [...DIAGONALS, ...STRAIGHTS];
const KNIGHT_JUMPS: readonly Step[] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const PROMOTIONS: readonly Promotion[] = ['q', 'r', 'b', 'n'];

const STEPS: Readonly<Record<Exclude<PieceType, 'p'>, readonly Step[]>> = {
  n: KNIGHT_JUMPS,
  b: DIAGONALS,
  r: STRAIGHTS,
  q: ALL_DIRECTIONS,
  k: ALL_DIRECTIONS,
};

const slides = (type: PieceType): boolean => type === 'b' || type === 'r' || type === 'q';
const forward = (color: Color): number => (color === 'w' ? 1 : -1);

/** Casilla a la que se llega desde otra, o null si se sale del tablero. */
function offset(from: Square, [file, rank]: Step): Square | null {
  const toFile = fileOf(from) + file;
  const toRank = rankOf(from) + rank;
  return toFile < 0 || toFile > 7 || toRank < 0 || toRank > 7 ? null : toRank * 8 + toFile;
}

export function findKing(position: Position, color: Color): Square {
  return position.board.findIndex((piece) => piece?.type === 'k' && piece.color === color);
}

/** Indica si alguna pieza del color dado ataca la casilla. */
export function isAttacked(position: Position, square: Square, by: Color): boolean {
  const { board } = position;
  const isAttacker = (at: Square | null, type: PieceType): boolean => {
    const piece = at === null ? null : board[at];
    return piece?.color === by && piece.type === type;
  };

  for (const side of [-1, 1]) {
    if (isAttacker(offset(square, [side, -forward(by)]), 'p')) return true;
  }
  if (KNIGHT_JUMPS.some((step) => isAttacker(offset(square, step), 'n'))) return true;
  if (ALL_DIRECTIONS.some((step) => isAttacker(offset(square, step), 'k'))) return true;

  for (const step of ALL_DIRECTIONS) {
    const slider = step[0] !== 0 && step[1] !== 0 ? 'b' : 'r';
    let at = offset(square, step);
    while (at !== null && !board[at]) at = offset(at, step);
    if (isAttacker(at, slider) || isAttacker(at, 'q')) return true;
  }
  return false;
}

export function isInCheck(position: Position, color: Color = position.turn): boolean {
  return isAttacked(position, findKing(position, color), opposite(color));
}

function pawnMoves(position: Position, from: Square, color: Color): Move[] {
  const { board } = position;
  const direction = forward(color);
  const targets: Square[] = [];

  const one = offset(from, [0, direction]);
  if (one !== null && !board[one]) {
    targets.push(one);
    const two = offset(one, [0, direction]);
    if (rankOf(from) === (color === 'w' ? 1 : 6) && two !== null && !board[two]) targets.push(two);
  }
  for (const side of [-1, 1]) {
    const to = offset(from, [side, direction]);
    if (to === null) continue;
    const target = board[to];
    if (target ? target.color !== color : to === position.enPassant) targets.push(to);
  }

  return targets.flatMap((to): Move[] =>
    rankOf(to) === 0 || rankOf(to) === 7
      ? PROMOTIONS.map((promotion) => ({ from, to, promotion }))
      : [{ from, to }],
  );
}

function castlingMoves(position: Position, king: Square, color: Color): Move[] {
  const { board, castling } = position;
  const enemy = opposite(color);
  const kingSide = color === 'w' ? castling.whiteKing : castling.blackKing;
  const queenSide = color === 'w' ? castling.whiteQueen : castling.blackQueen;
  if ((!kingSide && !queenSide) || isAttacked(position, king, enemy)) return [];

  const isEmpty = (...squares: Square[]): boolean => squares.every((square) => !board[square]);
  const moves: Move[] = [];
  // La casilla de destino la comprueba el filtro general de jugadas legales.
  if (kingSide && isEmpty(king + 1, king + 2) && !isAttacked(position, king + 1, enemy)) {
    moves.push({ from: king, to: king + 2 });
  }
  if (queenSide && isEmpty(king - 1, king - 2, king - 3) && !isAttacked(position, king - 1, enemy)) {
    moves.push({ from: king, to: king - 2 });
  }
  return moves;
}

function pieceMoves(position: Position, from: Square, piece: Piece): Move[] {
  if (piece.type === 'p') return pawnMoves(position, from, piece.color);

  const moves: Move[] = [];
  for (const step of STEPS[piece.type]) {
    let to = offset(from, step);
    while (to !== null) {
      const target = position.board[to];
      if (target?.color !== piece.color) moves.push({ from, to });
      if (target || !slides(piece.type)) break;
      to = offset(to, step);
    }
  }
  if (piece.type === 'k') moves.push(...castlingMoves(position, from, piece.color));
  return moves;
}

/** Jugadas legales de quien tiene el turno; con `from`, solo las de esa casilla. */
export function legalMoves(position: Position, from?: Square): Move[] {
  const origins = from === undefined ? position.board.keys() : [from];
  const moves: Move[] = [];
  for (const origin of origins) {
    const piece = position.board[origin];
    if (!piece || piece.color !== position.turn) continue;
    for (const move of pieceMoves(position, origin, piece)) {
      if (!isInCheck(applyMove(position, move), position.turn)) moves.push(move);
    }
  }
  return moves;
}

export const sameMove = (a: Move, b: Move): boolean =>
  a.from === b.from && a.to === b.to && a.promotion === b.promotion;

export function isEnPassant(position: Position, move: Move): boolean {
  return position.board[move.from]?.type === 'p' && move.to === position.enPassant;
}

export function isCapture(position: Position, move: Move): boolean {
  return Boolean(position.board[move.to]) || isEnPassant(position, move);
}

export function isCastling(position: Position, move: Move): boolean {
  return position.board[move.from]?.type === 'k' && Math.abs(move.to - move.from) === 2;
}

/** Aplica una jugada sin comprobar que sea legal. Para jugar, usa `Game`. */
export function applyMove(position: Position, move: Move): Position {
  const piece = position.board[move.from];
  if (!piece) throw new Error('No hay ninguna pieza en la casilla de origen');

  const board = position.board.slice();
  board[move.from] = null;
  board[move.to] = move.promotion ? { color: piece.color, type: move.promotion } : piece;
  if (isEnPassant(position, move)) board[move.to - 8 * forward(piece.color)] = null;
  if (isCastling(position, move)) {
    const kingSide = move.to > move.from;
    const rookFrom = kingSide ? move.from + 3 : move.from - 4;
    board[(move.from + move.to) / 2] = board[rookFrom] ?? null;
    board[rookFrom] = null;
  }

  const isDoubleStep = piece.type === 'p' && Math.abs(move.to - move.from) === 16;
  const resetsClock = piece.type === 'p' || isCapture(position, move);
  return {
    board,
    turn: opposite(position.turn),
    castling: updateCastling(position.castling, move),
    enPassant: isDoubleStep ? (move.from + move.to) / 2 : null,
    halfmoveClock: resetsClock ? 0 : position.halfmoveClock + 1,
    fullmoveNumber: position.fullmoveNumber + (position.turn === 'b' ? 1 : 0),
  };
}

/** El derecho a enrocar se pierde si el rey o la torre se mueven, o si capturan la torre. */
function updateCastling(rights: CastlingRights, move: Move): CastlingRights {
  const untouched = (...squares: Square[]): boolean =>
    squares.every((square) => square !== move.from && square !== move.to);
  return {
    whiteKing: rights.whiteKing && untouched(4, 7),
    whiteQueen: rights.whiteQueen && untouched(4, 0),
    blackKing: rights.blackKing && untouched(60, 63),
    blackQueen: rights.blackQueen && untouched(60, 56),
  };
}
