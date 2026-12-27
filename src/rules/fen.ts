import { isInCheck } from './moves.ts';
import { opposite, parseSquare, rankOf, squareName } from './types.ts';
import type { CastlingRights, Color, Piece, PieceType, Position } from './types.ts';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const fail = (reason: string): never => {
  throw new Error(`FEN no válida: ${reason}`);
};

function parseBoard(text: string): (Piece | null)[] {
  const ranks = text.split('/');
  if (ranks.length !== 8) fail('el tablero debe tener 8 filas');
  // La FEN empieza por la fila 8 y el tablero, por la 1.
  return ranks.reverse().flatMap((rank) => {
    const squares: (Piece | null)[] = [];
    for (const char of rank) {
      if (/[1-8]/.test(char)) {
        for (let i = 0; i < Number(char); i++) squares.push(null);
      } else if (/[pnbrqk]/i.test(char)) {
        const type = char.toLowerCase() as PieceType;
        squares.push({ type, color: char === type ? 'b' : 'w' });
      } else {
        fail(`símbolo desconocido «${char}»`);
      }
    }
    if (squares.length !== 8) fail(`la fila «${rank}» no tiene 8 casillas`);
    return squares;
  });
}

function parseCastling(text: string, board: readonly (Piece | null)[]): CastlingRights {
  if (!/^(-|K?Q?k?q?)$/.test(text) || text === '') fail(`enroques «${text}»`);
  const has = (flag: string, color: Color, king: number, rook: number): boolean => {
    if (!text.includes(flag)) return false;
    const inPlace = (at: number, type: PieceType): boolean =>
      board[at]?.type === type && board[at]?.color === color;
    if (!inPlace(king, 'k') || !inPlace(rook, 'r')) fail(`el enroque «${flag}» no encaja con el tablero`);
    return true;
  };
  return {
    whiteKing: has('K', 'w', 4, 7),
    whiteQueen: has('Q', 'w', 4, 0),
    blackKing: has('k', 'b', 60, 63),
    blackQueen: has('q', 'b', 60, 56),
  };
}

function parseCounter(text: string, minimum: number): number {
  const value = Number(text);
  if (!/^\d+$/.test(text) || value < minimum) fail(`contador «${text}»`);
  return value;
}

/** Lee una posición en notación FEN y rechaza las que no podrían jugarse. */
export function parseFen(fen: string): Position {
  const fields = fen.trim().split(/\s+/);
  if (fields.length !== 4 && fields.length !== 6) fail('debe tener 6 campos');
  const [boardText = '', turn = '', castlingText = '', enPassantText = '', half = '0', full = '1'] = fields;

  const board = parseBoard(boardText);
  for (const color of ['w', 'b'] as const) {
    const kings = board.filter((piece) => piece?.type === 'k' && piece.color === color).length;
    if (kings !== 1) fail('debe haber un rey de cada color');
  }
  if (board.some((piece, square) => piece?.type === 'p' && (rankOf(square) === 0 || rankOf(square) === 7))) {
    fail('hay peones en la primera o la última fila');
  }
  if (turn !== 'w' && turn !== 'b') return fail(`turno «${turn}»`);

  const enPassant = enPassantText === '-' ? null : parseSquare(enPassantText);
  if (enPassant !== null) {
    const pushed = board[enPassant + (turn === 'w' ? -8 : 8)];
    const fits = rankOf(enPassant) === (turn === 'w' ? 5 : 2) && !board[enPassant]
      && pushed?.type === 'p' && pushed.color !== turn;
    if (!fits) fail(`captura al paso «${enPassantText}»`);
  }

  const position: Position = {
    board,
    turn,
    castling: parseCastling(castlingText, board),
    enPassant,
    halfmoveClock: parseCounter(half, 0),
    fullmoveNumber: parseCounter(full, 1),
  };
  if (isInCheck(position, opposite(turn))) fail('está en jaque quien acaba de mover');
  return position;
}

/** Los cuatro primeros campos de la FEN, los que identifican la posición. */
export function formatPlacement(position: Position, enPassant = position.enPassant): string {
  const ranks: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    const text = position.board
      .slice(rank * 8, rank * 8 + 8)
      .map((piece) => (piece ? (piece.color === 'w' ? piece.type.toUpperCase() : piece.type) : '1'))
      .join('');
    ranks.push(text.replace(/1+/g, (empty) => String(empty.length)));
  }
  const { whiteKing, whiteQueen, blackKing, blackQueen } = position.castling;
  const castling = (whiteKing ? 'K' : '') + (whiteQueen ? 'Q' : '') + (blackKing ? 'k' : '') + (blackQueen ? 'q' : '');
  return [ranks.join('/'), position.turn, castling || '-', enPassant === null ? '-' : squareName(enPassant)].join(' ');
}

export function formatFen(position: Position): string {
  return `${formatPlacement(position)} ${position.halfmoveClock} ${position.fullmoveNumber}`;
}
