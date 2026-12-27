import { applyMove, isCapture, isCastling, isInCheck, legalMoves } from './moves.ts';
import { fileOf, parseSquare, rankOf, squareName } from './types.ts';
import type { Move, PieceType, Position, Promotion } from './types.ts';

export type NotationLanguage = 'en' | 'es';

const LETTERS: Readonly<Record<NotationLanguage, Readonly<Record<PieceType, string>>>> = {
  en: { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' },
  es: { p: '', n: 'C', b: 'A', r: 'T', q: 'D', k: 'R' },
};

/** Notación habitual de una jugada legal: «Nf3» en inglés, «Cf3» en español. */
export function toSan(position: Position, move: Move, language: NotationLanguage = 'en'): string {
  const piece = position.board[move.from];
  if (!piece) throw new Error('No hay ninguna pieza en la casilla de origen');
  const letters = LETTERS[language];
  const target = squareName(move.to);
  const capture = isCapture(position, move) ? 'x' : '';

  let text: string;
  if (isCastling(position, move)) {
    text = move.to > move.from ? 'O-O' : 'O-O-O';
  } else if (piece.type === 'p') {
    text = (capture ? squareName(move.from).charAt(0) + capture : '') + target
      + (move.promotion ? `=${letters[move.promotion]}` : '');
  } else {
    text = letters[piece.type] + disambiguation(position, move, piece.type) + capture + target;
  }

  const next = applyMove(position, move);
  if (!isInCheck(next)) return text;
  return text + (legalMoves(next).length === 0 ? '#' : '+');
}

/** Jugadas legales de un solo tipo de pieza: calcular las de todas cuesta varias veces más. */
const movesOf = (position: Position, type: string): Move[] =>
  position.board.flatMap((piece, square) => (piece?.type === type ? legalMoves(position, square) : []));

/** Columna, fila o casilla de origen cuando otra pieza igual puede ir al mismo sitio. */
function disambiguation(position: Position, move: Move, type: PieceType): string {
  const rivals = movesOf(position, type).filter((other) => other.to === move.to && other.from !== move.from);
  if (rivals.length === 0) return '';
  const origin = squareName(move.from);
  if (rivals.every((other) => fileOf(other.from) !== fileOf(move.from))) return origin.charAt(0);
  if (rivals.every((other) => rankOf(other.from) !== rankOf(move.from))) return origin.charAt(1);
  return origin;
}

/** Lee una jugada en notación inglesa, la de los archivos PGN. */
export function parseSan(position: Position, san: string): Move {
  const clean = san.trim().replace(/[+#?!]+$/, '').replace(/0/g, 'O');

  let matches: Move[];
  if (clean === 'O-O' || clean === 'O-O-O') {
    matches = movesOf(position, 'k').filter(
      (move) => isCastling(position, move) && (move.to > move.from) === (clean === 'O-O'),
    );
  } else {
    const parts = /^([NBRQK]?)([a-h]?)([1-8]?)x?([a-h][1-8])(?:=?([NBRQ]))?$/.exec(clean);
    if (!parts) throw new Error(`Jugada mal escrita: «${san}»`);
    const [, letter = '', file = '', rank = '', target = '', promotion] = parts;
    const type = letter ? letter.toLowerCase() : 'p';
    matches = movesOf(position, type).filter((move) => {
      const origin = squareName(move.from);
      return move.to === parseSquare(target)
        && !isCastling(position, move)
        && (!file || origin.startsWith(file))
        && (!rank || origin.endsWith(rank))
        && move.promotion === (promotion?.toLowerCase() as Promotion | undefined);
    });
  }

  const [move] = matches;
  if (!move) throw new Error(`Jugada ilegal: «${san}»`);
  if (matches.length > 1) throw new Error(`Jugada ambigua: «${san}»`);
  return move;
}

/** Notación que entiende Stockfish: «e2e4», «e7e8q». */
export function toUci(move: Move): string {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? '');
}

export function parseUci(position: Position, uci: string): Move {
  const move = legalMoves(position).find((candidate) => toUci(candidate) === uci);
  if (!move) throw new Error(`Jugada ilegal: «${uci}»`);
  return move;
}
