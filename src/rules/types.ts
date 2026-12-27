export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Promotion = 'n' | 'b' | 'r' | 'q';

export interface Piece {
  readonly color: Color;
  readonly type: PieceType;
}

/** Casilla de 0 (a1) a 63 (h8), fila a fila: b1 es 1 y a2 es 8. */
export type Square = number;

export interface Move {
  readonly from: Square;
  readonly to: Square;
  readonly promotion?: Promotion;
}

export interface CastlingRights {
  readonly whiteKing: boolean;
  readonly whiteQueen: boolean;
  readonly blackKing: boolean;
  readonly blackQueen: boolean;
}

/** Posición completa. No se modifica nunca: cada jugada produce una nueva. */
export interface Position {
  readonly board: readonly (Piece | null)[];
  readonly turn: Color;
  readonly castling: CastlingRights;
  /** Casilla que un peón acaba de saltarse al avanzar dos, o null. */
  readonly enPassant: Square | null;
  /** Medias jugadas desde la última captura o avance de peón. */
  readonly halfmoveClock: number;
  readonly fullmoveNumber: number;
}

export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w');
export const fileOf = (square: Square): number => square & 7;
export const rankOf = (square: Square): number => square >> 3;

export function squareName(square: Square): string {
  return 'abcdefgh'.charAt(fileOf(square)) + String(rankOf(square) + 1);
}

export function parseSquare(name: string): Square {
  if (!/^[a-h][1-8]$/.test(name)) throw new Error(`Casilla no válida: «${name}»`);
  return (Number(name[1]) - 1) * 8 + name.charCodeAt(0) - 97;
}
