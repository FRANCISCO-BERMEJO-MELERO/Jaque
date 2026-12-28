import type { Line, Score, Stockfish } from '../engine/stockfish.ts';
import { applyMove, legalMoves, parseUci, sameMove, toSan, toUci } from '../rules/index.ts';
import type { Color, Game, Move, Position } from '../rules/index.ts';
import { mateIn, whyBad, whyGood } from './reasons.ts';

export type Verdict = 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'doubtful' | 'neutral';

/** Lo que se sabe de una jugada. Se guarda con la partida. */
export interface Mark {
  readonly verdict: Verdict;
  readonly comment: string;
  /** Probabilidad de que ganen las blancas después de la jugada, de 0 a 100. */
  readonly chance: number;
  /** Puntos de probabilidad que ha costado a quien movía. */
  readonly loss: number;
  /** La jugada que había que hacer, en notación UCI. Falta si se hizo. */
  readonly best?: string;
  /** La respuesta que castiga una jugada mala, en notación UCI. */
  readonly reply?: string;
}

/** Desde cuántos puntos perdidos se pasa a cada categoría. */
export const LIMITS = { good: 2, inaccuracy: 6, mistake: 12, blunder: 20 } as const;
const QUICK = 400;
/** Un error grave se comprueba con cuatro veces más tiempo antes de decirlo. */
const SLOW = QUICK * 4;

/** Probabilidad de ganar de quien mueve, de 0 a 100. */
export function winChance(score: Score): number {
  if (score.kind === 'mate') return score.value > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * score.value));
}

export const verdictOf = (loss: number): Verdict =>
  (loss < LIMITS.good ? 'excellent' : loss < LIMITS.inaccuracy ? 'good' : loss < LIMITS.mistake ? 'inaccuracy' : loss < LIMITS.blunder ? 'mistake' : 'blunder');

/** Por encima de esto, o por debajo de lo que falta hasta 100, la partida está decidida: unos seis peones de ventaja. */
const DECIDED = 90;
const ONLY = 'Era la única jugada legal.';
/**
 * Quita la nota a lo que no se puede juzgar. Con la partida decidida, ni regalar la dama mueve la probabilidad de ganar, y
 * todo saldría «excelente». La diferencia en peones tampoco vale: ahí Stockfish ligero y el completo no se ponen de acuerdo.
 */
export function settle(mark: Mark, turn: Color): Mark {
  if (mark.verdict !== 'excellent' && mark.verdict !== 'good') return mark;
  if (mark.comment === ONLY) return { ...mark, verdict: 'neutral' };
  const after = turn === 'w' ? mark.chance : 100 - mark.chance;
  const decided = after >= DECIDED || after + mark.loss <= 100 - DECIDED;
  // La mejor jugada lo es también aquí, y un mate es un mate.
  if (!decided || !mark.best || /mate/i.test(mark.comment)) return mark;
  return { ...mark, verdict: 'neutral', comment: 'La partida ya estaba decidida, así que esta jugada no lleva nota.' };
}

export const isBad = (verdict: Verdict): boolean => verdict === 'inaccuracy' || verdict === 'mistake' || verdict === 'blunder';

/** Copia de una partida: lo que se juegue o deshaga después no afecta a la valoración en marcha. */
interface Snapshot { readonly startFen: string; readonly moves: readonly Move[]; readonly positions: readonly Position[]; readonly end: Game['status'] }
interface View { readonly chance: number; readonly line: readonly Move[] }

/** Las jugadas de una línea del motor, hasta donde sean legales. */
function readLine(position: Position, { moves }: Line): Move[] {
  const read: Move[] = [];
  let current = position;
  for (const uci of moves) {
    try {
      const move = parseUci(current, uci);
      read.push(move);
      current = applyMove(current, move);
    } catch {
      break;
    }
  }
  return read;
}

/** Valora las jugadas de una partida. Cada posición se analiza una sola vez. */
export class Reviewer {
  readonly #engine: Stockfish;
  readonly #game: Snapshot;
  readonly #signal: AbortSignal;
  readonly #seen = new Map<string, Promise<View>>();

  constructor(engine: Stockfish, game: Game, startFen: string, signal: AbortSignal) {
    this.#engine = engine;
    this.#game = { startFen, moves: game.moves, positions: game.positions, end: game.status };
    this.#signal = signal;
  }

