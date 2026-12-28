import type { Level } from '../engine/rival.ts';
import { Game, START_FEN, opposite } from '../rules/index.ts';
import type { Color, DrawReason } from '../rules/index.ts';
import type { Mark } from '../review/review.ts';

export interface Result {
  /** null si son tablas. */
  readonly winner: Color | null;
  readonly reason: 'checkmate' | 'resignation' | 'agreement' | DrawReason;
}

/** Una partida tal como se guarda. Las jugadas van en notación inglesa, la del PGN. */
export interface SavedGame {
  readonly id: string;
  readonly created: number;
  readonly mode: 'duo' | 'rival';
  /** Contra la máquina, el color de quien juega. */
  readonly color: Color;
  readonly level: Level | null;
  readonly names: Readonly<Record<Color, string>>;
  readonly startFen: string;
  readonly moves: readonly string[];
  /** Milisegundos que costó cada jugada. */
  readonly times: readonly number[];
  readonly result: Result | null;
  /** Se juega para practicar: cada jugada se valora al momento. */
  readonly rated?: boolean | undefined;
  /** La valoración de cada jugada; null donde aún no la hay. */
  readonly marks?: readonly (Mark | null)[];
  /** Jugadas falladas que ya se han resuelto como ejercicio. */
  readonly solved?: readonly number[];
}

export type NewGame = Pick<SavedGame, 'mode' | 'color' | 'level' | 'names' | 'rated'> & { readonly startFen?: string };

// crypto.randomUUID no existe al abrir la web por wifi sin HTTPS, que es como se prueba en el móvil.
const newId = (): string => [...crypto.getRandomValues(new Uint32Array(4))].map((part) => part.toString(36)).join('');

export const createGame = ({ startFen = START_FEN, ...options }: NewGame): SavedGame =>
  ({ ...options, startFen, id: newId(), created: Date.now(), moves: [], times: [], result: null });

export const openGame = (saved: SavedGame): Game => Game.replay(saved.moves, saved.startFen);

/** El resultado que marcan las reglas, o null si se puede seguir jugando. */
export function resultOf(game: Game): Result | null {
  const { status } = game;
  if (status.kind === 'checkmate') return { winner: status.winner, reason: 'checkmate' };
  return status.kind === 'draw' ? { winner: null, reason: status.reason } : null;
}

export const resign = (loser: Color): Result => ({ winner: opposite(loser), reason: 'resignation' });

/** Copia al día de la partida guardada después de jugar o deshacer. */
export function updateGame(saved: SavedGame, game: Game, spent?: number): SavedGame {
  const moves = game.notation('en');
  const times = [...saved.times, ...(spent === undefined ? [] : [Math.round(spent)])].slice(0, moves.length);
  return { ...saved, moves, times, result: resultOf(game), ...(saved.marks && { marks: saved.marks.slice(0, moves.length) }) };
}

/** Anota la valoración de una jugada, contando desde 0. */
export const addMark = (saved: SavedGame, ply: number, mark: Mark): SavedGame =>
  ({ ...saved, marks: saved.moves.map((_, i) => (i === ply ? mark : saved.marks?.[i] ?? null)) });

/**
 * Cuántas jugadas hay que retirar para volver a mover. En una partida entre dos es la última;
 * contra la máquina, también su respuesta. Es 0 si no hay nada que deshacer.
 */
export function undoCount({ mode, color }: Pick<SavedGame, 'mode' | 'color'>, game: Game): number {
  const turns = game.positions.map((position) => position.turn);
  if (mode === 'duo') return Math.min(1, turns.length - 1);
  const target = turns.findLastIndex((turn, index) => turn === color && index < turns.length - 1);
  return target < 0 ? 0 : turns.length - 1 - target;
}

const REASONS: Readonly<Record<Result['reason'], string>> = {
  'checkmate': 'por jaque mate',
  'resignation': 'por abandono',
  'agreement': 'de mutuo acuerdo',
  'stalemate': 'por rey ahogado',
  'insufficient-material': 'porque no queda material para dar mate',
  'threefold-repetition': 'por triple repetición',
  'fifty-moves': 'por 50 jugadas sin capturas ni avances de peón',
};

/** «Tú», «Blancas» y «Negras» son los nombres que pone la aplicación, y con ellos cambia el verbo. */
const WINS: Readonly<Record<string, string>> = { 'Tú': 'Has ganado', 'Blancas': 'Ganan las blancas', 'Negras': 'Ganan las negras' };

export const describeResult = ({ winner, reason }: Result, names: SavedGame['names']): { title: string; detail: string } =>
  ({ title: winner ? WINS[names[winner]] ?? `Gana ${names[winner]}` : 'Tablas', detail: REASONS[reason] });
