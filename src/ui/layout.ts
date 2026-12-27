import { fileOf, isCapture, rankOf } from '../rules/index.ts';
import type { Color, Game, Piece, PieceType, Position, Square } from '../rules/index.ts';

/**
 * Celda visual (0 arriba a la izquierda, 63 abajo a la derecha) de una casilla, según
 * quién esté abajo. Es su propia inversa: también pasa de celda a casilla.
 */
export const flipCell = (squareOrCell: number, bottom: Color): number =>
  squareOrCell ^ (bottom === 'w' ? 56 : 7);

/** Casilla bajo un punto del tablero, o null si cae fuera. */
export function squareAt(x: number, y: number, size: number, bottom: Color): Square | null {
  const column = Math.floor((x / size) * 8);
  const row = Math.floor((y / size) * 8);
  if (!(column >= 0 && column < 8 && row >= 0 && row < 8)) return null;
  return flipCell(row * 8 + column, bottom);
}

const samePiece = (a: Piece | null | undefined, b: Piece | null | undefined): boolean =>
  a?.type === b?.type && a?.color === b?.color;

const distance = (a: Square, b: Square): number =>
  Math.abs(fileOf(a) - fileOf(b)) + Math.abs(rankOf(a) - rankOf(b));

/**
 * De dónde viene cada pieza que cambia de sitio entre dos posiciones: destino → origen.
 * Al comparar posiciones y no jugadas, sirve igual para jugar, enrocar y deshacer.
 */
export function pieceOrigins(before: Position, after: Position): Map<Square, Square> {
  const changed = [...before.board.keys()].filter((at) => !samePiece(before.board[at], after.board[at]));
  const vacated = new Set(changed.filter((at) => before.board[at]));
  const arrivals = changed.filter((at) => after.board[at]);
  const origins = new Map<Square, Square>();

  const match = (fits: (from: Piece, to: Piece) => boolean): void => {
    for (const to of arrivals) {
      if (origins.has(to)) continue;
      const [from] = [...vacated]
        .filter((at) => at !== to && fits(before.board[at]!, after.board[to]!))
        .sort((a, b) => distance(a, to) - distance(b, to));
      if (from === undefined) continue;
      origins.set(to, from);
      vacated.delete(from);
    }
  };
  match(samePiece);
  // Una coronación, o deshacerla: el peón y la pieza nueva son la misma figura.
  match((from, to) => from.color === to.color && (from.type === 'p') !== (to.type === 'p'));
  return origins;
}

const VALUES: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Piezas que ha capturado cada bando, de más a menos valiosa. */
export function capturedBy(game: Game): Record<Color, PieceType[]> {
  const captured: Record<Color, PieceType[]> = { w: [], b: [] };
  const { positions } = game;
  game.moves.forEach((move, index) => {
    const position = positions[index]!;
    // Si la casilla está vacía, es una captura al paso.
    if (isCapture(position, move)) captured[position.turn].push(position.board[move.to]?.type ?? 'p');
  });
  for (const pieces of Object.values(captured)) pieces.sort((a, b) => VALUES[b] - VALUES[a]);
  return captured;
}

/** Ventaja de material de un bando, en peones; negativa si va por detrás. */
export function materialLead(position: Position, color: Color): number {
  return position.board.reduce(
    (total, piece) => total + (piece ? VALUES[piece.type] * (piece.color === color ? 1 : -1) : 0),
    0,
  );
}