  /** La posición tras `ply` medias jugadas, vista por quien mueve en ella. */
  #look(ply: number, milliseconds: number): Promise<View> {
    const key = `${ply} ${milliseconds}`;
    const known = this.#seen.get(key);
    if (known) return known;
    const view = this.#analyse(ply, milliseconds);
    this.#seen.set(key, view);
    return view;
  }

  async #analyse(ply: number, milliseconds: number): Promise<View> {
    const { startFen, moves, positions, end } = this.#game;
    if (ply === moves.length && end.kind !== 'playing') return { chance: end.kind === 'checkmate' ? 0 : 50, line: [] };
    const [line] = await this.#engine.analyse(
      { startFen, moves: moves.slice(0, ply).map(toUci), limit: { milliseconds }, lines: 1 },
      this.#signal,
    );
    if (!line) throw new Error('El motor no ha valorado la posición');
    return { chance: winChance(line.score), line: readLine(positions[ply]!, line) };
  }

  /** Valora la jugada número `ply`, contando desde 0. Con `secret`, el comentario no desvela cuál era la buena. */
  async judge(ply: number, { secret = false } = {}): Promise<Mark> {
    const { moves, positions } = this.#game;
    const move = moves[ply]!;
    const position = positions[ply]!;
    const weigh = async (milliseconds: number): Promise<{ before: View; reply: View; loss: number; same: boolean }> => {
      const before = await this.#look(ply, milliseconds);
      const reply = await this.#look(ply + 1, milliseconds);
      const same = before.line[0] !== undefined && sameMove(before.line[0], move);
      const loss = same || legalMoves(position).length === 1 ? 0 : Math.max(0, before.chance + reply.chance - 100);
      return { before, reply, loss, same };
    };

    let seen = await weigh(QUICK);
    let doubtful = false;
    if (seen.loss >= LIMITS.blunder) {
      seen = await weigh(SLOW);
      doubtful = seen.loss < LIMITS.blunder;
    }
    const { before, reply, loss, same } = seen;
    const verdict = doubtful ? 'doubtful' : withMates(position, move, before.line, reply.line, verdictOf(loss));
    const [best] = before.line;
    const mark: Mark = {
      verdict,
      comment: doubtful ? 'Los dos análisis no coinciden, así que no se valora.' : explain(position, move, verdict, before.line, reply.line, same, secret),
      chance: Math.round(position.turn === 'w' ? 100 - reply.chance : reply.chance),
      loss: Math.round(loss),
      ...(best && !same && !doubtful ? { best: toUci(best) } : {}),
      ...(reply.line[0] && isBad(verdict) ? { reply: toUci(reply.line[0]) } : {}),
    };
    // En un ejercicio no se pone nota: solo importa si se ha acertado.
    return secret ? mark : settle(mark, position.turn);
  }
}

/** Un mate tan corto se tiene que ver, por muchas jugadas que lo sigan ganando o perdiendo todo. */
const SHORT_MATE = 3;
const isShort = (mate: number | null): boolean => mate !== null && mate <= SHORT_MATE;

/** Con la partida ya decidida, un mate apenas mueve la probabilidad: sin esto, permitirlo saldría «buena». */
function withMates(position: Position, move: Move, best: readonly Move[], reply: readonly Move[], verdict: Verdict): Verdict {
  if (verdict === 'mistake' || verdict === 'blunder' || legalMoves(position).length === 1) return verdict;
  if (best[0] && sameMove(best[0], move)) return verdict;
  const after = applyMove(position, move);
  const bestReply = best[0] ? mateIn(applyMove(position, best[0]), best.slice(1)) : null;
  if (isShort(mateIn(after, reply)) && !isShort(bestReply)) return 'mistake';
  // Tampoco es la mejor si deja pasar un mate y no conserva otro.
  if (isShort(mateIn(position, best)) && mateIn(position, [move, ...reply]) === null) return 'inaccuracy';
  return verdict;
}

function explain(position: Position, move: Move, verdict: Verdict, best: readonly Move[], reply: readonly Move[], same: boolean, secret: boolean): string {
  if (legalMoves(position).length === 1) return ONLY;
  const other = best[0] ? toSan(position, best[0], 'es') : '';
  if (verdict === 'excellent' || verdict === 'good') {
    const reason = whyGood(position, move, reply);
    if (reason) return reason;
    if (secret) return same ? 'Es la mejor jugada.' : 'Es una buena jugada.';
    if (same || !other) return 'Es la mejor jugada.';
    return verdict === 'excellent' ? `Tan buena como ${other}.` : `${other} era algo mejor.`;
  }
  if (secret) return whyBad(position, move, [], reply) ?? 'Había algo mejor.';
  const reason = whyBad(position, move, best, reply);
  // Estos motivos ya dicen cuál era la buena.
  const named = reason !== null && /^Había mate|^Se escapa|ganaba material/.test(reason);
  // Sin un motivo que se vea en el tablero, al menos qué la castiga.
  const punished = reason === null && reply[0] && (verdict === 'mistake' || verdict === 'blunder') ? `La respuesta que la castiga es ${toSan(applyMove(position, move), reply[0], 'es')}.` : '';
  return [reason, named ? '' : `Era mejor ${other}.`, punished].filter(Boolean).join(' ');
}

/** Los errores que más costaron a un color, o a los dos: como mucho tres, en el orden de la partida. */
export function worstMoves(marks: readonly (Mark | null)[], turnOf: (ply: number) => Color, color: Color | null): number[] {
  return marks
    .flatMap((mark, ply) => (mark && (mark.verdict === 'mistake' || mark.verdict === 'blunder') && (color === null || turnOf(ply) === color) ? [{ ply, loss: mark.loss }] : []))
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 3)
    .map(({ ply }) => ply)
    .sort((a, b) => a - b);
}
