import { fileOf, rankOf } from '../rules/index.ts';
import type { Piece, Position, Square } from '../rules/index.ts';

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
