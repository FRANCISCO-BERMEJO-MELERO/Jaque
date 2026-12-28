import { LEVELS } from '../engine/rival.ts';
import type { Level } from '../engine/rival.ts';
import { START_FEN } from '../rules/index.ts';
import type { SavedGame } from './record.ts';

export interface LevelScore { readonly level: Level; readonly won: number; readonly drawn: number; readonly lost: number }
export interface GameErrors { readonly id: string; readonly created: number; readonly level: Level; readonly errors: number }
export interface Progress {
  /** Solo los niveles jugados. */
  readonly levels: readonly LevelScore[];
  /** De la más antigua a la más reciente. */
  readonly games: readonly GameErrors[];
  /** Partidas terminadas que aún no están valoradas del todo. */
  readonly unrated: number;
}

/** Con menos jugadas propias no hay partida que medir. */
const SHORT = 10;

/** Los resultados contra la máquina. Lo jugado desde una posición a medias no cuenta: ya empezaba ganado o perdido. */
export function progressOf(games: readonly SavedGame[]): Progress {
  const own = games.filter((one): one is SavedGame & { level: Level } => one.mode === 'rival' && one.level !== null && one.result !== null && one.startFen === START_FEN);
  const levels = (Object.keys(LEVELS).map(Number) as Level[]).flatMap((level) => {
    const played = own.filter((one) => one.level === level);
    const won = played.filter(({ result, color }) => result!.winner === color).length;
    const drawn = played.filter(({ result }) => result!.winner === null).length;
    return played.length > 0 ? [{ level, won, drawn, lost: played.length - won - drawn }] : [];
  });
  const measured: GameErrors[] = [];
  let unrated = 0;
  for (const { id, created, level, color, moves, marks } of own) {
    const plies = moves.flatMap((_, ply) => ((ply % 2 === 0) === (color === 'w') ? [ply] : []));
    if (plies.length < SHORT) continue;
    if (!plies.every((ply) => marks?.[ply])) unrated++;
    else measured.push({ id, created, level, errors: plies.filter((ply) => ['mistake', 'blunder'].includes(marks![ply]!.verdict)).length });
  }
  return { levels, games: measured.sort((a, b) => a.created - b.created), unrated };
}

/** Media de errores de las últimas `size` partidas y de las `size` anteriores, si las hay. */
export function trend(games: readonly GameErrors[], size = 5): { readonly now: number; readonly before: number } | null {
  if (games.length < size * 2) return null;
  const mean = (some: readonly GameErrors[]): number => some.reduce((total, { errors }) => total + errors, 0) / some.length;
  return { now: mean(games.slice(-size)), before: mean(games.slice(-size * 2, -size)) };
}
