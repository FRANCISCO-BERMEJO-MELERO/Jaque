import { START_FEN, formatPlacement, parseFen } from './fen.ts';
import { applyMove, isEnPassant, isInCheck, legalMoves, sameMove } from './moves.ts';
import { parseSan, toSan } from './notation.ts';
import type { NotationLanguage } from './notation.ts';
import { fileOf, opposite, rankOf } from './types.ts';
import type { Color, Move, Position } from './types.ts';

export type GameStatus =
  | { readonly kind: 'playing'; readonly check: boolean }
  | { readonly kind: 'checkmate'; readonly winner: Color }
  | { readonly kind: 'draw'; readonly reason: DrawReason };

export type DrawReason = 'stalemate' | 'insufficient-material' | 'threefold-repetition' | 'fifty-moves';

/**
 * Clave de una posición, igual sea cual sea el orden de jugadas que lleve a ella.
 * Sirve para las repeticiones y para reconocer aperturas. La casilla al paso solo
 * cuenta si la captura es legal, como manda el reglamento.
 */
export function positionKey(position: Position): string {
  const canCapture = position.enPassant !== null
    && legalMoves(position).some((move) => isEnPassant(position, move));
  return formatPlacement(position, canCapture ? position.enPassant : null);
}

/** Material con el que ninguna sucesión de jugadas legales puede acabar en mate. */
export function hasInsufficientMaterial(position: Position): boolean {
  const others = position.board.flatMap((piece, square) =>
    piece && piece.type !== 'k' ? [{ type: piece.type, shade: (fileOf(square) + rankOf(square)) % 2 }] : [],
  );
  if (others.length === 0) return true;
  if (others.length === 1) return others[0]?.type === 'n' || others[0]?.type === 'b';
  return others.every((piece) => piece.type === 'b' && piece.shade === others[0]?.shade);
}

/** Una partida: posición inicial y jugadas, con deshacer y detección del final. */
export class Game {
  readonly #positions: Position[];
  readonly #keys: string[];
  readonly #moves: Move[] = [];
  /** Notación ya calculada: la interfaz la pide entera en cada jugada. */
  readonly #texts: Readonly<Record<NotationLanguage, string[]>> = { en: [], es: [] };

  constructor(fen: string = START_FEN) {
    const start = parseFen(fen);
    this.#positions = [start];
    this.#keys = [positionKey(start)];
  }

  /**
   * Reconstruye una partida a partir de sus jugadas en notación inglesa. A diferencia
   * de `play`, sigue tras una triple repetición o 50 jugadas: en un torneo son tablas
   * solo si alguien las reclama, y hay partidas reales que continúan.
   */
  static replay(sans: Iterable<string>, fen: string = START_FEN): Game {
    const game = new Game(fen);
    for (const san of sans) game.#append(parseSan(game.position, san));
    return game;
  }

  get position(): Position {
    return this.#positions.at(-1)!;
  }

  /** Todas las posiciones, desde la inicial hasta la actual. */
  get positions(): readonly Position[] {
    return [...this.#positions];
  }

  get moves(): readonly Move[] {
    return [...this.#moves];
  }

  /**
   * La triple repetición y la regla de las 50 jugadas acaban la partida sin que
   * nadie las reclame. En un torneo habría que pedirlas; contra la máquina, no.
   */
  get status(): GameStatus {
    const { position } = this;
    const check = isInCheck(position);
    if (legalMoves(position).length === 0) {
      return check
        ? { kind: 'checkmate', winner: opposite(position.turn) }
        : { kind: 'draw', reason: 'stalemate' };
    }
    if (hasInsufficientMaterial(position)) return { kind: 'draw', reason: 'insufficient-material' };
    const key = this.#keys.at(-1);
    if (this.#keys.filter((other) => other === key).length >= 3) {
      return { kind: 'draw', reason: 'threefold-repetition' };
    }
    if (position.halfmoveClock >= 100) return { kind: 'draw', reason: 'fifty-moves' };
    return { kind: 'playing', check };
  }

  /** Juega una jugada. Lanza un error si es ilegal o la partida ha terminado. */
  play(move: Move): void {
    if (this.status.kind !== 'playing') throw new Error('La partida ya ha terminado');
    const legal = legalMoves(this.position, move.from).find((candidate) => sameMove(candidate, move));
    if (!legal) throw new Error('Jugada ilegal');
    this.#append(legal);
  }

  #append(move: Move): void {
    const next = applyMove(this.position, move);
    this.#positions.push(next);
    this.#keys.push(positionKey(next));
    this.#moves.push(move);
  }

  /** Deshace la última jugada y la devuelve, o undefined si no hay ninguna. */
  undo(): Move | undefined {
    const move = this.#moves.pop();
    if (move) {
      this.#positions.pop();
      this.#keys.pop();
      for (const texts of Object.values(this.#texts)) texts.splice(this.#moves.length);
    }
    return move;
  }

  /** Las jugadas de la partida en notación habitual. */
  notation(language: NotationLanguage = 'en'): string[] {
    const texts = this.#texts[language];
    for (let i = texts.length; i < this.#moves.length; i++) texts.push(toSan(this.#positions[i]!, this.#moves[i]!, language));
    return [...texts];
  }
}
