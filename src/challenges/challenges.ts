import type { PieceType } from '../rules/index.ts';
import levels from './levels.ts';

/** Un reto: una posición en la que solo hay un camino bueno. */
export interface Challenge {
  /** El identificador del problema en Lichess: así el progreso no depende del orden. */
  readonly id: string;
  /** La posición antes de que el rival haga la primera jugada de `moves`. */
  readonly fen: string;
  /** En notación UCI. Empieza el rival y se alternan. */
  readonly moves: readonly string[];
}

export interface World {
  readonly name: string;
  readonly piece: PieceType;
  readonly difficulty: string;
  /** Lo que hay que encontrar en todos sus retos. */
  readonly goal: string;
}

/** Del más fácil al más difícil. */
export const WORLDS: readonly World[] = [
  { name: 'Peón', piece: 'p', difficulty: 'Muy fácil', goal: 'Da mate en una.' },
  { name: 'Caballo', piece: 'n', difficulty: 'Fácil', goal: 'Ataca dos cosas a la vez.' },
  { name: 'Alfil', piece: 'b', difficulty: 'Medio', goal: 'Aprovecha una clavada o una enfilada.' },
  { name: 'Torre', piece: 'r', difficulty: 'Difícil', goal: 'Da mate en dos.' },
  { name: 'Dama', piece: 'q', difficulty: 'Muy difícil', goal: 'Hay un sacrificio o un ataque a la descubierta.' },
  { name: 'Rey', piece: 'k', difficulty: 'Experto', goal: 'Da mate en tres.' },
];
/** Retos de cada mundo; el último es el más difícil. */
export const PER_WORLD = 20;
export const MAX_STARS = 3;

export const CHALLENGES: readonly Challenge[] = levels.split('\n').map((row) => {
  const [id = '', fen = '', moves = ''] = row.split('\t');
  return { id, fen, moves: moves.split(' ') };
});

/** Las estrellas de cada reto superado, por su identificador. */
export type Stars = Readonly<Record<string, number>>;

export const worldOf = (index: number): number => Math.floor(index / PER_WORLD);
/** El primero sin superar; si no queda ninguno, `CHALLENGES.length`. */
export function currentOf(stars: Stars): number {
  const at = CHALLENGES.findIndex(({ id }) => !stars[id]);
  return at < 0 ? CHALLENGES.length : at;
}
/** Se abre al superar el anterior. Uno ya superado sigue abierto aunque falte alguno antes. */
export const isOpen = (stars: Stars, index: number): boolean => index <= currentOf(stars) || Boolean(stars[CHALLENGES[index]!.id]);
/** Cada fallo o pista quita una estrella, pero superarlo siempre da al menos una. */
export const starsFor = (faults: number): number => Math.max(1, MAX_STARS - faults);
