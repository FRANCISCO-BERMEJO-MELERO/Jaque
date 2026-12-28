import { isCapture } from '../rules/index.ts';
import type { Color, Game, PieceType, Position } from '../rules/index.ts';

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
